// The sessions of the last weeks, by project and by day.
import type { Project } from "../../src/card.ts";
import { daysBefore, daysBetween, isDay } from "../../src/dates.ts";
import type { Tree, TreeNode } from "../../src/tree.ts";

const LONGEST = 42; // days

// `at` is where the day is, in hundredths of the width.
export type Mark = { day: string; count: number; at: number };
export type Strand = { project: Project | null; marks: Mark[]; count: number };
// `weeks` are the days to name under it, a week apart, up to today.
export type Timeline = { from: string; strands: Strand[]; weeks: Omit<Mark, "count">[] };

const daysIn = (nodes: TreeNode[]): string[] =>
  nodes.flatMap(({ card, under }) => [
    ...card.sessions.map((session) => session.date).filter(isDay),
    ...daysIn(under),
  ]);

// It starts at the first session, but not too far back. The projects with the most sessions come first; the
// others are there too, as this is also where a project is chosen.
export function timelineOf(trees: Tree[], today: string): Timeline {
  const all = trees.map(({ project, roots }) => ({ project, days: daysIn(roots).toSorted() })),
    [first = today] = all.flatMap(({ days }) => days).toSorted(),
    oldest = daysBefore(today, LONGEST),
    from = first > oldest ? first : oldest,
    span = Math.max(1, daysBetween(from, today));
  const at = (day: string): number => (daysBetween(from, day) / span) * 100;
  const strands = all.map(({ project, days }) => {
    const shown = days.filter((day) => day >= from && day <= today),
      byDay = Map.groupBy(shown, (day) => day);
    const marks = [...byDay].map(([day, same]) => ({ day, count: same.length, at: at(day) }));
    return { project, marks, count: shown.length };
  });
  const weeks = Array.from({ length: Math.floor(span / 7) + 1 }, (_, n) =>
    daysBefore(today, n * 7),
  );
  return {
    from,
    strands: strands.toSorted((a, b) => b.count - a.count),
    weeks: weeks.toReversed().map((day) => ({ day, at: at(day) })),
  };
}
