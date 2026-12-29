// The threads of a project as the rows of the tree. React Aria's tree is flat on the page: the lines that join
// a thread to its parent are drawn on each row, from what is known here.
import type { TreeNode } from "../../src/tree.ts";

// `rails[n]` says whether the line that comes down from the ancestor at depth n goes on below this row. There is
// one for each ancestor. By its `id`, React Aria knows a row from another when their order changes.
export type Row = TreeNode & { id: string; rails: boolean[]; under: Row[] };

export const rowsOf = (nodes: TreeNode[], rails: boolean[] | null = null): Row[] =>
  nodes.map((node, n) => {
    const own = rails ? [...rails, n < nodes.length - 1] : []; // a root hangs from nothing
    return { ...node, id: node.card.id, rails: own, under: rowsOf(node.under, own) };
  });

// The ids of the threads that have others under them.
export const parentsIn = (nodes: TreeNode[]): string[] =>
  nodes.flatMap(({ card, under }) => (under.length ? [card.id, ...parentsIn(under)] : []));
