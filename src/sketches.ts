// What Claude would write on the card of a thread that was only noted, until the person says: one file for each card, in
// the folder beside the cards'. Nothing of it is on the card before that.
import { TYPES } from "./card.ts";
import type { AbsolutePath, Card, KeptSketch, Sketch, SketchedStep } from "./card.ts";
import { isMissing, messageOf } from "./errors.ts";
import { openFolder, rewrite } from "./files.ts";
import { fieldsOf, isText, listOf } from "./json.ts";
import { plain } from "./plain.ts";
import { oneLine } from "./written.ts";

const LONGEST = { question: 400, name: 120, detail: 300, task: 200, title: 80 }, // letters
  MOST = { steps: 10, tasks: 12, threads: 10 };

// On one line, and without what would make it name another card.
const textIn = (json: unknown, longest: number): string =>
  isText(json) ? oneLine(json.replace(/\[\[|\]\]/g, ""), longest) : "";
// Two that say the same are one.
function eachOnce<Item>(items: Item[], nameOf: (item: Item) => string, most: number): Item[] {
  const known = new Set([""]);
  return items
    .filter((item) => !known.has(plain(nameOf(item))) && known.add(plain(nameOf(item))))
    .slice(0, most);
}
const tasksIn = (json: unknown): string[] =>
  eachOnce(
    listOf(json).map((task) => textIn(task, LONGEST.task)),
    (task) => task,
    MOST.tasks,
  );

// As Claude answers, or as it was kept. null when there is nothing in it: a question alone isn't a plan.
export function sketchIn(json: unknown): Sketch | null {
  const { question, type, steps, todo, threads } = fieldsOf(json);
  const sketch: Sketch = {
    question: textIn(question, LONGEST.question),
    type: TYPES.find((one) => one === type) ?? null,
    steps: eachOnce(
      listOf(steps).map((step): SketchedStep => {
        const { name, detail, tasks } = fieldsOf(step);
        return {
          name: textIn(name, LONGEST.name),
          detail: textIn(detail, LONGEST.detail),
          tasks: tasksIn(tasks),
        };
      }),
      ({ name }) => name,
      MOST.steps,
    ),
    todo: tasksIn(todo),
    threads: eachOnce(
      listOf(threads).map((thread) => {
        const { title, question: asked } = fieldsOf(thread);
        return { title: textIn(title, LONGEST.title), question: textIn(asked, LONGEST.question) };
      }),
      ({ title }) => title,
      MOST.threads,
    ),
  };
  return sketch.steps.length + sketch.todo.length + sketch.threads.length > 0 ? sketch : null;
}
// What the card has already stays as the person wrote it, and threads only go under an epic.
export const sketchFor = ({ question, type }: Card, isEpic: boolean, sketch: Sketch): Sketch => ({
  question: question ? "" : sketch.question,
  type: type || isEpic ? null : sketch.type,
  steps: isEpic ? [] : sketch.steps,
  todo: isEpic ? [] : sketch.todo,
  threads: isEpic ? sketch.threads : [],
});

function keptIn(text: string): KeptSketch | null {
  const { is, at, on, wish, why, last, sketch } = fieldsOf(JSON.parse(text));
  if (!isText(at) || !isText(on)) return null;
  const asked = { at, on, wish: isText(wish) ? wish : "" };
  if (is === "asked") return { is, ...asked, last: sketchIn(last) };
  if (is === "failed") return { is, ...asked, why: isText(why) ? why : "", last: sketchIn(last) };
  const found = sketchIn(sketch);
  return is === "ready" && found ? { is, ...asked, sketch: found } : null;
}

export function openSketches(dir: AbsolutePath) {
  const { readAll } = openFolder(dir, ".json");
  function parse(card: string, text: string): KeptSketch | null {
    try {
      return keptIn(text);
    } catch (error) {
      throw new Error(`sketches/${card}.json: ${messageOf(error)}`, { cause: error });
    } // the parser doesn't say in which file
  }
  // By the id of the card.
  function load(): Map<string, KeptSketch> {
    try {
      return new Map(
        readAll().flatMap(({ id, text }) => {
          const kept = parse(id, text);
          return kept ? [[id, kept] as const] : [];
        }),
      );
    } catch (error) {
      if (isMissing(error)) return new Map();
      throw error;
    } // nothing was ever asked
  }
  // null when there is none, and for none to be there.
  const change = (card: string, edit: (now: KeptSketch | null) => KeptSketch | null): void =>
    rewrite(dir, `${card}.json`, (text) => {
      const was = text === null ? null : parse(card, text),
        now = edit(was);
      if (now === was) return text;
      return now && `${JSON.stringify(now, null, 2)}\n`;
    });
  return { load, change };
}
