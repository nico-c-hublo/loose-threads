// What can be done with a thread: a yellow button, and what else there is beside it.
import type { RefObject } from "react";
import type { Card, Decision, Priority, Session, Type } from "../../src/card.ts";
import type { Snapshot } from "../../src/snapshot.ts";
import { stepAt } from "../../src/steps.ts";
import type { Left, Way } from "../../src/steps.ts";
import { unmarked } from "./blocks.ts";
import { askedBy } from "./moves.ts";
import type { Move } from "./moves.ts";
import { Others } from "./Others.tsx";
import type { Asking } from "./Others.tsx";
import { useDay, useWords } from "./words.ts";

export type Going = {
  card: Card;
  now: Snapshot;
  moves: Move[];
  act: (move: Move) => void;
  edit: () => void; // opens the card in the person's editor
  decisions: Decision[]; // that the menu offers
  decide: (status: Decision, back?: () => void) => void;
  left: Left[]; // what is left over in the thread
  settle: () => void; // opens the window for it
  prioritize: (place: Priority | null) => void;
  canHaveType: boolean; // whether the menu offers to say what the thread is for
  setType: (type: Type | null) => void;
  sayDoneIn: Asking;
  moveElsewhere: Asking;
  noteUnder: Asking;
  sketch: (() => void) | null; // has Claude put the card in order
  show: (session: string) => void;
  opening: string | null; // what was asked for, until its tab is there: a session, a card to start one from, the editor
};

// What there is to say of a session: that it is open, that it goes away soon, or why it can't be resumed.
export function useNote(now: Snapshot): (session: Session) => string {
  const { web, panel } = useWords(),
    day = useDay();
  return ({ id, machine }) => {
    const state = now.sessions[id];
    switch (state?.is) {
      case "starting":
        return web.isOpen;
      case "open":
        return state.busy ? web.working : web.isOpen;
      case "away":
        return state.busy ? web.workingOn(state.on) : web.isOpenOn(state.on);
      case "closed":
        return state.until ? panel.until(day(state.until)) : "";
      case "lost":
        return panel.why[state.why](machine);
      case undefined:
        return "";
    }
  };
}

// A move, as a button that says what it does.
type Moving = Pick<Going, "card" | "act" | "opening"> & { move: Move; className: string };
export function MoveButton({ move, className, card, act, opening }: Moving) {
  const { web, panel } = useWords(),
    opens = askedBy(move);
  const nameOf = (): string => {
    if (opens !== null && opens === opening) return panel.opening;
    switch (move.is) {
      case "check":
        return web.check;
      case "end":
        return web.end;
      case "start":
        return card.sessions.length ? web.newSession : panel.start;
      case "next":
        return move.session === null ? web.next : web.goToStep;
      case "go":
        return web.goTo;
      case "resume":
        return web.resumeLatest;
    }
  };
  return (
    <button
      className={className}
      aria-disabled={opens !== null && opening !== null}
      onClick={() => act(move)}
    >
      {nameOf()}
    </button>
  );
}

type Shown = Omit<Going, "show" | "left" | "settle"> & {
  way: Way | null;
  look: "main" | "link"; // of the first move
  box: RefObject<HTMLDivElement | null>;
};
export function SessionButton(shown: Shown) {
  const { web, panel } = useWords(),
    { box, look, card, way, now, moves, act, opening, ...rarer } = shown,
    note = useNote(now),
    [first, ...others] = moves,
    [latest] = card.sessions,
    step = stepAt(way),
    startsHere = moves.some(
      (move) => (move.is === "start" || move.is === "next") && move.card === card.id,
    );
  const acting = { card, act, opening };
  // Which step it is for, why it starts a new one rather than resume the latest, or that the one it resumes goes away soon.
  const resumed = card.sessions.find((one) => first?.is === "resume" && one.id === first.session);
  function saidOf(): string {
    if (resumed) return note(resumed);
    if (first?.is === "next" && step) return web.forStep(unmarked(step.name));
    return first?.is === "start" && latest ? web.latest(note(latest)) : "";
  }
  const said = saidOf();
  return (
    <div ref={box} className="go">
      {first && <MoveButton move={first} className={look} {...acting} />}
      <span className="rest">
        {others.map((move) => (
          <MoveButton key={move.is} move={move} className="link" {...acting} />
        ))}
        <Others
          card={card}
          cards={now.cards}
          start={startsHere ? null : () => act({ is: "start", card: card.id })}
          {...rarer}
        />
      </span>
      {/* What was asked for in the menu, or from the list of the sessions, has no button here to say it. */}
      {opening !== null && !moves.some((move) => askedBy(move) === opening) && (
        <span className="wait">{panel.opening}</span>
      )}
      {said && <small>{said}</small>}
    </div>
  );
}
