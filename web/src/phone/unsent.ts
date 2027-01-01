// The notes that the phone keeps until the server has them, and what is being written: a note, and what Claude is to be
// sent. They outlive the page: the network may come back tomorrow, and a phone closes a page that is out of sight.
import type { NoteDestination } from "../../../src/card.ts";
import { isDay } from "../../../src/dates.ts";
import { fieldsOf, isText, listOf } from "../../../src/json.ts";
import { MOST_TRIED } from "../../../src/noted.ts";

// `at` is when it was written, in ms, which tells it from the others. `tried` is what it said each time that it was sent, the
// latest first: without an answer, it may have arrived, and have been changed here since.
export type Unsent = {
  at: number;
  date: string;
  text: string;
  to: NoteDestination;
  tried: string[];
};
export const asTried = (note: Unsent): Unsent => ({
  ...note,
  tried: [note.text, ...note.tried.filter((text) => text !== note.text)].slice(0, MOST_TRIED),
});
export type Draft = { text: string; to: NoteDestination };
export const NOWHERE: NoteDestination = { project: null };
export const NO_DRAFT: Draft = { text: "", to: NOWHERE };

export const isSamePlace = (one: NoteDestination, other: NoteDestination): boolean =>
  "card" in one
    ? "card" in other && one.card === other.card
    : "project" in other && one.project === other.project;

// What was kept may come from an older version of the page: what isn't a note is left out.
function destinationIn(json: unknown): NoteDestination | null {
  const { card, project } = fieldsOf(json);
  if (isText(card)) return { card };
  return project === null || isText(project) ? { project } : null;
}
function parsed(kept: string | null): unknown {
  try {
    return kept === null ? null : JSON.parse(kept);
  } catch {
    return null; // cut short, or written by something else
  }
}
export const readUnsent = (kept: string | null): Unsent[] =>
  listOf(parsed(kept)).flatMap((json) => {
    const { at, date, text, to: where, tried } = fieldsOf(json),
      to = destinationIn(where);
    return typeof at === "number" && isText(date) && isDay(date) && isText(text) && text && to
      ? [{ at, date, text, to, tried: listOf(tried).filter(isText) }]
      : [];
  });
// What the person wrote for Claude, by the id of the card that the session is to start from. `at` is when it was first sent,
// in ms, as long as nobody has said that it arrived: null before that.
export type Prompts = Record<string, { text: string; at: number | null }>;
export const readPrompts = (kept: string | null): Prompts =>
  Object.fromEntries(
    Object.entries(fieldsOf(parsed(kept))).flatMap(([id, json]) => {
      const { text, at } = fieldsOf(json);
      return isText(text) ? [[id, { text, at: typeof at === "number" ? at : null }]] : [];
    }),
  );
// What a note was becoming when the page was closed, if it is that one.
export function readRewritten(kept: string | null, note: string): string | null {
  const { note: last, text } = fieldsOf(parsed(kept));
  return last === note && isText(text) ? text : null;
}
export function readDraft(kept: string | null): Draft {
  const { text, to } = fieldsOf(parsed(kept));
  return isText(text) ? { text, to: destinationIn(to) ?? NOWHERE } : NO_DRAFT;
}
