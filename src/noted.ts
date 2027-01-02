// What the person notes from a phone: some words with their day, under “Notes” on a card, or an idea of its own when they
// go on no card. This module has no Node: the page shows one that waits for the network as it will be written.
import { isBare } from "./card.ts";
import type { Card } from "./card.ts";
import { isDay } from "./dates.ts";
import { plain } from "./plain.ts";

// `text` has one line or more, and `date` is "" for what was written by hand without one.
export type Noted = { date: string; text: string };
export const NOTES = "Notes"; // the heading they are under

export const LONGEST_NOTE = 5000; // letters
// How many texts a note is looked for under, when it was changed after it had gone without an answer.
export const MOST_TRIED = 3;
const LONGEST_TITLE = 120, // letters of a first line that makes the whole title of an idea
  CUT = 80; // and how many of a longer one

// Its lines, without what turns the text around, nor what would be read as a fence: that would hide the rest of the card.
// The last two that end a line are never seen, and would cut in two the line that they are in.
export const noteIn = (text: string): string =>
  Array.from(text)
    .slice(0, LONGEST_NOTE)
    .join("")
    .split(/\r\n?|[\n\u2028\u2029]/)
    .map((line) =>
      line
        .replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu, " ")
        .trim()
        .replace(/^(?:(?:`{3,}|~{3,})\s*)+/, ""),
    )
    .filter(Boolean)
    .join("\n");

// The idea that a note makes: its first line is the title, and `more` the rest. One that is too long is cut there, and is
// whole in the rest.
export function ideaOf(text: string): { title: string; more: string } {
  const note = noteIn(text),
    [first = "", ...others] = note.split("\n"),
    title = first.replace(/^(?:[#>*+-]+ +)+/, ""),
    letters = Array.from(title);
  if (letters.length <= LONGEST_TITLE) return { title, more: others.join("\n") };
  const cut = letters
    .slice(0, CUT)
    .join("")
    .replace(/\s+\S*$/, "");
  return { title: `${cut}…`, more: note };
}

// As it is written on a card: an item of a list, for two machines to each add one. Its other lines are further in.
export const linesOf = ({ date, text }: Noted): string[] =>
  text
    .split("\n")
    .map((line, n) => (n ? `  ${line}` : `- ${[date, line].filter(Boolean).join(" · ")}`));
const ITEM = /^[-*] +(.*)$/;
// The notes of a section, null when it isn't a list: it was written otherwise, by hand.
export function notedIn(lines: string[]): Noted[] | null {
  const found: Noted[] = [];
  for (const line of lines.filter((one) => one.trim())) {
    const item = ITEM.exec(line)?.[1],
      last = found.at(-1);
    if (item !== undefined) {
      const [, date = "", text = ""] = /^(\d{4}-\d\d-\d\d) · (.*)$/.exec(item) ?? [];
      found.push(isDay(date) ? { date, text } : { date: "", text: item });
    } else if (last && /^\s/.test(line) && !/^\s*(```|~~~)/.test(line))
      last.text += `\n${line.trim()}`;
    else return null;
  }
  return found;
}
// The lines that a note has in its section, null when it isn't there, to the letter. What was written by hand can have empty
// ones in it.
export function spanOf(lines: string[], note: Noted): { first: number; end: number } | null {
  const n = notedIn(lines)?.findIndex((one) => isSameNote(one, note)) ?? -1,
    starts = lines.flatMap((line, at) => (ITEM.test(line) ? [at] : [])),
    first = starts[n];
  if (first === undefined) return null;
  const upTo = lines.slice(0, starts[n + 1]);
  return { first, end: upTo.findLastIndex((line) => line.trim()) + 1 };
}
export const isSameNote = (one: Noted, other: Noted): boolean =>
  one.date === other.date && one.text === other.text;
// Whether it can be written again from the page: a longer one, written by hand, would lose its end there.
export const canChange = ({ text }: Noted): boolean =>
  text !== "" && Array.from(text).length <= LONGEST_NOTE;
export const isNotes = (title: string): boolean => plain(title) === plain(NOTES);

// Whether nobody has done more with an idea than write it down.
const isUntouched = (card: Card): boolean =>
  card.status === "idea" &&
  isBare({ ...card, notes: [] }) &&
  card.notes.every(({ title, lines }) => isNotes(title) && notedIn(lines) !== null);
// Whether it says nothing but what was noted, not even what it is for: it can then go on the card of another thread, and
// leave its own.
export const isJustNoted = (card: Card): boolean => card.type === null && isUntouched(card);
// What such an idea has to say on another card, the latest first. Its title is the first line of the oldest, unless it was
// cut from it.
export function notesOf({ title, date, notes }: Card): Noted[] {
  const all = notes.flatMap(({ lines }) => notedIn(lines) ?? []),
    first = all.at(-1);
  if (!first) return [{ date, text: title }];
  const isCut = title.endsWith("…") && first.text.startsWith(title.slice(0, -1));
  return [...all.slice(0, -1), isCut ? first : { ...first, text: `${title}\n${first.text}` }];
}
// The note that made such an idea, whole: its title is the first line. null for a card that says more.
export const origin = (card: Card): Noted | null =>
  isUntouched(card) ? (notesOf(card).at(-1) ?? null) : null;
