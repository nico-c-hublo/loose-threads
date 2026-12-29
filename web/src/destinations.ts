// Where a thread can be put, from what is typed. This module draws nothing.
import { isClosed, latestFirst } from "../../src/card.ts";
import type { Card, Project } from "../../src/card.ts";
import { holds, wordsIn } from "../../src/search.ts";
import { allUnder, spotOf } from "../../src/tree.ts";
import type { Tree } from "../../src/tree.ts";
import { cardsIn } from "./rows.ts";

// Whether one can go under each of the others: not under itself, nor under those that are under it, nor where it is
// already, nor under one that is closed.
export function takes(cards: Card[], id: string): (card: Card) => boolean {
  const parent = cards.find((card) => card.id === id)?.parent,
    barred = new Set([id, parent, ...allUnder(cards, id).map((card) => card.id)]);
  return (card) => !isClosed(card) && !barred.has(card.id);
}

type Offered = { card: Card; project: Project | null };
export type Destinations = {
  words: string[]; // what was typed, to highlight
  threads: Offered[]; // to go under
  projects: (Project | null)[]; // to go at the root of; null for what is in none
};
// The project that the thread is in comes first. Threads are only offered once something is typed: there are too
// many.
export function destinationsFor(
  trees: Tree[],
  id: string,
  query: string,
  noProject: string, // how the page calls what is in none
): Destinations {
  const words = wordsIn(query),
    spot = spotOf(trees, id),
    here = spot?.project?.id ?? null,
    isAtRoot = !spot?.above.length;
  const threads = trees.flatMap(({ project, roots }) =>
      cardsIn(roots).map((card): Offered => ({ card, project })),
    ),
    canTake = takes(
      threads.map(({ card }) => card),
      id,
    );
  const projects = trees.map(({ project }) => project),
    isHere = (project: Project | null): boolean => (project?.id ?? null) === here,
    hereFirst = (a: Project | null, b: Project | null): number =>
      Number(isHere(b)) - Number(isHere(a));
  return {
    words,
    threads: threads
      .filter(({ card }) => words.length && canTake(card))
      .filter(({ card }) => holds(card.title, words))
      .toSorted((a, b) => hereFirst(a.project, b.project) || latestFirst(a.card, b.card)),
    projects: (projects.includes(null) ? projects : [...projects, null])
      .filter((project) => !isAtRoot || !isHere(project))
      .filter((project) => holds(project?.title ?? noProject, words))
      .toSorted(hereFirst),
  };
}
