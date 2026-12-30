// Where a thread or a task can be put, and in which thread one may have been done, from what is typed. This module draws nothing.
import { isClosed, keyOf, latestFirst } from "../../src/card.ts";
import type { Card, Project, TaskAt, TaskDestination } from "../../src/card.ts";
import { holds, wordsIn } from "../../src/search.ts";
import type { Way } from "../../src/steps.ts";
import { allUnder, spotOf, wouldLoop } from "../../src/tree.ts";
import type { Tree } from "../../src/tree.ts";
import { cardsIn } from "./rows.ts";

// Whether one can go under each of the others: not under itself, nor under those that are under it, nor where it is
// already, nor under one that is closed.
export function takes(cards: Card[], id: string): (card: Card) => boolean {
  const parent = cards.find((card) => card.id === id)?.parent,
    barred = new Set([id, parent, ...allUnder(cards, id).map((card) => card.id)]);
  return (card) => !isClosed(card) && !barred.has(card.id);
}

export type Offered = { card: Card; project: Project | null };
const threadsIn = (trees: Tree[]): Offered[] =>
  trees.flatMap(({ project, roots }) => cardsIn(roots).map((card) => ({ card, project })));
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
  const threads = threadsIn(trees),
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

// Which thread a session may go on with: any that isn't closed. Until something is typed, those of the project given.
export function joinableIn(
  trees: Tree[],
  project: string | null,
  query: string,
): { words: string[]; threads: Offered[] } {
  const words = wordsIn(query),
    isHere = (one: Offered): boolean => (one.project?.id ?? null) === project;
  return {
    words,
    threads: threadsIn(trees)
      .filter((one) => (words.length ? holds(one.card.title, words) : isHere(one)))
      .filter(({ card }) => !isClosed(card))
      .toSorted((a, b) => Number(isHere(b)) - Number(isHere(a)) || latestFirst(a.card, b.card)),
  };
}

// Where a task can go: in the other steps that aren't done, in none, and in the threads that aren't closed. A step that
// became a thread is on its own card. Until something is typed, the threads are those of the project.
// With `isLeaving`, only the threads: the one that it is on is to be done.
type Asked = {
  trees: Tree[];
  way: Way | null;
  card: string;
  what: TaskAt;
  query: string;
  isLeaving?: boolean;
};
export function taskDestinationsFor(
  { trees, way, card, what, query, isLeaving = false }: Asked,
  noStep: string, // how the page calls it
): { words: string[]; steps: { name: string; to: TaskDestination }[]; threads: Offered[] } {
  const project = spotOf(trees, card)?.project?.id ?? null,
    { words, threads } = joinableIn(trees, project, query),
    others = (way?.steps ?? []).filter((step) => !step.done && keyOf(step) !== what.of);
  const steps = others.map((step) => ({
    name: step.name,
    to: step.card ? { card: step.card.id } : { of: keyOf(step), before: null },
  }));
  return {
    words,
    steps: [
      ...steps,
      ...(what.of === null ? [] : [{ name: noStep, to: { of: null, before: null } }]),
    ].filter(({ name }) => !isLeaving && holds(name, words)),
    threads: threads.filter((one) => one.card.id !== card),
  };
}

// In which thread one may have been done: any other, done or not, but not one that was set aside, nor one that was
// itself done in this one. Until something is typed, those of its project are offered: first the ones it is under,
// since it often becomes a part of them.
export function doersFor(
  trees: Tree[],
  id: string,
  query: string,
): { words: string[]; threads: Offered[] } {
  const words = wordsIn(query),
    spot = spotOf(trees, id),
    above = (spot?.above ?? []).map((card) => card.id),
    here = spot?.project?.id ?? null,
    all = threadsIn(trees),
    cards = all.map(({ card }) => card),
    now = cards.find((card) => card.id === id)?.doneIn;
  const isHere = ({ project }: Offered): boolean => (project?.id ?? null) === here,
    height = ({ card }: Offered): number => above.indexOf(card.id); // -1 when it isn't above
  return {
    words,
    threads: all
      .filter((one) => (words.length ? holds(one.card.title, words) : isHere(one)))
      .filter(({ card }) => card.status !== "aside" && card.id !== now)
      .filter(({ card }) => !wouldLoop(cards, "doneIn", id, card.id))
      .toSorted(
        (a, b) =>
          Number(isHere(b)) - Number(isHere(a)) ||
          height(b) - height(a) ||
          latestFirst(a.card, b.card),
      ),
  };
}
