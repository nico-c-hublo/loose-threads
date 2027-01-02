// What a thread is, for the one who looks at its tree: an epic, an idea, or where it stands. The page
// gives each kind a sign and a color of its own, and the sign of a build or of a bug another shape.
import { isClosed, isDormant, standingOf } from "../../src/card.ts";
import type { Card, Standing } from "../../src/card.ts";
import { isBusy } from "../../src/snapshot.ts";
import type { Snapshot } from "../../src/snapshot.ts";
import { isAtEnd, leftIn } from "../../src/steps.ts";
import type { Way, Ways } from "../../src/steps.ts";
import { isEpic } from "../../src/tree.ts";
import type { Tree, TreeNode } from "../../src/tree.ts";
import { isToConfirm } from "./claims.ts";
import { useWords } from "./words.ts";

export const KINDS = [
  "epic",
  "waiting",
  "complete",
  "claimed",
  "sketched",
  "busy",
  "active",
  "idea",
  "dormant",
  "paused",
  "done",
  "aside",
] as const satisfies (
  | Standing
  | "busy"
  | "epic"
  | "dormant"
  | "complete"
  | "claimed"
  | "sketched"
)[];
export type Kind = (typeof KINDS)[number];
export type Kinds = ReadonlyMap<string, Kind>; // by the id of the card

// What is the person's to move: an answer, what becomes of a card that Claude proposes, saying that a thread is done, or that
// something in it is. It is yellow. The last can wait: it doesn't call for their eyes.
export const isCalling = (kind: Kind | undefined): boolean =>
  kind === "waiting" || kind === "complete" || kind === "sketched";
export const isYours = (kind: Kind | undefined): boolean => isCalling(kind) || kind === "claimed";
// Whose move a thread is, which gives its line a color: the person's, Claude's, or nobody's.
export const turnOf = (kind: Kind): "yours" | "busy" | undefined =>
  kind === "busy" ? kind : isYours(kind) ? "yours" : undefined;

// All the steps are done, nothing is left over nor asked, and the person hasn't said that the thread is done.
export const isOver = (card: Card, way: Way | null): boolean =>
  standingOf(card) === "active" && isAtEnd(way) && !leftIn(card, way).length;

// The thread is closed, and Claude is no longer working on it.
export const isClosedKind = (kind: Kind): boolean => kind === "done" || kind === "aside";

const isClaimed = (card: Card, { claims }: Pick<Snapshot, "claims">): boolean =>
  (claims[card.id] ?? []).some(isToConfirm);

type Now = Pick<Snapshot, "today" | "sessions" | "claims"> & Partial<Pick<Snapshot, "sketches">>;
// What a dormant thread asks isn't shown as waiting: too many would be. An epic goes on as long as those under it do,
// so it is never dormant itself.
export function kindOf(node: TreeNode, now: Now, way: Way | null = null): Kind {
  const { card } = node;
  if (isBusy(card, now.sessions)) return "busy";
  if (isClosed(card)) return card.status;
  const kept = now.sketches?.[card.id];
  if (kept) return kept.is === "asked" ? "busy" : "sketched";
  const isAsleep = isDormant(card, now.today),
    standing = isOver(card, way) ? "complete" : standingOf(card),
    kind = standing === "active" && isClaimed(card, now) ? "claimed" : standing;
  if (isEpic(node)) return kind === "complete" || (isYours(kind) && !isAsleep) ? kind : "epic";
  return isAsleep ? "dormant" : kind;
}

// Of every thread.
export function kindsOf(trees: Tree[], now: Now, ways: Ways): Kinds {
  const kinds = new Map<string, Kind>();
  const read = (node: TreeNode): void => {
    kinds.set(node.card.id, kindOf(node, now, ways.get(node.card.id)));
    node.under.forEach(read);
  };
  for (const { roots } of trees) roots.forEach(read);
  return kinds;
}

// The shape of its sign: a square for a build, a diamond for a bug, and a circle, null, for the others. An epic is only there
// for the threads under it, whatever its type.
export const shapeOf = (kind: Kind, { type }: Pick<Card, "type">): "build" | "bug" | null =>
  kind === "epic" || type === "epic" ? null : type;

// A build says that it is one, as a bug, and an epic whose sign says something else. The others are explorations, as most
// threads are. Nobody has the idea of a bug: one that nothing was done about yet isn't started.
export function useKindName(): (kind: Kind, card?: Pick<Card, "type">) => string {
  const { web, panel } = useWords();
  return (kind, card) => {
    const name =
      kind === "busy" ||
      kind === "epic" ||
      kind === "dormant" ||
      kind === "complete" ||
      kind === "claimed" ||
      kind === "sketched"
        ? web.kinds[kind]
        : panel.standing[kind];
    if (!card?.type || kind === "epic") return name;
    return `${web.types[card.type]} · ${card.type === "bug" && kind === "idea" ? web.unstarted : name}`;
  };
}
