import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import type { AbsolutePath } from "../src/card.ts";
import { inside, shorten } from "../src/paths.ts";
import type { Wanted } from "../src/protocol.ts";
import { workOf } from "../src/worktree.ts";
import { bridge, git, gitOn, newRepository, tempHome, uuid, writeTranscript } from "./helpers.ts";

const HOME = tempHome(),
  at = (...parts: string[]) => inside(HOME, ...parts);
const past = Date.parse("2021-01-01"),
  future = Date.now() + 3600e3,
  longAgo = gitOn("2020-01-01T10:00:00Z");
const app = newRepository(at("app")),
  other = newRepository(at("other"));
git(app, "worktree", "add", at("login"), "-b", "fix/login");
git(app, "worktree", "add", at("pay"), "-b", "feat/pay");

test("the work is on the branch the session stands in, unless everybody shares it", () => {
  mkdirSync(at("login", "src"));
  assert.deepEqual(workOf(at("login", "src")), { dir: at("login"), branch: "fix/login" });
  for (const nowhere of [app, HOME, at("gone")]) assert.equal(workOf(nowhere), null, nowhere);
  git(other, "switch", "-c", "release");
  git(other, "update-ref", "refs/remotes/origin/release", "HEAD");
  git(other, "symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/release");
  assert.equal(workOf(other), null);
});

test("from the folder above, it is the one worktree that was named", () => {
  assert.deepEqual(workOf(app, { said: "Pushed `fix/login`." }), {
    dir: at("login"),
    branch: "fix/login",
  });
  for (const said of ["fix/login and feat/pay", "fix/login-2, not/fix/login", ""])
    assert.equal(workOf(app, { said }), null, said);
});

test("after a reply, only what was made since counts", () => {
  assert.equal(workOf(at("login"), { since: future }), null);
  assert.equal(workOf(at("login"), { since: past })?.branch, "fix/login");
  longAgo(other, "switch", "-c", "old/work");
  assert.equal(workOf(other, { since: past }), null);
  git(other, "branch", "-m", "old/work", "new/name");
  assert.equal(workOf(other, { since: past })?.branch, "new/name");
});

test("a bare repository, which logs no branch, is told by its worktrees", () => {
  git(HOME, "clone", "--bare", app, at("bare"));
  git(at("bare"), "worktree", "add", at("bare", "ci"), "-b", "fix/ci", "main");
  assert.deepEqual(workOf(at("bare"), { since: past, said: "See fix/ci" }), {
    dir: at("bare", "ci"),
    branch: "fix/ci",
  });
  assert.equal(workOf(at("bare"), { since: future, said: "See fix/ci" }), null);
});

test("another repository than the card's, or another notebook's folder, is left alone", () => {
  assert.equal(workOf(at("login"), { dir: shorten(other) }), null);
  assert.equal(workOf(at("login"), { dir: shorten(app) })?.branch, "fix/login");
  assert.equal(workOf(at("login"), { dir: shorten(at("gone")) })?.branch, "fix/login");
  assert.equal(workOf(at("login"), { owns: () => false }), null);
});

test("a card follows the branch its session makes, and keeps it when the worktree is reused", () => {
  const desk = newRepository(at("desk")),
    transcript = writeTranscript(at(".claude"), desk, uuid(1));
  const ask = (wanted: Wanted, cwd: AbsolutePath = desk, session = uuid(1)) =>
    bridge({ session, folder: desk, cwd, transcript, carried: null, ...wanted }).card!;
  const { id } = ask({ do: "keep", title: "Slow desk", what: {} });
  const front = () =>
    /^---\n([\s\S]*?)\n---/
      .exec(readFileSync(at(".config", "loose-threads", "threads", `${id}.md`), "utf8"))![1]!
      .split("\n")
      .slice(3);
  assert.deepEqual(front(), ["dir: ~/desk"]);
  ask({ do: "replied", said: "Looking.", since: past });
  assert.deepEqual(front(), ["dir: ~/desk"]);
  git(desk, "worktree", "add", at("desk-1"), "-b", "fix/desk");
  ask({ do: "replied", said: "It's on `fix/desk`.", since: past });
  assert.deepEqual(front(), ["dir: ~/desk-1", "branch: fix/desk"]);
  git(at("desk-1"), "switch", "-c", "feat/unrelated");
  ask({ do: "replied", said: "Yes.", since: future }, at("desk-1"));
  assert.deepEqual(front(), ["dir: ~/desk-1", "branch: fix/desk"]);
  assert.equal(ask({ do: "keep", card: id }, at("desk-1"), uuid(2)).id, id);
  assert.deepEqual(front(), ["dir: ~/desk-1", "branch: fix/desk"]);
});
