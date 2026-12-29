// The threads of a project, each under its parent, as the stops of a line and of its branches.
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Button, Collection, Tree, TreeItem, TreeItemContent } from "react-aria-components";
import { ChevronRight } from "lucide-react";
import type { Card } from "../../src/card.ts";
import type { Way, Ways } from "../../src/steps.ts";
import type { TreeNode } from "../../src/tree.ts";
import { useCalls } from "./calls.ts";
import { KINDS, isTask, isYours, useKindName } from "./kind.ts";
import type { Kind, Kinds } from "./kind.ts";
import { Knot } from "./Knot.tsx";
import { MiniWay } from "./MiniWay.tsx";
import { useGlide } from "./motion.ts";
import { cardsIn, foldedAtFirst, idsIn, parentsIn, rowsOf, unfinished } from "./rows.ts";
import type { Row } from "./rows.ts";
import { useWayName } from "./way.ts";
import { useWords } from "./words.ts";

// The lines that pass on their way down, then this thread's own: from the one before it on the same line, or
// from its parent when it is the first, and down to the next.
function Lines({ row: { first, goesOn }, holds }: { row: Row; holds: boolean }) {
  const depth = goesOn.length - 1;
  return (
    <>
      {goesOn.map((passes, n) => {
        const kind = n < depth ? " past" : first ? " down" : passes ? "" : " up";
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

type ThreadShown = {
  row: Row;
  kind: Kind;
  way: Way | null;
  isChosen: boolean;
  isOpen: boolean; // whether those under it show
  under: { count: number; yours: string[]; said: string };
};
function Thread({ row, kind, way, isChosen, isOpen, under }: ThreadShown) {
  const { web } = useWords(),
    nameOf = useKindName(),
    calls = useCalls(),
    box = useRef<HTMLDivElement>(null),
    { card, goesOn } = row,
    isCalling = under.yours.some((id) => calls.has(id)),
    yours = isCalling ? "yours calls" : under.yours.length ? "yours" : "";
  // The one that is chosen may be out of sight, also when the page opens. React Aria draws the rows after the
  // tree, so it is for each row to say that it is there.
  useLayoutEffect(() => {
    if (isChosen) box.current?.scrollIntoView({ block: "nearest" });
  }, [isChosen]);
  return (
    <div ref={box} className="thread" style={{ "--n": goesOn.length - 1 }}>
      <Lines row={row} holds={under.count > 0 && isOpen} />
      <span className="at" title={nameOf(kind, card)}>
        <Knot kind={kind} card={card} />
      </span>
      <span className="says">
        <b>{card.title}</b>
        {way && <MiniWay way={way} />}
      </span>
      {under.count > 0 && !isOpen && (
        <small className={`below ${yours}`} title={under.said}>
          {under.count}
        </small>
      )}
      {under.count > 0 && (
        <Button slot="chevron" className="chevron" aria-label={web.fold(card.title)}>
          <ChevronRight />
        </Button>
      )}
    </div>
  );
}

type RowShown = { row: Row; kinds: Kinds; ways: Ways };
function ThreadRow({ row, kinds, ways }: RowShown) {
  const { web } = useWords(),
    nameOf = useKindName(),
    wayName = useWayName(),
    { card } = row,
    kind = kinds.get(card.id) ?? card.status,
    way = (kind !== "done" && ways.get(card.id)) || null;
  const below = idsIn(row.under),
    yours = below.filter((id) => isYours(kinds.get(id))),
    said = [below.length && web.below(below.length), yours.length && web.toYou(yours.length)];
  const under = { count: below.length, yours, said: said.filter(Boolean).join(", ") };
  return (
    <TreeItem
      id={card.id}
      textValue={[card.title, nameOf(kind, card), way && wayName(way), under.said]
        .filter(Boolean)
        .join(", ")}
      className={`row ${kind}`}
    >
      <TreeItemContent>
        {({ isExpanded, isSelected }) => (
          <Thread {...{ row, kind, way, under }} isChosen={isSelected} isOpen={isExpanded} />
        )}
      </TreeItemContent>
      <Collection items={row.under}>
        {(one) => <ThreadRow row={one} kinds={kinds} ways={ways} />}
      </Collection>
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

// What the person folded, true, or unfolded, false. The others stay as they were when the tree came: were they
// worked out again at each change, a branch would fold under the eyes of the person who pauses a thread in it.
export type Folds = ReadonlyMap<string, boolean>;
type Shown = {
  label: string;
  roots: TreeNode[];
  kinds: Kinds;
  ways: Ways;
  selected: string | null;
  select: (card: string) => void;
  folds: Folds;
  fold: (folds: Folds) => void;
};
export function ThreadTree({ label, roots, kinds, ways, selected, select, folds, fold }: Shown) {
  const { web } = useWords(),
    list = useRef<HTMLDivElement>(null);
  useGlide(list, ".tree > .row", { opens: 350, closes: 250, isTree: true });
  const left = useMemo(() => unfinished(roots, selected), [roots, selected]),
    done = useMemo(() => idsIn(roots).length - idsIn(left).length, [roots, left]),
    [whole, showDone] = useState(false),
    nodes = whole ? roots : left;
  const rows = useMemo(() => rowsOf(nodes), [nodes]),
    parents = useMemo(() => parentsIn(nodes), [nodes]);
  const [atFirst] = useState(() => ({
    left: new Set(foldedAtFirst(left, kinds)),
    whole: new Set(foldedAtFirst(roots, kinds)),
  }));
  const isFolded = (id: string): boolean =>
    folds.get(id) ?? (whole ? atFirst.whole : atFirst.left).has(id);
  return (
    <div>
      <Legend cards={cardsIn(nodes)} kinds={kinds} />
      <Tree
        ref={list}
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
        expandedKeys={parents.filter((id) => !isFolded(id))}
        onExpandedChange={(keys) => {
          const changed = parents.filter((id) => keys.has(id) === isFolded(id));
          fold(new Map([...folds, ...changed.map((id) => [id, !keys.has(id)] as const)]));
        }}
      >
        {(row) => <ThreadRow row={row} kinds={kinds} ways={ways} />}
      </Tree>
      {done > 0 && (
        <button className="link ended" aria-expanded={whole} onClick={() => showDone(!whole)}>
          {whole ? web.hideDone : web.done(done)}
        </button>
      )}
    </div>
  );
}
