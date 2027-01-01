// A card on the phone: what it takes to know where the thread is, to tick what is done, and to answer what a model says of
// it. What is only to be read is folded.
import { useState } from "react";
import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { isClosed, keyOf } from "../../../src/card.ts";
import type { Card, Tickable } from "../../../src/card.ts";
import { isDay } from "../../../src/dates.ts";
import { isNotes, notedIn } from "../../../src/noted.ts";
import { countLeft } from "../../../src/steps.ts";
import type { Stage } from "../../../src/steps.ts";
import { spotOf } from "../../../src/tree.ts";
import { unmarked } from "../blocks.ts";
import { ClaimNote } from "../ClaimNote.tsx";
import { claimOf } from "../claims.ts";
import type { Claims } from "../claims.ts";
import { AskSign, NamedKnot } from "../Knot.tsx";
import { Facts, Lines, Said } from "../Said.tsx";
import { useStand } from "../Stop.tsx";
import { useDay, useWords } from "../words.ts";
import type { Doing } from "./doing.ts";
import type { Seen } from "./lists.ts";
import { goTo } from "./going.ts";
import { Waiting } from "./Stop.tsx";
import { say } from "./toast.ts";
import type { Unsent } from "./unsent.ts";

type Ticked = (what: Tickable, done: boolean) => Promise<boolean>;
type Line = { text: string; what: Tickable; done: boolean; claims: Claims; tick: Ticked };
// The whole line is the box: a finger is large. A link in it can be pressed all the same.
function TickLine({ text, what, done, claims, tick }: Line) {
  const [asked, ask] = useState<boolean | null>(null); // shown before it is written: the network takes its time
  return (
    <li>
      <div className="task">
        <button
          role="checkbox"
          aria-checked={asked ?? done}
          aria-label={unmarked(text)}
          onClick={() => {
            if (asked !== null) return;
            ask(!done);
            void tick(what, !done).finally(() => ask(null));
          }}
        >
          <Check aria-hidden="true" strokeWidth={3} />
        </button>
        <span>
          <Said text={text} />
        </span>
      </div>
      <ClaimNote claim={claimOf(claims, what, done)} {...claims} />
    </li>
  );
}

type Listed = { todo: string[]; done: string[]; of: string | null; claims: Claims; tick: Ticked };
function TaskLines({ todo, done, of, claims, tick }: Listed) {
  const { phone } = useWords();
  const lines = (tasks: string[], isDone: boolean): ReactNode =>
    tasks.length > 0 && (
      <ul>
        {tasks.map((task) => (
          <TickLine
            key={task}
            text={task}
            what={{ task, of }}
            done={isDone}
            {...{ claims, tick }}
          />
        ))}
      </ul>
    );
  return (
    <>
      {lines(todo, false)}
      {done.length > 0 && (
        <details>
          <summary>{phone.countDone(done.length)}</summary>
          {lines(done, true)}
        </details>
      )}
    </>
  );
}

