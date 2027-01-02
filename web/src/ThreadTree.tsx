// The threads of a project, each under its parent, as the stops of a line and of its branches.
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent, ReactNode, RefObject } from "react";
import {
  Button,
  Collection,
  Tree,
  TreeItem,
  TreeItemContent,
  useDragAndDrop,
} from "react-aria-components";
import { ChevronRight } from "lucide-react";
import { isClosed } from "../../src/card.ts";
import type { Card, Destination } from "../../src/card.ts";
import type { Way, Ways } from "../../src/steps.ts";
import { allUnder } from "../../src/tree.ts";
import type { TreeNode } from "../../src/tree.ts";
import { useCalls } from "./calls.ts";
import { takes } from "./destinations.ts";
import { Grip } from "./Grip.tsx";
import { isClosedKind, isYours, shapeOf, useKindName } from "./kind.ts";
import type { Kind, Kinds } from "./kind.ts";
import { Knot, TYPE_ICONS } from "./Knot.tsx";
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

// What the page is brought to: the thread that the person chose, or the one that shows by itself as they arrive.
type Reaching = {
  isAsked: boolean;
  isBeside: () => boolean; // its card shows: on a narrow screen, one that nobody chose doesn't
  hasArrived: RefObject<boolean>;
};
type ThreadShown = Reaching & {
  row: Row;
  kind: Kind;
  way: Way | null;
  isChosen: boolean;
  isOpen: boolean; // whether those under it show
  under: { count: number; yours: string[]; said: string };
};
function Thread({ row, kind, way, isChosen, isOpen, under, ...reaching }: ThreadShown) {
  const { web } = useWords(),
    nameOf = useKindName(),
    calls = useCalls(),
    box = useRef<HTMLDivElement>(null),
    { card, goesOn } = row,
    { isAsked, isBeside, hasArrived } = reaching,
    isCalling = under.yours.some((id) => calls.has(id)),
    yours = isCalling ? "yours calls" : under.yours.length ? "yours" : "";
  // The one that the person chose may be out of sight, also when the page opens. React Aria draws the rows after the
  // tree, so it is for each row to say that it is there. One that shows by itself is brought into sight when the project opens,
  // and moves nothing from then on: the page would move alone when another one comes first.
  useLayoutEffect(() => {
    if (!isChosen) return;
    if (isAsked || (!hasArrived.current && isBeside()))
      box.current?.scrollIntoView({ block: "nearest" });
    hasArrived.current = true;
  }, [isChosen, isAsked, isBeside, hasArrived]);
  return (
    <div ref={box} className="thread" style={{ "--n": goesOn.length - 1 }}>
      <Grip />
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
        <Button slot="chevron" className="chevron" aria-label={isOpen ? web.fold : web.unfold}>
          <ChevronRight />
        </Button>
      )}
    </div>
  );
}

type RowShown = Reaching & { row: Row; kinds: Kinds; ways: Ways; moved: Set<string> };
function ThreadRow({ row, moved, kinds, ways, isAsked, isBeside, hasArrived }: RowShown) {
  const { web } = useWords(),
    nameOf = useKindName(),
    wayName = useWayName(),
    { card } = row,
    kind = kinds.get(card.id) ?? card.status,
    way = (!isClosedKind(kind) && ways.get(card.id)) || null;
  // By their names, rather than all the others: React Aria adds the `id` of this row to what it is given. Those under it would
  // all have it as their key, and the page would go blank as soon as one comes before another.
  const reaching = { isAsked, isBeside, hasArrived };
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
      className={`row ${kind} ${moved.has(card.id) ? "moved" : ""}`}
    >
      <TreeItemContent>
        {({ isExpanded, isSelected }) => (
          <Thread
            {...{ row, kind, way, under }}
            {...reaching}
            isChosen={isSelected}
            isOpen={isExpanded}
          />
        )}
      </TreeItemContent>
      <Collection items={row.under}>
        {(one) => <ThreadRow row={one} {...{ moved, kinds, ways }} {...reaching} />}
      </Collection>
    </TreeItem>
  );
}

// What the signs mean that don't say it themselves, for those that are there to be seen: whose move it is, and what isn't a
// plain exploration. The others have their name under the pointer, and on the card.
const NAMED: readonly Kind[] = ["epic", "waiting", "complete", "claimed", "busy"];
function Legend({ cards, kinds }: { cards: Card[]; kinds: Kinds }) {
  const { web } = useWords(),
    nameOf = useKindName();
  const kindIn = (card: Card): Kind => kinds.get(card.id) ?? card.status,
    seen = new Set(cards.map(kindIn)),
    named = NAMED.filter((kind) => seen.has(kind)),
    shapes = (["build", "bug"] as const).filter((shape) =>
      cards.some((card) => shapeOf(kindIn(card), card) === shape),
    );
  if (!shapes.length && !named.length) return null;
  return (
    <ul className="legend">
      {shapes.map((shape) => {
        const Icon = TYPE_ICONS[shape];
        return (
          <li key={shape}>
            <i className={`knot shape ${shape}`}>
              <Icon strokeWidth={2.5} aria-hidden="true" />
            </i>
            {web.types[shape]}
          </li>
        );
      })}
      {named.map((kind) => (
        <li key={kind}>
          <Knot kind={kind} />
          {nameOf(kind)}
        </li>
      ))}
    </ul>
  );
}

