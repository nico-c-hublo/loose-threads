// The threads that a search finds, in place of the list.
import { markedIn } from "../../src/search.ts";
import type { Found } from "../../src/search.ts";
import type { Project } from "../../src/card.ts";
import { excerptOf } from "./excerpt.ts";
import type { Kinds } from "./kind.ts";
import { Knot } from "./Knot.tsx";
import { Marked } from "./Marked.tsx";
import { useDay, useWords } from "./words.ts";

type Shown = {
  found: Found[];
  kinds: Kinds;
  selected: string | null;
  select: (card: string) => void;
  projectOf: (card: string) => Project | null;
  query: string;
  note: () => void; // what was typed, as an idea
  place: string; // where it would go
};
export function SearchView(shown: Shown) {
  const { found, kinds, selected, select, projectOf, query, note, place } = shown,
    { web, panel, cli } = useWords(),
    day = useDay();
  return (
    <section aria-live="polite">
      <h2>{found.length ? web.results(found.length) : panel.noMatch}</h2>
      <ul className="results">
        {found.map(({ card, words, excerpt }) => {
          const project = projectOf(card.id);
          return (
            <li key={card.id}>
              <button aria-pressed={card.id === selected} onClick={() => select(card.id)}>
                <Knot kind={kinds.get(card.id) ?? card.status} card={card} />
                <span className="text">
                  <b>
                    <Marked parts={markedIn(card.title, words)} />
                  </b>
                  <small>
                    {project?.title ?? cli.noProject}, {day(card.date)}
                  </small>
                  <small>
                    <Marked parts={excerptOf(excerpt, words)} />
                  </small>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {!found.length && (
        <button className="nothing" onClick={note}>
          <Knot kind="idea" />
          <span>
            <b>{web.noteThis(query.trim())}</b>
            <small>{place}</small>
          </span>
        </button>
      )}
    </section>
  );
}
