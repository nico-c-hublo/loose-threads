// The page: a list of threads on the left, the one that is chosen on the right. Or why there is nothing to show.
import { useEffect, useMemo, useRef, useState } from "react";
import { I18nProvider } from "react-aria-components";
import { Search } from "lucide-react";
import { search } from "../../src/search.ts";
import { spotOf, treeOf } from "../../src/tree.ts";
import type { Reply, Snapshot } from "../../src/snapshot.ts";
import { stringsFor } from "../../src/strings/index.ts";
import { goTo, usePlace } from "./address.ts";
import { CardView } from "./CardView.tsx";
import type { Part } from "./CardView.tsx";
import { showSession, useConnection } from "./connection.ts";
import { DensityChoice } from "./DensityChoice.tsx";
import { kindsOf } from "./kind.ts";
import { LargeCard } from "./LargeCard.tsx";
import { WholeCard } from "./WholeCard.tsx";
import { DaysView, ProjectsView } from "./ProjectsView.tsx";
import { resumeOf } from "./resume.ts";
import { ResumeView } from "./ResumeView.tsx";
import { SearchView } from "./SearchView.tsx";
import { ThreadTree } from "./ThreadTree.tsx";
import { timelineOf } from "./timeline.ts";
import { writePlace } from "./place.ts";
import type { Place } from "./place.ts";
import { Toast } from "./Toast.tsx";
import { Words, useWords } from "./words.ts";

// Typing `/` outside of a field goes to the search, as in the panel. The arrows go through what is found, and
// Escape leaves.
type Searching = { query: string; look: (query: string) => void; move: (by: number) => void };
function SearchField({ query, look, move }: Searching) {
  const { panel } = useWords(),
    field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== "/" || event.target instanceof HTMLInputElement) return;
      event.preventDefault();
      field.current?.focus();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);
  return (
    <label className="search">
      <Search aria-hidden="true" />
      <input
        ref={field}
        type="search"
        aria-label={panel.find}
        placeholder={panel.hint}
        value={query}
        onChange={(event) => look(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") look("");
          else if (event.key === "ArrowDown") move(1);
          else if (event.key === "ArrowUp") move(-1);
          else return;
          event.preventDefault();
        }}
      />
    </label>
  );
}

