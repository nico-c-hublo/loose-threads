// Everything a card holds, in its window. The button that goes to the session stays in sight.
import { useEffect, useLayoutEffect, useRef } from "react";
import type { ReactNode } from "react";
import type { Card } from "../../src/card.ts";
import { isDay } from "../../src/dates.ts";
import type { Spot } from "../../src/tree.ts";
import { Drift } from "./CardView.tsx";
import type { Part } from "./CardView.tsx";
import { useKindName } from "./kind.ts";
import type { Kinds } from "./kind.ts";
import { Knot } from "./Knot.tsx";
import { useFadeIn, useLight } from "./motion.ts";
import { Facts, Lines, Said } from "./Said.tsx";
import { SessionButton, useNote } from "./SessionButton.tsx";
import type { Going } from "./SessionButton.tsx";
import { Tasks } from "./Tasks.tsx";
import { useDay, useWords } from "./words.ts";

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section>
    <h3>{title}</h3>
    {children}
  </section>
);
// What Claude keeps up to date. `said` tells when it changes, and there is nothing to show without it.
type Told = { card: Card; title: string; said: string; children?: ReactNode };
function Kept({ card, title, said, children }: Told) {
  const part = useLight<HTMLDivElement>(card.id, said);
  return (
    said && (
      <div ref={part}>
        <Section title={title}>
          {children ?? (
            <p>
              <Said text={said} />
            </p>
          )}
        </Section>
      </div>
    )
  );
}

function Sessions({ card, now, opening, show }: Going) {
  const { web } = useWords(),
    day = useDay(),
    note = useNote(now);
  return (
    <ul className="sessions">
      {card.sessions.map((session) => {
        const { id, date, machine, title } = session,
          state = now.sessions[id]?.is,
          about = [isDay(date) ? day(date) : date, machine, note(session)].filter(Boolean);
        return (
          <li key={id}>
            <span>{title}</span>
            {state !== "lost" && (
              <button
                className="link"
                aria-label={`${state === "open" ? web.goToOne : web.resumeOne}, ${title}`}
                aria-disabled={opening !== null}
                onClick={() => show(id)}
              >
                {state === "open" ? web.goToOne : web.resumeOne}
              </button>
            )}
            <small className={state}>{about.join(" · ")}</small>
          </li>
        );
      })}
    </ul>
  );
}

type Named = {
  title: string;
  cards: Card[];
  kinds: Kinds;
  select: (id: string) => void;
};
const Links = ({ title, cards, kinds, select }: Named) =>
  cards.length > 0 && (
    <Section title={title}>
      <ul className="links">
        {cards.map((card) => (
          <li key={card.id}>
            <Knot kind={kinds.get(card.id) ?? card.status} card={card} />
            <button className="link" onClick={() => select(card.id)}>
              {card.title}
            </button>
          </li>
        ))}
      </ul>
    </Section>
  );

type Shown = Going &
  Pick<Named, "kinds" | "select"> & {
    spot: Spot;
    choose: (project: string | null) => void;
    part: Part;
  };
export function WholeCard({ spot, kinds, select, choose, part, ...going }: Shown) {
  const { web, panel, cli } = useWords(),
    day = useDay(),
    nameOf = useKindName(),
    { card, now } = going,
    box = useRef<HTMLDivElement>(null),
    sessions = useRef<HTMLDivElement>(null),
    tasks = useRef<HTMLDivElement>(null),
    kind = kinds.get(card.id) ?? card.status;
  // Another card is read from its start.
  useLayoutEffect(() => {
    box.current?.scrollTo(0, 0); // returns a promise in Chrome, which React would call to clean up
  }, [card.id]);
  useFadeIn(box, card.id);
  // The arrows scroll it, and Enter opens nothing by surprise.
  useEffect(() => {
    box.current?.focus();
    if (part === "sessions") sessions.current?.scrollIntoView({ block: "nearest" });
    if (part === "tasks") tasks.current?.scrollIntoView();
  }, [part]);
  const links = { kinds, select };
  return (
    <div ref={box} className="whole" tabIndex={-1}>
      <nav>
        <button className="plain" onClick={() => choose(spot.project?.id ?? null)}>
          {spot.project?.title ?? cli.noProject}
        </button>
        {spot.above.map((one) => (
          <span key={one.id}>
            {" › "}
            <button className="plain" onClick={() => select(one.id)}>
              {one.title}
            </button>
          </span>
        ))}
      </nav>
      <h2>{card.title}</h2>
      <p className="standing">
        <Knot kind={kind} card={card} />
        {nameOf(kind, card)}, {day(card.date)}
      </p>
      {kind !== "umbrella" && <SessionButton {...going} />}
      <div className="parts">
        <div className="said">
          <Kept card={card} title={panel.asks} said={card.asks}>
            <p className="lead">
              <Said text={card.asks} />
            </p>
          </Kept>
          <Kept card={card} title={panel.where} said={card.where} />
          <div ref={tasks}>
            <Kept
              card={card}
              title={panel.todo}
              said={[...card.todo, "", ...card.done].join("\n").trim()}
            >
              <Tasks todo={card.todo} done={card.done} />
            </Kept>
          </div>
          <Kept card={card} title={panel.blocked} said={card.blocked} />
          <Kept card={card} title={panel.question} said={card.question} />
          <Kept card={card} title={panel.known} said={card.known.join("\n")}>
            <Facts facts={card.known} />
          </Kept>
          {card.notes.map(({ title, lines }, n) => (
            <Section key={n} title={title}>
              <Lines lines={lines} />
            </Section>
          ))}
        </div>
        <div className="around">
          {card.sessions.length > 0 && (
            <div ref={sessions}>
              <Section title={panel.sessions}>
                <Sessions {...going} />
              </Section>
            </div>
          )}
          <Links
            title={cli.needs}
            cards={now.cards.filter(({ id }) => card.needs.includes(id))}
            {...links}
          />
          <Links
            title={cli.neededBy}
            cards={now.cards.filter((other) => other.needs.includes(card.id))}
            {...links}
          />
          <Links title={web.under} cards={spot.under} {...links} />
          {(card.dir || card.branch) && (
            <Section title={web.folder}>
              <p>{card.dir}</p>
              {card.branch && <p className="small">{card.branch}</p>}
              <Drift card={card} now={now} />
            </Section>
          )}
        </div>
      </div>
    </div>
  );
}
