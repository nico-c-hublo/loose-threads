// What the phone can do about the sessions of a thread: go on with the one that is open in the app of Claude, have another
// one be there, or start one.
// This module draws nothing.
import type { Card } from "../../../src/card.ts";
import { addressInApp } from "../../../src/snapshot.ts";
import type { OpenNow, PhoneSnapshot } from "../../../src/snapshot.ts";
import { spotOf } from "../../../src/tree.ts";
import { isClosedKind } from "../kind.ts";
import type { Placed } from "../resume.ts";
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

// The session that can go on in the app of Claude once the computer is asked for it: one that is open there without Remote
// Control, or else the latest that it can resume. null when one can be gone to already, or is on its way, and when the
// notebook lets a phone start nothing. `isFirst` when it is the first thing to do with the thread, as on the other page.
export type Resumed = { session: string; isFirst: boolean };
export function resumedOf(card: Card, { now, kinds, ways }: Seen): Resumed | null {
  const { main = {}, sessions } = now,
    session = main[card.id],
    open = openOf(card, sessions);
  if (session === undefined || (open && open.is !== "not in app")) return null;
  if (open && sessions[session]?.is !== "open") return null; // it is open on another machine, where the thread went on
  const kind = kinds.get(card.id) ?? card.status,
    first = movesOf(card, kind, ways, { main, sessions }).find(({ is }) => is !== "check");
  return {
    session,
    isFirst: !isClosedKind(kind) && (first?.is === "go" || first?.is === "resume"),
  };
}

// The card that a session starts from: that of the thread or, when the step that it is at became a thread, of that one. null
// where there is nothing to start, as in a thread that is done, or when the notebook starts none from a phone.
// `isFirst` when it is the first thing to do with the thread.
export type Start = { card: Card; on: string; isFirst: boolean };
export function startOf(card: Card, seen: Seen): Start | null {
  const { now, kinds, ways } = seen,
    kind = kinds.get(card.id) ?? card.status,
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
    isFirst:
      kind !== "complete" &&
      (open === null || open.is === "not in app") &&
      !resumedOf(card, seen)?.isFirst,
  };
}

// The sessions that are open now, each with its thread, null when it is on no card. Those that wait for the person come first:
// Claude asks something before it goes on, or has asked it at the end of its reply, as the card says. Then those in which Claude
// works, and the others.
export type Live = { session: OpenNow; thread: Placed | null };
export type Group = "yours" | "busy" | "rests";
export const GROUPS: readonly Group[] = ["yours", "busy", "rests"];
export function liveIn({ now, kinds, trees }: Seen): Record<Group, Live[]> {
  const running = now.running ?? [],
    groups: Record<Group, Live[]> = { yours: [], busy: [], rests: [] };
  const byTime = (a: OpenNow, b: OpenNow): number => (a.since ?? Infinity) - (b.since ?? Infinity);
  for (const session of running.toSorted(byTime)) {
    const card = now.cards.find(({ sessions }) => sessions.some(({ id }) => id === session.id)),
      kind = card && (kinds.get(card.id) ?? card.status),
      // What the card asks was asked in the latest one.
      latest = card?.sessions.find(({ id }) => running.some((one) => one.id === id)),
      isAsked = session.is === "rests" && kind === "waiting" && latest?.id === session.id;
    groups[
      session.is === "asks" || isAsked ? "yours" : session.is === "rests" ? "rests" : "busy"
    ].push({
      session,
      thread:
        card && kind ? { card, kind, project: spotOf(trees, card.id)?.project ?? null } : null,
    });
  }
  // Those that wait come the oldest first. At rest, the last one that was left is the likeliest to be looked for.
  groups.rests.reverse();
  return groups;
}
