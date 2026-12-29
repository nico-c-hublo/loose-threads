import { test } from "node:test";
import assert from "node:assert/strict";
import type { AbsolutePath } from "../src/card.ts";
import { drift, branchCheck } from "../src/branch.ts";
import { inside, shorten } from "../src/paths.ts";
import { folder, git, newRepository, tempFolder } from "./helpers.ts";

const tmp = tempFolder(),
  main = newRepository(inside(tmp, "main")),
  other = inside(tmp, "other"),
  plain = folder(tmp, "plain");
git(main, "branch", "idle");
git(main, "worktree", "add", other, "-b", "feat/x");
const driftOf = (dir: AbsolutePath, branch: string, owns?: () => boolean) =>
  drift(shorten(dir), branch, owns);

test("nothing to say: the folder is on the card's branch, or there is nothing to compare", () => {
  assert.equal(driftOf(other, "feat/x"), null);
  assert.equal(drift(shorten(other), null), null);
  assert.equal(drift(null, "feat/x"), null);
  assert.equal(driftOf(plain, "feat/x"), null);
});

test("a folder that moved on says where it is, and where the branch went", () => {
  assert.deepEqual(driftOf(main, "feat/x"), { now: "main", at: shorten(other) });
  assert.deepEqual(driftOf(main, "idle"), { now: "main", at: null });
  assert.deepEqual(
    driftOf(main, "feat/x", () => false),
    { now: "main", at: null },
  ); // another notebook's folder
  assert.deepEqual(driftOf(inside(tmp, "removed"), "feat/x"), { gone: true });
});

test("a folder on no branch is said so", () => {
  git(other, "checkout", "--detach");
  assert.deepEqual(driftOf(other, "feat/x"), { now: "", at: null });
  git(other, "checkout", "feat/x");
});

test("what git said is kept for a while", () => {
  const check = branchCheck(() => true, 60_000),
    card = { dir: shorten(main), branch: "other-work" };
  const first = check(card);
  assert.equal(check(card), first);
});
