// Where a thread can be put, from what is typed. This module draws nothing.
import { latestFirst } from "../../src/card.ts";
import type { Card, Project } from "../../src/card.ts";
import { holds, wordsIn } from "../../src/search.ts";
import { allUnder, spotOf } from "../../src/tree.ts";
import type { Tree } from "../../src/tree.ts";
import { cardsIn } from "./rows.ts";

type Offered = { card: Card; project: Project | null };
export type Destinations = {
  words: string[]; // what was typed, to highlight
  threads: Offered[]; // to go under
  projects: (Project | null)[]; // to go at the root of; null for what is in none
};
// The project that the thread is in comes first. Threads are only offered once something is typed: there are too
// many. Left out: where the thread is already, itself and those under it, and those that are done.
export function destinationsFor(
  trees: Tree[],
  id: string,
  query: string,
  noProject: string, // how the page calls what is in none
): Destinations {
  const words = wordsIn(query),
    spot = spotOf(trees, id),
    here = spot?.project?.id ?? null,
    parent = spot?.above.at(-1)?.id;
  const threads = trees.flatMap(({ project, roots }) =>
      cardsIn(roots).map((card): Offered => ({ card, project })),
    ),
    under = allUnder(
      threads.map(({ card }) => card),
      id,
    ),
    barred = new Set([id, parent, ...under.map((card) => card.id)]);
  const projects = trees.map(({ project }) => project),
    isHere = (project: Project | null): boolean => (project?.id ?? null) === here,
    hereFirst = (a: Project | null, b: Project | null): number =>
      Number(isHere(b)) - Number(isHere(a));
  return {
    words,
    threads: threads
      .filter(({ card }) => words.length && card.status !== "done" && !barred.has(card.id))
      .filter(({ card }) => holds(card.title, words))
      .toSorted((a, b) => hereFirst(a.project, b.project) || latestFirst(a.card, b.card)),
    projects: (projects.includes(null) ? projects : [...projects, null])
      .filter((project) => parent !== undefined || !isHere(project))
      .filter((project) => holds(project?.title ?? noProject, words))
      .toSorted(hereFirst),
  };
}
