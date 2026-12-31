// What a model says of the steps and of the tasks of a card, as the page shows it: under each, for the person to say.
import { isSame } from "../../src/card.ts";
import type { KeptClaim, Tickable } from "../../src/card.ts";

export type Claims = {
  all: KeptClaim[];
  accept: (claim: KeptClaim) => void;
  refuse: (claim: KeptClaim) => void;
};

// A task that was ticked without the person has one once it is done. The others are about what is to do.
export const isAlone = ({ ruling }: KeptClaim): boolean => ruling !== null;
export const claimOf = ({ all }: Claims, what: Tickable, isDone = false): KeptClaim | null =>
  all.findLast((one) => isAlone(one) === isDone && isSame(one.what, what)) ?? null;
// Changes when one comes or goes, of the steps and what is in them, or of the tasks that are in none.
export const saidBy = ({ all }: Claims, isInStep: boolean): string =>
  all
    .filter(({ what }) => ("step" in what || what.of !== null) === isInStep)
    .map(({ is, quote, missing }) => [is, quote, missing].join(" "))
    .join("\n");
