// A card can name the `branch` its work is on, in the folder its `dir` names. Such folders get reused
// for other work: this says when the two no longer go together. Read-only, and silent when there is no
// branch to compare with.
import { existsSync } from "node:fs";
import { git } from "./git.js";
import { expand, shorten } from "./instance.js";

// null when there is nothing to say. `gone`: no such folder. Otherwise `now` is the branch the folder
// is on ("" when on none), and `at` the worktree that holds the card's branch, if this notebook owns one.
export function drift(dir, branch, owns = () => true) {
  if (!dir || !branch) return null;
  const path = expand(dir);
  if (!existsSync(path)) return { gone: true };
  const now = git(path, "branch", "--show-current");
  if (now === null || now === branch) return null;
  const holder = (git(path, "worktree", "list", "--porcelain") ?? "").split("\n\n").find((w) => w.split("\n").includes(`branch refs/heads/${branch}`));
  const at = /^worktree (.+)$/m.exec(holder ?? "")?.[1];
  return { now, at: at && owns(at) ? shorten(at) : null };
}

// The screen asks at each redraw: what git said is kept a few seconds. When git fails, the card says why,
// as `unknown`: nothing else on the screen depends on it.
export function branchCheck(owns, keep = 5000) {
  const seen = new Map();
  const look = (dir, branch) => { try { return drift(dir, branch, owns); } catch (e) { return { unknown: e.message }; } };
  return ({ dir, branch }) => {
    const key = `${dir}\n${branch}`;
    let hit = seen.get(key);
    if (!hit || Date.now() - hit.when > keep) seen.set(key, hit = { when: Date.now(), said: look(dir, branch) });
    return hit.said;
  };
}
