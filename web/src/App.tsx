// The page: a list of threads on the left, the one that is chosen on the right. Or why there is nothing to show.
import { useEffect, useMemo, useState } from "react";
import { I18nProvider } from "react-aria-components";
import { SlidersHorizontal } from "lucide-react";
import { inOrder, putBefore } from "../../src/order.ts";
import { search } from "../../src/search.ts";
import { waysOf } from "../../src/steps.ts";
import { timelineOf } from "../../src/timeline.ts";
import { spotOf, treeOf } from "../../src/tree.ts";
import type { Reply, Snapshot } from "../../src/snapshot.ts";
import { stringsFor } from "../../src/strings/index.ts";
import { goTo, usePlace } from "./address.ts";
import { Calls, useCallsOf } from "./calls.ts";
import { CardView } from "./CardView.tsx";
import type { Part } from "./CardView.tsx";
import { placeProject, showSession, useConnection } from "./connection.ts";
import { kindsOf } from "./kind.ts";
import { LargeCard } from "./LargeCard.tsx";
import { WholeCard } from "./WholeCard.tsx";
import { DaysView, ProjectsView } from "./ProjectsView.tsx";
import { resumeOf, toGoBackTo } from "./resume.ts";
import { ResumeView } from "./ResumeView.tsx";
import { SearchField } from "./SearchField.tsx";
import { SearchView } from "./SearchView.tsx";
import { Settings, useDensity } from "./Settings.tsx";
import { ThreadTree } from "./ThreadTree.tsx";
import type { Folds } from "./ThreadTree.tsx";
import { writePlace } from "./place.ts";
import type { Place } from "./place.ts";
import { Toast } from "./Toast.tsx";
import { Words, useWords } from "./words.ts";

function Notebook({ now }: { now: Snapshot }) {
  const { web, cli } = useWords(),
    [folds, fold] = useState<Folds>(new Map()),
    [reached, reach] = useState<string | null>(null), // the last thread that was chosen
    [opening, setOpening] = useState<string | null>(null), // the id of a session
    [reply, setReply] = useState<Reply | null>(null),
    [query, look] = useState(""),
    [density, keepDensity] = useDensity(),
    [isSetting, set] = useState(false),
    [whole, see] = useState<Part | null>(null), // the card, in a window of its own
    // The order just chosen, until the server tells what the notebook holds from then on.
    [placed, setPlaced] = useState<{ after: Snapshot; order: string[] } | null>(null),
    order = placed?.after === now ? placed.order : now.order;
  const trees = useMemo(
      () => inOrder(treeOf(now.cards, now.projects), order, now.today),
      [now, order],
    ),
    timeline = useMemo(() => timelineOf(trees, now.today), [trees, now.today]),
    kinds = useMemo(() => kindsOf(trees, now), [trees, now]),
    resume = useMemo(() => resumeOf(trees, now), [trees, now]),
    ways = useMemo(() => waysOf(now.cards), [now.cards]),
    calls = useCallsOf(kinds),
    found = useMemo(() => (query.trim() ? search(now.cards, query) : null), [now.cards, query]);

  const place = usePlace(),
    project = place.view === "project" ? place.project : null,
    tree = place.view === "project" && trees.find((one) => (one.project?.id ?? null) === project);
  // Until one is chosen, what comes first is shown: of what is found, or, in a project, of what is to go back to
  // there.
  const chosen = place.view === "projects" ? null : place.card,
    asked = found && !found.some((one) => one.card.id === chosen) ? null : chosen,
    next = toGoBackTo(resume, place.view === "resume" ? undefined : project),
    [first] = (found ?? [...next, ...(tree ? tree.roots : [])]).map((one) => one.card),
    card = asked ?? (found || place.view !== "projects" ? (first?.id ?? null) : null),
    spot = card === null ? null : spotOf(trees, card),
    shown = now.cards.find(({ id }) => id === card);

  // A thread that is chosen, here, from elsewhere or by the address, shows in its tree: those above it unfold, and
  // stay so once another is chosen.
  if (chosen !== reached) {
    reach(chosen);
    const above = chosen === null ? [] : (spotOf(trees, chosen)?.above ?? []);
    if (above.length) fold(new Map([...folds, ...above.map(({ id }) => [id, false] as const)]));
  }
  const select = (id: string): void =>
    goTo({ view: "project", project: spotOf(trees, id)?.project?.id ?? null, card: id });
  async function show(id: string, session: string): Promise<void> {
    if (opening !== null) return;
    setOpening(session);
    setReply(null);
    setReply((await showSession(id, session)) ?? { ok: false, said: web.noAnswer });
    setOpening(null);
  }
  async function put(id: string, before: string | null): Promise<void> {
    const ids = trees.flatMap((one) => one.project?.id ?? []),
      next = putBefore(ids, id, before);
    if (next.every((one, n) => one === ids[n])) return;
    setPlaced({ after: now, order: next });
    setReply(null);
    const answer = (await placeProject(id, before)) ?? { ok: false, said: web.noAnswer };
    if (answer.ok) return;
    setPlaced(null);
    setReply(answer);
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
      way: ways.get(shown.id) ?? null,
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
          {...{ kinds, ways, select, folds, fold }}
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
      inProject || (
        <ProjectsView {...{ timeline, resume, choose }} put={(id, to) => void put(id, to)} />
      )
    );
  // Going elsewhere leaves the search.
  const tab = (to: Place, name: string) => (
    <a
      href={writePlace(to)}
      aria-current={
        !found && (place.view === "resume") === (to.view === "resume") ? "page" : undefined
      }
      onClick={() => look("")}
    >
      {name}
    </a>
  );
  return (
    <Calls value={calls}>
      <div className={isEvery ? "page every" : "page"}>
        <div className="threads">
          <h1 className="unseen">Loose threads</h1>
          <nav className="tabs">
            {tab({ view: "projects" }, web.projects)}
            {tab({ view: "resume", card: null }, web.resume)}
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
            <SearchField query={query} look={look} move={moveInFound} />
            <button
              aria-label={web.settings}
              title={web.settings}
              aria-haspopup="dialog"
              onClick={() => set(true)}
            >
              <SlidersHorizontal />
            </button>
          </div>
          {isEvery ? (
            <DaysView {...{ timeline, choose }} />
          ) : at ? (
            <CardView
              {...at.going}
              kind={at.kind}
              way={at.way}
              project={at.spot.project}
              {...{ select, choose, see }}
              close={() =>
                goTo(
                  place.view === "project"
                    ? { ...place, card: null }
                    : { view: "resume", card: null },
                )
              }
            />
          ) : (
            !found && <p className="card">{web.chooseThread}</p>
          )}
        </main>
      </div>
      {isSetting && (
        <Settings density={density} keep={keepDensity} home={now.home} close={() => set(false)} />
      )}
      {whole && at ? (
        <LargeCard label={at.going.card.title} close={() => see(null)}>
          <WholeCard
            {...at.going}
            {...{ kinds, select, part: whole }}
            spot={at.spot}
            way={at.way}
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
    </Calls>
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
