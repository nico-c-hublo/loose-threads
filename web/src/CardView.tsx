// A card, and what can be done from it: these actions stay in sight, however long the card is.
import type { ReactNode } from "react";
import {
  Bookmark,
  Check,
  CircleQuestionMark,
  FolderTree,
  History,
  Hourglass,
  Lightbulb,
  ListTodo,
  MessageCircleQuestionMark,
  MessagesSquare,
  Square,
  SquareTerminal,
  TextAlignStart,
  TriangleAlert,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { Card, Session } from "../../src/card.ts";
import { isDay } from "../../src/dates.ts";
import type { Snapshot } from "../../src/snapshot.ts";
import { driftText } from "../../src/strings/index.ts";
import { isUmbrella } from "../../src/tree.ts";
import type { Spot } from "../../src/tree.ts";
import { Knot, standingNow } from "./Knot.tsx";
import { Facts, Lines, Said } from "./Said.tsx";
import { useDay, useWords } from "./words.ts";

type Shown = {
  card: Card;
  spot: Spot;
  now: Snapshot;
  opening: string | null; // the id of the session that was asked for, until it is there
  show: (session: string) => void;
  select: (card: string) => void;
  choose: (project: string | null) => void;
  close: () => void;
};

function Section({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon;
  title: string;
  children: ReactNode;
}) {
  return (
    <section>
      <h3>
        <Icon size={18} aria-hidden="true" />
        {title}
      </h3>
      {children}
    </section>
  );
}

// What there is to say of a session: that it is open, when it goes away, or why it can't be resumed.
function useNote(now: Snapshot): (session: Session) => string {
  const { web, panel } = useWords(),
    day = useDay();
  return ({ id, machine }) => {
    const state = now.sessions[id];
    switch (state?.is) {
      case "open":
        return state.busy ? web.working : web.isOpen;
      case "closed":
        return state.until ? panel.until(day(state.until)) : "";
      case "lost":
        return panel.why[state.why](machine);
      case undefined:
        return "";
    }
  };
}

function Sessions({ card, now, opening, show }: Pick<Shown, "card" | "now" | "opening" | "show">) {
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
            <small className={state}>{about.join(" · ")}</small>
            {state !== "lost" && (
              <button className="button" aria-disabled={opening !== null} onClick={() => show(id)}>
                {state === "open" ? <SquareTerminal size={16} /> : <History size={16} />}
                {state === "open" ? web.goToOne : web.resumeOne}
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

// To the session that is open, or else to the latest. Without one that can be, why.
function MainButton({
  card,
  now,
  opening,
  show,
}: Pick<Shown, "card" | "now" | "opening" | "show">) {
  const { web, panel } = useWords(),
    note = useNote(now),
    id = now.main[card.id],
    [latest] = card.sessions,
    main = card.sessions.find((session) => session.id === id);
  if (!main) return <p className="small">{latest ? note(latest) : web.noSession}</p>;
  const isOpen = now.sessions[main.id]?.is === "open",
    Icon = isOpen ? SquareTerminal : History;
  return (
    <button className="button main" aria-disabled={opening !== null} onClick={() => show(main.id)}>
      <Icon size={20} aria-hidden="true" />
      <span>{opening === main.id ? panel.opening : isOpen ? web.goTo : web.resumeLatest}</span>
      <small>{note(main) || now.folders[main.id]}</small>
    </button>
  );
}

function Links({ cards, now, select }: { cards: Card[]; now: Snapshot; select: Shown["select"] }) {
  return (
    <ul className="links">
      {cards.map((card) => (
        <li key={card.id}>
          <Knot standing={standingNow(card, now.today)} />
          <button className="link" onClick={() => select(card.id)}>
            {card.title}
          </button>
        </li>
      ))}
    </ul>
  );
}

export function CardView({ card, spot, now, opening, show, select, choose, close }: Shown) {
  const { web, panel, cli } = useWords(),
    day = useDay();
  const drift = now.drifts[card.id],
    needs = now.cards.filter(({ id }) => card.needs.includes(id)),
    neededBy = now.cards.filter((other) => other.needs.includes(card.id)),
    under = spot.under.map((one) => ({ card: one, under: [] })),
    standing = standingNow(card, now.today);
  const umbrella = isUmbrella({ card, under });
  return (
    <>
      <div className="actions" role="group" aria-label={web.actions}>
        {!umbrella && <MainButton {...{ card, now, opening, show }} />}
        <button
          className="button only"
          aria-label={panel.close}
          title={panel.close}
          onClick={close}
        >
          <X size={18} />
        </button>
      </div>
      <nav>
        <button className="link" onClick={() => choose(spot.project?.id ?? null)}>
          {spot.project?.title ?? cli.noProject}
        </button>
        {spot.above.map((one) => (
          <span key={one.id}>
            {" › "}
            <button className="link" onClick={() => select(one.id)}>
              {one.title}
            </button>
          </span>
        ))}
      </nav>
      <h2>{card.title}</h2>
      <p className="standing">
        <Knot standing={standing} umbrella={umbrella} />
        {umbrella ? web.umbrella : panel.standing[standing]}, {day(card.date)}
      </p>
      {card.question && (
        <p>
          <Said text={card.question} />
        </p>
      )}
      {(card.dir || card.branch) && (
        <p className="small place">{[card.dir, card.branch].filter(Boolean).join(" · ")}</p>
      )}
      {drift && (
        <p className="drift">
          <TriangleAlert size={16} aria-hidden="true" />
          {driftText(panel, card.branch ?? "", drift)}
        </p>
      )}
      {card.asks && (
        <section className={standing === "waiting" ? "asks" : ""}>
          <h3>
            <MessageCircleQuestionMark size={18} aria-hidden="true" />
            {panel.asks}
          </h3>
          <p>
            <Said text={card.asks} />
          </p>
        </section>
      )}
      {card.where && (
        <Section icon={Bookmark} title={panel.where}>
          <p>
            <Said text={card.where} />
          </p>
        </Section>
      )}
      {card.todo.length + card.done.length > 0 && (
        <Section icon={ListTodo} title={panel.todo}>
          <ul className="tasks">
            {card.todo.map((task) => (
              <li key={task}>
                <Square size={16} aria-hidden="true" />
                <span>
                  <Said text={task} />
                </span>
              </li>
            ))}
            {card.done.map((task) => (
              <li key={task} className="done">
                <Check size={16} aria-hidden="true" />
                <span>
                  <Said text={task} />
                </span>
              </li>
            ))}
          </ul>
        </Section>
      )}
      {card.blocked && (
        <Section icon={Hourglass} title={panel.blocked}>
          <p>
            <Said text={card.blocked} />
          </p>
        </Section>
      )}
      {needs.length > 0 && (
        <Section icon={Hourglass} title={cli.needs}>
          <Links cards={needs} now={now} select={select} />
        </Section>
      )}
      {neededBy.length > 0 && (
        <Section icon={CircleQuestionMark} title={cli.neededBy}>
          <Links cards={neededBy} now={now} select={select} />
        </Section>
      )}
      {spot.under.length > 0 && (
        <Section icon={FolderTree} title={web.under}>
          <Links cards={spot.under} now={now} select={select} />
        </Section>
      )}
      {card.sessions.length > 0 && (
        <Section icon={MessagesSquare} title={panel.sessions}>
          <Sessions {...{ card, now, opening, show }} />
        </Section>
      )}
      {card.known.length > 0 && (
        <Section icon={Lightbulb} title={panel.known}>
          <Facts facts={card.known} />
        </Section>
      )}
      {card.notes.map(({ title, lines }, n) => (
        <Section key={n} icon={TextAlignStart} title={title}>
          <Lines lines={lines} />
        </Section>
      ))}
    </>
  );
}
