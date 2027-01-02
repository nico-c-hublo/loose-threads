// What the phone lists: what the person noted last, and where a note or a thread can go. This module draws nothing.
import { isClosed, latestFirst } from "../../../src/card.ts";
import type { Card, NoteDestination, Project } from "../../../src/card.ts";
import { isJustNoted, isNotes, notedIn } from "../../../src/noted.ts";
import { holds, wordsIn } from "../../../src/search.ts";
import type { PhoneSnapshot } from "../../../src/snapshot.ts";
import { waysOf } from "../../../src/steps.ts";
import type { Ways } from "../../../src/steps.ts";
import { treeOf } from "../../../src/tree.ts";
import type { Tree } from "../../../src/tree.ts";
import { takes } from "../destinations.ts";
import { isClosedKind, isYours, kindsOf, turnOf } from "../kind.ts";
import type { Kinds } from "../kind.ts";
import { inOrder } from "../../../src/order.ts";
import { resumeOf } from "../resume.ts";
import type { Placed, Resume } from "../resume.ts";

// A project with its threads, those that are someone's to move first, then the latest. `closed` has those that are done
// or set aside.
export type Row = { project: Project | null; open: Placed[]; closed: Placed[] };
export type Seen = {
  now: PhoneSnapshot;
  trees: Tree[];
  kinds: Kinds;
  ways: Ways;
  resume: Resume;
  rows: Row[];
  toSort: Placed[]; // the ideas that are in no project, under no thread, and that nobody is to move
  yours: number; // how many threads are the person's to move
};
// One whose card Claude puts in order waits for that first, then for the person to look at it.
export const isToSort = ({ card, project, kind }: Placed): boolean =>
  project === null && card.status === "idea" && turnOf(kind) === undefined;
const WEIGHT = { yours: 0, busy: 1, none: 2 };
export function seenIn(now: PhoneSnapshot): Seen {
  const trees = inOrder(treeOf(now.cards, now.projects, now.threadOrder), now.order, now.today),
    ways = waysOf(now.cards),
    kinds = kindsOf(trees, now, ways),
    weigh = ({ kind }: Placed): number =>
      WEIGHT[isYours(kind) ? "yours" : kind === "busy" ? "busy" : "none"];
  const rows = trees.map(({ project, roots }): Row => {
    const all: Placed[] = [];
    const add = (nodes: Tree["roots"]): void => {
      for (const { card, under } of nodes) {
        all.push({ card, project, kind: kinds.get(card.id) ?? card.status });
        add(under);
      }
    };
    add(roots);
    const sorted = all.toSorted((a, b) => weigh(a) - weigh(b) || latestFirst(a.card, b.card));
    return {
      project,
      open: sorted.filter(({ kind }) => !isClosedKind(kind)),
      closed: sorted.filter(({ kind }) => isClosedKind(kind)),
    };
  });
  return {
    ...{ now, trees, kinds, ways, rows },
    resume: resumeOf(trees, kinds, ways),
    toSort: trees
      .filter(({ project }) => project === null)
      .flatMap(({ roots }) => roots)
      .map(({ card }) => ({ card, project: null, kind: kinds.get(card.id) ?? card.status }))
      .filter(isToSort),
    yours: [...kinds.values()].filter(isYours).length,
  };
}

// What the person noted, the latest first: the ideas, and what is under “Notes” on a card with its day.
export type Late = { card: Card; date: string; text: string; isIdea: boolean };
const SOME = 8;
export const latestNotes = (cards: Card[]): Late[] =>
  cards
    .flatMap((card): Late[] => {
      if (card.status === "idea")
        return [{ card, date: card.date, text: card.title, isIdea: true }];
      return card.notes
        .filter(({ title }) => isNotes(title))
        .flatMap(({ lines }) => notedIn(lines) ?? [])
        .filter(({ date }) => date)
        .map(({ date, text }) => ({ card, date, text, isIdea: false }));
    })
    .toSorted((a, b) => b.date.localeCompare(a.date))
    .slice(0, SOME);

// Where something can go, from what is typed. There are too many threads for them all to be offered before that.
export type Places = { cards: Card[]; projects: (Project | null)[] };
export function placesFor(
  { now, trees }: Seen,
  query: string,
  noProject: string, // how the page calls what is in none
  // The card that goes there. null for what is being written: a note, or a thread to come.
  moved: Card | null = null,
  isNote: boolean = moved === null || isJustNoted(moved),
): Places {
  const words = wordsIn(query);
  // A note can go on the card that it is under, where a thread is already, but not on an idea, which has no card to add to yet.
  const canTake = isNote
    ? (card: Card): boolean => !isClosed(card) && card.status !== "idea" && card.id !== moved?.id
    : moved
      ? takes(now.cards, moved.id)
      : (card: Card): boolean => !isClosed(card);
  const cards = now.cards
    .filter((card) => canTake(card) && holds(card.title, words))
    .toSorted(latestFirst);
  const projects = trees.map(({ project }) => project);
  return {
    cards: words.length ? cards : cards.slice(0, SOME),
    projects: [...projects.filter((project) => project !== null), null].filter((project) =>
      holds(project?.title ?? noProject, words),
    ),
  };
}

// What a place is called. What was there may be gone: a note can wait for long.
export function nameOf({ now }: Seen, to: NoteDestination, noProject: string): string {
  const on = "card" in to ? to.card : "parent" in to ? to.parent : null;
  if (on !== null || !("project" in to))
    return now.cards.find(({ id }) => id === on)?.title ?? noProject;
  return now.projects.find(({ id }) => id === to.project)?.title ?? to.project ?? noProject;
}
