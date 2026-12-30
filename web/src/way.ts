// What the page shows of the way of a thread.
import type { Stage, Way } from "../../src/steps.ts";
import { spansOf } from "./blocks.ts";
import { briefOf } from "./start.ts";
import { useWords } from "./words.ts";

const SOME = 4;
// The last step that is done, the one that the thread is at, those that come next, and those that are never left out.
// `later` counts the others that are to come.
export function nearby(
  { steps, at }: Way,
  isKept: (step: Stage) => boolean = () => false,
): { shown: Stage[]; later: number } {
  const from = Math.max(0, at - 1),
    next = briefOf(steps.slice(from), SOME, isKept);
  return {
    shown: [...steps.slice(0, from).filter(isKept), ...next],
    later: steps.length - from - next.length,
  };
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
