// Which notebook this is. A folder holding a .loose-threads directory has its own: launched in it,
// you see its projects and nothing else; launched anywhere else, you see everything but them.
//
// One rule decides both: a path belongs to the nearest folder above it that holds .loose-threads,
// or to the default notebook (~/.config/loose-threads) when there is none.
import { mkdirSync, readFileSync, realpathSync } from "node:fs";
import { hostname } from "node:os";
import { basename, sep } from "node:path";
import { isDeepStrictEqual } from "node:util";
import type { AbsolutePath } from "./card.ts";
import { projectsOf } from "./claude-files.ts";
import { isMissing, isOutOfReach, messageOf } from "./errors.ts";
import { isFolder, replaceFile } from "./files.ts";
import { fieldsOf } from "./json.ts";
import { expand, inside } from "./paths.ts";
import { BY_HAND, configIn, settingsOf, withSettings } from "./settings.ts";
import type { Config, Phone, Settings } from "./settings.ts";

const MARKER = ".loose-threads";

export type Notebook = Settings & {
  root: AbsolutePath | null; // the folder that has it, null for the default notebook
  home: AbsolutePath; // where its settings are
  dir: AbsolutePath; // where its cards are
  projectsDir: AbsolutePath;
  proposalsDir: AbsolutePath;
  claimsDir: AbsolutePath;
  sketchesDir: AbsolutePath;
  cwd: AbsolutePath;
  claudeDir: AbsolutePath;
  claudeIsUsual: boolean;
  owns: (path: AbsolutePath) => boolean;
  keeps: (transcript: AbsolutePath) => boolean;
  isSetUp: boolean; // whether the person has chosen its settings
  phone: Phone | null; // where it is for a phone, null when it is for this computer only
  relay: string | null; // the address of the machine that hands on what each one has open, null when there is none
};

// The real path of the part that exists: a link must not lead from one notebook to another.
function real(path: AbsolutePath): AbsolutePath {
  try {
    return expand(realpathSync.native(path));
  } catch (error) {
    if (!isOutOfReach(error)) throw error;
    const parent = inside(path, "..");
    return parent === path ? path : inside(real(parent), basename(path));
  }
}
// The folder whose notebook `path` belongs to, or null for the default one.
export function ownerOf(path: AbsolutePath): AbsolutePath | null {
  for (let dir = real(path); ; dir = inside(dir, "..")) {
    if (isFolder(inside(dir, MARKER))) return dir;
    if (inside(dir, "..") === dir) return null;
  }
}

export const CONFIG = "config.json"; // beside the cards' folder
export const ICON = "icon.svg"; // beside it, for a notebook that has its own
// null when it isn't there.
function configText(home: AbsolutePath): string | null {
  try {
    return readFileSync(inside(home, CONFIG), "utf8");
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }
}
type Chosen = Settings & Pick<Notebook, "isSetUp">;
function readConfig(
  home: AbsolutePath,
): Chosen & Pick<Config, "claudeConfigDir" | "phone" | "relay"> {
  try {
    const text = configText(home),
      json: unknown = text === null ? null : JSON.parse(text),
      { machine, ...config } = configIn(json);
    return {
      ...config,
      machine: machine ?? hostname().replace(/\..*$/, ""),
      // Those can be there before the page asks for the others.
      isSetUp: Object.keys(fieldsOf(json)).some((name) => !BY_HAND.includes(name)),
    };
  } catch (error) {
    throw new Error(`${inside(home, CONFIG)}: ${messageOf(error)}`, { cause: error });
  }
}
// The notebook with its settings as they are now, and the same one when none has changed. Another `claudeConfigDir` is for
// the next time that it is opened: what is shown and opened depends on it.
export function upToDate(notebook: Notebook): Notebook {
  const chosen = (one: Chosen): Chosen => ({ ...settingsOf(one), isSetUp: one.isSetUp }),
    now = chosen(readConfig(notebook.home));
  return isDeepStrictEqual(now, chosen(notebook)) ? notebook : { ...notebook, ...now };
}
export function saveSettings({ home }: Notebook, changes: Partial<Settings>): void {
  readConfig(home); // one that can't be read is for the person to mend, not to write over
  mkdirSync(home, { recursive: true });
  replaceFile(home, CONFIG, withSettings(configText(home), changes));
}

// Where the default notebook is.
export const usualHome = ({ XDG_CONFIG_HOME }: NodeJS.ProcessEnv = process.env): AbsolutePath =>
  inside(expand(XDG_CONFIG_HOME || "~/.config", process.cwd()), "loose-threads");
// Where the notebook is that a folder belongs to.
export function homeOf(path: AbsolutePath, env = process.env): AbsolutePath {
  const root = ownerOf(path);
  return root ? inside(root, MARKER) : usualHome(env);
}

export function openNotebook(
  cwd: AbsolutePath = expand(process.cwd()),
  env: NodeJS.ProcessEnv = process.env,
): Notebook {
  const { CLAUDE_CONFIG_DIR } = env,
    root = ownerOf(cwd),
    home = homeOf(cwd, env);
  const { claudeConfigDir, ...settings } = readConfig(home);
  const owns = (path: AbsolutePath): boolean => ownerOf(path) === root;
  // CLAUDE_CONFIG_DIR may be left over from the other side of the fence: it counts only if it's ours.
  const usual = expand("~/.claude"),
    inherited = CLAUDE_CONFIG_DIR ? expand(CLAUDE_CONFIG_DIR) : null;
  const claudeDir = claudeConfigDir
    ? expand(claudeConfigDir, root ?? expand("~"))
    : inherited && owns(inherited)
      ? inherited
      : usual;
  // A session whose transcript is kept elsewhere can't be resumed from this notebook: it isn't one of its own.
  const keeps = (transcript: AbsolutePath): boolean =>
    real(transcript).startsWith(real(projectsOf(claudeDir)) + sep);
  return {
    root,
    home,
    dir: inside(home, "threads"),
    projectsDir: inside(home, "projects"),
    proposalsDir: inside(home, "proposals"),
    claimsDir: inside(home, "claims"),
    sketchesDir: inside(home, "sketches"),
    cwd: real(cwd),
    claudeDir,
    claudeIsUsual: claudeDir === usual,
    owns,
    keeps,
    ...settings,
  };
}
