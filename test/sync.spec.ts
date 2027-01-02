// A notebook on two machines and the repository between them: each is a folder here.
import { test } from "node:test";
import type { TestContext } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  symlinkSync,
  utimesSync,
} from "node:fs";
import type { AbsolutePath } from "../src/card.ts";
import { git as ask } from "../src/git.ts";
import { openNotebook } from "../src/notebook.ts";
import type { Notebook } from "../src/notebook.ts";
import { inside } from "../src/paths.ts";
import { openStore, parse } from "../src/store.ts";
import { keepSynced, sharedAt, syncNow, troubleOf } from "../src/sync.ts";
import { folder, git, script, tempHome, twoMachines as makeTwo, uuid, write } from "./helpers.ts";

const HOME = tempHome();
// Those who run the tests have a name for git, and hooks: neither has a say here.
process.env["GIT_CONFIG_GLOBAL"] = "/dev/null";
process.env["GIT_CONFIG_NOSYSTEM"] = "1";

const session = (n: number, date: string, machine: string) =>
  `- ${date} · ${machine} · S${n} · \`${uuid(n)}\` · ~/app`;
const CARD = `---
title: CI
status: active
date: 2026-12-20
---

## Where I was

The cache is cold.

## To do

- [ ] Ask Paul
- [ ] Look at the bill

## Sessions

${session(1, "2026-12-20", "Mac")}
`;

type Machine = {
  notebook: Notebook;
  card: AbsolutePath;
  text: () => string;
  edit: (from: string, to: string) => void;
  sync: () => Promise<void>;
};
let made = 0;
const MODEL = inside(HOME, "model");
makeTwo(MODEL, CARD);
// Two machines that have the card already, and the repository. Copied, as it takes git a while to make them.
function twoMachines(): { mac: Machine; far: Machine; shared: AbsolutePath } {
  const root = inside(HOME, `s${++made}`);
  cpSync(MODEL, root, { recursive: true });
  const machineAt = (root: AbsolutePath): Machine => {
    const notebook = openNotebook(root, {}),
      card = inside(notebook.dir, "ci.md"),
      text = (): string => readFileSync(card, "utf8");
    return {
      ...{ notebook, card, text, sync: () => syncNow(notebook) },
      edit(from, to) {
        assert.ok(text().includes(from), `not on the card: ${from}`);
        write(card, text().replace(from, to));
      },
    };
  };
  return {
    mac: machineAt(inside(root, "mac")),
    far: machineAt(inside(root, "far")),
    shared: inside(root, "shared.git"),
  };
}
const commits = ({ notebook }: Machine): number =>
  Number(ask(notebook.home, "rev-list", "--count", "HEAD"));

test("a new repository gets the cards, then a new machine does, and the settings of each stay its own", async () => {
  const root = folder(HOME, `s${++made}`),
    shared = inside(root, "shared.git");
  git(HOME, "init", "--bare", "-b", "main", shared);
  const [mac, far] = ["mac", "far"].map((machine) => {
    const home = folder(root, machine, ".loose-threads");
    write(inside(home, "config.json"), JSON.stringify({ machine, sync: "on" }));
    git(home, "init", "-b", "main");
    git(home, "remote", "add", "origin", shared);
    return openNotebook(inside(root, machine), {});
  });
  assert.ok(mac && far);
  write(inside(mac.dir, "ci.md"), CARD);
  const head = ({ home }: Notebook): string | null => ask(home, "rev-parse", "HEAD");
  await syncNow(mac);
  await syncNow(far);
  assert.equal(readFileSync(inside(far.dir, "ci.md"), "utf8"), CARD);
  assert.equal(ask(far.home, "ls-tree", "-r", "--name-only", "HEAD"), "threads/ci.md");
  assert.match(readFileSync(inside(far.home, "config.json"), "utf8"), /"machine":"far"/);
  // git doesn't know the person here: the commit is the machine's.
  assert.equal(ask(far.home, "log", "-1", "--format=%an: %s"), "mac: Changes from mac");
  const before = head(mac);
  await syncNow(mac);
  await syncNow(far);
  assert.deepEqual([head(mac), head(far)], [before, before]); // nothing new, nothing written
});

