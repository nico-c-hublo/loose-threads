// Keeps a notebook the same on several machines, through a git repository that they all reach: each has its own copy, and
// works on it with or without the others. What changed here is committed, what changed there is brought in, put together
// with ours by src/merge.ts, and sent.
//
// The notebook goes on being written meanwhile, by a session or by the page. So the files come before the history: were
// this to stop anywhere, what was brought in would look written here, and be brought in again. A file that has changed
// since it was committed is put together with what comes, never written over.
import { existsSync, readFileSync, rmSync, statSync, watch, writeFileSync } from "node:fs";
import { basename } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import type { AbsolutePath } from "./card.ts";
import { codeOf, isMissing, messageOf } from "./errors.ts";
import { isFolder, replaceFile, rewrite } from "./files.ts";
import { fieldsOf, isText } from "./json.ts";
import { merge } from "./merge.ts";
import type { Side } from "./merge.ts";
import type { Notebook } from "./notebook.ts";
import type { Served } from "./served.ts";
import { isAlive } from "./open-sessions.ts";
import { inside } from "./paths.ts";
import { ORDER } from "./projects.ts";
import { THREAD_ORDER } from "./store.ts";
import { run } from "./run.ts";
import type { Failing, SyncTrouble } from "./settings.ts";

const REMOTE = "origin";
// What goes from one machine to the others. The settings don't: each has its own. Neither does what someone else would put
// in the repository, which could be anything.
const SHARED = [
  ":(glob)threads/*.md",
  ":(glob)projects/*.md",
  ":(glob)proposals/*.md",
  ":(glob)claims/*.json",
  ":(glob)sketches/*.json",
  ORDER,
  THREAD_ORDER,
];
const isShared = (path: string): boolean =>
  path === ORDER ||
  path === THREAD_ORDER ||
  /^(?:(?:threads|projects|proposals)\/[^./][^/]*\.md|(?:claims|sketches)\/[^./][^/]*\.json)$/.test(
    path,
  );

type Place = Pick<Notebook, "home" | "machine">;
const repositoryOf = (home: AbsolutePath): AbsolutePath => inside(home, ".git");
// Whether the notebook has a repository of its own. That of a folder above is another thing.
export const hasRepository = ({ home }: Pick<Notebook, "home">): boolean =>
  isFolder(repositoryOf(home));

// Nobody is there to type a password, nor to read a question in the middle of what Claude shows: git fails instead.
const ALONE = {
  GIT_TERMINAL_PROMPT: "0",
  GIT_ASKPASS: "false",
  SSH_ASKPASS: "false",
  SSH_ASKPASS_REQUIRE: "force",
};
// What we are about to commit is listed apart from what the person staged there, which is theirs to commit.
const INDEX = "loose-threads.index",
  THEIR_OWN = { GIT_INDEX_FILE: undefined };
const OVER_NETWORK = 30_000; // ms
type Asked = { stdin?: string; timeout?: number; env?: NodeJS.ProcessEnv };
type Git = (args: string[], asked?: Asked) => Promise<string>;
// What git prints, or an error with its own words.
const gitIn =
  (home: AbsolutePath): Git =>
  async (args, { env, ...asked } = {}) => {
    const where = ["-C", home, `--git-dir=${repositoryOf(home)}`, `--work-tree=${home}`],
      { ok, code, out, err } = await run("git", [...where, ...args], {
        ...asked,
        env: { ...ALONE, GIT_INDEX_FILE: inside(repositoryOf(home), INDEX), ...env },
      });
    if (ok) return out;
    const why = /^(?:fatal|error): .*/m.exec(err)?.[0] ?? err.split("\n")[0];
    throw new Error(`git ${args[0]}: ${why || "it didn't say why"}`, { cause: code });
  };
// null when git says that there is none, which is to end with 1. One that was stopped, or that failed, hasn't said so: what
// is there would pass for removed, or the other way round.
const maybe = (asked: Promise<string>): Promise<string | null> =>
  asked.then(
    (out) => out.trim() || null,
    (error) => {
      if (error instanceof Error && error.cause === 1) return null;
      throw error;
    },
  );
