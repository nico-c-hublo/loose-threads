// The projects: one Markdown file each, in the folder beside the cards'. The text under the front matter
// describes the project. Their order is in a file of its own, as a project can do without one.
import type { Project, WrittenPath } from "./card.ts";
import { isWritten } from "./card.ts";
import { isMissing } from "./errors.ts";
import { openFolder, openList } from "./files.ts";
import { listed, readFront, setFront, valuesIn } from "./front.ts";
import type { Notebook } from "./notebook.ts";
import { expand } from "./paths.ts";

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
  const order = openList(home, ORDER);
  return { load, add, loadOrder: order.load, saveOrder: order.save };
}
type NewProject = { title: string; dirs?: WrittenPath[]; description?: string };
