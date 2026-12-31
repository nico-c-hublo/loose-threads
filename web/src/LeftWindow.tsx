// What is left over in a thread that the person wants to be done, or in one of its steps. Nothing is done with something
// left: each is ticked, set aside or put elsewhere here, and then the thread or the step can be. What was ticked without the
// person is there too: ticked by mistake, it wouldn't be left over.
import { useEffect, useEffectEvent, useId, useRef } from "react";
import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { keyOf } from "../../src/card.ts";
import type { Card, TaskAt, Tickable } from "../../src/card.ts";
import { countLeft } from "../../src/steps.ts";
import type { Left, Stage } from "../../src/steps.ts";
import { unmarked } from "./blocks.ts";
import { ClaimNote } from "./ClaimNote.tsx";
import { claimOf, isAlone } from "./claims.ts";
import type { Claims } from "./claims.ts";
import { useGlide } from "./motion.ts";
import { Said } from "./Said.tsx";
import { TickBox } from "./TickBox.tsx";
import type { Tick } from "./TickBox.tsx";
import { Window } from "./Window.tsx";
import { useWords } from "./words.ts";

// What can be done with what is left.
type Settling = {
  tick: Tick;
  claims: Claims;
  setAside: (what: Tickable) => void;
  ask: (task: TaskAt) => void; // where to put one
  makeThread: (step: string) => void;
  select: (card: string) => void;
};

function LeftTask({ what, tick, claims, setAside, ask }: { what: TaskAt } & Settling) {
  const { web } = useWords(),
    { task } = what;
  return (
    <li>
      <TickBox className="box" what={what} done={false} tick={tick} />
      <span>
        <Said text={task} />
      </span>
      <button
        className="link"
        aria-label={`${web.putAside}, ${unmarked(task)}`}
        onClick={() => setAside(what)}
      >
        {web.putAside}
      </button>
      <button
        className="link"
        aria-label={web.moveOne(unmarked(task))}
        aria-haspopup="dialog"
        onClick={() => ask(what)}
      >
        {web.move}
      </button>
      <ClaimNote claim={claimOf(claims, what)} {...claims} />
    </li>
  );
}

// A step that has tasks left can't be ticked: they come first. One that became a thread is done there, or leaves the
// plan.
function LeftStep({ step, ...settling }: { step: Stage } & Settling) {
  const { tick, claims, setAside, makeThread, select } = settling,
    { web } = useWords(),
    { name, card, done, tasks } = step,
    mark = done && <Check strokeWidth={4} aria-hidden="true" />,
    aside = card ? web.outOfPlan : web.putAside;
  return (
    <div className={done ? "past" : ""}>
      {done || card || tasks.todo.length ? (
        <i className={done ? "tick" : "tick still"}>{mark}</i>
      ) : (
        <TickBox className="tick" what={{ step: name }} done={false} tick={tick} />
      )}
      <span>
        {card ? (
          <button className="link" onClick={() => select(card.id)}>
            {name}
          </button>
        ) : (
          <Said text={name} />
        )}
      </span>
      {!done && (
        <button
          className="link"
          aria-label={`${aside}, ${unmarked(name)}`}
          onClick={() => setAside({ step: keyOf(step) })}
        >
          {aside}
        </button>
      )}
      {!done && step.thread === null && (
        <button
          className="link"
          aria-label={`${web.makeThread}, ${unmarked(name)}`}
          onClick={() => makeThread(name)}
        >
          {web.makeThread}
        </button>
      )}
      {!tasks.todo.length && <ClaimNote claim={claimOf(claims, { step: name })} {...claims} />}
    </div>
  );
}

const ROWS = ".tasks > li, .steps > li > div";
type Shown = Settling & {
  card: Card;
  step: Stage | null; // the one to be done, null for the whole thread
  left: Left[];
  isDone: boolean; // it is already: once nothing is left, there is nothing more to say
  finish: () => void;
  close: () => void;
  back?: () => void; // for the one opened from a menu
  children: ReactNode; // what became of the last change
};
export function LeftWindow(shown: Shown) {
  const { card, step, left, isDone, finish, close, back, children, ...settling } = shown,
    { web, panel } = useWords(),
    list = useRef<HTMLDivElement>(null),
    end = useRef<HTMLButtonElement>(null),
    why = useId(),
    isClear = !left.length,
    [steps, tasks] = countLeft(left),
    count = panel.left(step ? 0 : steps, tasks), // the step that is to be done isn't left over in itself
    title = isDone ? web.remains(card.title) : web.finish(step ? unmarked(step.name) : card.title),
    { claims } = settling,
    alone = step ? [] : claims.all.filter(isAlone);
  useGlide(list, ROWS, { opens: 400, closes: 400 });
  // Enter ticks nothing by surprise.
  useEffect(() => list.current?.focus(), []);
  // What the keyboard was on leaves once it is settled: it goes on from what takes its place.
  const at = useRef(0),
    said = JSON.stringify([
      left.map((one) => [one.step?.name, one.step?.done, one.tasks]),
      alone.length,
    ]),
    rows = (): Element[] => [...(list.current?.querySelectorAll(ROWS) ?? [])];
  const leave = useEffectEvent(close);
  useEffect(() => {
    if (isClear && isDone) return leave();
    if (document.activeElement !== document.body) return;
    const now = rows(),
      next = now[Math.min(at.current, now.length - 1)]?.querySelector("button") ?? end.current;
    next?.focus();
  }, [said, isClear, isDone]);
  return (
    <Window name="finder leftovers" label={title} close={close} {...(back && { back })}>
      <h2>{title}</h2>
      <p role="status">{isClear ? web.nothingLeft : web.leftOver(count)}</p>
      <div
        ref={list}
        className="those"
        tabIndex={-1}
        onFocus={({ target }) => {
          at.current = Math.max(
            0,
            rows().findLastIndex((row) => row.contains(target)),
          );
        }}
      >
        <ul className="steps">
          {left.map((one) => {
            const of = one.step && keyOf(one.step),
              hasName = one.step !== null && step === null;
            return (
              <li key={of ?? ""} className={hasName ? "" : "alone"}>
                {one.step && hasName && <LeftStep step={one.step} {...settling} />}
                {!one.step && left.length > 1 && <h3>{web.noStep}</h3>}
                {one.tasks.length > 0 && (
                  <ul className="tasks">
                    {one.tasks.map((task, n) => (
                      <LeftTask key={`${task} ${n}`} what={{ task, of }} {...settling} />
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
        {alone.length > 0 && (
          <>
            <h3>{web.alsoTicked}</h3>
            <ul className="tasks">
              {alone.map((claim, n) => (
                <li key={n} className="done">
                  <i className="box">
                    <Check strokeWidth={4} aria-hidden="true" />
                  </i>
                  <span>
                    <Said text={"task" in claim.what ? claim.what.task : claim.what.step} />
                  </span>
                  <ClaimNote claim={claim} {...claims} />
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      {!isDone && (
        <div className="go">
          <button
            ref={end}
            className="main"
            aria-disabled={!isClear}
            aria-describedby={isClear ? undefined : why}
            onClick={() => isClear && finish()}
          >
            {step ? web.endStep : web.end}
          </button>
          {!isClear && (
            <span id={why} className="wait">
              {web.onceNothingLeft}
            </span>
          )}
        </div>
      )}
      {children}
    </Window>
  );
}