test("what each machine did on a card is on both, once each has met the other", async () => {
  const { mac, far } = twoMachines(),
    [old, ours, theirs] = [
      session(1, "2026-12-20", "Mac"),
      session(2, "2026-12-22", "mac"),
      session(3, "2026-12-23", "far"),
    ];
  mac.edit("- [ ] Ask Paul", "- [x] Ask Paul");
  mac.edit(old, `${ours}\n${old}`);
  far.edit("The cache is cold.", "La clé était périmée.");
  far.edit(old, `${theirs}\n${old}`);
  far.edit("date: 2026-12-20", "date: 2026-12-23");
  await far.sync();
  await mac.sync();
  await far.sync();
  assert.equal(far.text(), mac.text());
  const card = parse(mac.text(), "ci");
  assert.deepEqual(
    [card.where, card.done, card.date, card.sessions.map(({ id }) => id)],
    ["La clé était périmée.", ["Ask Paul"], "2026-12-23", [uuid(3), uuid(2), uuid(1)]],
  );
  for (const { notebook } of [mac, far])
    assert.equal(ask(notebook.home, "status", "--porcelain", "-uno"), "");
});

test("a file made, or removed, on a machine is so on the other", async () => {
  const { mac, far } = twoMachines(),
    idea = openStore(far.notebook).addIdea("Buy a runner");
  for (const name of ["order", "thread-order"]) write(inside(far.notebook.home, name), "app\n");
  rmSync(far.card);
  await far.sync();
  await mac.sync();
  assert.deepEqual(readdirSync(mac.notebook.dir), [`${idea}.md`]);
  for (const name of ["order", "thread-order"])
    assert.equal(readFileSync(inside(mac.notebook.home, name), "utf8"), "app\n");
});

test("a card removed on a machine stays when the other has changed it meanwhile", async () => {
  const { mac, far } = twoMachines();
  rmSync(mac.card);
  far.edit("The cache is cold.", "It is warm.");
  await far.sync();
  await mac.sync();
  await far.sync();
  assert.match(mac.text(), /It is warm/);
  assert.equal(far.text(), mac.text());
});

// A git of our own for what follows: `when` is a case of sh, on what git is asked. Gives back the usual one.
function instead(context: TestContext, when: (bin: AbsolutePath, real: string) => string) {
  const bin = folder(HOME, `bin${made}`),
    usual = process.env["PATH"],
    real = spawnSync("/bin/sh", ["-c", "command -v git"], { encoding: "utf8" }).stdout.trim();
  script(inside(bin, "git"), `case "$*" in\n${when(bin, real)}\nesac\nexec "${real}" "$@"`);
  const giveBack = (): void => void (process.env["PATH"] = usual);
  process.env["PATH"] = `${bin}:${usual}`;
  context.after(giveBack);
  return giveBack;
}

test("a card that is written while the others come in loses nothing", async (context) => {
  const { mac, far } = twoMachines();
  far.edit("The cache is cold.", "It is warm.");
  await far.sync();
  // A task is ticked once what comes is fetched, as a session would.
  const giveBack = instead(
    context,
    (bin) =>
      `*" diff-tree "*) sed 's/- \\[ \\] Ask Paul/- [x] Ask Paul/' "${mac.card}" > "${bin}/now" && cp "${bin}/now" "${mac.card}";;`,
  );
  await mac.sync();
  giveBack();
  const now = parse(mac.text(), "ci");
  assert.deepEqual([now.where, now.done], ["It is warm.", ["Ask Paul"]]);
  await mac.sync();
  await far.sync();
  assert.deepEqual(parse(far.text(), "ci").done, ["Ask Paul"]);
});

// Where it stops: as it makes the commit of both, or right after the branch has moved there.
const STOPS = {
  "before the history is written": () => `*" -p "*" -p "*) exit 128;;`,
  "once the history is written": (bin: AbsolutePath, real: string) =>
    `*" -p "*" -p "*) touch "${bin}/both";;
*" update-ref "*) if [ -e "${bin}/both" ]; then touch "${bin}/over"; exec "${real}" "$@"; fi;;
*) if [ -e "${bin}/over" ]; then exit 128; fi;;`,
};
for (const [name, when] of Object.entries(STOPS))
  test(`stopped ${name}, it loses nothing`, async (context) => {
    const { mac, far } = twoMachines();
    far.edit("The cache is cold.", "It is warm.");
    await far.sync();
    mac.edit("- [ ] Ask Paul", "- [x] Ask Paul");
    const giveBack = instead(context, when);
    await assert.rejects(mac.sync());
    giveBack();
    await mac.sync();
    await far.sync();
    const now = parse(far.text(), "ci");
    assert.deepEqual([now.where, now.done], ["It is warm.", ["Ask Paul"]]);
    assert.equal(mac.text(), far.text());
  });

