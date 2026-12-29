// How far a thread is in its plan: the steps of its card, in their order, and the one it is at. This module has no
// Node: the web interface uses it too.
import type { Card, Step } from "./card.ts";

// `card` is the thread that the step became, null when it is only a line or when that thread is gone.
export type Stage = Step & { card: Card | null };
// `at` is the first step that isn't done, and as many as there are once they all are.
export type Way = { steps: Stage[]; at: number };

// null for a thread without steps. A step that became a thread is done when that thread is, whatever its box says:
// written in two places, one of them would end up wrong. One whose thread was set aside is no longer in the plan, as a
// step that is set aside on the card.
export function wayOf({ id, steps: written }: Card, cards: Card[]): Way | null {
  const steps = written.flatMap((step): Stage[] => {
    const card = cards.find((one) => one.id === step.thread && one.id !== id) ?? null;
    if (!card) return [{ ...step, card, name: step.name || (step.thread ?? "") }];
    const { status, title } = card;
    return status === "aside"
      ? []
      : [{ ...step, card, name: step.name || title, done: status === "done" }];
  });
  if (!steps.length) return null;
  const at = steps.findIndex(({ done }) => !done);
  return { steps, at: at < 0 ? steps.length : at };
}
// Of every thread that has steps, by the id of its card.
export type Ways = ReadonlyMap<string, Way>;
export const waysOf = (cards: Card[]): Ways =>
  new Map(
    cards.flatMap((card) => {
      const way = wayOf(card, cards);
      return way ? [[card.id, way] as const] : [];
    }),
  );
// The step of another thread that this one became, and the card that has it. null when there is none.
export function originOf({ id }: Card, cards: Card[]): { step: Stage; card: Card } | null {
  for (const card of cards) {
    const step = wayOf(card, cards)?.steps.find((one) => one.card?.id === id);
    if (step) return { step, card };
  }
  return null;
}
// All the steps are done: it is for the person to say that the thread is too.
export const isAtEnd = (way: Way | null): boolean => way !== null && way.at === way.steps.length;
// The one it is at, null when there are no steps or when they are all done.
export const stepAt = (way: Way | null): Stage | null => way?.steps[way.at] ?? null;
