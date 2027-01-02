// What to go back to: the three places, then the threads of each project that wait for the person or that Claude
// is working on, and those they may have forgotten: the dormant ones, and those that are done with something left over.
import type { Card, Project } from "../../src/card.ts";
import type { Snapshot } from "../../src/snapshot.ts";
import { leftIn, waysOf } from "../../src/steps.ts";
import type { Ways } from "../../src/steps.ts";
import { prioritiesOf, treeOf } from "../../src/tree.ts";
import type { Tree, TreeNode } from "../../src/tree.ts";
import { isYours, kindsOf } from "./kind.ts";
import type { Kind, Kinds } from "./kind.ts";

// A card with the project that it is in, which may be written on a card above it.
export type Placed = { card: Card; project: Project | null; kind: Kind };
export type Group = { project: Project | null; threads: Placed[] };
// The projects are in the order of the trees, and those with nothing to show are left out.
export type Resume = { first: Placed[]; groups: Group[]; dormant: Group[]; left: Group[] };

const cardsIn = (nodes: TreeNode[]): Card[] =>
  nodes.flatMap(({ card, under }) => [card, ...cardsIn(under)]);
const byDate = (a: Placed, b: Placed): number => a.card.date.localeCompare(b.card.date);

export function resumeOf(trees: Tree[], kinds: Kinds, ways: Ways): Resume {
  const all = trees.map(({ project, roots }): Group => ({
      project,
      threads: cardsIn(roots).map((card) => ({
        card,
        project,
        kind: kinds.get(card.id) ?? card.status,
      })),
    })),
    every = all.flatMap(({ threads }) => threads);
  // The three places come first, whatever is in them.
  const first = prioritiesOf(every.map(({ card }) => card)).flatMap((card) =>
    every.filter((one) => one.card === card),
  );
  const groupsOf = (
    which: (thread: Placed) => boolean,
    order: (a: Placed, b: Placed) => number,
  ): Group[] =>
    all.flatMap(({ project, threads }) => {
      const those = threads.filter((one) => !first.includes(one) && which(one));
      return those.length ? [{ project, threads: those.toSorted(order) }] : [];
    });
  return {
    first,
    groups: groupsOf(
      ({ kind }) => kind === "busy" || isYours(kind),
      (a, b) => byDate(b, a),
    ),
    dormant: groupsOf(({ kind }) => kind === "dormant", byDate),
    left: groupsOf(
      ({ kind, card }) => kind === "done" && leftIn(card, ways.get(card.id) ?? null).length > 0,
      (a, b) => byDate(b, a),
    ),
  };
}

// Those that are the person's to move. One of the three places can hold a thread that waits for nobody: it isn't one.
export const yoursIn = (threads: Placed[]): Placed[] => threads.filter(({ kind }) => isYours(kind));

// How many things wait for the person, the sessions to review too.
type Counted = Pick<
  Snapshot,
  "cards" | "projects" | "proposals" | "claims" | "sessions" | "today"
> &
  Partial<Pick<Snapshot, "sketches">>;
export function waitingIn(now: Counted): number {
  const trees = treeOf(now.cards, now.projects),
    kinds = kindsOf(trees, now, waysOf(now.cards));
  return [...kinds.values()].filter(isYours).length + now.proposals.length;
}

// The one that Claude has waited on the longest, null when it asks nothing: soon dormant, it must be seen before.
export const longestWaitIn = (threads: Placed[]): Placed | null =>
  threads.filter(({ kind }) => kind === "waiting").toSorted(byDate)[0] ?? null;

// All that is to go back to, or what there is of it in one project: the person's to move, then the places that wait for
// nobody, as one that is paused, then Claude's.
export function toGoBackTo({ first, groups }: Resume, project?: string | null): Placed[] {
  const all = [...first, ...groups.flatMap(({ threads }) => threads)].filter(
    (one) => project === undefined || (one.project?.id ?? null) === project,
  );
  const yours = yoursIn(all),
    busy = all.filter(({ kind }) => kind === "busy");
  return [...yours, ...all.filter((one) => !yours.includes(one) && !busy.includes(one)), ...busy];
}
