// What is to be done on a card, and what is done, in the order in which it is written.
import type { Card } from "../../src/card.ts";
import { Said } from "./Said.tsx";
import { useWords } from "./words.ts";

export function Tasks({ todo, done = [] }: { todo: Card["todo"]; done?: Card["done"] }) {
  const { panel } = useWords();
  return (
    <ul className="tasks">
      {todo.map((task) => (
        <li key={task}>
          <Said text={task} />
        </li>
      ))}
      {done.map((task) => (
        <li key={task} className="done">
          <span className="unseen">{panel.standing.done}, </span>
          <Said text={task} />
        </li>
      ))}
    </ul>
  );
}
