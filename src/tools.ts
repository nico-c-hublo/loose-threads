// What Claude does on a card with the tools of the mod: read it, add to it, correct it, and close what the person agrees
// to close. It goes through here, and never writes in the file itself: what makes no sense is refused.
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { isClosed, keyOf } from "./card.ts";
import type { Card, Closing, Step, Tickable } from "./card.ts";
import { namedIn } from "./named.ts";
import { shorten } from "./paths.ts";
import { plain } from "./plain.ts";
import type { Naming, ToolAnswer, ToolRequest } from "./protocol.ts";
import { countLeft, leftIn, wayOf } from "./steps.ts";
import type { Store } from "./store.ts";

// The one that a name stands for. `what` says what was looked for, when there is none or more than one.
function only<One>(all: One[], name: string, textsOf: (one: One) => string[], what: string): One {
  const [found, ...others] = namedIn(all, name, textsOf);
  if (!found) throw new Error(`no ${what} is called "${name}"`);
  if (others.length) {
    const names = [found, ...others].slice(0, 8).map((one) => `"${textsOf(one)[0]}"`);
    throw new Error(`"${name}" could be any of these: ${names.join(", ")}`);
  }
  return found;
}

const stepNamed = (card: Card, name: string): Step => {
  const step = only(card.steps, name, (one) => [one.name || keyOf(one)], "step of this card");
  if (step.thread !== null)
    throw new Error(`the step "${step.name}" is a thread of its own, on the card "${step.thread}"`);
  return step;
};
// What is to do on the card, by the names that Claude gives. A task is also found with its step before it, for one whose
// name another has too.
function openOf(card: Card, { tasks, steps }: Pick<Naming, "tasks" | "steps">): Tickable[] {
  const open = [
    ...card.steps.flatMap((step) =>
      step.tasks.todo.map((task) => ({ task, of: keyOf(step), full: `${step.name} › ${task}` })),
    ),
    ...card.todo.map((task) => ({ task, of: null, full: task })),
  ];
  return [
    ...tasks.map((name): Tickable => {
      const { task, of } = only(open, name, (one) => [one.full, one.task], "task to do");
      return { task, of };
    }),
    ...steps.map((name): Tickable => {
      const step = stepNamed(card, name);
      if (step.done) throw new Error(`the step "${step.name}" is done already`);
      return { step: step.name };
    }),
  ];
}

export function useTool(
  store: Store,
  cards: Card[],
  { current, request }: { current: Card | undefined; request: ToolRequest },
): ToolAnswer {
  function cardFor(name: string | null): Card {
    if (name !== null)
      return only(cards, basename(name, ".md"), ({ id, title }) => [id, title], "card");
    if (!current)
      throw new Error("this session is on no card: name one, or ask the person to type /thread");
    return current;
  }
  const card = cardFor(request.card),
    { id, title } = card,
    path = store.pathOf(id),
    on = { id, title, path: shorten(path) };

  // What would be closed, and what goes with it unsaid: the person has to know before they agree.
  function prepared({ as, tasks, steps, thread }: Naming): { closing: Closing; left: number[] } {
    const closing = { as, thread, what: openOf(card, { tasks, steps }) };
    if (!closing.what.length && !thread) throw new Error("no task, step or thread to close");
    if (thread && card.status === as) throw new Error(`"${title}" is ${as} already`);
    const after = store.closed(id, closing),
      others = cards.map((one) => (one.id === id ? after : one));
    if (as === "done") return { closing, left: [0, 0] };
    if (thread) return { closing, left: countLeft(leftIn(after, wayOf(after, others))) };
    const inSteps = card.steps
      .filter(({ name }) => closing.what.some((one) => "step" in one && one.step === name))
      .flatMap((step) => step.tasks.todo.map((task) => ({ task, of: step.name })))
      .filter(
        ({ task, of }) =>
          !closing.what.some((one) => "task" in one && one.task === task && one.of === of),
      );
    return { closing, left: [0, inSteps.length] };
  }

  switch (request.do) {
    case "look":
      return { on, text: readFileSync(path, "utf8") };
    case "add": {
      const { tasks, facts, step } = request;
      if (!tasks.length && !facts.length) throw new Error("no task and no fact to add");
      // It would be left over where nobody looks for it.
      if (tasks.length && isClosed(card)) throw new Error(`"${title}" is done or set aside`);
      const written = [
          ...[card, ...card.steps.map((one) => one.tasks)].flatMap((one) => [
            ...one.todo,
            ...one.done,
            ...one.aside,
          ]),
          ...card.known,
        ].map(plain),
        of = step === null ? null : keyOf(stepNamed(card, step));
      store.add(id, { tasks, of, facts });
      return { on, already: [...tasks, ...facts].filter((one) => written.includes(plain(one))) };
    }
    case "correct":
      store.correct(id, request.from, request.to);
      return { on };
    case "prepare": {
      const { closing, left } = prepared(request.closing),
        [steps = 0, tasks = 0] = left;
      return { on, closing, left: { steps, tasks } };
    }
    case "close":
      store.close(id, request.closing);
      return { on };
  }
}
