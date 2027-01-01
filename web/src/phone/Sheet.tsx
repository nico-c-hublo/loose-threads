// What comes over the page of the phone, for the person to choose: where a note or a thread goes, and what to do with a
// thread. The browser keeps the rest of the page out of reach, and closes it with its own gesture.
import { useEffect, useRef, useState } from "react";
import type { MouseEvent, ReactNode } from "react";
import { Folder, Lightbulb, List, X } from "lucide-react";
import type { Card, NoteDestination } from "../../../src/card.ts";
import { isJustNoted } from "../../../src/noted.ts";
import { useWords } from "../words.ts";
import { placesFor } from "./lists.ts";
import type { Seen } from "./lists.ts";

type Framed = { title: string; from: "above" | "below"; close: () => void; children: ReactNode };
export function Sheet({ title, from, close, children }: Framed) {
  const { panel } = useWords(),
    box = useRef<HTMLDialogElement>(null);
  useEffect(() => box.current?.showModal(), []);
  // Around it, which is the dialog itself: what it holds fills it.
  const onAround = ({ target, currentTarget }: MouseEvent): void => {
    if (target === currentTarget) close();
  };
  return (
    <dialog
      ref={box}
      className={`sheet ${from}`}
      aria-label={title}
      onClose={close}
      onClick={onAround}
    >
      <div>
        <header>
          <h2>{title}</h2>
          <button className="icon" aria-label={panel.close} onClick={close}>
            <X />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

// A note goes on a card or is an idea in a project; a thread goes under another or at the root of a project. `moved` is
// the card that goes there, null for a note that is being written.
type Asked = {
  seen: Seen | null;
  moved: Card | null;
  choose: (to: NoteDestination, name: string) => void;
  close: () => void;
};
export function PlaceSheet({ seen, moved, choose, close }: Asked) {
  const { phone, web, cli } = useWords(),
    [query, setQuery] = useState(""),
    isNote = !moved || isJustNoted(moved),
    { cards, projects } = seen
      ? placesFor(seen, query, cli.noProject, moved)
      : { cards: [], projects: [null] };
  return (
    <Sheet title={phone.whereTo} from="above" close={close}>
      <input
        className="find"
        type="search"
        aria-label={web.threadOrProject}
        placeholder={web.threadOrProject}
        value={query}
        onChange={({ target }) => setQuery(target.value)}
      />
      {cards.length > 0 && <h3>{isNote ? phone.onCard : web.underThread}</h3>}
      <ul>
        {cards.map(({ id, title }) => (
          <li key={id}>
            <button className="choice" onClick={() => choose({ card: id }, title)}>
              <List aria-hidden="true" />
              <span>{title}</span>
            </button>
          </li>
        ))}
      </ul>
      {projects.length > 0 && <h3>{isNote ? phone.asIdea : web.atRoot}</h3>}
      <ul>
        {projects.map((project) => (
          <li key={project?.id ?? ""}>
            <button
              className="choice"
              onClick={() =>
                choose({ project: project?.id ?? null }, project?.title ?? cli.noProject)
              }
            >
              {project ? <Folder aria-hidden="true" /> : <Lightbulb aria-hidden="true" />}
              <span>{project?.title ?? cli.noProject}</span>
            </button>
          </li>
        ))}
      </ul>
      {!cards.length && !projects.length && <p className="hint">{phone.nothingCalled}</p>}
    </Sheet>
  );
}
