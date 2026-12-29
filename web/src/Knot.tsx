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
  SquareTerminal,
} from "lucide-react";
import type { Card } from "../../src/card.ts";
import { useCalls } from "./calls.ts";
import { isTask } from "./kind.ts";
import type { Kind } from "./kind.ts";

const ICONS = {
  waiting: MessageCircleQuestionMark,
  complete: Flag,
  busy: SquareTerminal,
  active: Ellipsis,
  epic: Layers,
  idea: Lightbulb,
  dormant: Moon,
  paused: Pause,
  done: Check,
  aside: Minus,
} satisfies Record<Kind, unknown>;

// Drawn once around the sign of a thread that becomes the person's to move.
export function Ring({ card }: { card: string }) {
  return useCalls().has(card) && <i className="ring" />;
}
export function Knot({ kind, card }: { kind: Kind; card?: Pick<Card, "id" | "type"> }) {
  const Icon = ICONS[kind];
  return (
    <span className={`knot ${kind}${card && isTask(kind, card) ? " task" : ""}`} aria-hidden="true">
      <Icon strokeWidth={2.5} />
      {card && <Ring card={card.id} />}
    </span>
  );
}
