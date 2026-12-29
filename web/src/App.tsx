// The page: what the server tells of the notebook, or why it tells nothing.
import { useEffect, useMemo, useState } from "react";
import type { CSSProperties } from "react";
import { I18nProvider } from "react-aria-components";
import { prioritiesOf, spotOf, treeOf } from "../../src/tree.ts";
import type { Snapshot } from "../../src/snapshot.ts";
import { stringsFor } from "../../src/strings/index.ts";
import { goTo, usePlace } from "./address.ts";
import { useConnection } from "./connection.ts";
import { Legend, ThreadTree } from "./ThreadTree.tsx";
import { timelineOf } from "./timeline.ts";
import { TimelineView } from "./TimelineView.tsx";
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

function Notebook({ now }: { now: Snapshot }) {
  const { web, cli } = useWords(),
    [folded, fold] = useState<ReadonlySet<string>>(new Set());
  const trees = useMemo(() => treeOf(now.cards, now.projects), [now]),
    timeline = useMemo(() => timelineOf(trees, now.today), [trees, now.today]);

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
  const title = tree?.project?.title ?? cli.noProject;
  return (
    <main>
      <div className="middle">
        <TimelineView
          timeline={timeline}
          project={project}
          colorOf={colorOf}
          choose={(id) => goTo({ project: id })}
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
              now={now}
              selected={card}
              select={(id) => goTo({ card: id })}
              folded={folded}
              fold={fold}
            />
          ) : (
            <p>{web.emptyProject}</p>
          )}
          <Legend />
        </section>
      </div>
    </main>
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
        <header>
          <h1>Loose threads</h1>
          <p>{now.home}</p>
        </header>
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
