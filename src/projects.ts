// The projects: one Markdown file each, in the folder beside the cards'. The text under the front matter
// describes the project. Their order is in a file of its own, as a project can do without one.
import { readFileSync } from "node:fs";
import type { Project, WrittenPath } from "./card.ts";
import { isWritten } from "./card.ts";
import { isMissing } from "./errors.ts";
import { openFolder, replaceFile } from "./files.ts";
import { listed, readFront, setFront, valuesIn } from "./front.ts";
import type { Notebook } from "./notebook.ts";
import { expand, inside } from "./paths.ts";

export const ORDER = "order"; // the file, in the folder of the notebook

type Where = Pick<Notebook, "home" | "projectsDir" | "owns">;
export function openProjects({ home, projectsDir, owns }: Where) {
  const { readAll, create } = openFolder(projectsDir);
  // A folder that belongs to another notebook is left out, as it is for a card.
  const parse = (text: string, id: string): Project => {
    const { fields, body } = readFront(text);
    return {
      id,
      title: fields["title"] || id,
      dirs: valuesIn(fields["dirs"])
        .filter(isWritten)
        .filter((dir) => owns(expand(dir))),
      description: body.trim(),
    };
  };
  function load(): Project[] {
    try {
      return readAll().map(({ id, text }) => parse(text, id));
    } catch (error) {
      if (isMissing(error)) return [];
      throw error;
    } // no project has a file yet
  }
  function add({ title, dirs = [], description = "" }: NewProject): string {
    const text = `---\ntitle: ${JSON.stringify(title)}\n---\n${description ? `\n${description}\n` : ""}`;
    return create(title, "project", dirs.length ? setFront(text, "dirs", listed(dirs)) : text);
  }
  // One id on each line, the first project first. Those that are gone stay there: they may come back.
  function loadOrder(): string[] {
    try {
      const lines = readFileSync(inside(home, ORDER), "utf8").split("\n");
      return lines.map((line) => line.trim()).filter(Boolean);
    } catch (error) {
      if (isMissing(error)) return [];
      throw error;
    } // none was put in place yet
  }
  const saveOrder = (order: string[]): void =>
    replaceFile(home, ORDER, order.map((id) => `${id}\n`).join(""));
  return { load, add, loadOrder, saveOrder };
}
type NewProject = { title: string; dirs?: WrittenPath[]; description?: string };
