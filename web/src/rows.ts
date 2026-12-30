// The threads of a project as the rows of the tree. React Aria's tree is flat on the page: the lines that join
// a thread to the others are drawn on each row, from what is known here.
import { isClosed, isDormant } from "../../src/card.ts";
import type { Card } from "../../src/card.ts";
import type { TreeNode } from "../../src/tree.ts";
import type { Kinds } from "./kind.ts";

// Threads side by side are on one line, which leaves from the thread above them. `goesOn[n]` says whether the
// line at depth n goes on below this row, from the root's down to its own. By its `id`, React Aria knows a row
// from another when their order changes.
export type Row = TreeNode & { id: string; first: boolean; goesOn: boolean[]; under: Row[] };

export const rowsOf = (nodes: TreeNode[], above: boolean[] = []): Row[] =>
  nodes.map((node, n) => {
    const goesOn = [...above, n < nodes.length - 1];
    return { ...node, id: node.card.id, first: n === 0, goesOn, under: rowsOf(node.under, goesOn) };
  });

// The ids of the threads that have others under them.
export const parentsIn = (nodes: TreeNode[]): string[] =>
  nodes.flatMap(({ card, under }) => (under.length ? [card.id, ...parentsIn(under)] : []));

// A closed thread is left out, unless there is still something to do under it, or it is the one that is chosen: the
// person who has just finished it still sees where it is.
export const unfinished = (nodes: TreeNode[], chosen: string | null = null): TreeNode[] =>
  nodes.flatMap(({ card, under }) => {
    const left = unfinished(under, chosen),
      isHidden = isClosed(card) && card.id !== chosen;
    return isHidden && !left.length ? [] : [{ card, under: left }];
  });

// An epic rests when those under it do. One that says it is an epic can have sessions of its own: it also has to be
// dormant itself.
function isAtRest({ card, under }: TreeNode, kinds: Kinds, today: string): boolean {
  const kind = kinds.get(card.id);
  return (
    (kind === "dormant" ||
      kind === "paused" ||
      (kind === "epic" && (card.type !== "epic" || isDormant(card, today)))) &&
    under.every((node) => isAtRest(node, kinds, today))
  );
}
// The threads that are folded until the person says otherwise: all that is under them is dormant or paused. A
// closed one keeps its branch open, since those only show when they are asked for.
export const foldedAtFirst = (nodes: TreeNode[], kinds: Kinds, today: string): string[] =>
  nodes.flatMap(({ card, under }) => [
    ...(under.length && under.every((node) => isAtRest(node, kinds, today)) ? [card.id] : []),
    ...foldedAtFirst(under, kinds, today),
  ]);

export const cardsIn = (nodes: TreeNode[]): Card[] =>
  nodes.flatMap(({ card, under }) => [card, ...cardsIn(under)]);
export const idsIn = (nodes: TreeNode[]): string[] => cardsIn(nodes).map(({ id }) => id);
