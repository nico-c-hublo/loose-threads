// The order of the projects: the person's, then, for those they haven't put in place, the most sessions first.
// This module has no Node: the web interface uses it too.
import { timelineOf } from "./timeline.ts";
import type { Tree } from "./tree.ts";

// What is in no project comes last.
export function inOrder(trees: Tree[], order: string[], today: string): Tree[] {
  const counts = new Map(
    timelineOf(trees, today).strands.map(({ project, count }) => [project?.id, count]),
  );
  const rank = ({ project }: Tree): number => {
    if (!project) return Infinity;
    const at = order.indexOf(project.id);
    return at < 0 ? order.length : at;
  };
  const count = ({ project }: Tree): number => counts.get(project?.id) ?? 0;
  return trees.toSorted((a, b) => (rank(a) === rank(b) ? count(b) - count(a) : rank(a) - rank(b)));
}

// Puts a project before another, or last when `before` is null.
export function putBefore(order: string[], id: string, before: string | null): string[] {
  const others = order.filter((one) => one !== id),
    at = before === null ? -1 : others.indexOf(before);
  return at < 0 ? [...others, id] : others.toSpliced(at, 0, id);
}
