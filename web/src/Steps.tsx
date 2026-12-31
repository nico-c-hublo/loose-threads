// The way of a thread, as the stops of a line: what is behind it, where it is, and what comes next.
import { useRef } from "react";
import type { ReactNode } from "react";
import { DropZone } from "react-aria-components";
import { Check, Flag, GitBranch } from "lucide-react";
import { keyOf } from "../../src/card.ts";
import { isAtEnd } from "../../src/steps.ts";
import type { Stage, Way } from "../../src/steps.ts";
import { unmarked } from "./blocks.ts";
import { ClaimNote } from "./ClaimNote.tsx";
import { claimOf, isClaimed } from "./claims.ts";
import type { Claims } from "./claims.ts";
import { useGlide } from "./motion.ts";
import { Said } from "./Said.tsx";
import type { Sort } from "./sort.ts";
import { briefOf } from "./start.ts";
import { Tasks } from "./Tasks.tsx";
import { TickBox } from "./TickBox.tsx";
import type { Tick } from "./TickBox.tsx";
import { useWords } from "./words.ts";

export function StepCount({ way: { steps } }: { way: Way }) {
  const { web } = useWords();
  return <span>{web.stepsDone(steps.filter(({ done }) => done).length, steps.length)}</span>;
}

const FEW = 5;
// The first things to do in the step that the thread is at, until the rest is asked for. In another one, those that a model
// says something of.
type Next = { step: Stage; few: number; tick: Tick; claims: Claims; sort: Sort; see: () => void };
function NextTasks({ step, few, see, ...acting }: Next) {
  const { web } = useWords(),
    of = keyOf(step),
    { todo } = step.tasks,
    shown = briefOf(todo, few, (task) => isClaimed(acting.claims, { task, of })),
    left = todo.length - shown.length;
  return (
    <>
      <Tasks {...{ todo, few, of }} label={step.name} {...acting} />
      {left > 0 && (
        <button className="link rest" aria-haspopup="dialog" onClick={see}>
          {web.more(left)}
        </button>
      )}
    </>
  );
}

// Where a task that is dragged can be dropped, after the others: on the name of another step that isn't done, or on
// that of the thread for one that became one. It is there while a task is dragged only, as it holds a button for the
// keyboard.
type Into = { label: string; drop: (() => void) | null; children: ReactNode };
export const DropInto = ({ label, drop, children }: Into) =>
  drop ? (
    <DropZone className="into" aria-label={label} getDropOperation={() => "move"} onDrop={drop}>
      {children}
    </DropZone>
  ) : (
    <div>{children}</div>
  );
function dropOn({ thread, name, card, done }: Stage, { dragged, put }: Sort): (() => void) | null {
  const of = keyOf({ thread, name });
  if (!dragged || done || dragged.of === of) return null;
  return () => put(dragged, card ? { card: card.id } : { of, before: null });
}

type Shown = {
  way: Way;
  // Those to show, and what shows the others: all of them, with all that is under them, unless it is given.
  brief?: { shown: Stage[]; see: () => void };
  isOver: boolean; // it is for the person to say that the thread is done
  // What is left over once all the steps are done, and what opens the window for it. null when there is nothing.
  rest: { said: string; settle: () => void } | null;
  select: (card: string) => void;
  tick: Tick;
  claims: Claims;
  sort: Sort;
};
export function Steps({ way, brief, isOver, rest, select, tick, claims, sort }: Shown) {
  const { web, panel } = useWords(),
    list = useRef<HTMLOListElement>(null);
  useGlide(list, ":scope > li", { opens: 400, closes: 400 });
  return (
    <ol ref={list} className="steps">
      {way.steps.map((step, n) => {
        if (brief && !brief.shown.includes(step)) return null;
        const { name, detail, tasks, done, card } = step,
          isHere = n === way.at,
          of = keyOf(step),
          isAsked = tasks.todo.some((task) => isClaimed(claims, { task, of })),
          mark = done && <Check strokeWidth={4} aria-hidden="true" />;
        return (
          <li
            key={n}
            className={done ? "past" : isHere ? "here" : ""}
            aria-current={isHere ? "step" : undefined}
          >
            {/* The thread of a step that became one says whether it is done. */}
            {card ? (
              <i className="tick">{mark}</i>
            ) : (
              <TickBox className="tick" what={{ step: name }} done={done} tick={tick}>
                {mark}
              </TickBox>
            )}
            <DropInto label={web.intoStep(unmarked(name))} drop={dropOn(step, sort)}>
              {card ? (
                <>
                  {done && <span className="unseen">{panel.standing.done}, </span>}
                  <button className="link" onClick={() => select(card.id)}>
                    {name}
                  </button>
                </>
              ) : (
                <>
                  <Said text={name} />
                  {!done && step.thread === null && (
                    <button
                      className="beyond"
                      aria-label={`${web.makeThread}, ${unmarked(name)}`}
                      title={web.makeThread}
                      onClick={() => sort.makeThread(name)}
                    >
                      <GitBranch aria-hidden="true" />
                    </button>
                  )}
                </>
              )}
            </DropInto>
            {detail && (isHere || !brief) && (
              <p>
                <Said text={detail} />
              </p>
            )}
            <ClaimNote claim={claimOf(claims, { step: name })} {...claims} />
            {brief
              ? ((isHere && tasks.todo.length > 0) || isAsked) && (
                  <NextTasks
                    few={isHere ? FEW : 0}
                    see={brief.see}
                    {...{ step, tick, claims, sort }}
                  />
                )
              : [tasks.todo, tasks.done, tasks.aside].some((all) => all.length > 0) && (
                  <Tasks {...tasks} label={name} {...{ of, tick, claims, sort }} />
                )}
          </li>
        );
      })}
      {isAtEnd(way) && (
        <li className={isOver ? "end yours" : "end past"}>
          <i className="tick">
            <Flag strokeWidth={3} aria-hidden="true" />
          </i>
          {web.allDone}
          {rest && (
            <p>
              <button className="link" aria-haspopup="dialog" onClick={rest.settle}>
                {web.stillLeft(rest.said)}
              </button>
            </p>
          )}
        </li>
      )}
    </ol>
  );
}
