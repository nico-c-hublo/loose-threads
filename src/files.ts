// A folder of Markdown files, each known by its name without .md: the cards, for one.
import { mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import type { AbsolutePath } from "./card.ts";
import { codeOf, isMissing } from "./errors.ts";
import { inside } from "./paths.ts";
import { plain } from "./plain.ts";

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
    const path = pathOf(id),
      draft = inside(dir, `.${id}.${process.pid}.tmp`),
      before = readFileSync(path, "utf8"),
      after = edit(before);
    if (after === before) return;
    writeFileSync(draft, after);
    renameSync(draft, path); // in one step: a reader never sees half a file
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
  return { pathOf, readAll, change, create };
}
