// What the person can say of two threads, once one was dropped on the other: that it is a part of it, that one waits for the
// other, or that it is the same work. This module draws nothing.
import { isClosed } from "../../src/card.ts";
import type { Card } from "../../src/card.ts";
import { isJustNoted } from "../../src/noted.ts";
import { spotOf, treeOf, wouldLoop } from "../../src/tree.ts";
import { takes } from "./destinations.ts";

export type Link = "part" | "after" | "before" | "same" | "note";

// Those that make sense, for the thread `id` dropped on `other`. None when it can't be dropped there.
export function linksFor(cards: Card[], id: string, other: string): Link[] {
  const moved = cards.find((card) => card.id === id),
    there = cards.find((card) => card.id === other);
  if (!moved || !there || id === other || isClosed(there)) return [];
  const beside = spotOf(treeOf(cards, []), other)?.above.at(-1)?.id ?? null, // where it goes to be next to it
    canBeBeside = beside === null || !wouldLoop(cards, "parent", id, beside),
    canWait = (later: Card, first: Card): boolean =>
      canBeBeside &&
      !later.needs.includes(first.id) &&
      !wouldLoop(cards, "needs", later.id, first.id);
  const can: Record<Link, boolean> = {
    part: takes(cards, id)(there),
    after: canWait(moved, there),
    before: canWait(there, moved),
    same: !isClosed(moved) && !isJustNoted(moved) && !wouldLoop(cards, "doneIn", id, other),
    note: isJustNoted(moved),
  };
  return (["part", "after", "before", "same", "note"] as const).filter((link) => can[link]);
}

// The threads that must be done first, and aren't.
export const waitedBy = (cards: Card[], { needs }: Card): Card[] =>
  cards.filter((card) => needs.includes(card.id) && !isClosed(card));
