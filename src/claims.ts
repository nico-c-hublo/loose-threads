// What a model says of the steps and of the tasks that are to do, and what the person said of it: one file for each card,
// in the folder beside the cards'. What is settled stays: it tells how far the model can be trusted.
import { mkdirSync } from "node:fs";
import { isSame, keyOf, tickableIn } from "./card.ts";
import type { AbsolutePath, Card, KeptClaim, Ruling, Tickable } from "./card.ts";
import { isMissing, messageOf } from "./errors.ts";
import { openFolder, replaceFile } from "./files.ts";
import { fieldsOf, isText, listOf } from "./json.ts";
import type { Tally } from "./snapshot.ts";

const RULINGS = ["right", "wrong", "alone"] as const;
function rulingIn(json: unknown): Ruling | null {
  const { is: said, at } = fieldsOf(json),
    is = RULINGS.find((one) => one === said);
  return is && isText(at) ? { is, at } : null;
}
function claimsIn(text: string): KeptClaim[] {
  return listOf(JSON.parse(text)).flatMap((json) => {
    const { what: named, is, quote, isSure, missing, date, session, ruling } = fieldsOf(json),
      what = tickableIn(named);
    if (!what) return [];
    return [
      {
        what,
        is: is === "aside" ? is : "done",
        quote: isText(quote) ? quote : "",
        isSure: isSure === true,
        missing: isText(missing) ? missing : "",
        date: isText(date) ? date : "",
        session: isText(session) ? session : "",
        ruling: rulingIn(ruling),
      },
    ];
  });
}

export function openClaims(dir: AbsolutePath) {
  const { readAll, read } = openFolder(dir, ".json");
  function parse(card: string, text: string): KeptClaim[] {
    try {
      return claimsIn(text);
    } catch (error) {
      throw new Error(`claims/${card}.json: ${messageOf(error)}`, { cause: error });
    } // the parser doesn't say in which file
  }
  // By the id of the card.
  function load(): Map<string, KeptClaim[]> {
    try {
      return new Map(readAll().map(({ id, text }) => [id, parse(id, text)]));
    } catch (error) {
      if (isMissing(error)) return new Map();
      throw error;
    } // nothing was ever said
  }
  function change(card: string, edit: (kept: KeptClaim[]) => KeptClaim[]): void {
    const before = read(card),
      after = `${JSON.stringify(edit(before === null ? [] : parse(card, before)), null, 2)}\n`;
    if (after === (before ?? "[]\n")) return;
    mkdirSync(dir, { recursive: true });
    replaceFile(dir, `${card}.json`, after);
  }
  return { load, change };
}

// Whether a step or a task is to do on the card, or done. null when it is set aside or gone, and for a step that became a
// thread, which says it.
export function stateOf({ steps, ...own }: Card, what: Tickable): "to do" | "done" | null {
  if ("step" in what) {
    const named = steps.filter(({ name, thread }) => name === what.step && thread === null);
    return named.some(({ done }) => !done) ? "to do" : named.length ? "done" : null;
  }
  const tasks = what.of === null ? own : steps.find((step) => keyOf(step) === what.of)?.tasks;
  if (tasks?.todo.includes(what.task)) return "to do";
  return tasks?.done.includes(what.task) ? "done" : null;
}
// Those that still say something: of what is to do, until the person has ruled, and of a task ticked without them.
export const standing = (card: Card, kept: KeptClaim[]): KeptClaim[] =>
  kept.filter(({ what, ruling }) =>
    ruling === null
      ? stateOf(card, what) === "to do"
      : ruling.is === "alone" && stateOf(card, what) === "done",
  );

// Changes the ruling of the last claim about a step or a task.
export function withRuling(
  kept: KeptClaim[],
  what: Tickable,
  rule: (ruling: Ruling | null) => Ruling | null,
): KeptClaim[] {
  const last = kept.findLast((one) => one.is === "done" && isSame(one.what, what));
  return kept.map((one) => (one === last ? { ...one, ruling: rule(one.ruling) } : one));
}

// How often a model that was sure of a task was right, by what the person said. What it says of a step isn't counted: none
// is ever ticked without them.
export function tallyOf(kept: KeptClaim[]): Tally {
  const ruled = kept
      .filter(({ what, is, isSure }) => "task" in what && is === "done" && isSure)
      .flatMap(({ ruling }) => (ruling && ruling.is !== "alone" ? [ruling] : []))
      .toSorted((a, b) => a.at.localeCompare(b.at)),
    isWrong = ({ is }: Ruling): boolean => is === "wrong",
    wrong = ruled.filter(isWrong).length;
  return {
    right: ruled.length - wrong,
    wrong,
    inARow: ruled.length - 1 - ruled.findLastIndex(isWrong),
  };
}
