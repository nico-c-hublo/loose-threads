// The way of a thread, as the stops of a line: what is behind it, where it is, and what comes next.
import { useRef } from "react";
import { Check, Flag } from "lucide-react";
import { isAtEnd } from "../../src/steps.ts";
import type { Stage, Way } from "../../src/steps.ts";
import { useGlide } from "./motion.ts";
import { Said } from "./Said.tsx";
import { TickBox } from "./TickBox.tsx";
import type { Tick } from "./TickBox.tsx";
import { useWords } from "./words.ts";

export function StepCount({ way: { steps } }: { way: Way }) {
  const { web } = useWords();
  return <span>{web.stepsDone(steps.filter(({ done }) => done).length, steps.length)}</span>;
}

type Shown = {
  way: Way;
  shown?: Stage[]; // all of them, with all that is written under them, unless some are given
  isOver: boolean; // it is for the person to say that the thread is done
  select: (card: string) => void;
  tick: Tick;
};
export function Steps({ way, shown, isOver, select, tick }: Shown) {
  const { web, panel } = useWords(),
    list = useRef<HTMLOListElement>(null);
  useGlide(list, "li", { opens: 400, closes: 400 });
  return (
    <ol ref={list} className="steps">
      {way.steps.map((step, n) => {
        if (shown && !shown.includes(step)) return null;
        const { name, detail, done, card } = step,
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
            {detail && (isHere || !shown) && (
              <p>
                <Said text={detail} />
              </p>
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
