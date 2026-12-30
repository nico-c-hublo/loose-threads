// Which notebook this is. A folder holding a .loose-threads directory has its own: launched in it,
// you see its projects and nothing else; launched anywhere else, you see everything but them.
//
// One rule decides both: a path belongs to the nearest folder above it that holds .loose-threads,
// or to the default notebook (~/.config/loose-threads) when there is none.
import { readFileSync, realpathSync } from "node:fs";
import { hostname } from "node:os";
import { basename, sep } from "node:path";
import type { AbsolutePath } from "./card.ts";
import { projectsOf } from "./claude-files.ts";
import { isMissing, isOutOfReach, messageOf } from "./errors.ts";
import { isFolder } from "./files.ts";
import { fieldsOf, isText } from "./json.ts";
import { expand, inside } from "./paths.ts";
import { langOf } from "./strings/index.ts";
import type { Lang } from "./strings/index.ts";

const MARKER = ".loose-threads";

// Who puts a new session on a card: a model by itself, the person from what a model proposes, or the person alone.
const WHO_FILES = ["auto", "ask", "off"] as const;
export type WhoFiles = (typeof WHO_FILES)[number];

export type Notebook = {
  root: AbsolutePath | null; // the folder that has it, null for the default notebook
  home: AbsolutePath; // where its settings are
  dir: AbsolutePath; // where its cards are
  projectsDir: AbsolutePath;
  proposalsDir: AbsolutePath;
  cwd: AbsolutePath;
  claudeDir: AbsolutePath;
  claudeIsUsual: boolean;
  owns: (path: AbsolutePath) => boolean;
  keeps: (transcript: AbsolutePath) => boolean;
  lang: Lang;
  machine: string;
  filing: WhoFiles;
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

// A setting that is left out or empty has its default. One that isn't text is a mistake to report: with the
// wrong `claudeConfigDir`, the notebook would show another's sessions.
type Config = {
  claudeConfigDir: string | null;
  lang: Lang;
  machine: string | null;
  filing: WhoFiles;
};
function configIn(json: unknown): Config {
  const fields = fieldsOf(json);
  const text = (name: string): string | null => {
    const value = fields[name] || null;
    if (value !== null && !isText(value)) throw new Error(`"${name}" must be a text`);
    return value;
  };
  const said = text("filing") ?? "off",
    filing = WHO_FILES.find((one) => one === said);
  if (!filing) throw new Error('"filing" must be "auto", "ask" or "off"');
  return {
    filing,
    claudeConfigDir: text("claudeConfigDir"),
    lang: langOf(fields["lang"]),
    machine: text("machine"),
  };
}
function readConfig(file: AbsolutePath): Config {
  try {
    return configIn(JSON.parse(readFileSync(file, "utf8")));
  } catch (error) {
    if (isMissing(error)) return configIn(null);
    throw new Error(`${file}: ${messageOf(error)}`, { cause: error });
  }
}

export function openNotebook(
  cwd: AbsolutePath = expand(process.cwd()),
  env: NodeJS.ProcessEnv = process.env,
): Notebook {
  const { XDG_CONFIG_HOME, CLAUDE_CONFIG_DIR } = env,
    root = ownerOf(cwd);
  const home = root
    ? inside(root, MARKER)
    : inside(expand(XDG_CONFIG_HOME || "~/.config", process.cwd()), "loose-threads");
  const { claudeConfigDir, lang, machine, filing } = readConfig(inside(home, "config.json"));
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
    cwd: real(cwd),
    claudeDir,
    claudeIsUsual: claudeDir === usual,
    owns,
    keeps,
    lang,
    machine: machine ?? hostname().replace(/\..*$/, ""),
    filing,
  };
}
