import { test, after } from "node:test";
import assert from "node:assert/strict";
import { chmodSync } from "node:fs";
import { branchCheck } from "../src/branch.ts";
import { inside, shorten } from "../src/paths.ts";
import { workOf } from "../src/worktree.ts";
import { folder, tempFolder, write } from "./helpers.ts";

const tmp = tempFolder(),
  { PATH } = process.env,
  card = { dir: shorten(tmp), branch: "feat/x" };
after(() => {
  process.env["PATH"] = PATH;
});
// From here on, `git` is that script, or isn't there at all.
function withGit(name: string, script: string | null): void {
  const bin = folder(tmp, name);
  if (script !== null) chmodSync(write(inside(bin, "git"), `#!/bin/sh\n${script}\n`), 0o755);
  process.env["PATH"] = bin;
}

test("without git, there is no branch to speak of", () => {
  withGit("none", null);
  assert.equal(branchCheck(() => true)(card), null);
  assert.equal(workOf(tmp), null);
});

test("a git that fails to answer is said, not taken for a folder without a branch", () => {
  withGit("killed", "kill -9 $$");
  assert.deepEqual(branchCheck(() => true)(card), { unknown: "git branch: SIGKILL" });
  assert.throws(() => workOf(tmp), /git rev-parse: SIGKILL/);
});
