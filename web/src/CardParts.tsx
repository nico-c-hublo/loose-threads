// The parts of a card, which each say something of the thread.
import type { ReactNode } from "react";
import type { Card } from "../../src/card.ts";
import { isDay } from "../../src/dates.ts";
import type { Kinds } from "./kind.ts";
import { NamedKnot } from "./Knot.tsx";
import { useLight } from "./motion.ts";
import { Said } from "./Said.tsx";
import { useNote } from "./SessionButton.tsx";
import type { Going } from "./SessionButton.tsx";
import { useDay, useWords } from "./words.ts";

// `name` is what the styles call it, to put it in its place.
type Titled = { name: string; title: string; count?: ReactNode; children?: ReactNode };
// What Claude keeps up to date. `said` tells when it changes, and there is nothing to show without it.
export function Kept({
  card,
  name,
  title,
  count,
  said,
  children,
}: Titled & { card: Card; said: string }) {
  const part = useLight<HTMLElement>(card.id, said);
  return (
    said && (
      <section ref={part} className={name}>
        <h3>
          {title} {count}
        </h3>
        {children ?? (
          <p>
            <Said text={said} />
          </p>
        )}
      </section>
    )
  );
}

export function Sessions({
  card,
  now,
  opening,
  show,
}: Pick<Going, "card" | "now" | "opening" | "show">) {
  const { web, panel } = useWords(),
    day = useDay(),
    note = useNote(now);
  return (
    card.sessions.length > 0 && (
      <section className="runs">
        <h3>{panel.sessions}</h3>
        <ul className="sessions">
          {card.sessions.map((session) => {
            const { id, date, machine, title } = session,
              known = now.sessions[id],
              state = known?.is === "starting" ? "open" : known?.is,
              isBusy = (known?.is === "open" || known?.is === "away") && known.busy,
              ranOn = known?.is === "away" ? "" : machine, // the note names it
              about = [isDay(date) ? day(date) : date, ranOn, note(session)].filter(Boolean),
              // The large button may be out of sight: what was asked for is said here.
              does =
                opening === id ? panel.opening : state === "open" ? web.goToOne : web.resumeOne;
            return (
              <li key={id}>
                <span>{title}</span>
                {state !== "lost" && state !== "away" && (
                  <button
                    className="link"
                    aria-label={`${does}, ${title}`}
                    aria-disabled={opening !== null}
                    onClick={() => show(id)}
                  >
                    {does}
                  </button>
                )}
                <small className={isBusy ? "busy" : state}>{about.join(" · ")}</small>
              </li>
            );
          })}
        </ul>
      </section>
    )
  );
}

type Linked = { title: string; cards: Card[]; kinds: Kinds; select: (id: string) => void };
export const Links = ({ title, cards, kinds, select }: Linked) =>
  cards.length > 0 && (
    <section className="related">
      <h3>{title}</h3>
      <ul className="links">
        {cards.map((card) => (
          <li key={card.id}>
            <NamedKnot kind={kinds.get(card.id) ?? card.status} card={card} />
            <button className="link" onClick={() => select(card.id)}>
              {card.title}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
