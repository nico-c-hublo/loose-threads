// The threads of a project, each under its parent.
import { createContext, useContext, useEffect, useMemo, useRef } from "react";
import { Button, Collection, Tree, TreeItem, TreeItemContent } from "react-aria-components";
import { ChevronRight, SquareTerminal } from "lucide-react";
import { STANDINGS } from "../../src/card.ts";
import type { Card } from "../../src/card.ts";
import type { Snapshot } from "../../src/snapshot.ts";
import { isUmbrella } from "../../src/tree.ts";
import type { TreeNode } from "../../src/tree.ts";
import { Knot, KnotOf } from "./Knot.tsx";
import { parentsIn, rowsOf } from "./rows.ts";
import type { Row } from "./rows.ts";
import { useDay, useWords } from "./words.ts";

// `opening` is the session that was asked for, until it is there. The rows get this from the context: React Aria
// keeps a row as it was drawn as long as its thread is the same.
type Going = { opening: string | null; show: (card: string, session: string) => void };
const GoingContext = createContext<Going>({ opening: null, show: () => {} });

const STEP = 38, // from a thread to those under it, in pixels
  LINE = 13; // from the start of a row to the middle of its knot

// Down from each ancestor whose line goes on, and across from the parent to this row's knot.
function Lines({ rails, holds }: { rails: boolean[]; holds: boolean }) {
  return (
    <>
      {rails.map(
        (goesOn, n) => goesOn && <i key={n} className="rail" style={{ left: n * STEP + LINE }} />,
      )}
      {rails.length > 0 && (
        <i className="elbow" style={{ left: (rails.length - 1) * STEP + LINE }} />
      )}
      {holds && <i className="stem" style={{ left: rails.length * STEP + LINE }} />}
    </>
  );
}

// For a thread with a session that is open: straight to its tab.
function GoButton({ card, now }: { card: Card; now: Snapshot }) {
  const { web } = useWords(),
    { opening, show } = useContext(GoingContext),
    open = card.sessions.map(({ id }) => now.sessions[id]).filter((one) => one?.is === "open"),
    session = now.main[card.id];
  if (!open.length || session === undefined) return null;
  const busy = open.some((one) => one.busy),
    state = busy ? web.busy : web.open;
  return (
    <span title={state}>
      <Button
        className={busy ? "button go busy" : "button go"}
        aria-label={`${web.goTo}. ${state}`}
        isPending={opening !== null}
        onPress={() => show(card.id, session)}
      >
        <SquareTerminal size={15} aria-hidden="true" />
        {web.goToOne}
      </Button>
    </span>
  );
}

function ThreadRow({ row, now }: { row: Row; now: Snapshot }) {
  const { web } = useWords(),
    day = useDay(),
    { card, rails, under } = row,
    kind = `${card.status}${isUmbrella(row) ? " umbrella" : ""}`;
  return (
    <TreeItem id={card.id} textValue={card.title} className={`row ${kind}`}>
      <TreeItemContent>
        {({ hasChildItems, isExpanded }) => (
          <div className="line" style={{ paddingLeft: rails.length * STEP }}>
            <Lines rails={rails} holds={hasChildItems && isExpanded} />
            <KnotOf node={row} today={now.today} />
            <span className="text">
              <b>{card.title}</b>
              {card.question && <small>{card.question}</small>}
            </span>
            <span className="meta">
              <GoButton card={card} now={now} />
              {card.sessions.length > 1 && `${web.sessions(card.sessions.length)} · `}
              {day(card.date)}
            </span>
            {hasChildItems && (
              <Button slot="chevron" className="chevron" aria-label={web.fold(card.title)}>
                <ChevronRight size={16} />
              </Button>
            )}
          </div>
        )}
      </TreeItemContent>
      <Collection items={under}>{(one) => <ThreadRow row={one} now={now} />}</Collection>
    </TreeItem>
  );
}

type Shown = Going & {
  label: string;
  roots: TreeNode[];
  now: Snapshot;
  selected: string | null;
  select: (card: string) => void;
  folded: ReadonlySet<string>; // the threads whose own are hidden
  fold: (folded: ReadonlySet<string>) => void;
};
export function ThreadTree(shown: Shown) {
  const { label, roots, now, selected, select, folded, fold, opening, show } = shown;
  const box = useRef<HTMLDivElement>(null),
    rows = useMemo(() => rowsOf(roots), [roots]),
    parents = useMemo(() => parentsIn(roots), [roots]);
  // Chosen from elsewhere, it may be out of sight.
  useEffect(() => {
    box.current?.querySelector("[aria-selected=true]")?.scrollIntoView({ block: "nearest" });
  }, [selected]);
  return (
    <GoingContext value={{ opening, show }}>
      <div ref={box}>
        <Tree
          aria-label={label}
          className="tree"
          items={rows}
          selectionMode="single"
          selectionBehavior="replace"
          disallowEmptySelection
          selectedKeys={selected === null ? [] : [selected]}
          onSelectionChange={(keys) => {
            const [key] = keys === "all" ? [] : keys;
            if (key !== undefined) select(String(key));
          }}
          expandedKeys={parents.filter((id) => !folded.has(id))}
          onExpandedChange={(keys) => {
            const others = [...folded].filter((id) => !parents.includes(id));
            fold(new Set([...others, ...parents.filter((id) => !keys.has(id))]));
          }}
        >
          {(row) => <ThreadRow row={row} now={now} />}
        </Tree>
      </div>
    </GoingContext>
  );
}

export function Legend() {
  const { web, panel } = useWords();
  return (
    <div className="legend">
      <span>
        <Knot standing="waiting" />
        {web.waitingNow}
      </span>
      {(["active", "idea", "paused", "done"] as const satisfies (keyof typeof STANDINGS)[]).map(
        (standing) => (
          <span key={standing}>
            <Knot standing={standing} />
            {panel.standing[standing]}
          </span>
        ),
      )}
      <span>
        <Knot standing="active" umbrella />
        {web.umbrella}
      </span>
    </div>
  );
}
