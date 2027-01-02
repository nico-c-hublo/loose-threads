// Between which threads of a tree one is put: where the finger or the pointer is says between which two lines, and how far from the
// edge says under which thread. This module draws nothing.
import { cardsIn, rowsOf } from "./rows.ts";
import type { Row } from "./rows.ts";
import { isClosed } from "../../src/card.ts";
import type { Card } from "../../src/card.ts";
import type { TreeNode } from "../../src/tree.ts";

export type Line = { id: string; depth: number; parent: string | null };
// The threads that show, one on each line. Those under a folded one don't.
export const linesOf = (
  rows: Row[],
  isFolded: (id: string) => boolean,
  parent: string | null = null,
): Line[] =>
  rows.flatMap(({ id, goesOn, under }) => [
    { id, depth: goesOn.length - 1, parent },
    ...(isFolded(id) ? [] : linesOf(under, isFolded, id)),
  ]);

// Where it goes: under `parent`, null at the root, and before the one named, null for the last place.
export type Gap = { parent: string | null; before: string | null; depth: number };
// All those that are right under one, those that don't show too.
function rightUnder(roots: TreeNode[], parent: string | null): string[] {
  const find = (nodes: TreeNode[]): TreeNode[] | null => {
    for (const { card, under } of nodes) {
      const found = card.id === parent ? under : find(under);
      if (found) return found;
    }
    return null;
  };
  return (parent === null ? roots : (find(roots) ?? [])).map(({ card }) => card.id);
}

// The gap before the line `at`, for the thread `moved`, which is on none of these lines, nor are those under it. Where a branch ends,
// it can go at the end of any of those that end there: at the depth `wanted`, or the nearest. null when it is there already.
export function gapAt(
  lines: Line[],
  at: number,
  wanted: number,
  roots: TreeNode[],
  moved: string,
): Gap | null {
  const next = lines[at],
    least = next?.depth ?? 0,
    most = Math.max(lines[at - 1]?.depth ?? 0, least),
    depth = Math.min(most, Math.max(least, wanted));
  const gap = (parent: string | null, before: string | null): Gap | null => {
    const now = rightUnder(roots, parent),
      after = now.indexOf(moved);
    return after >= 0 && (now[after + 1] ?? null) === before ? null : { parent, before, depth };
  };
  if (next?.depth === depth) return gap(next.parent, next.id);
  const last = lines.slice(0, at).findLast((line) => line.depth === depth);
  if (!last) return null;
  const beside = rightUnder(roots, last.parent).filter((id) => id !== moved);
  return gap(last.parent, beside[beside.indexOf(last.id) + 1] ?? null);
}

// Right before or after the thread `other`, for the thread `moved`.
export function nextTo(
  roots: TreeNode[],
  other: string,
  where: "before" | "after",
  moved: string,
): Omit<Gap, "depth"> {
  const line = linesOf(rowsOf(roots), () => false).find(({ id }) => id === other),
    parent = line?.parent ?? null,
    others = rightUnder(roots, parent).filter((id) => id !== moved);
  return {
    parent,
    before: where === "before" ? other : (others[others.indexOf(other) + 1] ?? null),
  };
}

// One place up or down among those beside it that show: the one that it then goes before, null for the last place. undefined when it
// can't go further.
export function nudged(beside: Card[], id: string, by: "up" | "down"): string | null | undefined {
  const shown = beside.filter((card) => !isClosed(card) || card.id === id),
    at = shown.findIndex((card) => card.id === id),
    other = shown[at + (by === "up" ? -1 : 1)];
  if (!other) return undefined;
  if (by === "up") return other.id;
  const others = beside.filter((card) => card.id !== id);
  return others[others.indexOf(other) + 1]?.id ?? null;
}

// A thread and all those under it, which go where it goes.
export const movedWith = (roots: TreeNode[], id: string): Set<string> => {
  const find = (nodes: TreeNode[]): TreeNode | undefined => {
    for (const node of nodes) {
      const found = node.card.id === id ? node : find(node.under);
      if (found) return found;
    }
    return undefined;
  };
  const node = find(roots);
  return new Set(node ? cardsIn([node]).map((card) => card.id) : []);
};