type Plan = { steps: Stage[]; kinds: Seen["kinds"]; claims: Claims; tick: Ticked };
function StepLines({ steps, kinds, claims, tick }: Plan) {
  return (
    <ul className="plan">
      {steps.map((step) => {
        const key = keyOf(step),
          { card } = step;
        return card ? (
          <li key={key}>
            <button className="stop" onClick={() => goTo({ at: "card", card: card.id })}>
              <NamedKnot kind={kinds.get(card.id) ?? card.status} card={card} />
              <span>{unmarked(step.name || card.title)}</span>
            </button>
          </li>
        ) : (
          <li key={key}>
            <ul>
              <TickLine
                text={step.name}
                what={{ step: key }}
                done={step.done}
                {...{ claims, tick }}
              />
            </ul>
            {!step.done && (
              <div className="in-step">
                {step.detail && (
                  <p className="hint">
                    <Said text={step.detail} />
                  </p>
                )}
                <TaskLines {...step.tasks} of={key} {...{ claims, tick }} />
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

const Part = ({ title, said }: { title: string; said: string }) =>
  said && (
    <section>
      <h2>{title}</h2>
      <p className="said">
        <Said text={said} />
      </p>
    </section>
  );

// What was noted, each with its day. A section that was written otherwise, by hand, is shown as it is.
function Notes({ card, unsent }: { card: Card; unsent: Unsent[] }) {
  const { phone } = useWords(),
    day = useDay(),
    waiting = unsent.filter(({ to }) => "card" in to && to.card === card.id).toReversed(),
    written = card.notes.filter(({ title }) => isNotes(title)).flatMap(({ lines }) => lines),
    noted = notedIn(written);
  if (!waiting.length && !written.length) return null;
  return (
    <section>
      <h2>{phone.notes}</h2>
      <ul className="noted">
        {waiting.map(({ at, text }) => (
          <li key={at}>
            <p className="said">
              <Said text={text} />
            </p>
            <small>
              <Waiting />
            </small>
          </li>
        ))}
        {noted?.map(({ date, text }, n) => (
          <li key={n}>
            <p className="said">
              <Said text={text} />
            </p>
            {date && <small>{day(date)}</small>}
          </li>
        ))}
      </ul>
      {!noted && <Lines lines={written} />}
    </section>
  );
}

type Shown = { card: Card; seen: Seen; unsent: Unsent[]; doing: Doing; move: () => void };
export function CardPage({ card, seen, unsent, doing, move }: Shown) {
  const { phone, web, panel, cli } = useWords(),
    standOf = useStand(),
    day = useDay(),
    { now, kinds, ways, trees } = seen,
    way = ways.get(card.id) ?? null,
    kind = kinds.get(card.id) ?? card.status,
    spot = spotOf(trees, card.id),
    project = spot?.project ?? null,
    isLoose = !project && !spot?.above.length && kind === "idea",
    latest = card.sessions[0];
  const claims: Claims = {
    all: now.claims[card.id] ?? [],
    accept: (claim) => doing.accept(card, claim),
    refuse: (claim) => doing.refuse(card, claim),
  };
  const tick: Ticked = async (what, done) => {
    const step = "step" in what ? way?.steps.find((one) => keyOf(one) === what.step) : undefined,
      count = done ? (step?.tasks.todo.length ?? 0) : 0;
    if (!count) return doing.tick(card, what, done);
    say({
      sign: "bad",
      text: web.stillLeft(
        panel.left(...countLeft([{ step: null, tasks: step?.tasks.todo ?? [] }])),
      ),
    });
    return false;
  };
  return (
    <article>
      <h1>{unmarked(card.title)}</h1>
      <p className="hint">
        {[standOf({ card, project, kind }, now.today), project?.title].filter(Boolean).join(" · ")}
      </p>
      {card.asks && (
        <div className="ask">
          <AskSign kind={kind} />
          <p className="said">
            <span className="unseen">{panel.asks} </span>
            <Said text={card.asks} />
          </p>
        </div>
      )}
      {kind === "complete" && (
        <button className="main wide" onClick={() => doing.decide(card, "done", way)}>
          {web.end}
        </button>
      )}
      {isLoose && (
        <button className="link" aria-haspopup="dialog" onClick={move}>
          {phone.sort}
        </button>
      )}
      <Part title={panel.where} said={card.where} />
      <Part title={panel.blocked} said={card.blocked} />
      <Notes card={card} unsent={unsent} />
      {way && (
        <section>
          <h2>{panel.steps}</h2>
          <StepLines steps={way.steps} {...{ kinds, claims, tick }} />
        </section>
      )}
      {card.todo.length + card.done.length > 0 && (
        <section>
          <h2>{panel.todo}</h2>
          <TaskLines todo={card.todo} done={card.done} of={null} {...{ claims, tick }} />
        </section>
      )}
      {latest && (
        <section>
          <h2>{phone.session}</h2>
          <p>{latest.title}</p>
          <p className="hint">
            {[isDay(latest.date) ? day(latest.date) : latest.date, latest.machine].join(" · ")}
          </p>
        </section>
      )}
      <Part title={panel.question} said={card.question} />
      {card.known.length > 0 && (
        <details>
          <summary>{panel.known}</summary>
          <Facts facts={card.known} />
        </details>
      )}
      {card.notes
        .filter(({ title }) => !isNotes(title))
        .map(({ title, lines }, n) => (
          <details key={n}>
            <summary>{title}</summary>
            <Lines lines={lines} />
          </details>
        ))}
      {isClosed(card) && card.doneIn && (
        <p className="hint">
          {cli.doneIn} {now.cards.find(({ id }) => id === card.doneIn)?.title}
        </p>
      )}
    </article>
  );
}
