// The notes that the phone keeps until the server has them, and the one that is being written. They outlive the page: the
// network may come back tomorrow.
import type { NoteDestination } from "../../../src/card.ts";
import { isDay } from "../../../src/dates.ts";
import { fieldsOf, isText, listOf } from "../../../src/json.ts";

// `at` is when it was written, in ms, which tells it from the others.
export type Unsent = { at: number; date: string; text: string; to: NoteDestination };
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
    const { at, date, text, to: where } = fieldsOf(json),
      to = destinationIn(where);
    return typeof at === "number" && isText(date) && isDay(date) && isText(text) && text && to
      ? [{ at, date, text, to }]
      : [];
  });
export function readDraft(kept: string | null): Draft {
  const { text, to } = fieldsOf(parsed(kept));
  return isText(text) ? { text, to: destinationIn(to) ?? NOWHERE } : NO_DRAFT;
}
