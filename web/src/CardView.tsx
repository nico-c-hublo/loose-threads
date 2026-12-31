// What it takes to go back to a thread: what Claude asks, the session, where the person was and what comes next.
// The rest of the card is one click away.
import { useLayoutEffect, useRef } from "react";
import { TriangleAlert, X } from "lucide-react";
import type { Snapshot } from "../../src/snapshot.ts";
import { driftText } from "../../src/strings/index.ts";
import { isClosed, keyOf } from "../../src/card.ts";
import type { Project } from "../../src/card.ts";
import { countLeft } from "../../src/steps.ts";
import type { Way } from "../../src/steps.ts";
import { hasClaim, isClaimed, saidBy } from "./claims.ts";
import type { Claims } from "./claims.ts";
import type { Kind } from "./kind.ts";
import { AskSign } from "./Knot.tsx";
import { useComeIn, useLight } from "./motion.ts";
import { Tasks } from "./Tasks.tsx";
import { Said } from "./Said.tsx";
import { SessionButton } from "./SessionButton.tsx";
import type { Going } from "./SessionButton.tsx";
import type { Sort } from "./sort.ts";
import { briefOf } from "./start.ts";
import { DropInto, StepCount, Steps } from "./Steps.tsx";
import type { Tick } from "./TickBox.tsx";
import { nearby, saidOf } from "./way.ts";
import { useWords } from "./words.ts";

export function Drift({ card, now }: Pick<Going, "card"> & { now: Snapshot }) {
  const { panel } = useWords(),
    drift = now.drifts[card.id];
  return (
    drift && (
      <p className="drift">
        <TriangleAlert aria-hidden="true" />
        {driftText(panel, card.branch ?? "", drift)}
      </p>
    )
  );
}

// A thread that is done with something left over: written by hand, by Claude since, or before that was refused.
type Remaining = Pick<Going, "card" | "left" | "settle">;
export function DoneButLeft({ card, left, settle }: Remaining) {
  const { web, panel } = useWords();
  return (
    card.status === "done" &&
    left.length > 0 && (
      <p className="but-left">
        {web.doneButLeft(panel.left(...countLeft(left)))}{" "}
        <button className="link" aria-haspopup="dialog" onClick={settle}>
          {web.settleLeft}
        </button>
      </p>
    )
  );
}
// The same, for the end of the steps of a thread that isn't done.
export function useRest({ card, left, settle }: Remaining) {
  const { panel } = useWords();
  return left.length > 0 && !isClosed(card)
    ? { said: panel.left(...countLeft(left)), settle }
    : null;
}

// A task that is dragged out of its step has no list to go to when there is no other one.
export function NoStep({ sort: { dragged, put } }: { sort: Sort }) {
  const { web } = useWords();
  return (
    dragged && (
      <DropInto label={web.noStep} drop={() => put(dragged, { of: null, before: null })}>
        {web.noStep}
      </DropInto>
    )
  );
}

// Where the whole card opens.
export type Part = "start" | "sessions" | "steps" | "todo";

// How many tasks are shown, and beside the steps, which come first.
const SOME = 5,
  FEW = 2;

type Shown = Going & {
  kind: Kind;
  project: Project | null;
  way: Way | null;
  select: (card: string) => void;
  tick: Tick;
  claims: Claims;
  sort: Sort;
  choose: (project: string | null) => void;
  see: (part: Part) => void;
  close: () => void; // on a narrow screen, where the card is over the list
};
export function CardView({ kind, project, way, choose, see, close, ...going }: Shown) {
  const { web, panel, cli } = useWords(),
    { card, select, tick, claims, sort, moves } = going,
    rest = useRest(going),
    box = useRef<HTMLElement>(null);
  // Another card is read from its start. The buttons stay the same ones, so that the keyboard keeps its place.
  useLayoutEffect(() => {
    box.current?.scrollTo(0, 0); // returns a promise in Chrome, which React would call to clean up
  }, [card.id]);
  useComeIn(box, card.id);
  const lead = card.asks || card.question,
    sessions = card.sessions.length,
    doneIn = going.now.cards.find(({ id }) => id === card.doneIn),
    near = way && nearby(way, (step) => hasClaim(claims, step, keyOf(step))),
    few = way ? FEW : SOME,
    tasks = briefOf(card.todo, few, (task) => isClaimed(claims, { task, of: null })),
    left = card.todo.length - tasks.length,
    hasTasks = card.todo.length > 0;
  const lights = {
    title: useLight<HTMLHeadingElement>(card.id, card.title),
    lead: useLight<HTMLParagraphElement>(card.id, lead),
    where: useLight<HTMLElement>(card.id, card.where),
    steps: useLight<HTMLElement>(card.id, `${saidOf(way)}\n${saidBy(claims, true)}`),
    todo: useLight<HTMLElement>(card.id, [...card.todo, saidBy(claims, false)].join("\n")),
  };
  return (
    <article ref={box} className="card">
      <button className="cross" aria-label={panel.close} title={panel.close} onClick={close}>
        <X />
      </button>
      <div className={way || hasTasks ? "short beside" : "short"}>
        <div>
          <button className="plain" onClick={() => choose(project?.id ?? null)}>
            {project?.title ?? cli.noProject}
          </button>
          <h2 ref={lights.title}>{card.title}</h2>
          {doneIn && (
            <p className="done-in">
              {cli.doneIn}{" "}
              <button className="link" onClick={() => select(doneIn.id)}>
                {doneIn.title}
              </button>
            </p>
          )}
          {lead && (
            <>
              <h3 className="unseen">{card.asks ? panel.asks : panel.question}</h3>
              <div className="asking" title={card.asks ? panel.asks : undefined}>
                {card.asks && <AskSign kind={kind} />}
                <p ref={lights.lead} className="lead">
                  <Said text={lead} />
                </p>
              </div>
            </>
          )}
          <SessionButton {...going} />
          <DoneButLeft {...going} />
          <Drift card={card} now={going.now} />
          {card.where && (
            <section ref={lights.where} className="where">
              <h3>{panel.where}</h3>
              <p>
                <Said text={card.where} />
              </p>
            </section>
          )}
        </div>
        {(way || hasTasks) && (
          <div className="side">
            {way && near && (
              <section ref={lights.steps} className="plan">
                <h3>
                  {panel.steps} <StepCount way={way} />
                </h3>
                <Steps
                  key={card.id}
                  brief={{ shown: near.shown, see: () => see("steps") }}
                  isOver={moves[0]?.is === "end"}
                  {...{ way, rest, select, tick, claims, sort }}
                />
                {near.later > 0 && (
                  <button className="link" aria-haspopup="dialog" onClick={() => see("steps")}>
                    {web.more(near.later)}
                  </button>
                )}
              </section>
            )}
            {!hasTasks && <NoStep sort={sort} />}
            {hasTasks && (
              <section ref={lights.todo} className="next">
                <h3>{panel.todo}</h3>
                <Tasks
                  key={card.id}
                  todo={card.todo}
                  label={panel.todo}
                  of={null}
                  {...{ few, tick, claims, sort }}
                />
                {left > 0 && (
                  <button className="link" aria-haspopup="dialog" onClick={() => see("todo")}>
                    {web.more(left)}
                  </button>
                )}
              </section>
            )}
          </div>
        )}
        <p className="further">
          {sessions > 0 && (
            <button className="link" aria-haspopup="dialog" onClick={() => see("sessions")}>
              {web.sessions(sessions)}
            </button>
          )}
          <button className="link" aria-haspopup="dialog" onClick={() => see("start")}>
            {web.seeAll}
          </button>
        </p>
      </div>
    </article>
  );
}
