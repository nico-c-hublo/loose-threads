// How a card is written, line by line: its sections, the lists in them, and the steps of a plan with their tasks. What it
// means is for src/store.ts, which changes it, and two versions of it go together in src/merge.ts.
import { plain } from "./plain.ts";

export const UUID = /\b[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\b/;
export const HEADINGS = {
  question: "Question",
  where: "Where I was",
  asks: "Claude asks",
  steps: "Steps",
  todo: "To do",
  blocked: "Blocked by",
  known: "What we know",
  notes: "Notes",
  links: "Links",
  sessions: "Sessions",
} as const;
export const ORDER = [
  "question",
  "where",
  "asks",
  "steps",
  "todo",
  "blocked",
  "known",
  "notes",
  "links",
  "sessions",
] as const satisfies (keyof typeof HEADINGS)[]; // as they are written
export type Section = (typeof ORDER)[number];
const TITLES = ORDER.map((section) => plain(HEADINGS[section]));
export const rank = (title: string): number => TITLES.indexOf(plain(title)); // -1 for a section of the person's own
export const sectionOf = (title: string): Section | undefined => ORDER[rank(title)];

// `at` is the line of the heading, -1 for what comes before the first one.
export type Part = { title: string; at: number; lines: string[] };
export function splitSections(text: string): Part[] {
  let part: Part = { title: "", at: -1, lines: [] },
    fenced = false;
  const parts = [part];
  for (const [at, line] of text.split(/\r?\n/).entries()) {
    if (/^\s*(```|~~~)/.test(line)) fenced = !fenced;
    const title = fenced ? undefined : /^## +(.+?)\s*$/.exec(line)?.[1];
    if (title) {
      part = { title, at, lines: [] };
      parts.push(part);
    } else part.lines.push(line);
  }
  return parts;
}
export const paragraph = (lines: string[]): string =>
  lines
    .map((line) => line.trim())
    .filter(Boolean)
    .join(" ");
// A list's items, each with the lines it starts and ends on. `from` is where the first of these lines is.
export type Item = { text: string; first: number; last: number };
export function itemsAt(lines: string[], from = 0): Item[] {
  const found: Item[] = [];
  for (const [n, line] of lines.entries()) {
    const at = from + n,
      bullet = /^\s*[-*] +(.*)$/.exec(line),
      text = (bullet?.[1] ?? line).trim(),
      item = found.at(-1);
    if (bullet || (text && !item)) found.push({ text, first: at, last: at });
    else if (text && item) {
      item.text += ` ${text}`;
      item.last = at;
    }
  }
  return found;
}
export const items = (lines: string[]): string[] => itemsAt(lines).map((item) => item.text);
export const isDone = (item: string): boolean => /^\[x\]/i.test(item);
export const isAside = (item: string): boolean => item.startsWith("[-]");
export const isBoxed = (item: string): boolean => /^\[[ x-]\](\s|$)/i.test(item);
export const unboxed = (item: string): string => item.replace(/^\[[ x-]\]\s*/i, "");
// The steps of a plan, one for each dash. Further in, a box is a task of the step above it, and the rest, dashes
// included, says more about that step, or about the task when it is further in than the task.
export const LINK = /\s*\[\[([^[\]]+)\]\]\s*$/; // "Sort the sessions [[the-card-that-does-it]]"
export type WrittenStep = Item & { detail: string[]; tasks: Item[] };
export function stepsAt(lines: string[], from = 0): WrittenStep[] {
  const found: WrittenStep[] = [];
  let margin = 0,
    task: (Item & { margin: number }) | null = null; // the one being read
  for (const [n, line] of lines.entries()) {
    if (!line.trim()) continue;
    const at = from + n,
      [, before = "", item] = /^(\s*)[-*] +(.*)$/.exec(line) ?? [],
      text = (item ?? line).trim(),
      last = found.at(-1);
    if (!last || (item !== undefined && before.length <= margin)) {
      if (!last) margin = before.length;
      task = null;
      found.push({ text, detail: [], tasks: [], first: at, last: at });
      continue;
    }
    const indent = line.search(/\S/);
    last.last = at;
    if (item !== undefined && isBoxed(item)) {
      task = { text, first: at, last: at, margin: indent };
      last.tasks.push(task);
    } else if (task && indent > task.margin) {
      task.text += ` ${text}`;
      task.last = at;
    } else {
      task = null;
      last.detail.push(text);
    }
  }
  return found;
}
export const stepNamed = (text: string): string => unboxed(text).replace(LINK, "");
// Puts a line in one of its three states: to do, done or set aside.
export const boxed = (line: string, sign: " " | "x" | "-"): string =>
  line.replace(
    /^(\s*[-*] +)?(\[[ x-]\]\s*)?/i,
    (_, dash: string | undefined) => `${dash ?? "- "}[${sign}] `,
  );

// One line that can't be read as a heading, a list or a fence, whoever wrote it.
export function oneLine(text: string, max: number): string {
  const line = text
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(?:[#>*+-]+ +|`{3,}|~{3,})+/, "");
  return line.length > max ? `${line.slice(0, max - 1).trimEnd()}…` : line;
}
