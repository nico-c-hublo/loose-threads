// The sign of what a thread is: its shape says the type, its color and its icon the kind.
import {
  Check,
  Ellipsis,
  Layers,
  Lightbulb,
  MessageCircleQuestionMark,
  Moon,
  Pause,
  SquareTerminal,
} from "lucide-react";
import type { Card } from "../../src/card.ts";
import { isTask } from "./kind.ts";
import type { Kind } from "./kind.ts";

const ICONS = {
  waiting: MessageCircleQuestionMark,
  busy: SquareTerminal,
  active: Ellipsis,
  umbrella: Layers,
  idea: Lightbulb,
  dormant: Moon,
  paused: Pause,
  done: Check,
} satisfies Record<Kind, unknown>;

export function Knot({ kind, card }: { kind: Kind; card?: Pick<Card, "type"> }) {
  const Icon = ICONS[kind];
  return (
    <span className={`knot ${kind}${card && isTask(kind, card) ? " task" : ""}`} aria-hidden="true">
      <Icon strokeWidth={2.5} />
    </span>
  );
}
