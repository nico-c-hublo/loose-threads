import { test, after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { drift, branchCheck } from "../src/branch.ts";
import { parse } from "../src/store.ts";
import { render } from "../src/view.ts";
import { newUi } from "../src/ui.ts";
import { stringsFor } from "../src/strings/index.ts";
import { makeTheme } from "../src/tui/theme.ts";

const tmp = realpathSync(mkdtempSync(join(tmpdir(), "loose-branch-")));
after(() => rmSync(tmp, { recursive: true, force: true }));
const main = join(tmp, "main"), other = join(tmp, "other"), plain = join(tmp, "plain");
// Neither the user's configuration nor their hooks have a say in this repository.
const env = { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" };
const git = (dir, ...args) => execFileSync("git", ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { env, stdio: "ignore" });

mkdirSync(main); mkdirSync(plain);
git(main, "init", "-b", "main");
git(main, "commit", "--allow-empty", "-m", "start");
git(main, "branch", "idle");
git(main, "worktree", "add", other, "-b", "feat/x");

test("nothing to say: the folder is on the card's branch, or there is nothing to compare", () => {
  assert.equal(drift(other, "feat/x"), null);
  assert.equal(drift(other, ""), null);
  assert.equal(drift("", "feat/x"), null);
  assert.equal(drift(plain, "feat/x"), null);
});

test("a folder that moved on says where it is, and where the branch went", () => {
  assert.deepEqual(drift(main, "feat/x"), { now: "main", at: other });
  assert.deepEqual(drift(main, "idle"), { now: "main", at: null });
  assert.deepEqual(drift(main, "feat/x", () => false), { now: "main", at: null }); // another notebook's folder
  assert.deepEqual(drift(join(tmp, "removed"), "feat/x"), { gone: true });
});

test("a folder on no branch is said so", () => {
  git(other, "checkout", "--detach");
  assert.deepEqual(drift(other, "feat/x"), { now: "", at: null });
  git(other, "checkout", "feat/x");
});

test("what git said is kept for a while", () => {
  const check = branchCheck(() => true, 60_000), card = { dir: main, branch: "other-work" };
  const first = check(card);
  assert.equal(check(card), first);
});

test("the card and the chosen thread of a narrow screen carry the warning", () => {
  const t = parse(`---\ntitle: "T"\nstatus: active\ndate: 2025-12-10\ndir: ~/space\nbranch: feat/x\n---\n`, "t");
  assert.equal(t.branch, "feat/x");
  for (const cols of [120, 60]) {
    const { screen } = render({ ui: { ...newUi(), selected: "t" }, cards: [t], theme: makeTheme(), strings: stringsFor("en").panel,
      resumable: () => ({ ok: true }), drifted: () => ({ now: "main", at: "~/work2" }), cols, rows: 30 });
    const text = screen.map((l) => l.plain).join(" ").replace(/[│▌\s]+/g, " ");
    assert.match(text, /This folder is on main, not feat\/x\. feat\/x is in ~\/work2\./, `${cols}`);
  }
});
