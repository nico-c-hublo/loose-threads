// What deserves attention, whichever project it is in: the priorities, what waits for the person, and what
// they may have forgotten.
import { isDormant, standingOf } from "../../src/card.ts";
import type { Card, Project } from "../../src/card.ts";
import { isUmbrella, prioritiesOf } from "../../src/tree.ts";
import type { Tree, TreeNode } from "../../src/tree.ts";

// A card with the project that it is in, which may be written on a card above it.
export type Placed = { card: Card; project: Project | null };
export type Side = { first: (Placed | null)[]; waiting: Placed[]; dormant: Placed[] };

const nodesIn = (nodes: TreeNode[]): TreeNode[] =>
  nodes.flatMap((node) => [node, ...nodesIn(node.under)]);

export function sideOf(trees: Tree[], today: string): Side {
  const all = trees.flatMap(({ project, roots }) =>
    nodesIn(roots).map((node) => ({ node, project, card: node.card })),
  );
  const placed = ({ card, project }: Placed): Placed => ({ card, project });
  // An umbrella only sleeps, or asks, through the threads under it.
  const threads = all.filter(({ node }) => !isUmbrella(node)).map(placed),
    dormant = threads.filter(({ card }) => isDormant(card, today)),
    waiting = threads.filter(
      ({ card }) => standingOf(card) === "waiting" && !isDormant(card, today),
    );
  return {
    first: prioritiesOf(all.map(({ card }) => card)).map((card) => {
      const found = all.find((one) => one.card === card);
      return found ? placed(found) : null;
    }),
    waiting: waiting.toSorted((a, b) => b.card.date.localeCompare(a.card.date)),
    dormant: dormant.toSorted((a, b) => a.card.date.localeCompare(b.card.date)),
  };
}
