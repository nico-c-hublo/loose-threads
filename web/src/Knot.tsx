// The sign of what a thread is: its shape says the type, its color the kind, and its icon the kind too or, when there is
// nothing more to say of it than that it is in progress, the type.
import {
  Bug,
  Check,
  Compass,
  FilePen,
  Flag,
  Hammer,
  Layers,
  Lightbulb,
  MessageCircleQuestionMark,
  Minus,
  Moon,
  Pause,
  SquareCheck,
  SquareTerminal,
} from "lucide-react";
import type { Card, Type } from "../../src/card.ts";
import { useCalls } from "./calls.ts";
import { shapeOf, useKindName } from "./kind.ts";
import type { Kind } from "./kind.ts";

// What a thread can be for, in the order of the menus. A card that has no type is an exploration.
export const TYPE_ICONS = {
  exploration: Compass,
  build: Hammer,
  bug: Bug,
  epic: Layers,
} satisfies Record<Type | "exploration", unknown>;
export const ICONS = {
  waiting: MessageCircleQuestionMark,
  complete: Flag,
  claimed: SquareCheck,
  sketched: FilePen,
  busy: SquareTerminal,
  epic: Layers,
  idea: Lightbulb,
  dormant: Moon,
  paused: Pause,
  done: Check,
  aside: Minus,
} satisfies Record<Exclude<Kind, "active">, unknown>;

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
  const type = card?.type ?? "exploration",
    isOfType = kind === "active" || (kind === "idea" && type === "bug"),
    Icon = isOfType ? TYPE_ICONS[type] : ICONS[kind];
  return (
    <span
      className={["knot", kind, card && shapeOf(kind, card)].filter(Boolean).join(" ")}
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
