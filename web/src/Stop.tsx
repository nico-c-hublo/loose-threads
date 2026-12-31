// A thread to go back to, as the stop of a line: its title, and what it is at.
import { daysBetween } from "../../src/dates.ts";
import type { Card } from "../../src/card.ts";
import { Ring } from "./Knot.tsx";
import { useKindName } from "./kind.ts";
import type { Placed } from "./resume.ts";
import { useWords } from "./words.ts";

// What a thread is at, when someone is to move. null for the others.
export function useTurn(): (thread: Placed, today: string) => string | null {
  const { web } = useWords();
  return ({ card, kind }, today) => {
    if (kind === "busy") return web.working;
    if (kind === "waiting") return web.waits(daysBetween(card.date, today));
    return kind === "complete" || kind === "claimed" ? web.kinds[kind] : null;
  };
}
// The same, where a thread that waits for nobody can be too.
export function useStand(): (thread: Placed, today: string) => string {
  const turn = useTurn(),
    nameOf = useKindName();
  return (thread, today) => turn(thread, today) ?? nameOf(thread.kind);
}

type Shown = {
  card: Card;
  said: string;
  of?: string; // its project, for those who don't see which row it is on
  isChosen?: boolean;
  onClick: (gesture: { detail: number }) => void;
};
export const StopButton = ({ card, said, of, isChosen = false, onClick }: Shown) => (
  <button className="stop" aria-current={isChosen || undefined} onClick={onClick}>
    <i className="dot" aria-hidden="true">
      <Ring card={card.id} />
    </i>
    {/* On a row whose height is that of another, a long title is cut. */}
    <b title={of === undefined ? undefined : card.title}>{card.title}</b>
    <small>{said}</small>
    {of !== undefined && <span className="unseen">, {of}</span>}
  </button>
);
