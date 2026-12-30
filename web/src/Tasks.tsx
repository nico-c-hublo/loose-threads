// The tasks of a card or of a step: those to do, then those that are done and those that were set aside, each in the
// order in which they are written.
import { useLayoutEffect, useRef } from "react";
import { Check } from "lucide-react";
import type { Tasks as All } from "../../src/card.ts";
import { Said } from "./Said.tsx";
import { TickBox } from "./TickBox.tsx";
import type { Tick } from "./TickBox.tsx";
import { useWords } from "./words.ts";

// `of` is what their step goes by, null when they are in none.
type Shown = Pick<All, "todo"> & Partial<All> & { of: string | null; tick: Tick };
export function Tasks({ todo, done = [], aside = [], of, tick }: Shown) {
  const { web } = useWords(),
    list = useRef<HTMLUListElement>(null),
    ticked = useRef<number | null>(null), // its place in the list
    said = [...todo, "", ...done].join("\n");
  // One that is ticked leaves its place: the keyboard goes on from the one that takes it.
  useLayoutEffect(() => {
    if (ticked.current === null) return;
    const boxes = list.current?.querySelectorAll("button") ?? [],
      next = boxes[Math.min(ticked.current, boxes.length - 1)];
    ticked.current = null;
    if (document.activeElement === document.body) next?.focus({ preventScroll: true });
  }, [said]);
  const box = (said: string, isDone: boolean, n: number) => (
    <TickBox
      className="box"
      what={{ task: said, of }}
      done={isDone}
      tick={(what, to) => {
        ticked.current = n;
        tick(what, to);
      }}
    >
      {isDone && <Check strokeWidth={4} aria-hidden="true" />}
    </TickBox>
  );
  return (
    <ul ref={list} className="tasks">
      {todo.map((said, n) => (
        <li key={said}>
          {box(said, false, n)}
          <Said text={said} />
        </li>
      ))}
      {done.map((said, n) => (
        <li key={`done ${said}`} className="done">
          {box(said, true, todo.length + n)}
          <Said text={said} />
        </li>
      ))}
      {aside.map((said) => (
        <li key={`aside ${said}`} className="aside">
          <i className="box" />
          <span className="unseen">{web.aside}, </span>
          <Said text={said} />
        </li>
      ))}
    </ul>
  );
}
