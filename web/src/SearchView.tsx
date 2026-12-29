// The threads that a search finds, in place of the timeline and of the tree.
import { markedIn } from "../../src/search.ts";
import type { Found } from "../../src/search.ts";
import type { Project } from "../../src/card.ts";
import { excerptOf } from "./excerpt.ts";
import type { Kind } from "./kind.ts";
import { Knot } from "./Knot.tsx";
import { useDay, useWords } from "./words.ts";

const Marked = ({ parts }: { parts: ReturnType<typeof markedIn> }) =>
  parts.map(({ text, marked }, n) => (marked ? <mark key={n}>{text}</mark> : text));

type Shown = {
  found: Found[];
  kinds: Map<string, Kind>;
  selected: string | null;
  select: (card: string) => void;
  projectOf: (card: string) => Project | null;
};
export function SearchView({ found, kinds, selected, select, projectOf }: Shown) {
  const { web, panel, cli } = useWords(),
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
                <Knot kind={kinds.get(card.id) ?? card.status} />
                <span className="text">
                  <b>
                    <Marked parts={markedIn(card.title, words)} />
                  </b>
                  <small>
                    <Marked parts={excerptOf(excerpt, words)} />
                  </small>
                </span>
                <span className="meta">
                  {project?.title ?? cli.noProject} · {day(card.date)}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
