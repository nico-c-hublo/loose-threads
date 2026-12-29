// What is not to be forgotten on a card, then what is done and what was set aside, in the order in which it is
// written.
import { useLayoutEffect, useRef } from "react";
import { Check } from "lucide-react";
import type { Card } from "../../src/card.ts";
import { Said } from "./Said.tsx";
import { TickBox } from "./TickBox.tsx";
import type { Tick } from "./TickBox.tsx";
import { useWords } from "./words.ts";

type Shown = Pick<Card, "todo"> & Partial<Pick<Card, "done" | "aside">> & { tick: Tick };
export function Reminders({ todo, done = [], aside = [], tick }: Shown) {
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
      what={{ reminder: said }}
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
    <ul ref={list} className="reminders">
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
