// The notes that the phone keeps until the server has them, and what is being written: a note, and what Claude is to be
// sent. They outlive the page: the network may come back tomorrow, and a phone closes a page that is out of sight.
import { isType } from "../../../src/card.ts";
import type { NoteDestination, Type } from "../../../src/card.ts";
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
  type: Type | null; // what an idea is for
  isSketched: boolean; // Claude is to put its card in order
  tried: string[];
};
export const asTried = (note: Unsent): Unsent => ({
  ...note,
  tried: [note.text, ...note.tried.filter((text) => text !== note.text)].slice(0, MOST_TRIED),
});
// What the person writes: a note goes on a card, or waits to be sorted, and the others are threads to come.
export const NOTED = ["idea", "bug", "epic", "note"] as const;
export type NotedKind = (typeof NOTED)[number];
export type Draft = { kind: NotedKind; text: string; to: NoteDestination; isSketched: boolean };
export const NOWHERE: NoteDestination = { project: null };
export const NO_DRAFT: Draft = { kind: "idea", text: "", to: NOWHERE, isSketched: true };
export const typeOf = (kind: NotedKind): Type | null =>
  kind === "bug" || kind === "epic" ? kind : null;
// A note is on a card where the others are under a thread. An idea has no card to add to yet: `canAdd` says so.
export function asKind(draft: Draft, kind: NotedKind, canAdd: (card: string) => boolean): Draft {
  const { to } = draft;
  if (kind !== "note") return { ...draft, kind, to: "card" in to ? { parent: to.card } : to };
  if (!("parent" in to)) return { ...draft, kind };
  return { ...draft, kind, to: canAdd(to.parent) ? { card: to.parent } : NOWHERE };
}

export const isSamePlace = (one: NoteDestination, other: NoteDestination): boolean =>
  "card" in one
    ? "card" in other && one.card === other.card
    : "parent" in one
      ? "parent" in other && one.parent === other.parent
      : "project" in other && one.project === other.project;

// What was kept may come from an older version of the page: what isn't a note is left out.
function destinationIn(json: unknown): NoteDestination | null {
  const { card, parent, project } = fieldsOf(json);
  if (isText(card)) return { card };
  if (isText(parent)) return { parent };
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
    const { at, date, text, to: where, type, isSketched, tried } = fieldsOf(json),
      to = destinationIn(where),
      wanted = { type: isType(type) ? type : null, isSketched: isSketched === true };
    return typeof at === "number" && isText(date) && isDay(date) && isText(text) && text && to
      ? [{ at, date, text, to, ...wanted, tried: listOf(tried).filter(isText) }]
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
  const { kind, text, to: where, isSketched } = fieldsOf(parsed(kept)),
    to = destinationIn(where) ?? NOWHERE;
  return {
    kind: NOTED.find((one) => one === kind) ?? ("card" in to ? "note" : "idea"),
    text: isText(text) ? text : "",
    to,
    isSketched: isSketched !== false,
  };
}
