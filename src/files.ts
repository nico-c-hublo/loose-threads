// Folders: whether one is there, and those of files that are each known by its name without .md, such as the cards, or
// without another ending.
import {
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import type { Stats } from "node:fs";
import type { AbsolutePath } from "./card.ts";
import { codeOf, isMissing, isOutOfReach } from "./errors.ts";
import { inside } from "./paths.ts";
import { slugOf } from "./plain.ts";

// One we can't look into is none: it holds nothing that we could open.
function statOf(path: AbsolutePath): Stats | null {
  try {
    return statSync(path);
  } catch (error) {
    if (isOutOfReach(error)) return null;
    throw error;
  }
}
export const isFolder = (path: AbsolutePath): boolean => statOf(path)?.isDirectory() ?? false;
export const isFile = (path: AbsolutePath): boolean => statOf(path)?.isFile() ?? false;
// A list that the person put in order, in a file of the folder `home`: one id on each line, the first one first. Those that are
// gone stay there: they may come back. No file is an empty list.
export function openList(home: AbsolutePath, name: string) {
  const load = (): string[] => {
    try {
      const lines = readFileSync(inside(home, name), "utf8").split("\n");
      return lines.map((line) => line.trim()).filter(Boolean);
    } catch (error) {
      if (isMissing(error)) return [];
      throw error;
    } // nothing was put in place yet
  };
  const save = (ids: string[]): void =>
    replaceFile(home, name, ids.map((id) => `${id}\n`).join(""));
  return { load, save };
}
// When a file last changed, in ms. null when there is none.
export function changedAt(path: AbsolutePath): number | null {
  const found = statOf(path);
  return found?.isFile() ? Math.round(found.mtimeMs) : null;
}

const draftOf = (dir: AbsolutePath, name: string): AbsolutePath =>
  inside(dir, `.${name}.${process.pid}.tmp`);
// In one step: a reader never sees half a file. `mode` says who can read it, when not everyone here may.
export function replaceFile(
  dir: AbsolutePath,
  name: string,
  text: string,
  mode: number | null = null,
): void {
  const draft = draftOf(dir, name);
  rmSync(draft, { force: true }); // one that was left there would keep its own mode
  writeFileSync(draft, text, mode === null ? {} : { mode });
  renameSync(draft, inside(dir, name));
}
function readIfThere(file: AbsolutePath): string | null {
  try {
    return readFileSync(file, "utf8");
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }
}
// What `edit` makes of a file, null when there is none. The page, a session and an editor can all write the same one: if it
// changed meanwhile, `edit` starts again from what it says now, or that would be lost.
export function rewrite(
  dir: AbsolutePath,
  name: string,
  edit: (now: string | null) => string | null,
): void {
  const file = inside(dir, name),
    draft = draftOf(dir, name);
  for (;;) {
    const before = readIfThere(file),
      after = edit(before);
    if (after === before) return;
    if (after !== null) {
      mkdirSync(dir, { recursive: true });
      writeFileSync(draft, after);
    }
    if (readIfThere(file) === before)
      return after === null ? rmSync(file, { force: true }) : renameSync(draft, file);
    rmSync(draft, { force: true });
  }
}

export function openFolder(dir: AbsolutePath, ending = ".md") {
  const pathOf = (id: string): AbsolutePath => inside(dir, `${id}${ending}`);
  const read = (id: string): string | null => readIfThere(pathOf(id));
  const readAll = (): { id: string; text: string }[] =>
    readdirSync(dir)
      .filter((name) => name.endsWith(ending) && !name.startsWith("."))
      .flatMap((name) => {
        const id = name.slice(0, -ending.length),
          text = read(id);
        return text === null ? [] : [{ id, text }]; // it went away since the folder was listed
      });
  // One that is gone is an error, which reading it gives.
  const change = (id: string, edit: (text: string) => string): void =>
    rewrite(dir, `${id}${ending}`, (now) => edit(now ?? readFileSync(pathOf(id), "utf8")));
  // The file is named after its title, or `fallback` when nothing of it can go in a name.
  function create(title: string, fallback: string, text: string): string {
    const base = slugOf(title).slice(0, 50).replace(/-$/, "") || fallback;
    mkdirSync(dir, { recursive: true });
    for (let n = 1; ; n++) {
      const id = n === 1 ? base : `${base}-${n}`;
      try {
        writeFileSync(pathOf(id), text, { flag: "wx" });
        return id;
      } catch (error) {
        if (codeOf(error) !== "EEXIST") throw error;
      } // taken: try the next
    }
  }
  const remove = (id: string): void => unlinkSync(pathOf(id));
  // Puts back one that was removed. An error when there is another by then.
  const restore = (id: string, text: string): void =>
    writeFileSync(pathOf(id), text, { flag: "wx" });
  return { pathOf, read, readAll, change, create, remove, restore };
}
