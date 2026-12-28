// Which branch a session's work is on, for the card's `branch` and `dir`. Worktrees get reused, so
// standing in one proves little: after a reply, only a branch made since the last one counts.
import { execFileSync } from "node:child_process";
import { statSync } from "node:fs";
import { join } from "node:path";
import { expand } from "./instance.js";

const SHARED = /^(main|master|trunk|develop|dev|staging|production)$/; // nobody's own work
const git = (dir, ...args) => {
  try { return execFileSync("git", ["-C", dir, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 2000 }).trim(); }
  catch { return ""; } // not a repository, no such folder, no git
};
const repository = (dir) => git(expand(dir), "rev-parse", "--path-format=absolute", "--git-common-dir");

// When the branch was created or last renamed, or its worktree added, in seconds; 0 when git doesn't say.
// The second counts because a bare repository keeps no log of its branches.
function madeAt(dir, branch) {
  const added = (() => { try { return Math.floor(statSync(join(git(dir, "rev-parse", "--absolute-git-dir"), "gitdir")).mtimeMs / 1000); } catch { return 0; } })();
  const log = git(dir, "reflog", "show", "--date=unix", "--format=%gd %gs", branch, "--").split("\n");
  return Math.max(added, ...log.map((l) => Number(/@\{(\d+)\} branch: (?:created|renamed)/i.exec(l)?.[1] ?? 0)));
}
// A name such as `test` says nothing in a sentence; fix/login or fix-login does.
const names = (text, branch) => /[/_-]|\d/.test(branch) && text.split(/[\s`'"“”«»()[\],;:]+/).some((w) => w.replace(/[.!?*]+$/, "") === branch);

// { dir, branch } of the worktree the session stands in, or of the only one that `said` names: work often
// goes on in a worktree from the folder above it. With `since` (ms), only branches made from then on.
// null when there is none, or when it is in another repository than the card's `dir`.
export function workOf(cwd, { said = "", since = null, dir = "", owns = () => true } = {}) {
  const top = git(cwd, "rev-parse", "--show-toplevel");
  const usual = git(cwd, "symbolic-ref", "--short", "refs/remotes/origin/HEAD").replace(/^origin\//, "");
  const own = git(cwd, "worktree", "list", "--porcelain").split("\n\n")
    .map((w) => ({ dir: /^worktree (.+)$/m.exec(w)?.[1], branch: /^branch refs\/heads\/(.+)$/m.exec(w)?.[1] }))
    .filter((w) => w.dir && w.branch && w.branch !== usual && !SHARED.test(w.branch) && owns(w.dir))
    .filter((w) => since === null || madeAt(w.dir, w.branch) >= Math.floor(since / 1000));
  const named = own.filter((w) => names(said, w.branch));
  const found = own.find((w) => w.dir === top) ?? (named.length === 1 ? named[0] : null);
  if (!found) return null;
  const about = dir && repository(dir);
  return !about || about === repository(found.dir) ? found : null;
}
