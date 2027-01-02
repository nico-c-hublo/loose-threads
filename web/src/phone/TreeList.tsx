// The threads of a project on the phone, each under its parent, as on the computer, and in the order that the person gave them. One that
// is held can be put elsewhere.
import { useRef, useState } from "react";
import { ChevronRight } from "lucide-react";
import type { Tree } from "../../../src/tree.ts";
import { unmarked } from "../blocks.ts";
import { gapAt, linesOf, movedWith } from "../gaps.ts";
import { isYours, useKindName } from "../kind.ts";
import { Lines } from "../Lines.tsx";
import { linksFor, waitedBy } from "../links.ts";
import { useGlide } from "../motion.ts";
import { foldedAtFirst, idsIn, rowsOf, unfinished } from "../rows.ts";
import type { Row } from "../rows.ts";
import { useStand } from "../Stop.tsx";
import { useWords } from "../words.ts";
import { useArrange } from "./arrange.ts";
import type { Carried, Target } from "./arrange.ts";
import type { Doing } from "./doing.ts";
import { goTo } from "./going.ts";
import type { Seen } from "./lists.ts";
import { useMenus } from "./menus.ts";
import { SignButton } from "./Stop.tsx";

const STEP = 1.5; // rem, from a line of the tree to the next: `--step` in the styles
// What the person folded, true, or unfolded, false, for as long as the page is open.
const folds = new Map<string, boolean>();

type Shown = { tree: Tree; seen: Seen; doing: Doing; link: (card: string, to: string) => void };
export function TreeList({ tree: { project, roots }, seen, doing, link }: Shown) {
  const { open } = useMenus(),
    { kinds, now } = seen,
    list = useRef<HTMLUListElement>(null),
    left = unfinished(roots),
    [atFirst] = useState(() => new Set(foldedAtFirst(left, kinds, now.today))),
    [, redraw] = useState(0);
  const isFolded = (id: string): boolean => folds.get(id) ?? atFirst.has(id),
    rows = rowsOf(left),
    lines = linesOf(rows, isFolded);
  function fold(id: string): void {
    folds.set(id, !isFolded(id));
    redraw((n) => n + 1);
  }
  useGlide(list, ":scope > li[data-card]", { opens: 350, closes: 250 });
  async function drop(id: string, target: Target): Promise<unknown> {
    const card = now.cards.find((one) => one.id === id);
    if (!card) return;
    if (target.is === "on") return link(id, target.id);
    const { parent, before } = target.gap;
    return doing.place(
      card,
      parent === null ? { project: project?.id ?? null } : { parent },
      before,
    );
  }
  const carried = useArrange(list, {
    ...{ open, drop },
    onto: (id, other) => linksFor(now.cards, id, other).length > 0,
    gap(id, at, wanted) {
      const gone = movedWith(roots, id),
        others = lines.filter((line) => !gone.has(line.id)),
        next = at === null ? others.length : others.findIndex((line) => line.id === at);
      return gapAt(others, next, wanted, roots, id);
    },
    depthOf: (id) => lines.find((line) => line.id === id)?.depth ?? 0,
    isWith: (id, other) => movedWith(roots, id).has(other),
    step: () => STEP * parseFloat(getComputedStyle(document.documentElement).fontSize),
  });
  const gone = carried?.isMoving ? movedWith(roots, carried.id) : new Set<string>();
  const drawn = (all: Row[]): Row[] =>
    all.flatMap((row) => [row, ...(isFolded(row.id) ? [] : drawn(row.under))]);
  return (
    <ul ref={list} className={`stops tree ${carried?.isMoving ? "arranging" : ""}`}>
      {drawn(rows).map((row) => (
        <TreeStop
          key={row.id}
          {...{ row, seen, carried, fold }}
          isOpen={!isFolded(row.id)}
          isGone={gone.has(row.id)}
        />
      ))}
      {carried?.target?.is === "gap" && (
        <li
          className="gap"
          aria-hidden="true"
          style={{ top: carried.target.top, "--n": carried.target.gap.depth }}
        />
      )}
    </ul>
  );
}

type Drawn = {
  row: Row;
  seen: Seen;
  carried: Carried | null;
  isOpen: boolean; // whether those under it show
  isGone: boolean; // it is on its way elsewhere, or the one that it is under is
  fold: (id: string) => void;
};
function TreeStop({ row, seen, carried, isOpen, isGone, fold }: Drawn) {
  const { web } = useWords(),
    standOf = useStand(),
    nameOf = useKindName(),
    { of } = useMenus(),
    { card, under, goesOn } = row,
    { kinds, now } = seen,
    kind = kinds.get(card.id) ?? card.status,
    below = idsIn(under),
    yours = below.filter((id) => isYours(kinds.get(id))).length,
    first = waitedBy(now.cards, card).map(({ title }) => unmarked(title)),
    isOver = carried?.target?.is === "on" && carried.target.id === card.id,
    isHeld = of === card.id || (carried?.id === card.id && !carried.isMoving);
  return (
    <li
      data-card={card.id}
      className={[kind, isHeld && "held", isOver && "over", isGone && "gone"]
        .filter(Boolean)
        .join(" ")}
      style={{ "--n": goesOn.length - 1 }}
    >
      <Lines row={row} holds={under.length > 0 && isOpen} />
      <button className="stop" onClick={() => goTo({ at: "card", card: card.id })}>
        <span>
          <span className="unseen">{nameOf(kind, card)}, </span>
          <b>{unmarked(card.title)}</b>
          <small>{standOf({ card, kind, project: null }, now.today)}</small>
          {first.length > 0 && <small>{web.isAfter(first)}</small>}
        </span>
      </button>
      <SignButton card={card} kind={kind} />
      {under.length > 0 && (
        <button
          className="fold"
          aria-expanded={isOpen}
          aria-label={`${isOpen ? web.fold : web.unfold}, ${unmarked(card.title)}`}
          onClick={() => fold(card.id)}
        >
          {!isOpen && (
            <span className={yours ? "yours" : undefined}>
              {below.length}
              <span className="unseen">
                {" "}
                {web.below(below.length)}
                {yours > 0 && `, ${web.toYou(yours)}`}
              </span>
            </span>
          )}
          <ChevronRight aria-hidden="true" />
        </button>
      )}
    </li>
  );
}
