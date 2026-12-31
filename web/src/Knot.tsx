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
import { isBuild, useKindName } from "./kind.ts";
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
type Signed = { kind: Kind; card?: Pick<Card, "id" | "type">; title?: string };
export function Knot({ kind, card, title }: Signed) {
  const Icon = ICONS[kind];
  return (
    <span
      className={`knot ${kind}${card && isBuild(kind, card) ? " build" : ""}`}
      aria-hidden="true"
      title={title}
    >
      <Icon strokeWidth={2.5} />
      {card && <Ring card={card.id} />}
    </span>
  );
}
// Where there is no legend, the sign says what it means under the pointer, and to those who listen to the page.
export function NamedKnot({ kind, card }: Required<Omit<Signed, "title">>) {
  const name = useKindName()(kind, card);
  return (
    <>
      <Knot {...{ kind, card }} title={name} />
      <span className="unseen">{name}, </span>
    </>
  );
}
