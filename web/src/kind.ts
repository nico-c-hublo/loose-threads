// What a thread is, for the one who looks at its tree: an epic, an idea, or where it stands. The page
// gives each kind a sign and a color of its own, and the sign of a task another shape.
import { isClosed, isDormant, standingOf } from "../../src/card.ts";
import type { Card, Standing } from "../../src/card.ts";
import { isBusy } from "../../src/snapshot.ts";
import type { Snapshot } from "../../src/snapshot.ts";
import { isAtEnd } from "../../src/steps.ts";
import type { Way, Ways } from "../../src/steps.ts";
import { isEpic } from "../../src/tree.ts";
import type { Tree, TreeNode } from "../../src/tree.ts";
import { useWords } from "./words.ts";

// In the order of their legend.
export const KINDS = [
  "epic",
  "waiting",
  "complete",
  "busy",
  "active",
  "idea",
  "dormant",
  "paused",
  "done",
  "aside",
] as const satisfies (Standing | "busy" | "epic" | "dormant" | "complete")[];
export type Kind = (typeof KINDS)[number];
export type Kinds = ReadonlyMap<string, Kind>; // by the id of the card

// What is the person's to move: an answer, or saying that a thread is done. It is yellow.
export const isYours = (kind: Kind | undefined): boolean =>
  kind === "waiting" || kind === "complete";

// All the steps are done, nothing is asked, and the person hasn't said that the thread is done.
export const isOver = (card: Card, way: Way | null): boolean =>
  standingOf(card) === "active" && isAtEnd(way);

// The thread is closed, and Claude is no longer working on it.
export const isClosedKind = (kind: Kind): boolean => kind === "done" || kind === "aside";

// What a dormant thread asks isn't shown as waiting: too many would be.
export function kindOf(
  node: TreeNode,
  now: Pick<Snapshot, "today" | "sessions">,
  way: Way | null = null,
): Kind {
  const { card } = node;
  if (isBusy(card, now.sessions)) return "busy";
  if (isClosed(card)) return card.status;
  if (isEpic(node)) return isOver(card, way) ? "complete" : "epic";
  if (isDormant(card, now.today)) return "dormant";
  return isOver(card, way) ? "complete" : standingOf(card);
}

// Of every thread.
export function kindsOf(
  trees: Tree[],
  now: Pick<Snapshot, "today" | "sessions">,
  ways: Ways,
): Kinds {
  const kinds = new Map<string, Kind>();
  const read = (node: TreeNode): void => {
    kinds.set(node.card.id, kindOf(node, now, ways.get(node.card.id)));
    node.under.forEach(read);
  };
  for (const { roots } of trees) roots.forEach(read);
  return kinds;
}

// An epic is only there for the threads under it, whatever its type.
export const isTask = (kind: Kind, { type }: Pick<Card, "type">): boolean =>
  type === "task" && kind !== "epic";

// A task says that it is one. The others are explorations, as most threads are.
export function useKindName(): (kind: Kind, card?: Pick<Card, "type">) => string {
  const { web, panel } = useWords();
  return (kind, card) => {
    const name =
      kind === "busy" || kind === "epic" || kind === "dormant" || kind === "complete"
        ? web.kinds[kind]
        : panel.standing[kind];
    return card && isTask(kind, card) ? `${web.types.task} · ${name}` : name;
  };
}
