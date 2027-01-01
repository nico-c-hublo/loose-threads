// What the phone lists, as the stops of a line: threads to open, and the notes that haven't gone yet.
import type { ReactNode } from "react";
import { Clock, PenLine } from "lucide-react";
import { unmarked } from "../blocks.ts";
import { turnOf } from "../kind.ts";
import { Knot, NamedKnot } from "../Knot.tsx";
import type { Placed } from "../resume.ts";
import { useStand } from "../Stop.tsx";
import { useWords } from "../words.ts";
import { goTo } from "./going.ts";
import type { Unsent } from "./unsent.ts";

export const Stops = ({
  isLoose = false,
  children,
}: {
  isLoose?: boolean;
  children: ReactNode;
}) => <ul className={isLoose ? "stops loose" : "stops"}>{children}</ul>;

type Shown = { thread: Placed; today: string; said?: string };
export function Stop({ thread, today, said }: Shown) {
  const standOf = useStand(),
    { card, kind } = thread;
  return (
    <li className={turnOf(kind)}>
      <button className="stop" onClick={() => goTo({ at: "card", card: card.id })}>
        <NamedKnot kind={kind} card={card} />
        <span>
          <b>{unmarked(card.title)}</b>
          <small>{said ?? standOf(thread, today)}</small>
        </span>
      </button>
    </li>
  );
}

// Something that was noted on a card: it leads there.
export const NoteStop = ({ text, card, said }: { text: string; card: string; said: string }) => (
  <li>
    <button className="stop" onClick={() => goTo({ at: "card", card })}>
      <NoteSign />
      <span>
        <b>{unmarked(text.split("\n")[0] ?? "")}</b>
        <small>{said}</small>
      </span>
    </button>
  </li>
);
const NoteSign = () => (
  <span className="knot asked" aria-hidden="true">
    <PenLine strokeWidth={2.5} />
  </span>
);

export function Waiting() {
  const { phone } = useWords();
  return (
    <span className="unsent">
      <Clock aria-hidden="true" />
      {phone.unsent}
    </span>
  );
}
// There is no card to open yet: it can be changed.
type Waits = { note: Unsent; change: (note: Unsent) => void };
export const UnsentStop = ({ note, change }: Waits) => (
  <li>
    <button className="stop" aria-haspopup="dialog" onClick={() => change(note)}>
      {"card" in note.to ? <NoteSign /> : <Knot kind="idea" />}
      <span>
        <b>{note.text.split("\n")[0]}</b>
        <small>
          <Waiting />
        </small>
      </span>
    </button>
  </li>
);