// What follows the pointer: the thread, and how many go with it.
const CARD = "loose-threads/card"; // elsewhere than here, its title is what is dropped
type Carried = { cards: Card[]; kinds: Kinds; id: string | undefined };
function Held({ cards, kinds, id }: Carried) {
  const { web } = useWords(),
    card = cards.find((one) => one.id === id),
    below = card ? allUnder(cards, card.id).length : 0;
  return (
    <div className="held">
      {card && <Knot kind={kinds.get(card.id) ?? card.status} card={card} />}
      <b>{card?.title}</b>
      {below > 0 && <small>{web.andBelow(below)}</small>}
    </div>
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
  today: string;
  selected: string | null;
  isAsked: boolean; // the person chose it, rather than it shows because it comes first
  isBeside: () => boolean;
  select: (card: string) => void;
  goOn: () => void; // to the button of the one that is chosen
  folds: Folds;
  fold: (folds: Folds) => void;
  dragged: string | null; // the thread that is on its way elsewhere
  drag: (card: string | null) => void;
  move: (card: string, to: Destination) => void;
  isGiving: boolean; // a task of the thread that is chosen is on its way
  give: (card: string) => void;
  children: ReactNode; // what comes under it, beside the closed ones
};
export function ThreadTree({ children, ...shown }: Shown) {
  const { label, roots, kinds, ways, today, selected, isAsked, isBeside, select, goOn } = shown,
    { folds, fold, dragged, drag, move, isGiving, give } = shown,
    { web } = useWords(),
    list = useRef<HTMLDivElement>(null),
    hasArrived = useRef(false);
  useGlide(list, ".tree > .row", { opens: 350, closes: 250, isTree: true });
  const left = useMemo(() => unfinished(roots, selected), [roots, selected]),
    hidden = useMemo(() => {
      const shown = new Set(idsIn(left)),
        those = cardsIn(roots).filter(({ id }) => !shown.has(id)),
        aside = those.filter(({ status }) => status === "aside").length;
      return { done: those.length - aside, aside };
    }, [roots, left]),
    [whole, showClosed] = useState(false),
    nodes = whole ? roots : left;
  const rows = useMemo(() => rowsOf(nodes), [nodes]),
    parents = useMemo(() => parentsIn(nodes), [nodes]);
  const [atFirst] = useState(() => ({
    left: new Set(foldedAtFirst(left, kinds, today)),
    whole: new Set(foldedAtFirst(roots, kinds, today)),
  }));
  const isFolded = (id: string): boolean =>
    folds.get(id) ?? (whole ? atFirst.whole : atFirst.left).has(id);
  // Threads are in the order of their dates: dropped between two of them, one would not stay there. It is always under
  // the one it is dropped on.
  const cards = useMemo(() => cardsIn(roots), [roots]),
    moved = useMemo(
      () =>
        new Set(dragged === null ? [] : [dragged, ...allUnder(cards, dragged).map(({ id }) => id)]),
      [cards, dragged],
    );
  const { dragAndDropHooks } = useDragAndDrop({
    getItems: (keys) =>
      cards
        .filter(({ id }) => keys.has(id))
        .map(({ id, title }) => ({ "text/plain": title, [CARD]: id })),
    onDragStart: ({ keys: [key] }) => drag(String(key)),
    onDragEnd: () => drag(null),
    getDropOperation(target) {
      const over =
        target.type === "item" && target.dropPosition === "on"
          ? cards.find(({ id }) => id === target.key)
          : undefined;
      if (!over) return "cancel";
      const canTake = isGiving
        ? over.id !== selected && !isClosed(over)
        : dragged !== null && takes(cards, dragged)(over);
      return canTake ? "move" : "cancel";
    },
    onItemDrop({ target, isInternal }) {
      if (!isInternal && isGiving) give(String(target.key));
    },
    onMove: ({ keys: [key], target }) => move(String(key), { parent: String(target.key) }),
    renderDragPreview: ([item]) => <Held {...{ cards, kinds }} id={item?.[CARD]} />,
  });
  // Enter goes on to the button, from the row of the thread that is chosen only: on its handle, it starts a drag, and during one,
  // it drops.
  function onKey(event: KeyboardEvent): void {
    const isOnRow = event.target instanceof Element && event.target.matches(".row[data-selected]");
    if (event.key !== "Enter" || !isOnRow || dragged !== null || isGiving) return;
    event.preventDefault();
    event.stopPropagation();
    goOn();
  }
  return (
    <div onKeyDownCapture={onKey}>
      <Legend cards={cardsIn(nodes)} kinds={kinds} />
      <Tree
        ref={list}
        aria-label={label}
        className="tree"
        items={rows}
        dependencies={[moved, kinds, ways, isAsked]}
        dragAndDropHooks={dragAndDropHooks}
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
          hasArrived.current = true; // the one that shows may be in a branch that they unfold
          const changed = parents.filter((id) => keys.has(id) === isFolded(id));
          fold(new Map([...folds, ...changed.map((id) => [id, !keys.has(id)] as const)]));
        }}
      >
        {(row) => <ThreadRow {...{ row, moved, kinds, ways, isAsked, isBeside, hasArrived }} />}
      </Tree>
      <div className="after">
        {hidden.done + hidden.aside > 0 && (
          <button className="link" aria-expanded={whole} onClick={() => showClosed(!whole)}>
            {whole ? web.hideClosed : web.closed(hidden.done, hidden.aside)}
          </button>
        )}
        {children}
      </div>
    </div>
  );
}
