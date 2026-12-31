// Folders: whether one is there, and those of files that are each known by its name without .md, such as the cards, or
// without another ending.
import {
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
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
// When a file last changed, in ms. null when there is none.
export function changedAt(path: AbsolutePath): number | null {
  const found = statOf(path);
  return found?.isFile() ? Math.round(found.mtimeMs) : null;
}

// In one step: a reader never sees half a file.
export function replaceFile(dir: AbsolutePath, name: string, text: string): void {
  const draft = inside(dir, `.${name}.${process.pid}.tmp`);
  writeFileSync(draft, text);
  renameSync(draft, inside(dir, name));
}

export function openFolder(dir: AbsolutePath, ending = ".md") {
  const pathOf = (id: string): AbsolutePath => inside(dir, `${id}${ending}`);
  function read(id: string): string | null {
    try {
      return readFileSync(pathOf(id), "utf8");
    } catch (error) {
      if (isMissing(error)) return null;
      throw error;
    } // went away since the folder was listed
  }
  const readAll = (): { id: string; text: string }[] =>
    readdirSync(dir)
      .filter((name) => name.endsWith(ending) && !name.startsWith("."))
      .flatMap((name) => {
        const id = name.slice(0, -ending.length),
          text = read(id);
        return text === null ? [] : [{ id, text }];
      });
  function change(id: string, edit: (text: string) => string): void {
    const before = readFileSync(pathOf(id), "utf8"),
      after = edit(before);
    if (after !== before) replaceFile(dir, `${id}${ending}`, after);
  }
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
  return { pathOf, read, readAll, change, create, remove };
}
