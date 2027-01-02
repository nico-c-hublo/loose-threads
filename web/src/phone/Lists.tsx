// The lists of the phone: what to go back to, the projects, the threads of one, and what a search finds.
import { useState } from "react";
import { search } from "../../../src/search.ts";
import { turnOf } from "../kind.ts";
import type { Placed } from "../resume.ts";
import { idsIn, unfinished } from "../rows.ts";
import { useStand } from "../Stop.tsx";
import { useWords } from "../words.ts";
import type { Seen } from "./lists.ts";
import { goTo } from "./going.ts";
import { Stop, Stops, UnsentStop } from "./Stop.tsx";
import { TreeList } from "./TreeList.tsx";
import type { Unsent } from "./unsent.ts";

// The notes that will be ideas in this project, or in none.
const ideasIn = (unsent: Unsent[], project: string | null): Unsent[] =>
  unsent.filter(({ to }) => "project" in to && to.project === project);

type Shown = { seen: Seen; unsent: Unsent[]; change: (note: Unsent) => void };
export function ResumeList({ seen, unsent, change }: Shown) {
  const { phone, web, panel, cli } = useWords(),
    standOf = useStand(),
    { resume, toSort, now } = seen,
    { today } = now,
    ideas = ideasIn(unsent, null);
  const placeOf = (thread: Placed): string =>
    [thread.project?.title ?? cli.noProject, standOf(thread, today)].join(" · ");
  return (
    <>
      {toSort.length + ideas.length > 0 && (
        <>
          <h2>{phone.toSort}</h2>
          <Stops isLoose>
            {ideas.map((note) => (
              <UnsentStop key={note.at} {...{ note, change }} />
            ))}
            {toSort.map((thread) => (
              <Stop key={thread.card.id} {...{ thread, today }} />
            ))}
          </Stops>
        </>
      )}
      {resume.first.length > 0 && (
        <>
          <h2>{web.priorities}</h2>
          <Stops>
            {resume.first.map((thread) => (
              <Stop key={thread.card.id} {...{ thread, today }} said={placeOf(thread)} />
            ))}
          </Stops>
        </>
      )}
      {resume.groups.map(({ project, threads }) => (
        <section key={project?.id ?? ""}>
          <h2>{project?.title ?? cli.noProject}</h2>
          <Stops>
            {threads.map((thread) => (
              <Stop key={thread.card.id} {...{ thread, today }} />
            ))}
          </Stops>
        </section>
      ))}
      {!resume.first.length && !resume.groups.length && <p className="hint">{panel.waiting(0)}</p>}
    </>
  );
}

export function ProjectList({ seen: { rows } }: Pick<Shown, "seen">) {
  const { web, cli } = useWords();
  return (
    <ul>
      {rows.map(({ project, open }) => {
        const yours = open.filter(({ kind }) => turnOf(kind) === "yours").length;
        return (
          <li key={project?.id ?? ""}>
            <button
              className="choice"
              onClick={() => goTo({ at: "project", project: project?.id ?? null })}
            >
              <span>{project?.title ?? cli.noProject}</span>
              <em className={yours ? "yours" : undefined}>
                {yours ? web.toYou(yours) : web.results(open.length)}
              </em>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

type Arranged = Omit<Parameters<typeof TreeList>[0], "tree"> & { project: string | null };
export function ThreadList({ seen, unsent, change, project, doing, link }: Shown & Arranged) {
  const { web, phone } = useWords(),
    tree = seen.trees.find((one) => (one.project?.id ?? null) === project),
    row = seen.rows.find((one) => (one.project?.id ?? null) === project),
    ideas = ideasIn(unsent, project),
    { today } = seen.now;
  // One that is closed stays in the tree as long as something goes on under it.
  const shown = new Set(idsIn(unfinished(tree?.roots ?? []))),
    open = row?.open ?? [],
    closed = (row?.closed ?? []).filter(({ card }) => !shown.has(card.id)),
    done = closed.filter(({ kind }) => kind === "done").length;
  return (
    <>
      {ideas.length > 0 && (
        <Stops isLoose>
          {ideas.map((note) => (
            <UnsentStop key={note.at} {...{ note, change }} />
          ))}
        </Stops>
      )}
      {tree && shown.size > 0 && <TreeList {...{ tree, seen, doing, link }} />}
      {open.length > 1 && <p className="hint">{phone.howToArrange}</p>}
      {!open.length && !ideas.length && <p className="hint">{web.emptyProject}</p>}
      {closed.length > 0 && (
        <details>
          <summary>{web.closed(done, closed.length - done)}</summary>
          <Stops>
            {closed.map((thread) => (
              <Stop key={thread.card.id} {...{ thread, today }} />
            ))}
          </Stops>
        </details>
      )}
    </>
  );
}

const MOST = 30; // threads that a search shows: past that, another word finds sooner
let asked = ""; // kept for the one who comes back from a thread that was found
export function SearchList({ seen }: Pick<Shown, "seen">) {
  const { phone, web, cli } = useWords(),
    [query, setQuery] = useState(asked),
    standOf = useStand(),
    { today, cards } = seen.now,
    every = seen.rows.flatMap(({ open, closed }) => [...open, ...closed]);
  const found = query.trim()
    ? search(cards, query).flatMap(({ card }) => every.find((one) => one.card.id === card.id) ?? [])
    : [];
  return (
    <>
      <input
        className="find"
        type="search"
        enterKeyHint="search"
        aria-label={web.search}
        placeholder={web.search}
        value={query}
        onChange={({ target }) => setQuery((asked = target.value))}
      />
      <Stops isLoose>
        {found.slice(0, MOST).map((thread) => (
          <Stop
            key={thread.card.id}
            {...{ thread, today }}
            said={[thread.project?.title ?? cli.noProject, standOf(thread, today)].join(" · ")}
          />
        ))}
      </Stops>
      {query.trim() && !found.length && <p className="hint">{phone.nothingFound(query.trim())}</p>}
    </>
  );
}