// The tree that has no file.
const nothingIn = async (git: Git): Promise<string> => (await git(["mktree"])).trim();

// Each file that changed between two commits, with what it became: null when it is gone.
type Blob = { mode: string; id: string };
type Changes = Map<string, Blob | null>;
async function changesBetween(git: Git, from: string, to: string): Promise<Changes> {
  const fields = (await git(["diff-tree", "-r", "-z", "--no-renames", from, to])).split("\0"),
    changes: Changes = new Map();
  for (let n = 0; n + 1 < fields.length; n += 2) {
    const [, mode = "", , id = "", state] = (fields[n] ?? "").split(" ");
    changes.set(fields[n + 1] ?? "", state === "D" ? null : { mode, id });
  }
  return changes;
}
// The same, as the index takes it. `none` is the id that stands for no file.
const noneLike = (id: string): string => "0".repeat(id.length);
const listed = (changes: Changes, none: string): string =>
  [...changes]
    .map(([path, blob]) => `${blob ? `${blob.mode} ${blob.id}` : `0 ${none}`}\t${path}\0`)
    .join("");
const textOf = (git: Git, blob: Blob | null): Promise<string> | null =>
  blob && git(["cat-file", "blob", blob.id]);

// A commit on top of these, with the files that the index has. Neither hooks nor a signature: nobody is there for them. It
// is the person's, or that of the machine when git doesn't know them there.
type Written = { machine: string; message: string; parents: string[] };
async function commit(git: Git, { machine, message, parents }: Written): Promise<string> {
  const tree = (await git(["write-tree"])).trim(),
    on = parents.flatMap((parent) => ["-p", parent]),
    isKnown = (await maybe(git(["config", "user.email"]))) !== null,
    email = "loose-threads@localhost";
  const env = isKnown
    ? {}
    : {
        ...{ GIT_AUTHOR_NAME: machine, GIT_AUTHOR_EMAIL: email },
        ...{ GIT_COMMITTER_NAME: machine, GIT_COMMITTER_EMAIL: email },
      };
  return (await git(["commit-tree", tree, ...on, "-m", message], { env })).trim();
}
// The person's own index goes along, for the files that changed: git would say that they undid them. It fails if the
// branch has moved meanwhile, whoever moved it.
async function moveTo(git: Git, to: string, from: string | null): Promise<void> {
  const changes = await changesBetween(git, from ?? (await nothingIn(git)), to),
    none = noneLike(to);
  await git(["update-index", "-z", "--index-info"], {
    stdin: listed(changes, none),
    env: THEIR_OWN,
  });
  await git(["update-ref", "-m", "loose-threads sync", "HEAD", to, from ?? none]);
}

// What the person started there and hasn't committed yet is theirs to finish.
const STARTED = ["MERGE_HEAD", "CHERRY_PICK_HEAD", "REVERT_HEAD", "rebase-merge", "rebase-apply"];
async function leaveTheirs(git: Git, home: AbsolutePath): Promise<void> {
  const isStarted = STARTED.some((name) => existsSync(inside(repositoryOf(home), name)));
  if (isStarted || (await git(["ls-files", "--unmerged"], { env: THEIR_OWN })))
    throw new Error("a merge was started by hand in this repository, and isn't over");
}
// A filter of git, as one that encrypts, keeps something else than what the file says. We read what it keeps, and would
// write that on the cards.
async function refuseFilters(git: Git, paths: string[]): Promise<void> {
  if (!paths.length) return;
  const stdin = paths.map((path) => `${path}\0`).join(""),
    said = (await git(["check-attr", "-z", "--stdin", "filter"], { stdin })).split("\0");
  for (let n = 0; n + 2 < said.length; n += 3) {
    const [path, , filter = ""] = said.slice(n, n + 3);
    if (!["unspecified", "unset", "set"].includes(filter))
      throw new Error(
        `git keeps ${path} through the filter "${filter}", which can't be undone here`,
      );
  }
}

