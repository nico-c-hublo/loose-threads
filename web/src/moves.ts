// What the person can do with a thread from its card, the first in yellow and the others beside it.
import type { Card } from "../../src/card.ts";
import type { Snapshot } from "../../src/snapshot.ts";
import type { Way } from "../../src/steps.ts";
import { isOver } from "./kind.ts";
import type { Kind } from "./kind.ts";

// To say that it is done, to go to its session that is open, to resume its latest, or to start one.
export type Move =
  | { is: "end" }
  | { is: "go"; session: string }
  | { is: "resume"; session: string }
  | { is: "start" };

type Known = Pick<Snapshot, "main" | "sessions">;
export function movesOf(card: Card, kind: Kind, way: Way | null, now: Known): Move[] {
  const session = now.main[card.id],
    isOpen = session !== undefined && now.sessions[session]?.is === "open",
    there: Move[] = session === undefined ? [] : [{ is: isOpen ? "go" : "resume", session }];
  if (isOver(card, way) && kind !== "busy") return [{ is: "end" }, ...there];
  if (there.length) return there;
  return kind === "epic" || kind === "done" ? [] : [{ is: "start" }];
}
