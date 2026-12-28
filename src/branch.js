// A card can name the `branch` its work is on, in the folder its `dir` names. Such folders get reused
// for other work: this says when the two no longer go together. Read-only, and silent when it can't tell.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { expand, shorten } from "./instance.js";

const git = (dir, ...args) => execFileSync("git", ["-C", dir, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 2000 });

// null when there is nothing to say. `gone`: no such folder. Otherwise `now` is the branch the folder
// is on ("" when on none), and `at` the worktree that holds the card's branch, if this notebook owns one.
export function drift(dir, branch, owns = () => true) {
  if (!dir || !branch) return null;
  const path = expand(dir);
  if (!existsSync(path)) return { gone: true };
  try {
    const now = git(path, "branch", "--show-current").trim();
    if (now === branch) return null;
    const holder = git(path, "worktree", "list", "--porcelain").split("\n\n").find((w) => w.split("\n").includes(`branch refs/heads/${branch}`));
    const at = /^worktree (.+)$/m.exec(holder ?? "")?.[1];
    return { now, at: at && owns(at) ? shorten(at) : null };
  } catch { return null; } // not a repository
}

// The screen asks at each redraw: what git said is kept a few seconds.
export function branchCheck(owns, keep = 5000) {
  const seen = new Map();
  return ({ dir, branch }) => {
    const key = `${dir}\n${branch}`;
    let hit = seen.get(key);
    if (!hit || Date.now() - hit.when > keep) seen.set(key, hit = { when: Date.now(), said: drift(dir, branch, owns) });
    return hit.said;
  };
}