// What changed here since the last commit. Gives the commit of now, null for a repository that has none.
async function commitOurs(git: Git, { home, machine }: Place): Promise<string | null> {
  const head = await maybe(git(["rev-parse", "--verify", "-q", "HEAD"])),
    index = inside(repositoryOf(home), INDEX);
  // Whatever an exchange that was cut short left there.
  for (const file of [index, `${index}.lock`]) rmSync(file, { force: true });
  await git(["read-tree", head ?? "--empty"]);
  const changed = ["ls-files", "-z", "--others", "--exclude-standard", "--modified", "--deleted"],
    files = (await git([...changed, "--", ...SHARED])).split("\0").filter(isShared);
  await refuseFilters(git, files);
  if (files.length)
    await git(["update-index", "-z", "--add", "--remove", "--stdin"], {
      stdin: files.map((file) => `${file}\0`).join(""),
    });
  const isNew = head
    ? (await git(["diff-index", "--cached", "--name-only", head])) !== ""
    : files.length > 0;
  if (!isNew) return head;
  const made = await commit(git, {
    machine,
    message: `Changes from ${machine}`,
    parents: head ? [head] : [],
  });
  await moveTo(git, made, head);
  return made;
}

function read(file: AbsolutePath): string | null {
  try {
    return readFileSync(file, "utf8");
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }
}

// Puts what `theirs` has and we don't with what is here.
async function bringIn(
  git: Git,
  { home, machine }: Place,
  ours: string | null,
  theirs: string,
): Promise<void> {
  const nothing = await nothingIn(git),
    base = (ours && (await maybe(git(["merge-base", ours, theirs])))) ?? nothing,
    there = await changesBetween(git, base, theirs),
    here = ours ? await changesBetween(git, base, ours) : new Map<string, Blob | null>();
  await refuseFilters(git, [...there.keys()].filter(isShared));
  // When each last wrote this file.
  const writtenAt = async (side: string, path: string): Promise<number> =>
    Number(
      await git([
        ...["log", "-1", "--format=%ct", side],
        ...(base === nothing ? [] : [`^${base}`]),
        ...["--", path],
      ]),
    );
  async function together(path: string, blob: Blob | null): Promise<Blob | null> {
    const mine = here.get(path);
    if (!ours || mine === undefined || mine?.id === blob?.id) return blob;
    const latest: Side =
      (await writtenAt(ours, path)) > (await writtenAt(theirs, path)) ? "ours" : "theirs";
    if (!isShared(path)) return latest === "ours" ? mine : blob; // not a file of ours: whole
    const before = await maybe(git(["rev-parse", "--verify", "-q", `${base}:${path}`]));
    const merged = merge(path, {
      base: before && (await git(["cat-file", "blob", before])),
      ours: await textOf(git, mine),
      theirs: await textOf(git, blob),
      latest,
    });
    if (merged === null) return null;
    const id = await git(["hash-object", "-w", "--stdin"], { stdin: merged });
    return { mode: "100644", id: id.trim() };
  }

  const merged: Changes = new Map();
  for (const [path, blob] of there) merged.set(path, await together(path, blob));
  for (const [path, blob] of merged) {
    if (!isShared(path)) continue;
    const mine = ours && (await maybe(git(["rev-parse", "--verify", "-q", `${ours}:${path}`]))),
      was = mine && (await git(["cat-file", "blob", mine])),
      next = await textOf(git, blob),
      file = inside(home, path);
    rewrite(inside(file, ".."), basename(file), (now) =>
      merge(path, { base: was, ours: now, theirs: next, latest: "ours" }),
    );
  }

  let target = theirs;
  if (ours && base !== ours) {
    await git(["update-index", "-z", "--index-info"], {
      stdin: listed(merged, noneLike(theirs)),
    });
    target = await commit(git, {
      machine,
      message: `Changes of two machines, put together on ${machine}`,
      parents: [ours, theirs],
    });
  }
  await moveTo(git, target, ours);
}

