// Which notebooks the server of the web interface has: a folder of each, one on each line, in a file beside the settings
// of the default notebook. `loose-threads web` adds the one that it is asked for, and the person can take one away.
import { mkdirSync, readFileSync } from "node:fs";
import { basename } from "node:path";
import type { AbsolutePath } from "./card.ts";
import { isMissing, messageOf } from "./errors.ts";
import { isFolder, replaceFile } from "./files.ts";
import { homeOf, openNotebook, ownerOf, usualHome } from "./notebook.ts";
import type { Notebook } from "./notebook.ts";
import { expand, inside, shorten } from "./paths.ts";
import { slugOf } from "./settings.ts";

export const SERVED = "notebooks";
export type Served = { home: AbsolutePath } & (
  | { ok: true; notebook: Notebook }
  | { ok: false; why: string } // its settings can't be read
);

// What its address starts with: its name or, without one, that of its folder. Browsers take any name that ends in
// .localhost to this computer.
export const hostOf = ({ name, root }: Pick<Notebook, "name" | "root">): string =>
  `${slugOf(name ?? (root ? basename(root) : "")) || "loose-threads"}.localhost`;

// As the server opens it. Several share one environment there: the configuration of Claude Code that this one names can
// be that of one of them at most, and it is for the settings of each to say.
export function openServed(folder: AbsolutePath, env = process.env): Notebook {
  const { CLAUDE_CONFIG_DIR: _, ...others } = env;
  return openNotebook(folder, others);
}

function foldersIn(env: NodeJS.ProcessEnv): string[] {
  try {
    return readFileSync(inside(usualHome(env), SERVED), "utf8")
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
  } catch (error) {
    if (isMissing(error)) return []; // none was ever asked for
    throw error;
  }
}
// Each once, in the order of the file. A folder that is gone has no notebook any more: the path would lead to another.
export function loadServed(env = process.env): Served[] {
  const all = new Map<AbsolutePath, Served>();
  for (const folder of foldersIn(env).map((line) => expand(line))) {
    if (!isFolder(folder)) continue;
    const home = homeOf(folder, env);
    if (all.has(home)) continue;
    try {
      all.set(home, { home, ok: true, notebook: openServed(folder, env) });
    } catch (error) {
      all.set(home, { home, ok: false, why: messageOf(error) });
    }
  }
  return [...all.values()];
}

// Another notebook that has the same address, null when there is none.
export function sameAddress(
  notebook: Pick<Notebook, "name" | "root" | "home">,
  all: Served[],
): Notebook | null {
  const host = hostOf(notebook),
    found = all.find(
      (one) => one.ok && one.home !== notebook.home && hostOf(one.notebook) === host,
    );
  return found?.ok ? found.notebook : null;
}

// The folder that stands for a notebook. The default one has none of its own: that of the terminal may be gone one day, as
// a worktree, and the home folder won't.
function folderOf({ root, cwd }: Notebook): AbsolutePath {
  const usual = expand("~");
  return root ?? (ownerOf(usual) === null ? usual : cwd);
}
// Has the server show a notebook too. What the person wrote in the file stays.
export function addServed(notebook: Notebook, env = process.env): void {
  if (loadServed(env).some(({ home }) => home === notebook.home)) return;
  const dir = usualHome(env);
  mkdirSync(dir, { recursive: true });
  replaceFile(dir, SERVED, `${[...foldersIn(env), shorten(folderOf(notebook))].join("\n")}\n`);
}
