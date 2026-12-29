// What to go back to, whichever project it is in: what is the person's to move, what Claude is working on, and
// what they may have forgotten.
import { isDormant, standingOf } from "../../src/card.ts";
import type { Card, Project } from "../../src/card.ts";
import { isBusy } from "../../src/snapshot.ts";
import type { Snapshot } from "../../src/snapshot.ts";
import { isUmbrella, prioritiesOf } from "../../src/tree.ts";
import type { Tree, TreeNode } from "../../src/tree.ts";

// A card with the project that it is in, which may be written on a card above it.
export type Placed = { card: Card; project: Project | null };
export type Resume = { yours: Placed[]; busy: Placed[]; dormant: Placed[] };

const nodesIn = (nodes: TreeNode[]): TreeNode[] =>
  nodes.flatMap((node) => [node, ...nodesIn(node.under)]);

export function resumeOf(
  trees: Tree[],
  { today, sessions }: Pick<Snapshot, "today" | "sessions">,
): Resume {
  const all = trees.flatMap(({ project, roots }) =>
    nodesIn(roots).map((node) => ({ node, project, card: node.card })),
  );
  const placed = ({ card, project }: Placed): Placed => ({ card, project });
  const busy = all.filter(({ card }) => isBusy(card, sessions)),
    left = all.filter((one) => !busy.includes(one));
  // The three places come first, whatever is in them.
  const first = prioritiesOf(all.map(({ card }) => card)).flatMap((card) =>
      left.filter((one) => one.card === card),
    ),
    // An umbrella only sleeps, or asks, through the threads under it.
    others = left.filter((one) => !first.includes(one) && !isUmbrella(one.node)),
    dormant = others.filter(({ card }) => isDormant(card, today)),
    waiting = others.filter((one) => standingOf(one.card) === "waiting" && !dormant.includes(one));
  const byDate = (a: Placed, b: Placed): number => a.card.date.localeCompare(b.card.date);
  return {
    yours: [...first, ...waiting.toSorted((a, b) => byDate(b, a))].map(placed),
    busy: busy.toSorted((a, b) => byDate(b, a)).map(placed),
    dormant: dormant.toSorted(byDate).map(placed),
  };
}
