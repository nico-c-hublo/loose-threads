// What the page shows of the way of a thread.
import type { Stage, Way } from "../../src/steps.ts";
import { spansOf } from "./blocks.ts";
import { startOf } from "./start.ts";
import { useWords } from "./words.ts";

const SOME = 4;
// The last step that is done, the one that the thread is at, and those that come next. `later` counts the others.
export function nearby({ steps, at }: Way): { shown: Stage[]; later: number } {
  const from = steps.slice(Math.max(0, at - 1)),
    shown = startOf(from, SOME);
  return { shown, later: from.length - shown.length };
}
// Changes when a step does, or a task in one.
export const saidOf = (way: Way | null): string =>
  way?.steps
    .flatMap(({ name, done, tasks }) => [
      `${done ? "x" : " "} ${name}`,
      ...[...tasks.todo, "", ...tasks.done, "", ...tasks.aside],
    ])
    .join("\n") ?? "";

// The step that a thread is at, or that they are all done, in one line of plain text.
export function useWayName(): (way: Way) => string {
  const { web } = useWords();
  return ({ steps, at }) => {
    const here = steps[at];
    return here
      ? spansOf(here.name)
          .map(({ text }) => text)
          .join("")
      : web.allDone;
  };
}
