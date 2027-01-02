import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname } from "node:path";
import type { AbsolutePath, Claim, Filing } from "../src/card.ts";
import { openNotebook } from "../src/notebook.ts";
import { inside } from "../src/paths.ts";
import { readPast } from "../src/protocol.ts";
import type { RunningSession } from "../src/protocol.ts";
import type { Settings } from "../src/settings.ts";
import { openStore } from "../src/store.ts";
import {
  bridge,
  folder,
  runBridge,
  said,
  tempHome,
  twoMachines,
  uuid,
  write,
  writeTranscript,
} from "./helpers.ts";

const HOME = tempHome(),
  perso = folder(HOME, "perso"),
  cad = folder(perso, "cad"),
  work = folder(HOME, "work");
const PERSO = folder(perso, ".loose-threads", "threads"),
  WORK = folder(HOME, ".config", "loose-threads", "threads");
const PERSO_CLAUDE = inside(perso, ".claude-perso"),
  WORK_CLAUDE = inside(HOME, ".claude");
write(
  inside(perso, ".loose-threads", "config.json"),
  JSON.stringify({ claudeConfigDir: "~/perso/.claude-perso", lang: "fr", machine: "Mac" }),
);

// A session of `cwd`, with its transcript where that Claude configuration keeps it.
const session = (
  n: number,
  cwd: AbsolutePath,
  claudeDir: AbsolutePath,
  lines: object[] = [],
): RunningSession => ({
  session: uuid(n),
  folder: cwd,
  cwd,
  transcript: writeTranscript(claudeDir, cwd, uuid(n), lines),
  carried: null,
});

test("a session kept from the terminal gets a card, then finds it again", () => {
  const running = session(1, cad, PERSO_CLAUDE, [
    said("user", "Can Claude do CAD?", cad),
    said("assistant", "Yes. Which printer?", cad),
  ]);
  const none = bridge({ do: "find", ...running });
  assert.deepEqual([none.lang, none.card, none.mismatched], ["fr", null, undefined]);
  assert.match(none.today, /^\w+day \d{4}-\d\d-\d\d$/);
  const past = readPast(runBridge({ do: "read", ...running }));
  assert.ok(!past.mismatched);
  assert.deepEqual(
    [past.prompts, past.reply, past.cards],
    [["Can Claude do CAD?"], "Yes. Which printer?", []],
  );
  const { card } = bridge({
    do: "keep",
    ...running,
    title: "CAD with Claude",
    what: { question: "Can it?", where: "It can.", asks: "Which printer?", add: ["Try it"] },
  });
  assert.ok(card);
  assert.deepEqual(
    [card.title, card.status, card.question, card.where, card.asks, card.todo],
    ["CAD with Claude", "active", "Can it?", "It can.", "Which printer?", ["Try it"]],
  );
  assert.match(
    readFileSync(inside(PERSO, `${card.id}.md`), "utf8"),
    /\ndir: ~\/perso\/cad\n[\s\S]*## Sessions\n\n- \S+ · Mac · CAD with Claude · `3b5452ce\S+` · ~\/perso\/cad\n$/,
  );
  const again = bridge({ do: "find", ...running });
  assert.deepEqual(again.card, card);
  assert.equal(again.mismatched ? null : again.last, "Yes. Which printer?");
  const file = inside(PERSO, `${card.id}.md`),
    before = readFileSync(file, "utf8");
  assert.equal(bridge({ do: "keep", ...running, card: card.id }).card?.id, card.id);
  assert.equal(readFileSync(file, "utf8"), before);
});

// A card written by hand, on which the sessions given are.
function cardWith(id: string, sessions: number[], more = ""): AbsolutePath {
  const lines = sessions.map((n) => `- 2026-12-01 · Mac · CAD · \`${uuid(n)}\` · ~/perso/cad\n`);
  return write(
    inside(PERSO, `${id}.md`),
    `---\ntitle: ${id}\nstatus: active\ndate: 2026-12-01\n---\n\n## Where I was\n\nHere.\n\n` +
      `## Claude asks\n\nWhich one?\n\n${more}## Sessions\n\n${lines.join("")}`,
  );
}

