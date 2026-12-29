// The page: what the server tells of the notebook, or why it tells nothing.
import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { I18nProvider } from "react-aria-components";
import { Search } from "lucide-react";
import { search } from "../../src/search.ts";
import { prioritiesOf, spotOf, treeOf } from "../../src/tree.ts";
import type { Reply, Snapshot } from "../../src/snapshot.ts";
import { stringsFor } from "../../src/strings/index.ts";
import { goTo, usePlace } from "./address.ts";
import { CardView } from "./CardView.tsx";
import { showSession, useConnection } from "./connection.ts";
import { DensityChoice } from "./DensityChoice.tsx";
import { useKept } from "./kept.ts";
import { LargeCard } from "./LargeCard.tsx";
import { SearchView } from "./SearchView.tsx";
import { sideOf } from "./side.ts";
import { SideView } from "./SideView.tsx";
import { Legend, ThreadTree } from "./ThreadTree.tsx";
import { timelineOf } from "./timeline.ts";
import { TimelineView } from "./TimelineView.tsx";
import { Toast } from "./Toast.tsx";
import { Words, useWords } from "./words.ts";

// One for each project, in the order of their files, then of those that have none. No red: it is for what waits
// for the person.
const COLORS = [
  "#2f6fde",
  "#c2457f",
  "#e07a1f",
  "#6b57c8",
  "#0f8f8c",
  "#8a6d3b",
  "#3f7f93",
  "#5b8c1e",
  "#c99700",
  "#3a4a9f",
  "#7b7f8a",
];

// Whether the column on the left, or the timeline, is folded. On a narrow screen, they are at first.
const NARROW = 760; // px
const readFolded = (kept: string | null): "yes" | "no" =>
  (kept === null ? innerWidth <= NARROW : kept === "yes") ? "yes" : "no";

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
    [sideFolded, foldSide] = useKept("side-folded", readFolded),
    [timelineFolded, foldTimeline] = useKept("timeline-folded", readFolded),
    [query, look] = useState(""),
    [large, enlarge] = useState(false); // the card, in a window of its own
  const trees = useMemo(() => treeOf(now.cards, now.projects), [now]),
    timeline = useMemo(() => timelineOf(trees, now.today), [trees, now.today]),
    side = useMemo(() => sideOf(trees, now.today), [trees, now.today]),
    found = useMemo(() => (query.trim() ? search(now.cards, query) : null), [now.cards, query]);

  // Without a place in the address, the thread that comes first, or else the latest.
  const asked = usePlace(),
    first = prioritiesOf(now.cards).find((card) => card) ?? now.cards[0],
    place = asked ?? (first ? { card: first.id } : { project: null });
  const card = "card" in place ? place.card : null,
    spot = card === null ? null : spotOf(trees, card),
    project = "project" in place ? place.project : (spot?.project?.id ?? null),
    tree = trees.find((one) => (one.project?.id ?? null) === project);

  const colorOf = (id: string | null): CSSProperties => {
    const n = trees.findIndex((one) => (one.project?.id ?? null) === id);
    return { "--c": COLORS[n % COLORS.length] };
  };
  const title = tree?.project?.title ?? cli.noProject,
    shown = now.cards.find(({ id }) => id === card);
  // A thread chosen from elsewhere shows in the tree, even when those above it are folded.
  function select(id: string): void {
    const above = spotOf(trees, id)?.above.map((one) => one.id) ?? [];
    if (above.some((one) => folded.has(one)))
      fold(new Set([...folded].filter((one) => !above.includes(one))));
    goTo({ card: id });
  }
  async function show(id: string, session: string): Promise<void> {
    if (opening !== null) return;
    if (id !== card) select(id);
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
  // Going elsewhere from what was found leaves the search.
  const choose = (id: string | null): void => {
    look("");
    goTo({ project: id });
  };
  const drawn = (isLarge: boolean) =>
    shown && spot ? (
      <CardView
        card={shown}
        large={isLarge}
        {...{ spot, now, opening, select, choose, enlarge }}
        show={(session) => void show(shown.id, session)}
        close={() => goTo({ project })}
      />
    ) : null;
  // In the window while there is one: what is under it can't be reached.
  const toast = <Toast reply={reply} close={() => setReply(null)} />;
  const threads = (
    <>
      <TimelineView
        folded={timelineFolded === "yes"}
        fold={(next) => foldTimeline(next ? "yes" : "no")}
        {...{ timeline, project, colorOf, choose }}
      />
      <section style={colorOf(project)}>
        <div className="head">
          <h2>{title}</h2>
          <p className="small">{tree?.project?.description}</p>
        </div>
        {tree?.roots.length ? (
          <ThreadTree
            key={project}
            label={web.threadsOf(title)}
            roots={tree.roots}
            selected={card}
            show={(id, session) => void show(id, session)}
            {...{ now, opening, select, folded, fold }}
          />
        ) : (
          <p>{web.emptyProject}</p>
        )}
        <Legend />
      </section>
    </>
  );
  return (
    <>
      <header>
        <h1>Loose threads</h1>
        <p>{now.home}</p>
        <DensityChoice />
        <SearchField query={query} look={look} move={moveInFound} />
      </header>
      <main className={sideFolded === "yes" ? "slim" : ""}>
        <SideView
          folded={sideFolded === "yes"}
          fold={(next) => foldSide(next ? "yes" : "no")}
          today={now.today}
          {...{ side, colorOf }}
          select={(id) => {
            look("");
            select(id);
          }}
        />
        <div className="middle">
          {found ? (
            <SearchView
              today={now.today}
              selected={card}
              projectOf={(id) => spotOf(trees, id)?.project ?? null}
              {...{ found, select, colorOf }}
            />
          ) : (
            threads
          )}
        </div>
        <aside className={asked ? "card pane" : "card pane unasked"} style={colorOf(project)}>
          {drawn(false) ?? <p className="small hint">{web.chooseThread}</p>}
        </aside>
        {large && shown ? (
          <LargeCard label={shown.title} style={colorOf(project)} close={() => enlarge(false)}>
            {drawn(true)}
            {toast}
          </LargeCard>
        ) : (
          toast
        )}
      </main>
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