// The first to send makes the branch. When there is another one already, the other machines are on that one, and none of
// them would ever see what this one does.
async function refuseOtherBranch(git: Git, branch: string): Promise<void> {
  const refs = ["for-each-ref", "--format=%(refname:lstrip=3)", `refs/remotes/${REMOTE}`],
    others = (await git(refs)).split("\n").filter((name) => name && name !== "HEAD");
  if (others.length)
    throw new Error(
      `this machine is on the branch ${branch}, and the repository has ${others.join(", ")}: run git branch -m ${others[0]} in the folder of the notebook`,
    );
}

const TRIES = 3; // another machine can send between what we bring in and what we send
async function exchange(place: Place): Promise<void> {
  const git = gitIn(place.home);
  await leaveTheirs(git, place.home);
  const branch = (await git(["symbolic-ref", "--short", "HEAD"])).trim(),
    remote = `refs/remotes/${REMOTE}/${branch}`;
  let ours = await commitOurs(git, place),
    last: string | null = null; // what was there when we could not send
  for (let n = 1; ; n++) {
    await git(["fetch", "-q", "--no-tags", "--prune", REMOTE], { timeout: OVER_NETWORK });
    const theirs = await maybe(git(["rev-parse", "--verify", "-q", remote]));
    if (!theirs) await refuseOtherBranch(git, branch);
    if (theirs && theirs !== ours) {
      const base = ours && (await maybe(git(["merge-base", ours, theirs])));
      if (base !== theirs) await bringIn(git, place, ours, theirs);
      ours = await maybe(git(["rev-parse", "--verify", "-q", "HEAD"]));
    }
    if (!ours || ours === theirs) return;
    try {
      const to = `${ours}:refs/heads/${branch}`;
      await git(["push", "-q", REMOTE, to], { timeout: OVER_NETWORK });
      return;
    } catch (error) {
      if (n === TRIES || (n > 1 && theirs === last)) throw error;
      last = theirs;
    }
  }
}

// One at a time in a notebook: the page's server and the sessions all do it. It only saves them from failing, as git
// refuses what two would write at once.
const LOCK = "loose-threads.lock",
  LONGEST = 5 * 60_000; // ms: whatever has it for longer is stuck, or its number is now that of another program
function isHeld(lock: AbsolutePath): boolean {
  try {
    return (
      isAlive(Number(readFileSync(lock, "utf8"))) && Date.now() - statSync(lock).mtimeMs < LONGEST
    );
  } catch (error) {
    if (isMissing(error)) return false; // given back since
    throw error;
  }
}
function take(lock: AbsolutePath): boolean {
  try {
    writeFileSync(lock, String(process.pid), { flag: "wx" });
    return true;
  } catch (error) {
    if (codeOf(error) !== "EEXIST") throw error;
  }
  if (!isHeld(lock)) rmSync(lock, { force: true });
  return false;
}
const PATIENCE = 45_000; // ms, for the one before to be over
async function alone(home: AbsolutePath, act: () => Promise<void>): Promise<void> {
  const lock = inside(repositoryOf(home), LOCK),
    until = Date.now() + PATIENCE;
  while (!take(lock)) {
    if (Date.now() > until) throw new Error("another synchronization isn't over");
    await wait(200);
  }
  try {
    await act();
  } finally {
    rmSync(lock, { force: true });
  }
}

// How it went last, whoever did it: kept beside the history, for the page and for the sessions to say. `since` is when it
// started to fail, null once it has worked.
const STATE = "loose-threads.json";
type State = { hasWorked: boolean; failing: Failing | null };
function readState(home: AbsolutePath): State {
  const text = read(inside(repositoryOf(home), STATE));
  if (text === null) return { hasWorked: false, failing: null };
  const { hasWorked, since, why } = fieldsOf(JSON.parse(text));
  return {
    hasWorked: hasWorked === true,
    failing: isText(since) && isText(why) ? { since: new Date(since), why } : null,
  };
}
function saveState(home: AbsolutePath, { hasWorked, failing }: State): void {
  const text = JSON.stringify({ hasWorked, ...failing });
  if (read(inside(repositoryOf(home), STATE)) !== text)
    replaceFile(repositoryOf(home), STATE, text);
}
// A computer that wakes up, or is on a train, has no network for a while: that is no news, if it worked before.
const QUIET = 10 * 60_000; // ms
export function troubleOf({ home, sync }: Pick<Notebook, "home" | "sync">): SyncTrouble | null {
  if (sync === "off") return null;
  if (!hasRepository({ home })) return { is: "without repository" };
  const { hasWorked, failing } = readState(home),
    isNews = failing && (!hasWorked || Date.now() - failing.since.getTime() > QUIET);
  return isNews ? { is: "failing", ...failing } : null;
}

