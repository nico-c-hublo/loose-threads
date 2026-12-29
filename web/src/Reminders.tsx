// What is not to be forgotten on a card, then what is done and what was set aside, in the order in which it is
// written.
import type { Card } from "../../src/card.ts";
import { Said } from "./Said.tsx";
import { useWords } from "./words.ts";

type Shown = Pick<Card, "todo"> & Partial<Pick<Card, "done" | "aside">>;
export function Reminders({ todo, done = [], aside = [] }: Shown) {
  const { web, panel } = useWords(),
    past = [
      ...done.map((said) => ({ said, is: "done", name: panel.standing.done })),
      ...aside.map((said) => ({ said, is: "aside", name: web.aside })),
    ];
  return (
    <ul className="reminders">
      {todo.map((said) => (
        <li key={said}>
          <Said text={said} />
        </li>
      ))}
      {past.map(({ said, is, name }) => (
        <li key={`${is} ${said}`} className={is}>
          <span className="unseen">{name}, </span>
          <Said text={said} />
        </li>
      ))}
    </ul>
  );
}
