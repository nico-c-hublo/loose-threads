// The way of a thread, as the stops of a line: what is behind it, where it is, and what comes next.
import { useRef } from "react";
import { Check } from "lucide-react";
import type { Stage, Way } from "../../src/steps.ts";
import { useGlide } from "./motion.ts";
import { Said } from "./Said.tsx";
import { useWords } from "./words.ts";

export function StepCount({ way: { steps } }: { way: Way }) {
  const { web } = useWords();
  return <span>{web.stepsDone(steps.filter(({ done }) => done).length, steps.length)}</span>;
}

type Shown = {
  way: Way;
  shown?: Stage[]; // all of them, with all that is written under them, unless some are given
  select: (card: string) => void;
};
export function Steps({ way, shown, select }: Shown) {
  const { panel } = useWords(),
    list = useRef<HTMLOListElement>(null);
  useGlide(list, "li", { opens: 400, closes: 400 });
  return (
    <ol ref={list} className="steps">
      {way.steps.map((step, n) => {
        if (shown && !shown.includes(step)) return null;
        const { name, detail, done, card } = step,
          isHere = n === way.at;
        return (
          <li
            key={n}
            className={done ? "past" : isHere ? "here" : ""}
            aria-current={isHere ? "step" : undefined}
          >
            <i className="tick" aria-hidden="true">
              {done && <Check strokeWidth={4} />}
            </i>
            {done && <span className="unseen">{panel.standing.done}, </span>}
            {card ? (
              <button className="link" onClick={() => select(card.id)}>
                {name}
              </button>
            ) : (
              <span>
                <Said text={name} />
              </span>
            )}
            {detail && (isHere || !shown) && (
              <p>
                <Said text={detail} />
              </p>
            )}
          </li>
        );
      })}
    </ol>
  );
}
