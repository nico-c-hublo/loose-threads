// What the person can do with a thread from its card, the first in yellow and the others beside it.
import { isClosed } from "../../src/card.ts";
import type { Card, Decision } from "../../src/card.ts";
import type { Snapshot } from "../../src/snapshot.ts";
import { stepAt } from "../../src/steps.ts";
import type { Ways } from "../../src/steps.ts";
import { isEpic, isOnlyAbove } from "../../src/tree.ts";
import { isClosedKind, isOver } from "./kind.ts";
import type { Kind } from "./kind.ts";

// `check` goes to what looks done, for the person to say, `end` says that the thread is done, `go` goes to its session that is open, `resume` resumes the latest, `start`
// starts one, and `next` starts one for the step that the thread is at. `card` is the one that it is done to: a step
// that became a thread is started from the card of that thread, where `session` is open already, if there is one.
export type Move = { card: string } & (
  | { is: "check" | "end" | "start" }
  | { is: "go" | "resume"; session: string }
  | { is: "next"; session: string | null }
);

// What is said to be opening once a move is asked for: a session, or the card that one starts from. null when it opens none.
export function askedBy(move: Move): string | null {
  if (move.is === "check" || move.is === "end") return null;
  return ("session" in move && move.session) || move.card;
}

// What the person can say of a thread from the menu: only what makes sense from where it is, and that the yellow button
// doesn't say already. An epic goes on as long as those under it do: pausing it would change nothing that shows.
export function decisionsFor(card: Card, under: Card[], [first]: Move[]): Decision[] {
  const { status } = card,
    end: Decision[] = first?.is === "end" ? ["aside"] : ["done", "aside"];
  if (isClosed(card)) return ["active"];
  if (status === "paused") return ["active", ...end];
  if (isEpic({ card, under })) return end;
  return [status === "idea" ? "active" : "paused", ...end];
}

// Whether the menu offers to make a thread an epic, true, or no longer one, false. null for a closed one, and for one
// that is an epic whatever its card says.
export const canBeEpic = (card: Card, under: Card[]): boolean | null =>
  isClosed(card) || isOnlyAbove({ card, under }) ? null : card.type !== "epic";

type Known = Pick<Snapshot, "main" | "sessions">;
function openIn(card: Card, { main, sessions }: Known): string | null {
  const session = main[card.id];
  const is = session === undefined ? undefined : sessions[session]?.is;
  return session !== undefined && (is === "open" || is === "starting") ? session : null;
}

// Where the step that a thread is at is done: on its own card, or on that of the thread that the step became, and so
// on down. null when it has no step left.
function cardOfStep(card: Card, ways: Ways): Card | null {
  const above = new Set<string>();
  let at = card;
  for (let step = stepAt(ways.get(at.id) ?? null); step; step = stepAt(ways.get(at.id) ?? null)) {
    if (!step.card || above.has(step.card.id)) return at;
    above.add(at.id);
    at = step.card;
  }
  return at === card ? null : at;
}

export function movesOf(card: Card, kind: Kind, ways: Ways, now: Known): Move[] {
  const moves = sessionMovesOf(card, kind, ways, now);
  // The thread is yellow for that alone: its yellow button leads there, and not away from the page.
  return kind === "claimed" ? [{ is: "check", card: card.id }, ...moves] : moves;
}
function sessionMovesOf(card: Card, kind: Kind, ways: Ways, now: Known): Move[] {
  const session = now.main[card.id],
    isOpen = openIn(card, now) !== null,
    there: Move[] =
      session === undefined ? [] : [{ is: isOpen ? "go" : "resume", card: card.id, session }];
  if (isOver(card, ways.get(card.id) ?? null) && kind !== "busy")
    return [{ is: "end", card: card.id }, ...there];
  const place = isClosedKind(kind) ? null : cardOfStep(card, ways);
  if (place) {
    // Its own session that is open is what `there` leads to.
    const next: Move = {
      is: "next",
      card: place.id,
      session: place === card ? null : openIn(place, now),
    };
    // What Claude asks is answered where it was asked: a new session wouldn't have what led to it.
    return isOpen || card.asks ? [...there, next] : [next, ...there];
  }
  if (there.length) return there;
  return kind === "epic" || isClosedKind(kind) ? [] : [{ is: "start", card: card.id }];
}
