// The sign of where a thread stands.
import { Check, Ellipsis, Layers, Lightbulb, MessageCircleQuestionMark, Pause } from "lucide-react";
import { isDormant, standingOf } from "../../src/card.ts";
import type { Standing } from "../../src/card.ts";
import { isUmbrella } from "../../src/tree.ts";
import type { TreeNode } from "../../src/tree.ts";

const ICONS = {
  waiting: MessageCircleQuestionMark,
  active: Ellipsis,
  idea: Lightbulb,
  paused: Pause,
  done: Check,
} satisfies Record<Standing, unknown>;

// What a dormant thread asks isn't shown as waiting: too many would be.
export function standingNow({ card }: TreeNode, today: string): Standing {
  return isDormant(card, today) ? card.status : standingOf(card);
}

type Sign = { standing: Standing; umbrella?: boolean };
export function Knot({ standing, umbrella = false }: Sign) {
  const Icon = umbrella ? Layers : ICONS[standing];
  return (
    <span className={`knot ${umbrella ? "umbrella" : standing} ${standing}`} aria-hidden="true">
      <Icon size={14} strokeWidth={2.75} />
    </span>
  );
}
export const KnotOf = ({ node, today }: { node: TreeNode; today: string }) => (
  <Knot
    standing={isUmbrella(node) ? node.card.status : standingNow(node, today)}
    umbrella={isUmbrella(node)}
  />
);
