// Folders: whether one is there, and those of Markdown files, each known by its name without .md, such as the
// cards.
import {
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import type { AbsolutePath } from "./card.ts";
import { codeOf, isMissing, isOutOfReach } from "./errors.ts";
import { inside } from "./paths.ts";
import { plain } from "./plain.ts";

// One we can't look into is none: it holds nothing that we could open.
export function isFolder(path: AbsolutePath): boolean {
  try {
    return statSync(path).isDirectory();
  } catch (error) {
    if (isOutOfReach(error)) return false;
    throw error;
  }
}

// In one step: a reader never sees half a file.
export function replaceFile(dir: AbsolutePath, name: string, text: string): void {
  const draft = inside(dir, `.${name}.${process.pid}.tmp`);
  writeFileSync(draft, text);
  renameSync(draft, inside(dir, name));
}

export function openFolder(dir: AbsolutePath) {
  const pathOf = (id: string): AbsolutePath => inside(dir, `${id}.md`);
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
      .filter((name) => name.endsWith(".md") && !name.startsWith("."))
      .flatMap((name) => {
        const id = name.slice(0, -3),
          text = read(id);
        return text === null ? [] : [{ id, text }];
      });
  function change(id: string, edit: (text: string) => string): void {
    const before = readFileSync(pathOf(id), "utf8"),
      after = edit(before);
    if (after !== before) replaceFile(dir, `${id}.md`, after);
  }
  // The file is named after its title, or `fallback` when nothing of it can go in a name.
  function create(title: string, fallback: string, text: string): string {
    const base =
      plain(title)
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 50)
        .replace(/-$/, "") || fallback;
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
