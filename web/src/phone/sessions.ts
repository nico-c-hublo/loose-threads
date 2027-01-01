// What the phone can do about the sessions of a thread: go on with the one that is open in the app of Claude, or start one.
// This module draws nothing.
import type { Card } from "../../../src/card.ts";
import { addressInApp } from "../../../src/snapshot.ts";
import type { PhoneSnapshot } from "../../../src/snapshot.ts";
import { movesOf } from "../moves.ts";
import type { Seen } from "./lists.ts";

// The one that is open, on the machine named. Only the app of Claude can show it on a phone, and Remote Control puts it there.
export type OpenOne =
  | { is: "in app"; on: string; address: string }
  | { is: "starting"; on: string }
  | { is: "not in app"; on: string };
// The latest of those that can be gone to or that are on their way, or else the latest.
export function openOf(card: Card, sessions: PhoneSnapshot["sessions"]): OpenOne | null {
  const open = card.sessions.flatMap(({ id, machine }): OpenOne[] => {
    const state = sessions[id];
    if (state?.is === "starting") return [{ is: "starting", on: machine }];
    if (state?.is !== "open" && state?.is !== "away") return [];
    const on = state.is === "away" ? state.on : machine;
    return state.inApp
      ? [{ is: "in app", on, address: addressInApp(state.inApp) }]
      : [{ is: "not in app", on }];
  });
  return open.find(({ is }) => is !== "not in app") ?? open[0] ?? null;
}

// The card that a session starts from: that of the thread or, when the step that it is at became a thread, of that one. null
// where there is nothing to start, as in a thread that is done, or when the notebook starts none from a phone.
// `isFirst` when it is the first thing to do with the thread.
export type Start = { card: Card; on: string; isFirst: boolean };
export function startOf(card: Card, { now, kinds, ways }: Seen): Start | null {
  const kind = kinds.get(card.id) ?? card.status,
    moves = movesOf(card, kind, ways, { main: {}, sessions: {} }),
    move = moves.find(({ is }) => is === "start" || is === "next"),
    from = now.cards.find(({ id }) => id === move?.card);
  // A thread whose steps are all done can go on all the same.
  const its = from ?? (kind === "complete" ? card : undefined);
  if (!its || !now.startsOn) return null;
  const open = openOf(card, now.sessions);
  return {
    card: its,
    on: now.startsOn,
    isFirst: kind !== "complete" && (open === null || open.is === "not in app"),
  };
}
