// The threads of a project, each under its parent, as the stops of a line and of its branches.
import { useEffect, useMemo, useRef } from "react";
import { Button, Collection, Tree, TreeItem, TreeItemContent } from "react-aria-components";
import { ChevronRight } from "lucide-react";
import type { Card } from "../../src/card.ts";
import type { TreeNode } from "../../src/tree.ts";
import { KINDS, isTask, useKindName } from "./kind.ts";
import type { Kind } from "./kind.ts";
import { Knot } from "./Knot.tsx";
import { cardsIn, idsIn, parentsIn, rowsOf, unfinished } from "./rows.ts";
import type { Row } from "./rows.ts";
import { useUnfold } from "./unfold.ts";
import { useWords } from "./words.ts";

// The lines that pass on their way down, then this thread's own: from the one before it on the same line, or
// from its parent when it is the first, and down to the next.
function Lines({ row: { first, goesOn }, holds }: { row: Row; holds: boolean }) {
  const depth = goesOn.length - 1;
  return (
    <>
      {goesOn.map((passes, n) => {
        const kind = n < depth ? "" : first ? " down" : passes ? "" : " up";
        return (
          (passes || (n === depth && !first)) && (
            <i key={n} className={`rail${kind}`} style={{ "--n": n }} />
          )
        );
      })}
      {first && depth > 0 && <i className="branch" style={{ "--n": depth - 1 }} />}
      {holds && <i className="rail stem" style={{ "--n": depth }} />}
    </>
  );
}

type Kinds = Map<string, Kind>;
function ThreadRow({ row, kinds }: { row: Row; kinds: Kinds }) {
  const { web } = useWords(),
    nameOf = useKindName(),
    { card, goesOn, under } = row,
    kind = kinds.get(card.id) ?? card.status;
  return (
    <TreeItem
      id={card.id}
      textValue={`${card.title}, ${nameOf(kind, card)}`}
      className={`row ${kind}`}
    >
      <TreeItemContent>
        {({ hasChildItems, isExpanded }) => (
          <div className="thread" style={{ "--n": goesOn.length - 1 }}>
            <Lines row={row} holds={hasChildItems && isExpanded} />
            <span className="at" title={nameOf(kind, card)}>
              <Knot kind={kind} card={card} />
            </span>
            <b>{card.title}</b>
            {hasChildItems && (
              <Button slot="chevron" className="chevron" aria-label={web.fold(card.title)}>
                <ChevronRight />
              </Button>
            )}
          </div>
        )}
      </TreeItemContent>
      <Collection items={under}>{(one) => <ThreadRow row={one} kinds={kinds} />}</Collection>
    </TreeItem>
  );
}

// What each sign means, for those that are there to be seen. The two shapes too, once there are both.
function Legend({ cards, kinds }: { cards: Card[]; kinds: Kinds }) {
  const { web } = useWords(),
    nameOf = useKindName();
  const kindIn = (card: Card): Kind => kinds.get(card.id) ?? card.status,
    seen = new Set(cards.map(kindIn));
  return (
    <ul className="legend">
      {cards.some((card) => isTask(kindIn(card), card)) && (
        <>
          <li>
            <i className="knot shape task" />
            {web.types.task}
          </li>
          <li>
            <i className="knot shape" />
            {web.types.exploration}
          </li>
        </>
      )}
      {KINDS.filter((kind) => seen.has(kind)).map((kind) => (
        <li key={kind}>
          <Knot kind={kind} />
          {nameOf(kind)}
        </li>
      ))}
    </ul>
  );
}

type Shown = {
  label: string;
  roots: TreeNode[];
  kinds: Kinds;
  selected: string | null;
  select: (card: string) => void;
  folded: ReadonlySet<string>; // the threads whose own are hidden
  fold: (folded: ReadonlySet<string>) => void;
};
export function ThreadTree({ label, roots, kinds, selected, select, folded, fold }: Shown) {
  const { web } = useWords(),
    box = useRef<HTMLDivElement>(null);
  const left = useMemo(() => unfinished(roots), [roots]),
    all = useMemo(() => idsIn(roots), [roots]),
    ids = useMemo(() => idsIn(left), [left]);
  const done = all.length - ids.length,
    isDone = selected !== null && all.includes(selected) && !ids.includes(selected),
    [whole, showDone] = useUnfold(selected, isDone),
    nodes = whole ? roots : left;
  const rows = useMemo(() => rowsOf(nodes), [nodes]),
    parents = useMemo(() => parentsIn(nodes), [nodes]);
  // It may also be out of sight.
  useEffect(() => {
    box.current?.querySelector("[aria-selected=true]")?.scrollIntoView({ block: "nearest" });
  }, [selected]);
  return (
    <div ref={box}>
      <Legend cards={cardsIn(nodes)} kinds={kinds} />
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
        {(row) => <ThreadRow row={row} kinds={kinds} />}
      </Tree>
      {done > 0 && (
        <button className="link ended" aria-expanded={whole} onClick={() => showDone(!whole)}>
          {whole ? web.hideDone : web.done(done)}
        </button>
      )}
    </div>
  );
}
