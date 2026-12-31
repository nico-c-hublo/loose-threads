// What the page shows of the way of a thread.
import type { Way } from "../../src/steps.ts";
import { unmarked } from "./blocks.ts";
import { useWords } from "./words.ts";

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
    return here ? unmarked(here.name) : web.allDone;
  };
}
