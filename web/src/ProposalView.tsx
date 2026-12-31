// A session that waits for the person to say where it goes: what it is about, where a model would put it, and what the person can make
// of it.
import { useLayoutEffect, useRef } from "react";
import { X } from "lucide-react";
import type { Card, Proposal } from "../../src/card.ts";
import { useComeIn } from "./motion.ts";
import { Said } from "./Said.tsx";
import { useDay, useWords } from "./words.ts";

type Shown = {
  proposal: Proposal;
  folder: string; // where the session ran
  card: Card | null; // the one that it may go on with
  place: string; // where a new thread would go, in the words of the page
  select: (card: string) => void;
  file: (card: string | null) => void;
  askThread: () => void;
  leaveOut: () => void;
  close: () => void; // on a narrow screen, where this is over the list
};
export function ProposalView(shown: Shown) {
  const { proposal, folder, card, place, select, file, askThread, leaveOut, close } = shown,
    { title, question, isSure, session } = proposal,
    { web, panel } = useWords(),
    day = useDay(),
    box = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    box.current?.scrollTo(0, 0); // returns a promise in Chrome, which React would call to clean up
  }, [session.id]);
  useComeIn(box, session.id);
  return (
    <article ref={box} className="card">
      <button className="cross" aria-label={panel.close} title={panel.close} onClick={close}>
        <X />
      </button>
      <div className="short">
        <h2>{title}</h2>
        <p className="done-in">
          <b>{web.whereToFile}</b>{" "}
          {card ? (
            <>
              {web.goesOnWith(isSure)}{" "}
              <button className="link" onClick={() => select(card.id)}>
                {card.title}
              </button>
            </>
          ) : (
            web.isNew(place, isSure)
          )}
        </p>
        {question && (
          <p className="lead">
            <Said text={question} />
          </p>
        )}
        <div className="go">
          <button className="main" onClick={() => file(card?.id ?? null)}>
            {card ? web.joinThis : web.makeThread}
          </button>
          <span className="rest">
            {card && (
              <button className="link" onClick={() => file(null)}>
                {web.makeThread}
              </button>
            )}
            <button className="link" aria-haspopup="dialog" onClick={askThread}>
              {web.joinOne(card !== null)}
            </button>
            <button className="link" onClick={leaveOut}>
              {web.leaveOut}
            </button>
          </span>
          <small>
            {web.ranIn(day(session.date), folder)}
            <br />
            {web.ifLeftOut}
          </small>
        </div>
      </div>
    </article>
  );
}