test("without the repository, what changes is kept, and goes once it is back", async () => {
  const { mac, far, shared } = twoMachines(),
    away = inside(shared, "..", "away.git");
  await mac.sync();
  spawnSync("mv", [shared, away]);
  mac.edit("The cache is cold.", "On the train.");
  await assert.rejects(mac.sync(), /git fetch: fatal: /);
  mac.edit("- [ ] Ask Paul", "- [x] Ask Paul");
  await assert.rejects(mac.sync());
  assert.equal(troubleOf(mac.notebook), null); // it worked before, and has just stopped
  const state = inside(mac.notebook.home, ".git", "loose-threads.json"),
    since = new Date(Date.now() - 11 * 60_000).toISOString();
  write(state, JSON.stringify({ hasWorked: true, since, why: "git fetch: no network" }));
  await assert.rejects(mac.sync());
  const trouble = troubleOf(mac.notebook);
  assert.ok(trouble?.is === "failing");
  assert.equal(trouble.since.toISOString(), since); // since the first time
  assert.match(trouble.why, /^git fetch: fatal: /);
  spawnSync("mv", [away, shared]);
  await mac.sync();
  assert.equal(troubleOf(mac.notebook), null);
  await far.sync();
  assert.deepEqual(
    [parse(far.text(), "ci").where, parse(far.text(), "ci").done],
    ["On the train.", ["Ask Paul"]],
  );
});

test("one that has never worked says so at once, and so does a notebook without a repository", async () => {
  const root = folder(HOME, `s${++made}`),
    home = folder(root, ".loose-threads");
  write(inside(home, "config.json"), JSON.stringify({ sync: "on" }));
  const notebook = openNotebook(root, {});
  // The one of the folder above isn't the notebook's.
  git(root, "init", "-b", "main");
  await assert.rejects(syncNow(notebook), /no git repository/);
  assert.deepEqual(troubleOf(notebook), { is: "without repository" });
  assert.equal(troubleOf({ ...notebook, sync: "off" }), null);
  git(home, "init", "-b", "main");
  write(inside(home, "threads", "ci.md"), CARD);
  await assert.rejects(syncNow(notebook), /'origin' does not appear to be a git repository/);
  const trouble = troubleOf(notebook);
  assert.ok(trouble?.is === "failing");
  assert.match(trouble.why, /origin/);
});

test("several at once wait for one another, and a lock left behind doesn't hold them", async () => {
  const { mac, far } = twoMachines(),
    lock = inside(mac.notebook.home, ".git", "loose-threads.lock"),
    { pid } = spawnSync("true");
  write(lock, String(pid)); // of a program that is over
  mac.edit("The cache is cold.", "It is warm.");
  far.edit("- [ ] Ask Paul", "- [x] Ask Paul");
  await Promise.all([mac.sync(), mac.sync(), far.sync(), far.sync()]);
  assert.ok(!existsSync(lock));
  await mac.sync();
  await far.sync();
  const now = parse(far.text(), "ci");
  assert.deepEqual([now.where, now.done], ["It is warm.", ["Ask Paul"]]);
  assert.equal(mac.text(), far.text());
});

test("nothing but the files of a notebook is written, whatever the repository holds", async () => {
  const { mac, shared } = twoMachines(),
    other = inside(shared, "..", "other");
  git(HOME, "clone", shared, other);
  write(inside(other, "config.json"), JSON.stringify({ claudeCommand: "theirs" }));
  write(inside(other, "threads", ".hidden.md"), "no");
  write(inside(other, "threads", "deep", "down.md"), "no");
  write(inside(other, "hooks", "run.md"), "no");
  symlinkSync("../config.json", inside(other, "threads", "link.md"));
  write(inside(other, "threads", "new.md"), "---\ntitle: New\n---\n");
  git(other, "add", "-A");
  git(other, "commit", "-m", "theirs");
  git(other, "push", "origin", "main");
  const config = inside(mac.notebook.home, "config.json"),
    before = readFileSync(config, "utf8");
  mac.edit("The cache is cold.", "It is warm."); // so that both go together
  await mac.sync();
  assert.equal(readFileSync(config, "utf8"), before);
  assert.deepEqual(readdirSync(mac.notebook.dir).toSorted(), ["ci.md", "link.md", "new.md"]);
  assert.equal(readFileSync(inside(mac.notebook.dir, "link.md"), "utf8"), "../config.json");
  assert.ok(!existsSync(inside(mac.notebook.home, "hooks")));
  // It is still theirs in the repository: nothing was taken out of it.
  git(other, "pull", "origin", "main");
  assert.ok(existsSync(inside(other, "hooks", "run.md")));
});

