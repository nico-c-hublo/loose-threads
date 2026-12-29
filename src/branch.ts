// A card can name the `branch` its work is on, in the folder its `dir` names. Such folders get reused
// for other work: this says when the two no longer go together. Read-only, and silent when there is no
// branch to compare with.
import { existsSync } from "node:fs";
import type { AbsolutePath, Card, WrittenPath } from "./card.ts";
import { messageOf } from "./errors.ts";
import { git, worktrees } from "./git.ts";
import { expand, shorten } from "./paths.ts";

// `now` is the branch the folder is on, "" when on none, and `at` the worktree that holds the card's
// branch, if this notebook owns one.
export type Drift = { gone: true } | { now: string; at: WrittenPath | null };

// null when there is nothing to say.
export function drift(
  dir: WrittenPath | null,
  branch: string | null,
  owns: (path: AbsolutePath) => boolean = () => true,
): Drift | null {
  if (!dir || !branch) return null;
  const path = expand(dir);
  if (!existsSync(path)) return { gone: true };
  const now = git(path, "branch", "--show-current");
  if (now === null || now === branch) return null;
  const at = worktrees(path).find((w) => w.branch === branch)?.dir;
  return { now, at: at && owns(at) ? shorten(at) : null };
}

// The screen asks at each redraw: what git said is kept for `keep` ms. When git fails, the card says why,
// as `unknown`: nothing else on the screen depends on it.
export type Checked = Drift | { unknown: string } | null;
export function branchCheck(
  owns: (path: AbsolutePath) => boolean,
  keep = 5000,
): (card: Pick<Card, "dir" | "branch">) => Checked {
  const seen = new Map<string, { when: number; said: Checked }>();
  const look = ({ dir, branch }: Pick<Card, "dir" | "branch">): Checked => {
    try {
      return drift(dir, branch, owns);
    } catch (error) {
      return { unknown: messageOf(error) };
    }
  };
  return (card) => {
    const key = `${card.dir}\n${card.branch}`,
      last = seen.get(key);
    if (last && Date.now() - last.when <= keep) return last.said;
    const said = look(card);
    seen.set(key, { when: Date.now(), said });
    return said;
  };
}
