// The way of a thread, as the stops of a line: what is behind it, where it is, and what comes next.
import { useRef } from "react";
import { Check, Flag } from "lucide-react";
import { keyOf } from "../../src/card.ts";
import { isAtEnd } from "../../src/steps.ts";
import type { Stage, Way } from "../../src/steps.ts";
import { useGlide } from "./motion.ts";
import { Said } from "./Said.tsx";
import { startOf } from "./start.ts";
import { Tasks } from "./Tasks.tsx";
import { TickBox } from "./TickBox.tsx";
import type { Tick } from "./TickBox.tsx";
import { useWords } from "./words.ts";

export function StepCount({ way: { steps } }: { way: Way }) {
  const { web } = useWords();
  return <span>{web.stepsDone(steps.filter(({ done }) => done).length, steps.length)}</span>;
}

const FEW = 5;
// What there is to do in the step that the thread is at, until the rest is asked for.
function NextTasks({ step, tick, see }: { step: Stage; tick: Tick; see: () => void }) {
  const { web } = useWords(),
    { todo } = step.tasks,
    next = startOf(todo, FEW);
  return (
    <>
      <Tasks todo={next} of={keyOf(step)} tick={tick} />
      {todo.length > next.length && (
        <button className="link rest" aria-haspopup="dialog" onClick={see}>
          {web.more(todo.length - next.length)}
        </button>
      )}
    </>
  );
}

type Shown = {
  way: Way;
  // Those to show, and what shows the others: all of them, with all that is under them, unless it is given.
  brief?: { shown: Stage[]; see: () => void };
  isOver: boolean; // it is for the person to say that the thread is done
  select: (card: string) => void;
  tick: Tick;
};
export function Steps({ way, brief, isOver, select, tick }: Shown) {
  const { web, panel } = useWords(),
    list = useRef<HTMLOListElement>(null);
  useGlide(list, ":scope > li", { opens: 400, closes: 400 });
  return (
    <ol ref={list} className="steps">
      {way.steps.map((step, n) => {
        if (brief && !brief.shown.includes(step)) return null;
        const { name, detail, tasks, done, card } = step,
          isHere = n === way.at,
          mark = done && <Check strokeWidth={4} aria-hidden="true" />;
        return (
          <li
            key={n}
            className={done ? "past" : isHere ? "here" : ""}
            aria-current={isHere ? "step" : undefined}
          >
            {card ? (
              // Its thread says whether it is done.
              <>
                <i className="tick">{mark}</i>
                {done && <span className="unseen">{panel.standing.done}, </span>}
                <button className="link" onClick={() => select(card.id)}>
                  {name}
                </button>
              </>
            ) : (
              <>
                <TickBox className="tick" what={{ step: name }} done={done} tick={tick}>
                  {mark}
                </TickBox>
                <span>
                  <Said text={name} />
                </span>
              </>
            )}
            {detail && (isHere || !brief) && (
              <p>
                <Said text={detail} />
              </p>
            )}
            {brief
              ? isHere && tasks.todo.length > 0 && <NextTasks see={brief.see} {...{ step, tick }} />
              : [tasks.todo, tasks.done, tasks.aside].some((all) => all.length > 0) && (
                  <Tasks {...tasks} of={keyOf(step)} tick={tick} />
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
        </li>
      )}
    </ol>
  );
}
