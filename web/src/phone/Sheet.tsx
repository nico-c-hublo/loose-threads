// What comes over the page of the phone, for the person to choose: where a note or a thread goes, and what to do with a
// thread. The browser keeps the rest of the page out of reach, and closes it with its own gesture.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { MouseEvent, ReactNode } from "react";
import { Folder, Lightbulb, X } from "lucide-react";
import type { Card, NoteDestination } from "../../../src/card.ts";
import { isJustNoted } from "../../../src/noted.ts";
import { unmarked } from "../blocks.ts";
import { Knot } from "../Knot.tsx";
import { LinkChoices } from "../LinkChoices.tsx";
import { linksFor } from "../links.ts";
import type { Link } from "../links.ts";
import { useWords } from "../words.ts";
import { placesFor } from "./lists.ts";
import type { Seen } from "./lists.ts";

// What closes it takes it away at once: its image leaves in its place, under the fingers of nobody.
function leave(box: HTMLDialogElement): void {
  const image = document.createElement("div");
  image.className = `${box.className} leaving`;
  image.inert = true;
  image.append(...[...box.children].map((one) => one.cloneNode(true)));
  document.body.append(image);
  image.scrollTop = box.scrollTop;
  image.addEventListener("animationend", ({ target }) => target === image && image.remove());
  setTimeout(() => image.remove(), 400); // where nothing moves, or the page was hidden meanwhile
}

// `sign` and `said` are what the thread that it is about is at.
type Framed = {
  title: string;
  from: "above" | "below";
  close: () => void;
  children: ReactNode;
  sign?: ReactNode;
  said?: string;
};
export function Sheet({ title, from, close, children, sign, said }: Framed) {
  const { panel } = useWords(),
    box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    // The window itself has the keyboard, and not its first button, which would look pressed.
    box.current?.showModal();
    box.current?.focus();
  }, []);
  useLayoutEffect(() => {
    const dialog = box.current;
    return () => {
      if (dialog?.open) leave(dialog);
    };
  }, []);
  // Around it, which is the dialog itself: what it holds fills it.
  const onAround = ({ target, currentTarget }: MouseEvent): void => {
    if (target === currentTarget) close();
  };
  return (
    <dialog
      ref={box}
      tabIndex={-1}
      className={`sheet ${from}`}
      aria-label={title}
      onClose={close}
      onClick={onAround}
    >
      <div>
        <header>
          {sign}
          <h2>
            {title}
            {said !== undefined && <small>{said}</small>}
          </h2>
          <button className="icon" aria-label={panel.close} onClick={close}>
            <X />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

// What a thread is to the one that it was let go on, or that was chosen for it.
type Linked = {
  seen: Seen;
  card: Card;
  other: Card;
  choose: (link: Link) => void;
  close: () => void;
};
export function LinkSheet({ seen, card, other, choose, close }: Linked) {
  const { web } = useWords();
  return (
    <Sheet
      title={web.whichLink}
      said={web.linking(unmarked(card.title), unmarked(other.title))}
      from="below"
      close={close}
    >
      <LinkChoices links={linksFor(seen.now.cards, card.id, other.id)} choose={choose} />
    </Sheet>
  );
}

// A note goes on a card or is an idea in a project; a thread goes under another or at the root of a project. `moved` is
// the card that goes there, null for a note that is being written.
type Asked = {
  seen: Seen | null;
  moved: Card | null;
  isNote?: boolean; // false for a thread to come, which goes under another as one that is moved does
  choose: (to: NoteDestination, name: string) => void;
  close: () => void;
};
export function PlaceSheet({ seen, moved, isNote: isSaid, choose, close }: Asked) {
  const { phone, web, cli } = useWords(),
    [query, setQuery] = useState(""),
    isNote = isSaid ?? (!moved || isJustNoted(moved)),
    { cards, projects } = seen
      ? placesFor(seen, query, cli.noProject, moved, isNote)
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
      {cards.length > 0 && (
        <h3>{isNote ? phone.onCard : moved ? web.withThread : phone.underThread}</h3>
      )}
      <ul>
        {cards.map((card) => (
          <li key={card.id}>
            <button className="choice" onClick={() => choose({ card: card.id }, card.title)}>
              <Knot kind={seen?.kinds.get(card.id) ?? card.status} card={card} />
              <span>{unmarked(card.title)}</span>
            </button>
          </li>
        ))}
      </ul>
      {projects.length > 0 && (
        <h3>{isNote ? phone.asIdea : moved ? web.atRoot : phone.inProject}</h3>
      )}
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
