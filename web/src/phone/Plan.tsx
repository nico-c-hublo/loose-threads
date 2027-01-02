// What there is to do on a card of the phone: the steps, on the same line as on the computer, and the tasks, with their boxes.
import { useRef, useState } from "react";
import type { ReactNode } from "react";
import { Check, ChevronRight, Flag } from "lucide-react";
import { keyOf } from "../../../src/card.ts";
import type { Tickable } from "../../../src/card.ts";
import { isAtEnd } from "../../../src/steps.ts";
import type { Stage, Way } from "../../../src/steps.ts";
import { unmarked } from "../blocks.ts";
import { ClaimNote } from "../ClaimNote.tsx";
import { canFold, claimOf } from "../claims.ts";
import type { Claims } from "../claims.ts";
import { useGlide } from "../motion.ts";
import { Said } from "../Said.tsx";
import { useWords } from "../words.ts";
import { goTo } from "./going.ts";

export type Ticked = (what: Tickable, done: boolean) => Promise<boolean>;
type Acting = { claims: Claims; tick: Ticked };
// What is pressed shows at once, before it is written: the network takes its time. It goes back if it couldn't be.
function useTicking(what: Tickable, done: boolean, tick: Ticked): [boolean, () => void] {
  const [asked, ask] = useState<boolean | null>(null);
  function press(): void {
    if (asked !== null) return;
    ask(!done);
    void tick(what, !done).finally(() => ask(null));
  }
  return [asked ?? done, press];
}

// The whole line is the box: a finger is large. A link in it can be pressed all the same.
type Line = Acting & { text: string; what: Tickable; done: boolean };
function TickLine({ text, what, done, claims, tick }: Line) {
  const [isDone, press] = useTicking(what, done, tick);
  return (
    <li>
      <div className="task">
        <button role="checkbox" aria-checked={isDone} aria-label={unmarked(text)} onClick={press}>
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

const PACE = { opens: 300, closes: 300 };
// Those that are done are behind their count, unless `isUnfolded`: the count of their step was pressed for them.
type Listed = Acting & { todo: string[]; done: string[]; of: string | null; isUnfolded?: boolean };
export function TaskLines({ todo, done, of, isUnfolded = false, claims, tick }: Listed) {
  const { phone } = useWords(),
    box = useRef<HTMLDivElement>(null);
  useGlide(box, "li, details", PACE);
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
    <div ref={box} className="tasks">
      {lines(todo, false)}
      {isUnfolded
        ? lines(done, true)
        : done.length > 0 && (
            <details>
              <summary>{phone.countDone(done.length)}</summary>
              {lines(done, true)}
            </details>
          )}
    </div>
  );
}

type Stop = Acting & { step: Stage; isHere: boolean };
function StepLine({ step, isHere, claims, tick }: Stop) {
  const { panel } = useWords(),
    { name, detail, tasks, card } = step,
    of = keyOf(step),
    [isDone, press] = useTicking({ step: of }, step.done, tick),
    [isOpen, open] = useState(false),
    isFolding = canFold(step, claims),
    all = [...tasks.done, ...tasks.aside];
  return (
    <li
      className={isDone ? "past" : isHere ? "here" : ""}
      aria-current={isHere ? "step" : undefined}
    >
      <div className="name">
        {/* The thread of a step that became one says whether it is done: the line leads there. */}
        {card ? (
          <button
            className="whole"
            aria-label={[isDone && panel.standing.done, unmarked(name)].filter(Boolean).join(", ")}
            onClick={() => goTo({ at: "card", card: card.id })}
          />
        ) : (
          <button
            className="whole"
            role="checkbox"
            aria-checked={isDone}
            aria-label={unmarked(name)}
            onClick={press}
          />
        )}
        <i className="tick">
          <Check strokeWidth={4} aria-hidden="true" />
        </i>
        <span className={card ? "leads" : undefined}>{card ? name : <Said text={name} />}</span>
        {isFolding && (
          <button className="fold" aria-expanded={isOpen} onClick={() => open(!isOpen)}>
            {panel.left(0, all.length)}
            <ChevronRight aria-hidden="true" />
          </button>
        )}
      </div>
      {detail && !(isDone && !isOpen) && (
        <p>
          <Said text={detail} />
        </p>
      )}
      <ClaimNote claim={claimOf(claims, { step: of })} {...claims} />
      {!card && (isFolding ? isOpen : all.length + tasks.todo.length > 0) && (
        <TaskLines
          {...{ of, claims, tick }}
          {...{ todo: tasks.todo, done: tasks.done, isUnfolded: isFolding }}
        />
      )}
    </li>
  );
}

// `rest` says what is left over once all the steps are done, null for nothing.
type Plan = Acting & { way: Way; isOver: boolean; rest: string | null };
export function Steps({ way, isOver, rest, claims, tick }: Plan) {
  const { web } = useWords(),
    list = useRef<HTMLOListElement>(null);
  useGlide(list, ":scope > li", PACE);
  return (
    <ol ref={list} className="steps">
      {way.steps.map((step, n) => (
        <StepLine key={keyOf(step)} {...{ step, claims, tick }} isHere={n === way.at} />
      ))}
      {isAtEnd(way) && (
        <li className={isOver ? "end yours" : "end past"}>
          <i className="tick">
            <Flag strokeWidth={3} aria-hidden="true" />
          </i>
          {web.allDone}
          {rest && <p>{web.stillLeft(rest)}</p>}
        </li>
      )}
    </ol>
  );
}