test("a session goes from its card to another at any time, with what it asked and nothing else", () => {
  const mine = "## My notes\n\n- As I wrote them\n\n",
    from = cardWith("from", [40, 41, 42], mine),
    running = session(41, cad, PERSO_CLAUDE, [said("user", "Now the paint", cad)]);
  const before = readFileSync(from, "utf8");
  const what = { question: "Which paint?" },
    { card } = bridge({ do: "keep", ...running, title: "The paint", what, asked: "Which one?" });
  assert.deepEqual([card?.title, card?.question], ["The paint", "Which paint?"]);
  assert.equal(
    readFileSync(from, "utf8"),
    before.replace("## Claude asks\n\nWhich one?\n\n", "").replace(/^.*0041` · .*\n/m, ""),
  );
  assert.equal(bridge({ do: "find", ...running }).card?.id, card?.id);

  // What Haiku was writing for the card that it left.
  const left = readFileSync(from, "utf8"),
    late = bridge({ do: "update", ...running, card: "from", what: { where: "Painted." } });
  assert.equal(late.card?.id, card?.id);
  assert.equal(readFileSync(from, "utf8"), left);

  // And back, under the title that it had there.
  assert.equal(bridge({ do: "keep", ...running, card: "from" }).card?.id, "from");
  assert.match(readFileSync(from, "utf8"), /## Sessions\n\n- \S+ · Mac · The paint · `\S+0041` · /);
  assert.doesNotMatch(readFileSync(inside(PERSO, `${card?.id}.md`), "utf8"), /## Sessions/);
});

test("what another session may have asked stays on the card that one leaves", () => {
  write(inside(PERSO, "to.md"), "---\ntitle: To\nstatus: active\n---\n");
  const shared = cardWith("shared", [43, 44]),
    alone = cardWith("alone", [45]);
  for (const n of [43, 45]) bridge({ do: "keep", ...session(n, cad, PERSO_CLAUDE), card: "to" });
  assert.match(readFileSync(shared, "utf8"), /## Claude asks\n\nWhich one\?/);
  assert.equal(
    readFileSync(alone, "utf8"),
    "---\ntitle: alone\nstatus: active\ndate: 2026-12-01\n---\n\n## Where I was\n\nHere.\n",
  );
});

test("a title given in the terminal finds its card, whatever its accents and spaces and however old, an open one first", () => {
  const old = (id: string, title: string, status: string): void =>
    void write(
      inside(PERSO, `${id}.md`),
      `---\ntitle: "${title}"\nstatus: ${status}\ndate: 2020-01-0${id.length}\n---\n`,
    );
  old("a", "Pièce à peindre", "active");
  old("bb", "Pièce à peindre", "done");
  old("ccc", "Déjà peinte", "done");
  const named = (title: string): string | undefined => {
    const past = readPast(runBridge({ do: "read", ...session(46, cad, PERSO_CLAUDE), title }));
    return past.mismatched ? undefined : past.named?.id;
  };
  const pasted = "piece a\n  peindre"; // from a terminal that cut the line
  assert.deepEqual(["piece a peindre", pasted, "Déjà peinte", "Pièce", ""].map(named), [
    "a",
    "a",
    "ccc",
    undefined,
    undefined,
  ]);
});

test("the mod is given the steps of the card with their tasks, and only says what looks done", () => {
  const tasks = { todo: ["Try it"], done: [], aside: [] };
  const path = write(
    inside(PERSO, "plan.md"),
    `## Steps\n\n- [ ] One\n  Done when it runs.\n  - [ ] Try it\n- [ ] Two [[idea]]\n  - [ ] Try it\n\n## Sessions\n\n- a · b · c · \`${uuid(20)}\`\n`,
  );
  const running = session(20, cad, PERSO_CLAUDE),
    { card } = bridge({ do: "find", ...running });
  assert.deepEqual(card?.steps, [
    { name: "One", detail: "Done when it runs.", tasks, done: false, thread: null },
    { name: "Two", detail: "", tasks, done: false, thread: "idea" },
  ]);
  const before = readFileSync(path, "utf8"),
    claims: Claim[] = [
      {
        what: { task: "Try it", of: "One" },
        is: "done",
        quote: "I tried it.",
        isSure: true,
        missing: "",
      },
    ];
  bridge({ do: "claim", ...running, card: "plan", claims });
  assert.equal(readFileSync(path, "utf8"), before);
  const kept = readFileSync(inside(perso, ".loose-threads", "claims", "plan.json"), "utf8");
  assert.match(kept, /"quote": "I tried it\."/);
  // Once the session is on another card, nothing is said on that one.
  write(path, before.replace(uuid(20), uuid(21)));
  assert.equal(bridge({ do: "claim", ...running, card: "plan", claims: [] }).card, null);
});

test("a session joins a card that exists; an idea is then under way", () => {
  write(inside(PERSO, "idea.md"), "---\ntitle: Idea\nstatus: idea\ndate: 2026-12-01\n---\n");
  const running = session(2, perso, PERSO_CLAUDE),
    { card } = bridge({ do: "keep", ...running, card: "idea" });
  assert.deepEqual([card?.id, card?.status], ["idea", "active"]);
  assert.equal(
    bridge({ do: "update", ...running, card: "idea", what: { where: "Started." } }).card?.where,
    "Started.",
  );
});

test("a session emptied by /clear goes on its card at the first message, and not before", () => {
  const path = write(
    inside(PERSO, "clear.md"),
    `---\ntitle: Clear\nstatus: active\ndate: 2026-12-01\n---\n\n## Sessions\n\n- a · b · c · \`${uuid(30)}\`\n`,
  );
  const before = readFileSync(path, "utf8"),
    emptied = { ...session(31, cad, PERSO_CLAUDE), carried: "clear" };
  assert.equal(bridge({ do: "find", ...emptied }).card?.id, "clear");
  assert.equal(readPast(runBridge({ do: "read", ...emptied })).card?.id, "clear");
  assert.equal(readFileSync(path, "utf8"), before);

  assert.equal(bridge({ do: "started", ...emptied }).card?.id, "clear");
  assert.match(
    readFileSync(path, "utf8"),
    /## Sessions\n\n- \S+ · Mac · Clear · `3b5452ce\S+31` · ~\/perso\/cad\n- a · b · c · /,
  );
  const once = readFileSync(path, "utf8"),
    replied = { do: "replied", said: "Done.", since: Date.now() } as const;
  bridge({ ...replied, ...emptied });
  assert.equal(readFileSync(path, "utf8"), once);
  assert.equal(bridge({ do: "find", ...emptied, carried: null }).card?.id, "clear");
  // When the first message couldn't.
  bridge({ ...replied, ...session(34, cad, PERSO_CLAUDE), carried: "clear" });
  assert.match(readFileSync(path, "utf8"), /## Sessions\n\n- [^\n]*34` · [^\n]*\n- [^\n]*31` · /);
});

test("a session emptied by /clear can go on another card, and leaves one that is closed or gone", () => {
  write(inside(PERSO, "elsewhere.md"), "---\ntitle: Elsewhere\nstatus: active\n---\n");
  const moved = { ...session(32, cad, PERSO_CLAUDE), carried: "clear" };
  assert.equal(bridge({ do: "keep", ...moved, card: "elsewhere" }).card?.id, "elsewhere");
  assert.equal(
    bridge({ do: "replied", ...moved, said: "Done.", since: Date.now() }).card?.id,
    "elsewhere",
  );
  for (const status of ["done", "aside"])
    write(inside(PERSO, `${status}.md`), `---\ntitle: ${status}\nstatus: ${status}\n---\n`);
  for (const carried of ["done", "aside", "nowhere"]) {
    const left = { ...session(33, cad, PERSO_CLAUDE), carried };
    assert.equal(bridge({ do: "find", ...left }).card, null);
    assert.equal(bridge({ do: "started", ...left }).card, null);
    assert.equal(bridge({ do: "replied", ...left, said: "Done.", since: Date.now() }).card, null);
  }
});

// A notebook of its own, where a model files the new sessions, and one of its sessions.
function filing(name: string, filing = "auto", settings: Partial<Settings> = {}) {
  const root = folder(HOME, name),
    home = folder(root, ".loose-threads"),
    app = folder(root, "app"),
    claude = inside(root, ".claude");
  write(
    inside(home, "config.json"),
    JSON.stringify({ claudeConfigDir: claude, filing, ...settings }),
  );
  const card = (id: string, front: string[] = [], text = ""): void =>
    void write(
      inside(home, "threads", `${id}.md`),
      ["---", `title: ${id}`, "date: 2026-12-01", ...front, "---", text].join("\n"),
    );
  const running = (n: number, ...texts: string[]): RunningSession => {
    const lines = texts.map((text, at) => said(at % 2 ? "assistant" : "user", text, app));
    return session(n, app, claude, lines);
  };
  const replied = (running: RunningSession, said: string) => {
    const answer = bridge({ do: "replied", ...running, said, since: Date.now() });
    return answer.mismatched ? undefined : answer.unfiled;
  };
  const file = (running: RunningSession, isSure: boolean, filing: Partial<Filing> = {}) =>
    bridge({
      do: "file",
      ...running,
      verdict: {
        isSure,
        filing: {
          ...{ card: null, title: "Slow CI", question: "Why?", to: { project: null } },
          ...filing,
        },
      },
    }).card;
  const read = (...path: string[]): string => readFileSync(inside(home, ...path), "utf8");
  return { root, home, app, card, running, replied, file, read };
}

test("the model that files is the one that the notebook names, Opus when it names none", () => {
  const modelOf = ({ running, replied }: ReturnType<typeof filing>) =>
    replied(running(1, "Why?", "Because."), "Because.")?.model;
  assert.equal(modelOf(filing("unnamed")), "opus");
  assert.equal(modelOf(filing("named", "ask", { filingModel: "sonnet" })), "sonnet");
});

test("a new session is told to the model with the latest cards and those of its folder", () => {
  const { home, app, card, running, replied } = filing("told");
  write(inside(home, "projects", "site.md"), "---\ntitle: The site\n---\nWhat we sell.\n");
  for (let n = 10; n < 22; n++) card(`late-${n}`, [`date: 2026-12-${n}`]);
  card("done", ["date: 2026-12-30", "status: done"]);
  card("old");
  card("here", [`dir: ${app}`, "project: site"], "## Question\n\nWhy here?\n");
  card("ran", ["parent: here"], `## Sessions\n\n- a · b · c · \`${uuid(9)}\` · ${app}/web\n`);
  const told = replied(running(1, "Why is CI slow?", "The cache."), "The cache.");
  assert.deepEqual(told?.exchanges, [{ said: "Why is CI slow?", answer: "The cache." }]);
  assert.equal(told.folder, "~/told/app");
  assert.deepEqual(told.projects, [
    { id: "site", title: "The site", description: "What we sell." },
  ]);
  assert.deepEqual(
    told.cards.map(({ id }) => id),
    [...Array.from({ length: 10 }, (_, n) => `late-${21 - n}`), "here", "ran"],
  );
  assert.deepEqual(told.cards.slice(-2), [
    { id: "here", title: "here", question: "Why here?", project: "The site" },
    { id: "ran", title: "ran", question: "", project: "The site" },
  ]);
});

test("the model is asked after the first two replies only, and where the notebook says so", () => {
  const { running, replied } = filing("asked"),
    first = ["One?", "1."],
    second = [...first, "Two?", "2."];
  // The transcript may not have the reply yet, nor the text before a tool be the reply.
  for (const lines of [["One?"], first, ["One?", "Let me look."]])
    assert.deepEqual(replied(running(1, ...lines), "1.")?.exchanges, [
      { said: "One?", answer: "1." },
    ]);
  for (const lines of [[...first, "Two?"], second])
    assert.deepEqual(replied(running(2, ...lines), "2.")?.exchanges, [
      { said: "One?", answer: "1." },
      { said: "Two?", answer: "2." },
    ]);
  assert.equal(replied(running(3, ...second, "Three?", "3."), "3."), undefined);
  assert.equal(replied(running(4), "1."), undefined);
  const off = filing("off", "off");
  assert.equal(off.replied(off.running(1, ...first), "1."), undefined);
  assert.equal(off.file(off.running(1, ...first), true), null);
});

test("a session goes on the card that the model is sure of, or on a new one", () => {
  const { card, running, replied, file, read } = filing("sure");
  card("costs", ["status: idea"]);
  const joining = running(1, "One?", "1.");
  assert.equal(file(joining, true, { card: "costs" })?.status, "active");
  assert.match(read("threads", "costs.md"), new RegExp(`\\\`${uuid(1)}\\\` · ~/sure/app\\n`));
  assert.equal(replied(joining, "2."), undefined);
  assert.equal(file(joining, true)?.id, "costs");

  const made = file(running(2, "Two?", "2."), true, { to: { parent: "costs" } });
  assert.deepEqual([made?.id, made?.title, made?.question], ["slow-ci", "Slow CI", "Why?"]);
  assert.match(read("threads", "slow-ci.md"), /\nparent: costs\n/);
  assert.match(read("threads", "slow-ci.md"), new RegExp(`\\ndir: ~/sure/app\\n`));
});

test("what the model isn't sure of waits, until it is, or until the person decides", () => {
  const { root, home, running, replied, file, card } = filing("unsure"),
    store = () => openStore(openNotebook(root, {})),
    waiting = () => store().loadProposals();
  card("costs");
  const doubtful = running(1, "One?", "1.");
  assert.equal(file(doubtful, false, { card: "costs", title: "Slow\nCI" }), null);
  assert.deepEqual(
    waiting().map(({ card: on, title, question, to, session: { id } }) => ({
      ...{ on, title, question, to, id },
    })),
    [{ on: "costs", title: "Slow CI", question: "Why?", to: { project: null }, id: uuid(1) }],
  );
  assert.ok(replied(doubtful, "2."));
  bridge({ do: "file", ...doubtful, verdict: null });
  assert.deepEqual(waiting(), []);

  file(doubtful, false);
  store().leaveOut(uuid(1), true);
  assert.deepEqual(
    [waiting(), replied(doubtful, "2."), file(doubtful, true)],
    [[], undefined, null],
  );
  store().leaveOut(uuid(1), false);
  assert.equal(waiting().length, 1);
  bridge({ do: "keep", ...doubtful, card: "costs" });
  assert.deepEqual(waiting(), []);

  // What was settled long ago is no longer kept.
  const old = { ...running(2, "Two?", "2.") };
  file(old, false);
  store().leaveOut(uuid(2), true);
  const path = inside(home, "proposals", `${uuid(2)}.md`);
  write(path, readFileSync(path, "utf8").replace(/^date: .*$/m, "date: 2026-01-02"));
  file(running(3, "Three?", "3."), false);
  assert.deepEqual(readdirSync(inside(home, "proposals")).toSorted(), [
    `${uuid(1)}.md`,
    `${uuid(3)}.md`,
  ]);
});

test("where the notebook asks, what the model is sure of waits too, and it isn't asked twice", () => {
  const { root, card, running, replied, file, read } = filing("asking", "ask"),
    waiting = () => openStore(openNotebook(root, {})).loadProposals(),
    sure = running(1, "One?", "1.", "Two?", "2."),
    doubtful = running(2, "One?", "1.", "Two?", "2.");
  card("costs");
  const before = read("threads", "costs.md");
  assert.ok(replied(sure, "2."));
  assert.equal(file(sure, true, { card: "costs" }), null);
  assert.equal(file(doubtful, false), null);
  assert.equal(read("threads", "costs.md"), before);
  assert.deepEqual(
    new Map(waiting().map((one) => [one.session.id, [one.card, one.isSure]])),
    new Map([
      [uuid(1), ["costs", true]],
      [uuid(2), [null, false]],
    ]),
  );
  assert.equal(replied(sure, "2."), undefined);
  assert.ok(replied(doubtful, "2."));

  // Once that card is closed, where the session goes is to be said again.
  card("costs", ["status: done"]);
  assert.ok(replied(sure, "2."));
});

test("a session without a transcript yet can be kept; one that can't be read is an error", () => {
  const running = session(7, cad, PERSO_CLAUDE),
    { transcript } = running;
  const past = readPast(
    runBridge({ do: "read", ...running, transcript: transcript.replace(".jsonl", "-new.jsonl") }),
  );
  assert.ok(!past.mismatched);
  assert.deepEqual(past.prompts, []);
  assert.throws(
    () => runBridge({ do: "read", ...running, transcript: dirname(transcript) }),
    /EISDIR/,
  );
});

test("a request that can't be right is refused, and says why", () => {
  const running = session(8, cad, PERSO_CLAUDE);
  const refused: [request: object, why: RegExp][] = [
    [{ do: "find" }, /no session/],
    [{ do: "replied", ...running, said: "Yes." }, /no since/],
    [{ do: "keep", ...running }, /no title/],
    [{ do: "forget", ...running }, /unknown request: "forget"/],
    [{ do: "file", ...running }, /no verdict/],
    [{ do: "file", ...running, verdict: { isSure: true } }, /no title/],
    [{ do: "keep", ...running, card: "nowhere" }, /no such card: nowhere/],
  ];
  for (const [request, why] of refused) assert.throws(() => runBridge(request), why);
});

test("each side writes in its own notebook", () => {
  const { card } = bridge({
    do: "keep",
    ...session(3, work, WORK_CLAUDE),
    title: "Work",
    what: {},
  });
  assert.ok(card && readdirSync(WORK).includes(`${card.id}.md`));
  assert.ok(!readdirSync(PERSO).includes(`${card.id}.md`));
});

test("a session run with the other side's Claude is on neither notebook", () => {
  const before = [readdirSync(PERSO), readdirSync(WORK)],
    leftover = { CLAUDE_CONFIG_DIR: PERSO_CLAUDE };
  const crossed = [
    session(4, work, PERSO_CLAUDE),
    session(5, cad, WORK_CLAUDE),
    { session: uuid(6), folder: cad, cwd: cad, transcript: "", carried: null },
  ];
  for (const running of crossed)
    for (const env of [{}, leftover]) {
      assert.deepEqual(
        [
          bridge({ do: "find", ...running }, env).mismatched,
          bridge({ do: "keep", ...running, title: "No", what: {} }, env).card,
        ],
        [true, null],
      );
    }
  assert.deepEqual([readdirSync(PERSO), readdirSync(WORK)], before);
});

test("the cards are exchanged when the mod asks, if the settings of the notebook say so", () => {
  const { mac, far } = twoMachines(inside(HOME, "machines"), "---\ntitle: CI\n---\n"),
    claudeDir = inside(HOME, ".claude"),
    cardOf = (root: AbsolutePath) => inside(root, ".loose-threads", "threads", "ci.md"),
    config = inside(far, ".loose-threads", "config.json"),
    sync = (root: AbsolutePath) => bridge({ do: "sync", ...session(90, root, claudeDir) });
  write(cardOf(mac), "---\ntitle: Slow CI\n---\n");
  const { isSynced, trouble, card } = { isSynced: undefined, trouble: undefined, ...sync(mac) };
  assert.deepEqual([isSynced, trouble, card], [true, undefined, null]);

  const on = readFileSync(config, "utf8");
  write(config, on.replace('"on"', '"off"'));
  sync(far);
  assert.match(readFileSync(cardOf(far), "utf8"), /title: CI/);
  write(config, on);
  sync(far);
  assert.match(readFileSync(cardOf(far), "utf8"), /title: Slow CI/);
});

test("the cards are exchanged once the session is over, with its last update", async () => {
  const { mac, far } = twoMachines(inside(HOME, "leaving"), "---\ntitle: CI\n---\n"),
    claudeDir = inside(HOME, ".claude"),
    cardOf = (root: AbsolutePath) => inside(root, ".loose-threads", "threads", "ci.md"),
    start = Date.now();
  bridge({ do: "leave", ...session(91, mac, claudeDir) });
  assert.ok(Date.now() - start < 1500, "the session doesn't wait for the exchange");
  write(cardOf(mac), "---\ntitle: Slow CI\n---\n"); // the update that was under way
  while (!/title: Slow CI/.test(readFileSync(cardOf(far), "utf8"))) {
    assert.ok(Date.now() - start < 20_000, "it was never sent");
    await new Promise((resolve) => setTimeout(resolve, 200));
    bridge({ do: "sync", ...session(92, far, claudeDir) });
  }
});