// Fails with why it could not.
export async function syncNow(place: Place): Promise<void> {
  const { home } = place;
  if (!hasRepository(place)) throw new Error(`no git repository: ${home}`);
  try {
    await alone(home, () => exchange(place));
    saveState(home, { hasWorked: true, failing: null });
  } catch (error) {
    const { hasWorked, failing } = readState(home),
      since = failing?.since ?? new Date();
    saveState(home, { hasWorked, failing: { since, why: messageOf(error) } });
    throw error;
  }
}

// Where git keeps what it last knew of the repository.
const KNOWN = ["refs", "remotes", REMOTE];
// The last commit that this machine knows it to have, whoever brought it or sent it. It is read again and again, so git isn't
// asked. null when it can't tell, as before the first exchange, or once git has put it away with others: the next one writes
// it again, and the others look from time to time in any case.
export function sharedAt(home: AbsolutePath): string | null {
  try {
    const head = readFileSync(inside(repositoryOf(home), "HEAD"), "utf8"),
      branch = /^ref: refs\/heads\/([\w./-]+)$/m.exec(head)?.[1];
    return branch
      ? readFileSync(inside(repositoryOf(home), ...KNOWN, branch), "utf8").trim() || null
      : null;
  } catch {
    return null; // not there, or a folder: another branch can start with the name of this one
  }
}
// Says when that may have changed, until it is told to stop. git can remove that folder and make it again: whoever watches
// has to look at it anew from time to time.
export function watchShared(home: AbsolutePath, tell: () => void): () => void {
  try {
    const watcher = watch(inside(repositoryOf(home), ...KNOWN), tell);
    watcher.on("error", () => watcher.close());
    return () => watcher.close();
  } catch {
    return () => {}; // nothing was ever exchanged, or the system watches too much already
  }
}
// Whether another machine knows of a commit that we don't have.
export const lacks = async (home: AbsolutePath, commit: string): Promise<boolean> =>
  !(await run("git", [`--git-dir=${repositoryOf(home)}`, "cat-file", "-e", commit])).ok;

// What changed here may still have to be sent, and nobody else knows.
const fails = (home: AbsolutePath): boolean => readState(home).failing !== null;
const EVERY = 60_000, // ms
  RARELY = 5; // times as much, for a notebook that is told when something has changed elsewhere
type Keeping = { every?: number; isTold?: (home: AbsolutePath) => boolean };
// Does it again and again for the notebooks that ask for it, until it is told to stop. What goes wrong is kept beside each.
export function keepSynced(
  served: () => Served[],
  { every = EVERY, isTold = () => false }: Keeping = {},
): () => void {
  let isOver = false,
    rounds = 0,
    soon: NodeJS.Timeout | undefined;
  async function round(): Promise<void> {
    try {
      const isForAll = rounds++ % RARELY === 0,
        all = served().flatMap((one) =>
          one.ok && one.notebook.sync === "on" && (isForAll || !isTold(one.home) || fails(one.home))
            ? [one.notebook]
            : [],
        );
      await Promise.allSettled(all.map(syncNow));
    } catch {
      // the list of the notebooks can't be read: whoever opens a page is told
    }
    if (!isOver) soon = setTimeout(() => void round(), every);
  }
  void round();
  return () => {
    isOver = true;
    clearTimeout(soon);
  };
}