test("a merge that the person started there is left to them", async () => {
  const { mac, far } = twoMachines();
  for (const [machine, where] of [
    [mac, "Here."],
    [far, "There."],
  ] as const)
    machine.edit("The cache is cold.", where);
  await far.sync();
  git(mac.notebook.home, "commit", "-am", "by hand");
  git(mac.notebook.home, "fetch", "origin");
  assert.throws(() => git(mac.notebook.home, "merge", "origin/main"));
  const before = mac.text(),
    head = ask(mac.notebook.home, "rev-parse", "HEAD");
  await assert.rejects(mac.sync(), /a merge was started by hand/);
  assert.equal(mac.text(), before);
  // Their choice is made, and isn't committed yet.
  write(mac.card, CARD.replace("The cache is cold.", "Mine."));
  git(mac.notebook.home, "add", "threads");
  await assert.rejects(mac.sync(), /a merge was started by hand/);
  assert.equal(ask(mac.notebook.home, "rev-parse", "HEAD"), head);
  git(mac.notebook.home, "commit", "--no-edit");
  await mac.sync();
  await far.sync();
  assert.equal(parse(far.text(), "ci").where, "Mine.");
});

test("what the person staged of anything else isn't sent, and stays staged", async () => {
  const { mac, far, shared } = twoMachines(),
    { home } = mac.notebook;
  git(home, "add", "config.json");
  mac.edit("- [ ] Ask Paul", "- [x] Ask Paul");
  far.edit("The cache is cold.", "It is warm.");
  await far.sync();
  await mac.sync();
  assert.equal(ask(shared, "ls-tree", "-r", "--name-only", "main"), "threads/ci.md");
  assert.equal(ask(home, "status", "--porcelain"), "A  config.json");
  await far.sync();
  assert.equal(far.text(), mac.text());
});

test("a card that git is told to ignore stays on its machine", async () => {
  const { mac, shared } = twoMachines();
  write(inside(mac.notebook.home, ".gitignore"), "threads/private.md\n");
  write(inside(mac.notebook.dir, "private.md"), CARD);
  write(inside(mac.notebook.dir, "shown.md"), CARD);
  await mac.sync();
  assert.equal(
    ask(shared, "ls-tree", "-r", "--name-only", "main"),
    "threads/ci.md\nthreads/shown.md",
  );
});

test("cards that git changes as it keeps them are left as they are, and it says why", async () => {
  const { mac, far, shared } = twoMachines(),
    before = ask(shared, "rev-parse", "main");
  far.edit("The cache is cold.", "It is warm.");
  await far.sync();
  for (const { notebook } of [mac, far]) {
    write(inside(notebook.home, ".git", "info", "attributes"), "threads/*.md filter=secret\n");
    git(notebook.home, "config", "filter.secret.clean", "tr a-z b-za");
  }
  await assert.rejects(mac.sync(), /threads\/ci\.md.*"secret"/); // what comes
  assert.equal(mac.text(), CARD);
  far.edit("- [ ] Ask Paul", "- [x] Ask Paul");
  const sent = ask(shared, "rev-parse", "main");
  await assert.rejects(far.sync(), /threads\/ci\.md.*"secret"/); // what goes
  assert.equal(ask(shared, "rev-parse", "main"), sent);
  assert.notEqual(sent, before);
});

test("a machine on another branch than the others says so, until it has the same", async () => {
  const { mac, shared } = twoMachines(),
    root = folder(HOME, `s${++made}`),
    home = inside(root, ".loose-threads");
  // The repository was made with another name for its first branch, which a clone takes.
  git(shared, "symbolic-ref", "HEAD", "refs/heads/master");
  git(HOME, "clone", shared, home);
  write(inside(home, "config.json"), JSON.stringify({ machine: "new", sync: "on" }));
  write(inside(home, "threads", "idea.md"), "---\ntitle: Idea\n---\n");
  const notebook = openNotebook(root, {});
  await assert.rejects(syncNow(notebook), /on the branch master, .* main: .*git branch -m main/);
  assert.equal(ask(shared, "branch", "--format=%(refname:short)"), "main");
  git(home, "branch", "-m", "main");
  await syncNow(notebook);
  await mac.sync();
  assert.deepEqual(readdirSync(notebook.dir).toSorted(), ["ci.md", "idea.md"]);
  assert.deepEqual(readdirSync(mac.notebook.dir).toSorted(), ["ci.md", "idea.md"]);
});

