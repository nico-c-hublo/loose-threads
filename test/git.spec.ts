import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { branchCheck } from "../src/branch.ts";
import { workOf } from "../src/worktree.ts";

const tmp = realpathSync(mkdtempSync(join(tmpdir(), "lt-git-"))), PATH = process.env.PATH;
after(() => { process.env.PATH = PATH; rmSync(tmp, { recursive: true, force: true }); });
const card = { dir: tmp, branch: "feat/x" };
function withGit(name, script) {
  const bin = join(tmp, name); mkdirSync(bin);
  if (script) writeFileSync(join(bin, "git"), `#!/bin/sh\n${script}\n`, { mode: 0o755 });
  process.env.PATH = bin;
}

test("without git, there is no branch to speak of", () => {
  withGit("none", "");
  assert.equal(branchCheck(() => true)(card), null);
  assert.equal(workOf(tmp), null);
});

test("a git that fails to answer is said, not taken for a folder without a branch", () => {
  withGit("killed", "kill -9 $$");
  assert.deepEqual(branchCheck(() => true)(card), { unknown: "git branch: SIGKILL" });
  assert.throws(() => workOf(tmp), /git rev-parse: SIGKILL/);
});