function Notebook({ now }: { now: Snapshot }) {
  const { web, cli } = useWords(),
    [folded, fold] = useState<ReadonlySet<string>>(new Set()),
    [opening, setOpening] = useState<string | null>(null), // the id of a session
    [reply, setReply] = useState<Reply | null>(null),
    [query, look] = useState(""),
    [whole, see] = useState<Part | null>(null); // the card, in a window of its own
  const trees = useMemo(() => treeOf(now.cards, now.projects), [now]),
    timeline = useMemo(() => timelineOf(trees, now.today), [trees, now.today]),
    kinds = useMemo(() => kindsOf(trees, now), [trees, now]),
    resume = useMemo(() => resumeOf(trees, now), [trees, now]),
    found = useMemo(() => (query.trim() ? search(now.cards, query) : null), [now.cards, query]);

  const place = usePlace(),
    project = place.view === "project" ? place.project : null,
    tree = place.view === "project" && trees.find((one) => (one.project?.id ?? null) === project);
  // Until one is chosen, what comes first is shown: in a project, what is to go back to there.
  const asked = place.view === "projects" ? null : place.card,
    toGoBackTo = [...resume.yours, ...resume.busy].filter(
      (one) => place.view === "resume" || (one.project?.id ?? null) === project,
    ),
    first = toGoBackTo[0]?.card ?? (tree ? tree.roots[0]?.card : undefined),
    card = asked ?? (place.view === "projects" ? null : (first?.id ?? null)),
    spot = card === null ? null : spotOf(trees, card),
    shown = now.cards.find(({ id }) => id === card);

  // A thread that is chosen from elsewhere shows in its tree, even when those above it are folded.
  function select(id: string): void {
    const at = spotOf(trees, id),
      above = at?.above.map((one) => one.id) ?? [];
    if (above.some((one) => folded.has(one)))
      fold(new Set([...folded].filter((one) => !above.includes(one))));
    goTo({ view: "project", project: at?.project?.id ?? null, card: id });
  }
  async function show(id: string, session: string): Promise<void> {
    if (opening !== null) return;
    setOpening(session);
    setReply(null);
    setReply((await showSession(id, session)) ?? { ok: false, said: web.noAnswer });
    setOpening(null);
  }
  function moveInFound(by: number): void {
    const at = found?.findIndex((one) => one.card.id === card) ?? -1,
      next = found?.[at < 0 ? 0 : at + by];
    if (next) select(next.card.id);
  }
  const choose = (id: string | null): void => goTo({ view: "project", project: id, card: null });
  const at = shown &&
    spot && {
      kind: kinds.get(shown.id) ?? shown.status,
      going: { card: shown, now, opening, show: (id: string) => void show(shown.id, id) },
      spot,
    };
  // In the window while there is one: what is under it can't be reached.
  const toast = <Toast reply={reply} close={() => setReply(null)} />;
  const title = tree ? (tree.project?.title ?? cli.noProject) : "";
  const inProject = tree && (
    <>
      <div className="project">
        <h2 title={tree.project?.description}>{title}</h2>
        <a href={writePlace({ view: "projects" })}>{web.allProjects}</a>
      </div>
      {tree.roots.length ? (
        <ThreadTree
          key={project}
          label={web.threadsOf(title)}
          roots={tree.roots}
          selected={card}
          {...{ kinds, select, folded, fold }}
        />
      ) : (
        <p>{web.emptyProject}</p>
      )}
    </>
  );
  const isEvery = !found && place.view !== "resume" && !tree; // the project may be gone
  const list =
    place.view === "resume" ? (
      <ResumeView
        today={now.today}
        selected={card}
        select={(id) => goTo({ view: "resume", card: id })}
        resume={resume}
      />
    ) : (
      inProject || <ProjectsView {...{ timeline, resume, choose }} />
    );
  // Going elsewhere leaves the search.
  const tab = (to: Place, name: string) => (
    <a
      href={writePlace(to)}
      aria-current={(place.view === "resume") === (to.view === "resume") ? "page" : undefined}
      onClick={() => look("")}
    >
      {name}
    </a>
  );
  return (
    <>
      <div className={isEvery ? "page every" : "page"}>
        <div className="threads">
          <h1 className="unseen">Loose threads</h1>
          <nav className="tabs">
            {tab({ view: "resume", card: null }, web.resume)}
            {tab({ view: "projects" }, web.projects)}
          </nav>
          {found ? (
            <SearchView
              selected={card}
              projectOf={(id) => spotOf(trees, id)?.project ?? null}
              {...{ found, kinds, select }}
            />
          ) : (
            list
          )}
        </div>
        <main className={asked === null ? "unasked" : ""}>
          <div className="tools">
            <DensityChoice />
            <SearchField query={query} look={look} move={moveInFound} />
          </div>
          {isEvery ? (
            <DaysView {...{ timeline, choose }} />
          ) : at ? (
            <CardView
              {...at.going}
              kind={at.kind}
              project={at.spot.project}
              choose={choose}
              see={see}
              close={() =>
                goTo(
                  place.view === "project"
                    ? { ...place, card: null }
                    : { view: "resume", card: null },
                )
              }
            />
          ) : (
            <p className="card">{web.chooseThread}</p>
          )}
        </main>
      </div>
      {whole && at ? (
        <LargeCard label={at.going.card.title} close={() => see(null)}>
          <WholeCard
            {...at.going}
            {...{ kinds, select, part: whole }}
            spot={at.spot}
            choose={(id) => {
              see(null);
              choose(id);
            }}
          />
          {toast}
        </LargeCard>
      ) : (
        toast
      )}
    </>
  );
}

function Frame({ now, lost }: { now: Snapshot; lost: boolean }) {
  const words = stringsFor(now.lang);
  useEffect(() => {
    document.documentElement.lang = now.lang;
  }, [now.lang]);
  return (
    <I18nProvider locale={words.panel.locale}>
      <Words value={words}>
        {lost && (
          <p className="notice" role="alert">
            {words.web.lost}
          </p>
        )}
        {now.trouble && <p className="notice">{now.trouble}</p>}
        <Notebook now={now} />
      </Words>
    </I18nProvider>
  );
}

export function App() {
  const { news, lost } = useConnection();
  if (!news) return null;
  if (!news.ok)
    return (
      <p className="notice" role="alert">
        {news.why}
      </p>
    );
  return <Frame now={news.snapshot} lost={lost} />;
}
