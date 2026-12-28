import { test, after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HOME = realpathSync(mkdtempSync(join(tmpdir(), "lt-"))), at = (...p) => join(HOME, ...p);
after(() => rmSync(HOME, { recursive: true, force: true }));
const { workOf } = await import("../src/worktree.ts");
const { transcriptOf } = await import("../src/claude-files.ts");
// Neither the user's configuration nor their hooks have a say in these repositories.
const env = { ...process.env, HOME, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" };
const LONG_AGO = "2020-01-01T10:00:00Z", past = Date.parse("2021-01-01"), future = Date.now() + 3600e3;
const git = (dir, ...args) => execFileSync("git", ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { env, stdio: "ignore" });
const old = (dir, ...args) => execFileSync("git", ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@example.com", ...args],
  { env: { ...env, GIT_COMMITTER_DATE: LONG_AGO }, stdio: "ignore" });
function repo(name) { mkdirSync(at(name)); git(at(name), "init", "-b", "main"); git(at(name), "commit", "--allow-empty", "-m", "a"); return at(name); }

const app = repo("app"), other = repo("other");
git(app, "worktree", "add", at("login"), "-b", "fix/login"); git(app, "worktree", "add", at("pay"), "-b", "feat/pay");

test("the work is on the branch the session stands in, unless everybody shares it", () => {
  mkdirSync(at("login", "src"));
  assert.deepEqual(workOf(at("login", "src")), { dir: at("login"), branch: "fix/login" });
  for (const nowhere of [app, HOME, at("gone")]) assert.equal(workOf(nowhere), null, nowhere);
  git(other, "switch", "-c", "release"); git(other, "update-ref", "refs/remotes/origin/release", "HEAD");
  git(other, "symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/release");
  assert.equal(workOf(other), null);
});

test("from the folder above, it is the one worktree that was named", () => {
  assert.deepEqual(workOf(app, { said: "Pushed `fix/login`." }), { dir: at("login"), branch: "fix/login" });
  for (const said of ["fix/login and feat/pay", "fix/login-2, not/fix/login", ""]) assert.equal(workOf(app, { said }), null, said);
});

test("after a reply, only what was made since counts", () => {
  assert.equal(workOf(at("login"), { since: future }), null);
  assert.equal(workOf(at("login"), { since: past })?.branch, "fix/login");
  old(other, "switch", "-c", "old/work");
  assert.equal(workOf(other, { since: past }), null);
  git(other, "branch", "-m", "old/work", "new/name");
  assert.equal(workOf(other, { since: past })?.branch, "new/name");
});

test("a bare repository, which logs no branch, is told by its worktrees", () => {
  git(HOME, "clone", "--bare", app, at("bare"));
  git(at("bare"), "worktree", "add", at("bare", "ci"), "-b", "fix/ci", "main");
  assert.deepEqual(workOf(at("bare"), { since: past, said: "See fix/ci" }), { dir: at("bare", "ci"), branch: "fix/ci" });
  assert.equal(workOf(at("bare"), { since: future, said: "See fix/ci" }), null);
});

test("another repository than the card's, or another notebook's folder, is left alone", () => {
  assert.equal(workOf(at("login"), { dir: other }), null);
  assert.equal(workOf(at("login"), { dir: app })?.branch, "fix/login");
  assert.equal(workOf(at("login"), { dir: at("gone") })?.branch, "fix/login");
  assert.equal(workOf(at("login"), { owns: () => false }), null);
});

test("a card follows the branch its session makes, and keeps it when the worktree is reused", () => {
  const THREADS = at(".config", "loose-threads", "threads"), id = "3b5452ce-1e8d-42d8-bc86-12d79a32fadd", desk = repo("desk");
  const transcript = transcriptOf(at(".claude"), desk, id); mkdirSync(dirname(transcript), { recursive: true }); writeFileSync(transcript, "");
  const bridge = (request) => {
    const r = spawnSync("node", [fileURLToPath(new URL("../src/bridge.ts", import.meta.url))], { encoding: "utf8",
      input: JSON.stringify({ session: id, folder: desk, cwd: desk, transcript, ...request }), env: { ...env, CLAUDE_CONFIG_DIR: "" } });
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout).card;
  };
  const { id: card } = bridge({ do: "keep", title: "Slow desk", what: {} });
  const front = () => /^---\n([\s\S]*?)\n---/.exec(readFileSync(join(THREADS, `${card}.md`), "utf8"))[1].split("\n").slice(3);
  assert.deepEqual(front(), ["dir: ~/desk"]);
  bridge({ do: "replied", said: "Looking.", since: past });
  assert.deepEqual(front(), ["dir: ~/desk"]);
  git(desk, "worktree", "add", at("desk-1"), "-b", "fix/desk");
  bridge({ do: "replied", said: "It's on `fix/desk`.", since: past });
  assert.deepEqual(front(), ["dir: ~/desk-1", "branch: fix/desk"]);
  git(at("desk-1"), "switch", "-c", "feat/unrelated");
  bridge({ do: "replied", said: "Yes.", cwd: at("desk-1"), since: future });
  assert.deepEqual(front(), ["dir: ~/desk-1", "branch: fix/desk"]);
  const joined = bridge({ do: "keep", session: id.replace("3b", "4c"), card, cwd: at("desk-1") });
  assert.equal(joined.id, card);
  assert.deepEqual(front(), ["dir: ~/desk-1", "branch: fix/desk"]);
});
