// To the session of a thread that is open, or else to its latest. Without one that can be resumed, why. Once all the
// steps of the thread are done, saying that it is too comes first.
import type { Card, Session } from "../../src/card.ts";
import type { Snapshot } from "../../src/snapshot.ts";
import { useDay, useWords } from "./words.ts";

export type Going = {
  card: Card;
  now: Snapshot;
  opening: string | null; // the id of the session that was asked for, until it is there
  show: (session: string) => void;
  end: (() => void) | null; // says that the thread is done, when it is time to
};

// What there is to say of a session: that it is open, that it goes away soon, or why it can't be resumed.
export function useNote(now: Snapshot): (session: Session) => string {
  const { web, panel } = useWords(),
    day = useDay();
  return ({ id, machine }) => {
    const state = now.sessions[id];
    switch (state?.is) {
      case "open":
        return state.busy ? web.working : web.isOpen;
      case "closed":
        return state.until ? panel.until(day(state.until)) : "";
      case "lost":
        return panel.why[state.why](machine);
      case undefined:
        return "";
    }
  };
}

export function SessionButton({ card, now, opening, show, end }: Going) {
  const { web, panel } = useWords(),
    note = useNote(now),
    [latest] = card.sessions,
    main = card.sessions.find(({ id }) => id === now.main[card.id]),
    isOpen = main !== undefined && now.sessions[main.id]?.is === "open",
    nameOf = (id: string): string =>
      opening === id ? panel.opening : isOpen ? web.goTo : web.resumeLatest;
  if (end)
    return (
      <div className="go">
        <button className="main" onClick={end}>
          {web.end}
        </button>
        {main && (
          <button className="link" aria-disabled={opening !== null} onClick={() => show(main.id)}>
            {nameOf(main.id)}
          </button>
        )}
      </div>
    );
  if (!main) return <p className="go small">{latest ? note(latest) : web.noSession}</p>;
  const soon = isOpen ? "" : note(main);
  return (
    <div className="go">
      <button className="main" aria-disabled={opening !== null} onClick={() => show(main.id)}>
        {nameOf(main.id)}
      </button>
      {soon && <small>{soon}</small>}
    </div>
  );
}
