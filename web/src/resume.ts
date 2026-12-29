// What to go back to: the three places, then the threads of each project that wait for the person or that Claude
// is working on, and those they may have forgotten.
import { isDormant, standingOf } from "../../src/card.ts";
import type { Card, Project } from "../../src/card.ts";
import { isBusy } from "../../src/snapshot.ts";
import type { Snapshot } from "../../src/snapshot.ts";
import { isUmbrella, prioritiesOf } from "../../src/tree.ts";
import type { Tree, TreeNode } from "../../src/tree.ts";

// A card with the project that it is in, which may be written on a card above it, and whether Claude is working
// on it.
export type Placed = { card: Card; project: Project | null; busy: boolean };
export type Group = { project: Project | null; threads: Placed[] };
// The projects are in the order of the trees, and those with nothing to show are left out.
export type Resume = { first: Placed[]; groups: Group[]; dormant: Group[] };

const nodesIn = (nodes: TreeNode[]): TreeNode[] =>
  nodes.flatMap((node) => [node, ...nodesIn(node.under)]);
const byDate = (a: Placed, b: Placed): number => a.card.date.localeCompare(b.card.date);

export function resumeOf(
  trees: Tree[],
  { today, sessions }: Pick<Snapshot, "today" | "sessions">,
): Resume {
  const all = trees.map(({ project, roots }) => ({
    project,
    threads: nodesIn(roots).map((node) => ({
      // An umbrella only sleeps, or asks, through the threads under it.
      umbrella: isUmbrella(node),
      placed: { card: node.card, project, busy: isBusy(node.card, sessions) },
    })),
  }));
  const every = all.flatMap(({ threads }) => threads.map(({ placed }) => placed));
  // The three places come first, whatever is in them.
  const first = prioritiesOf(every.map(({ card }) => card)).flatMap((card) =>
    every.filter((one) => one.card === card),
  );
  const isAsleep = ({ card, busy }: Placed): boolean => !busy && isDormant(card, today),
    isGoing = (one: Placed): boolean =>
      one.busy || (standingOf(one.card) === "waiting" && !isAsleep(one));
  const groupsOf = (
    which: (one: Placed) => boolean,
    order: (a: Placed, b: Placed) => number,
  ): Group[] =>
    all.flatMap(({ project, threads }) => {
      const those = threads
        .filter(({ umbrella, placed }) => !umbrella && !first.includes(placed) && which(placed))
        .map(({ placed }) => placed);
      return those.length ? [{ project, threads: those.toSorted(order) }] : [];
    });
  return {
    first,
    groups: groupsOf(isGoing, (a, b) => byDate(b, a)),
    dormant: groupsOf(isAsleep, byDate),
  };
}

// All that is to go back to, or what there is of it in one project: the person's to move before Claude's.
export function toGoBackTo({ first, groups }: Resume, project?: string | null): Placed[] {
  const all = [...first, ...groups.flatMap(({ threads }) => threads)].filter(
    (one) => project === undefined || (one.project?.id ?? null) === project,
  );
  return [...all.filter(({ busy }) => !busy), ...all.filter(({ busy }) => busy)];
}
