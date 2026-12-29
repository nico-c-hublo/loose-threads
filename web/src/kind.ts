// What a thread is, for the one who looks at its tree: a broad question, an idea, or where it stands. The page
// gives each kind a sign and a color of its own.
import { isDormant, standingOf } from "../../src/card.ts";
import type { Standing } from "../../src/card.ts";
import { isBusy } from "../../src/snapshot.ts";
import type { Snapshot } from "../../src/snapshot.ts";
import { isUmbrella } from "../../src/tree.ts";
import type { Tree, TreeNode } from "../../src/tree.ts";
import { useWords } from "./words.ts";

// In the order of their legend.
export const KINDS = [
  "waiting",
  "busy",
  "active",
  "umbrella",
  "idea",
  "dormant",
  "paused",
  "done",
] as const satisfies (Standing | "busy" | "umbrella" | "dormant")[];
export type Kind = (typeof KINDS)[number];

// What a dormant thread asks isn't shown as waiting: too many would be.
export function kindOf(node: TreeNode, now: Pick<Snapshot, "today" | "sessions">): Kind {
  const { card } = node;
  if (isBusy(card, now.sessions)) return "busy";
  if (card.status === "done") return "done";
  if (isUmbrella(node)) return "umbrella";
  return isDormant(card, now.today) ? "dormant" : standingOf(card);
}

// Of every thread, by the id of its card.
export function kindsOf(trees: Tree[], now: Snapshot): Map<string, Kind> {
  const kinds = new Map<string, Kind>();
  const read = (node: TreeNode): void => {
    kinds.set(node.card.id, kindOf(node, now));
    node.under.forEach(read);
  };
  for (const { roots } of trees) roots.forEach(read);
  return kinds;
}

export function useKindName(): (kind: Kind) => string {
  const { web, panel } = useWords();
  return (kind) =>
    kind === "busy" || kind === "umbrella" || kind === "dormant"
      ? web.kinds[kind]
      : panel.standing[kind];
}
