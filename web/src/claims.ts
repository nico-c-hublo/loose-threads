// What a model says of the steps and of the tasks of a card, as the page shows it: under each, for the person to say.
import { isSame, keyOf } from "../../src/card.ts";
import type { KeptClaim, Tickable } from "../../src/card.ts";
import type { Stage } from "../../src/steps.ts";

export type Claims = {
  all: KeptClaim[];
  accept: (claim: KeptClaim) => void;
  refuse: (claim: KeptClaim) => void;
};

// A task that was ticked without the person has one once it is done. The others are about what is to do.
export const isAlone = ({ ruling }: KeptClaim): boolean => ruling !== null;
// Something looks done, and it is for the person to say. That a task may no longer matter can wait until they come to it.
export const isToConfirm = ({ is, ruling }: KeptClaim): boolean => is === "done" && ruling === null;
export function countClaims(claims: KeptClaim[]): [steps: number, tasks: number] {
  const steps = claims.filter(({ what }) => "step" in what).length;
  return [steps, claims.length - steps];
}
export const claimOf = ({ all }: Claims, what: Tickable, isDone = false): KeptClaim | null =>
  all.findLast((one) => isAlone(one) === isDone && isSame(one.what, what)) ?? null;
// The tasks of a step that is done can be folded, for the one that the thread is at to come sooner. Not when the person has
// something to see there: what is left to do, or what was ticked without them.
export const canFold = (step: Stage, claims: Claims): boolean =>
  step.done &&
  step.tasks.todo.length === 0 &&
  step.tasks.done.length + step.tasks.aside.length > 0 &&
  !step.tasks.done.some((task) => claimOf(claims, { task, of: keyOf(step) }, true));
// Changes when one comes or goes, of the steps and what is in them, or of the tasks that are in none.
export const saidBy = ({ all }: Claims, isInStep: boolean): string =>
  all
    .filter(({ what }) => ("step" in what || what.of !== null) === isInStep)
    .map(({ is, quote, missing }) => [is, quote, missing].join(" "))
    .join("\n");