// Each is a question to which git can answer that there is none.
for (const question of ["merge-base", "rev-parse", "config"])
  test(`a git that fails at ${question} isn't taken for one that finds nothing`, async (context) => {
    const { mac, far } = twoMachines();
    write(inside(far.notebook.dir, "other.md"), CARD);
    rmSync(far.card);
    await far.sync();
    write(inside(mac.notebook.dir, "mine.md"), CARD);
    const giveBack = instead(context, () => `*" ${question} "*) kill -TERM $$;;`);
    await assert.rejects(mac.sync(), new RegExp(`git ${question}: `));
    giveBack();
    await mac.sync();
    await far.sync();
    for (const { notebook } of [mac, far])
      assert.deepEqual(readdirSync(notebook.dir).toSorted(), ["mine.md", "other.md"]);
  });

test("the notebooks that ask for it are kept up to date, and the others left alone", async (context) => {
  const { mac, far } = twoMachines(),
    off = { ...far.notebook, sync: "off" } as const;
  let all: Notebook[] = [mac.notebook, off];
  const stop = keepSynced(
    () => all.map((notebook) => ({ home: notebook.home, ok: true, notebook })),
    { every: 20 },
  );
  context.after(stop);
  const until = async (isSo: () => boolean): Promise<void> => {
    for (let n = 0; !isSo(); n++) {
      assert.ok(n < 200, "it takes too long");
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  };
  const before = commits(mac);
  mac.edit("The cache is cold.", "It is warm.");
  await until(() => commits(mac) > before);
  assert.equal(far.text(), CARD);
  all = [mac.notebook, far.notebook];
  await until(() => far.text() === mac.text());
});

test("a notebook that is told of what changes elsewhere asks for it less often", async (context) => {
  const { mac, far } = twoMachines();
  const asked = { mac: 0, far: 0 };
  let rounds = 0;
  const stop = keepSynced(
    () => {
      rounds += 1;
      return [mac, far].map(({ notebook }) => ({
        ...{ home: notebook.home, ok: true },
        // What is read of it only when it is its turn.
        notebook: Object.defineProperty({ ...notebook }, "machine", {
          get: () => {
            asked[notebook === mac.notebook ? "mac" : "far"] += 1;
            return notebook.machine;
          },
        }),
      }));
    },
    { every: 1, isTold: (home) => home === mac.notebook.home },
  );
  context.after(stop);
  while (rounds < 10) await new Promise((resolve) => setTimeout(resolve, 20));
  stop();
  assert.ok(asked.mac > 0 && asked.mac * 3 < asked.far, JSON.stringify(asked));
});

test("a notebook that is told of changes looks as often as the others while it can't send its own", async (context) => {
  const { mac, shared } = twoMachines();
  renameSync(shared, `${shared}.away`);
  await assert.rejects(mac.sync());
  renameSync(`${shared}.away`, shared);
  let rounds = 0;
  const stop = keepSynced(
    () => {
      rounds += 1;
      // The first round is for all, whatever they are told.
      return rounds > 1 ? [{ home: mac.notebook.home, ok: true, notebook: mac.notebook }] : [];
    },
    { every: 1, isTold: () => true },
  );
  context.after(stop);
  while (rounds < 3) await new Promise((resolve) => setTimeout(resolve, 20));
  stop();
  assert.equal(ask(shared, "rev-parse", "main"), ask(mac.notebook.home, "rev-parse", "HEAD"));
  assert.match(
    readFileSync(inside(mac.notebook.home, ".git", "loose-threads.json"), "utf8"),
    /true}$/,
  );
});

test("the last commit that is known of the repository, when there is one", async () => {
  const { mac } = twoMachines(),
    { home } = mac.notebook;
  await mac.sync();
  assert.equal(sharedAt(home), ask(home, "rev-parse", "origin/main"));
  rmSync(inside(home, ".git", "refs", "remotes", "origin", "main"));
  assert.equal(sharedAt(home), null);
  // Another branch starts with the name of this one: git makes a folder of it.
  write(inside(home, ".git", "refs", "remotes", "origin", "main", "cards"), "x");
  assert.equal(sharedAt(home), null);
  assert.equal(sharedAt(inside(home, "nowhere")), null);
});

test("a file that is older than the last commit is sent too", async () => {
  const { mac, far } = twoMachines();
  mac.edit("The cache is cold.", "It is warm.");
  utimesSync(mac.card, new Date(0), new Date(0));
  await mac.sync();
  await far.sync();
  assert.equal(far.text(), mac.text());
});
