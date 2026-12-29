// Which branch a session's work is on, for the card's `branch` and `dir`. Worktrees get reused, so
// standing in one proves little: after a reply, only a branch made since the last one counts.
import { statSync } from "node:fs";
import { join } from "node:path";
import type { AbsolutePath, WrittenPath } from "./card.ts";
import { git, worktrees } from "./git.ts";
import { expand } from "./paths.ts";

export type Work = { dir: AbsolutePath; branch: string };

const SHARED = /^(main|master|trunk|develop|dev|staging|production)$/; // nobody's own work
const repository = (dir: AbsolutePath) =>
  git(dir, "rev-parse", "--path-format=absolute", "--git-common-dir");

// When the branch was created or last renamed, or its worktree added, in seconds; 0 when git doesn't say.
// The second counts because a bare repository keeps no log of its branches.
function madeAt({ dir, branch }: Work): number {
  const own = git(dir, "rev-parse", "--absolute-git-dir"),
    added = own ? statSync(join(own, "gitdir"), { throwIfNoEntry: false }) : undefined; // only a worktree has one
  const log = (
    git(dir, "reflog", "show", "--date=unix", "--format=%gd %gs", branch, "--") ?? ""
  ).split("\n");
  return Math.max(
    added ? Math.floor(added.mtimeMs / 1000) : 0,
    ...log.map((l) => Number(/@\{(\d+)\} branch: (?:created|renamed)/i.exec(l)?.[1] ?? 0)),
  );
}
// A name such as `test` says nothing in a sentence; fix/login or fix-login does.
const names = (text: string, branch: string) =>
  /[/_-]|\d/.test(branch) &&
  text.split(/[\s`'"“”«»()[\],;:]+/).some((w) => w.replace(/[.!?*]+$/, "") === branch);

// The worktree the session stands in, or the only one that `said` names: work often goes on in a worktree
// from the folder above it. With `since` (ms), only branches made from then on. null when there is none,
// or when it is in another repository than `dir`, the card's.
type Hints = {
  said?: string;
  since?: number | null;
  dir?: WrittenPath | null;
  owns?: (path: AbsolutePath) => boolean;
};
export function workOf(
  cwd: AbsolutePath,
  { said = "", since = null, dir = null, owns = () => true }: Hints = {},
): Work | null {
  const top = git(cwd, "rev-parse", "--show-toplevel");
  const usual = (git(cwd, "symbolic-ref", "--short", "refs/remotes/origin/HEAD") ?? "").replace(
    /^origin\//,
    "",
  );
  const own = worktrees(cwd)
    .flatMap(({ dir: at, branch }) =>
      branch && branch !== usual && !SHARED.test(branch) && owns(at) ? [{ dir: at, branch }] : [],
    )
    .filter((work) => since === null || madeAt(work) >= Math.floor(since / 1000));
  const named = own.filter((work) => names(said, work.branch));
  const found = own.find((work) => work.dir === top) ?? (named.length === 1 ? named[0] : null);
  if (!found) return null;
  const about = dir && repository(expand(dir));
  return !about || about === repository(found.dir) ? found : null;
}
