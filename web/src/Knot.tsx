// The sign of what a thread is: its shape says the type, its color and its icon the kind.
import {
  Check,
  Ellipsis,
  Flag,
  Layers,
  Lightbulb,
  MessageCircleQuestionMark,
  Minus,
  Moon,
  Pause,
  SquareCheck,
  SquareTerminal,
} from "lucide-react";
import type { Card } from "../../src/card.ts";
import { useCalls } from "./calls.ts";
import { isBuild } from "./kind.ts";
import type { Kind } from "./kind.ts";

const ICONS = {
  waiting: MessageCircleQuestionMark,
  complete: Flag,
  claimed: SquareCheck,
  busy: SquareTerminal,
  active: Ellipsis,
  epic: Layers,
  idea: Lightbulb,
  dormant: Moon,
  paused: Pause,
  done: Check,
  aside: Minus,
} satisfies Record<Kind, unknown>;

// Drawn once around the sign of a thread that starts to wait for the person, or is complete.
export function Ring({ card }: { card: string }) {
  return useCalls().has(card) && <i className="ring" />;
}
// In front of what Claude asks, the sign that the thread has in the tree. It is yellow only when the answer is awaited:
// a thread that is dormant, paused or closed can still have a question.
export function AskSign({ kind }: { kind: Kind }) {
  return (
    <span className={`knot ${kind === "waiting" ? kind : "asked"}`} aria-hidden="true">
      <MessageCircleQuestionMark strokeWidth={2.5} />
    </span>
  );
}
export function Knot({ kind, card }: { kind: Kind; card?: Pick<Card, "id" | "type"> }) {
  const Icon = ICONS[kind];
  return (
    <span
      className={`knot ${kind}${card && isBuild(kind, card) ? " build" : ""}`}
      aria-hidden="true"
    >
      <Icon strokeWidth={2.5} />
      {card && <Ring card={card.id} />}
    </span>
  );
}
