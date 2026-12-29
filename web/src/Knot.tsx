// The sign of what a thread is.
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

export function Knot({ kind }: { kind: Kind }) {
  const Icon = ICONS[kind];
  return (
    <span className={`knot ${kind}`} aria-hidden="true">
      <Icon strokeWidth={2.5} />
    </span>
  );
}
