// The way of a thread, as the stops of a line: what is behind it, where it is, and what comes next.
import { useRef, useState } from "react";
import type { ReactNode } from "react";
import { DropZone } from "react-aria-components";
import { Check, Flag, GitBranch } from "lucide-react";
import { keyOf } from "../../src/card.ts";
import { isAtEnd } from "../../src/steps.ts";
import type { Stage, Way } from "../../src/steps.ts";
import { unmarked } from "./blocks.ts";
import { ClaimNote } from "./ClaimNote.tsx";
import { canFold, claimOf } from "./claims.ts";
import type { Claims } from "./claims.ts";
import { useGlide } from "./motion.ts";
import { Said } from "./Said.tsx";
import type { Sort } from "./sort.ts";
import { BackButton, Tasks } from "./Tasks.tsx";
import type { PutBack } from "./Tasks.tsx";
import { TickBox } from "./TickBox.tsx";
import type { Tick } from "./TickBox.tsx";
import { useWords } from "./words.ts";

export function StepCount({ way: { steps } }: { way: Way }) {
  const { web } = useWords();
  return <span>{web.stepsDone(steps.filter(({ done }) => done).length, steps.length)}</span>;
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
  isOver: boolean; // it is for the person to say that the thread is done
  // What is left over once all the steps are done, and what opens the window for it. null when there is nothing.
  rest: { said: string; settle: () => void } | null;
  select: (card: string) => void;
  tick: Tick;
  claims: Claims;
  sort: Sort;
  putBack: PutBack;
};
export function Steps({ way, isOver, rest, select, tick, claims, sort, putBack }: Shown) {
  const { web, panel } = useWords(),
    list = useRef<HTMLOListElement>(null),
    [opened, open] = useState<ReadonlySet<string>>(new Set()); // the steps that are done whose tasks show
  useGlide(list, ":scope > li", { opens: 400, closes: 400 });
  return (
    <ol ref={list} className="steps">
      {way.steps.map((step, n) => {
        const { name, detail, tasks, done, card } = step,
          isHere = n === way.at,
          of = keyOf(step),
          mark = done && <Check strokeWidth={4} aria-hidden="true" />,
          isFolding = canFold(step, claims),
          isOpen = !isFolding || opened.has(of),
          count = panel.left(0, tasks.done.length + tasks.aside.length);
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
              {isFolding && (
                <button
                  className="link fold"
                  aria-expanded={isOpen}
                  aria-label={`${count}, ${unmarked(name)}`}
                  onClick={() =>
                    open(
                      isOpen
                        ? new Set([...opened].filter((one) => one !== of))
                        : new Set([...opened, of]),
                    )
                  }
                >
                  {count}
                </button>
              )}
            </DropInto>
            {detail && (
              <p>
                <Said text={detail} />
              </p>
            )}
            <ClaimNote claim={claimOf(claims, { step: name })} {...claims} />
            {isOpen && [tasks.todo, tasks.done, tasks.aside].some((all) => all.length > 0) && (
              <Tasks {...tasks} label={name} {...{ of, tick, claims, sort, putBack }} />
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

// Those that were set aside are after the plan, which no longer has them, each with what it had to do.
type Aside = { steps: Stage[]; putBack: PutBack; select: (card: string) => void };
export function StepsAside({ steps, putBack, select }: Aside) {
  const { web } = useWords();
  return (
    steps.length > 0 && (
      <ul className="tasks out">
        {steps.map(({ name, card, tasks, ...step }, n) => (
          <li key={n} className="aside">
            <i className="box" />
            <span className="unseen">{web.aside}, </span>
            {card ? (
              <button className="link" onClick={() => select(card.id)}>
                {name}
              </button>
            ) : (
              <Said text={name} />
            )}
            <BackButton name={name} back={() => putBack({ step: step.thread ?? name })} />
            {tasks.todo.length > 0 && (
              <ul>
                {tasks.todo.map((task, at) => (
                  <li key={at}>
                    <Said text={task} />
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    )
  );
}
