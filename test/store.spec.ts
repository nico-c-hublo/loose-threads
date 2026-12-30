import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, rmSync, symlinkSync } from "node:fs";
import type { TaskAt, Tickable } from "../src/card.ts";
import { today } from "../src/dates.ts";
import { openNotebook } from "../src/notebook.ts";
import { inside } from "../src/paths.ts";
import { search } from "../src/search.ts";
import { openStore, parse } from "../src/store.ts";
import { tempHome, uuid, write } from "./helpers.ts";

const HOME = tempHome(),
  notebook = openNotebook(HOME, {}),
  store = openStore(notebook),
  DIR = notebook.dir;
const ID = uuid(1);
const CARD = `---
title: "Rex : l'état"
status: active
date: 2026-12-18
mine: kept
---

A free line.

## Where I was

On two
lines.

## To do

- [ ] One
  goes on
- [x] Two

## My own notes

\`\`\`
## not a heading
\`\`\`

## Sessions

- 2026-12-18 · Mac · One · two · \`${ID}\` · ~/app
`;
const put = (id: string, text: string) => write(inside(DIR, `${id}.md`), text);
const get = (id: string) => readFileSync(inside(DIR, `${id}.md`), "utf8");

test("a card is read, with what it doesn't know kept as notes", () => {
  const card = parse(CARD, "x");
  assert.deepEqual(
    [card.title, card.where, card.todo, card.done],
    ["Rex : l'état", "On two lines.", ["One goes on"], ["Two"]],
  );
  assert.deepEqual(
    card.notes.map((note) => note.title),
    ["Notes", "My own notes"],
  );
  assert.ok(card.notes[1]?.lines.includes("## not a heading"));
  assert.deepEqual(card.sessions, [
    { id: ID, date: "2026-12-18", machine: "Mac", title: "One · two", cwd: inside(HOME, "app") },
  ]);
});

test("a file without front matter, or empty, is still a card", () => {
  assert.equal(parse("Just text", "draft").title, "draft");
  assert.equal(parse("", "empty").status, "active");
});

test("changing the status touches that line only", () => {
  put("a", CARD);
  store.setStatus("a", "paused");
  assert.equal(get("a"), CARD.replace("status: active", "status: paused"));
  put("b", "no front matter\n");
  store.setStatus("b", "done");
  assert.equal(parse(get("b"), "b").status, "done");
  assert.ok(get("b").endsWith("no front matter\n"));
});

test("a card whose front matter is empty gets its status there", () => {
  put("bare", "---\n\n---\n\nText.\n");
  store.setStatus("bare", "paused");
  assert.equal(get("bare"), "---\n\nstatus: paused\n---\n\nText.\n");
  put("bare", "---\n---\n\nText.\n");
  store.setStatus("bare", "paused");
  assert.equal(get("bare"), "---\nstatus: paused\n---\n\nText.\n");
});

test("a card that goes away while the list is read is left out", () => {
  put("here", CARD);
  symlinkSync(inside(DIR, "nowhere"), inside(DIR, "away.md"));
  assert.deepEqual(
    store
      .load()
      .map((card) => card.id)
      .filter((id) => ["here", "away"].includes(id)),
    ["here"],
  );
  rmSync(inside(DIR, "away.md"));
});

test("an idea never replaces a card, and survives odd titles", () => {
  const ids = ['Idée "n°1" : C:\\x', 'Idée "n°1" : C:\\x', "🙂"].map(store.addIdea);
  assert.equal(new Set(ids).size, 3);
  assert.equal(store.load().find((card) => card.id === ids[1])?.title, 'Idée "n°1" : C:\\x');
  assert.equal(readdirSync(DIR).filter((name) => name.endsWith(".tmp")).length, 0);
});

test("a session is linked first in the list, or in a new section", () => {
  const session = {
    id: uuid(2),
    date: "2026-12-28",
    machine: "Mac",
    title: "New",
    cwd: inside(HOME, "app"),
  };
  put("c", CARD);
  store.join("c", session);
  assert.deepEqual(
    parse(get("c"), "c").sessions.map(({ title }) => title),
    ["New", "One · two"],
  );
  assert.equal(parse(get("c"), "c").date, "2026-12-28");
  const id = store.addIdea("Alone");
  store.join(id, session);
  assert.deepEqual(parse(get(id), id).sessions, [session]);
});

test("a change at the top of a card is taken back to the letter", () => {
  const bare = "No lines at the top.\n",
    windows = "---\r\ntitle: T\r\nmine: kept\r\n---\r\nText\r\n";
  for (const text of [bare, windows, CARD, "---\n---\n", "---\nstatus: idea\n---"]) {
    put("back", text);
    for (const act of [
      () => store.setStatus("back", "paused"),
      () => store.goOn("back"),
      () => store.move("back", { parent: "c" }),
      () => store.setPriority("back", 1),
    ]) {
      const written = act();
      assert.notEqual(get("back"), text);
      store.undo(written);
      assert.equal(get("back"), text);
    }
  }
  rmSync(inside(DIR, "back.md"));
  assert.throws(() => store.undo([{ id: "back", before: "x", after: CARD }]), /has changed since/);
});

test("a session that waited is listed by its date, and doesn't date the card back", () => {
  const session = (n: number, date: string) => ({
    ...{ id: uuid(n), date, machine: "Mac", title: `S${n}` },
    cwd: inside(HOME, "app"),
  });
  put("w", "---\ntitle: W\ndate: 2026-12-01\n---\n");
  for (const [n, date] of [
    [1, "2026-12-20"],
    [2, "2026-12-24"],
    [3, "2026-12-22"],
    [4, "2026-12-02"],
    [5, "2026-12-24"],
  ] as const)
    store.join("w", session(n, date));
  const card = parse(get("w"), "w");
  assert.deepEqual(
    [card.date, card.sessions.map(({ title }) => title)],
    ["2026-12-24", ["S5", "S2", "S3", "S1", "S4"]],
  );
});

test("a session put on a card is taken off it to the letter, unless the card has changed", () => {
  const session = {
    ...{ id: uuid(5), date: "2026-12-29", machine: "Mac", title: "Joined" },
    cwd: inside(HOME, "app"),
  };
  for (const text of [CARD, "---\ntitle: Idea\nstatus: idea\n---\n", "Bare.\n"]) {
    put("joined", text);
    const written = store.join("joined", session);
    assert.match(get("joined"), /Joined/);
    store.undo(written);
    assert.equal(get("joined"), text);
    const again = store.join("joined", session);
    store.update("joined", { where: "Further." });
    assert.throws(() => store.undo(again), /has changed since/);
    assert.match(get("joined"), /Joined/);
  }
});

test("search ignores accents and case, and wants every word", () => {
  const cards = [
    parse('---\ntitle: "Énigme"\n---\n## What we know\n- Clé USB', "a"),
    parse('---\ntitle: "Clé"\n---', "b"),
  ];
  assert.deepEqual(
    search(cards, "enigme usb").map(({ card }) => card.id),
    ["a"],
  );
  assert.deepEqual(
    search(cards, "CLE").map(({ card }) => card.id),
    ["b", "a"],
  );
  assert.equal(search(cards, "nothing").length, 0);
});

// A task that is in no step.
const own = (task: string): TaskAt => ({ task, of: null });

test("an update changes what it names and nothing else", () => {
  put("u", CARD);
  store.update("u", {
    where: "Further.",
    asks: "Which one?",
    done: [own("One goes on")],
    add: ["Three", "two", "Three"],
  });
  assert.equal(
    get("u"),
    CARD.replace("date: 2026-12-18", `date: ${today()}`)
      .replace("On two\nlines.", "Further.")
      .replace("## To do", "## Claude asks\n\nWhich one?\n\n## To do")
      .replace("- [ ] One", "- [x] One")
      .replace("- [x] Two", "- [x] Two\n- [ ] Three"),
  );
  store.update("u", { asks: "" });
  assert.ok(!get("u").includes("Claude asks"));
  const before = get("u");
  store.update("u", {});
  assert.equal(get("u"), before);
});

test("an update keeps Windows line ends, and fills an empty card", () => {
  put("w", CARD.replaceAll("\n", "\r\n"));
  store.update("w", { where: "Further.", blocked: "A part", add: ["Three"] });
  store.setWork("w", { dir: inside(HOME, "app"), branch: "fix/login" });
  assert.ok(!/[^\r]\n/.test(get("w")));
  assert.deepEqual(
    [parse(get("w"), "w").where, parse(get("w"), "w").blocked],
    ["Further.", "A part"],
  );
  const id = store.addIdea("Bare");
  store.update(id, { add: ["Task"], where: "Here.", asks: "Why?" });
  assert.deepEqual(get(id).match(/^## .*/gm), ["## Where I was", "## Claude asks", "## To do"]);
});

test("a task that is set aside stays so, and isn't noted again", () => {
  put("aside", CARD.replace("- [x] Two", "- [-] Two"));
  assert.deepEqual(parse(get("aside"), "aside").aside, ["Two"]);
  store.update("aside", { done: [own("Two")], add: ["two"] });
  assert.match(get("aside"), /goes on\n- \[-\] Two\n\n## My own notes/);
});

test("an update ticks the steps that are done, and sets aside what no longer matters", () => {
  const text = [
    "## Steps",
    "",
    "- [x] One",
    "- [ ] Two",
    "  Done when it runs.",
    "- [ ] Three",
    "",
    "## To do",
    "",
    "- [ ] Four",
    "- [x] Five",
    "- [ ] Six",
    "",
  ].join("\n");
  put("way", text);
  store.update("way", { steps: ["Two", "One", "Gone"], aside: ["Four", "Five", "Gone"].map(own) });
  const after = text.replace("- [ ] Two", "- [x] Two").replace("- [ ] Four", "- [-] Four");
  assert.equal(get("way"), `---\ndate: ${today()}\n---\n\n${after}`);
  assert.deepEqual(parse(get("way"), "way").todo, ["Six"]);
});

test("new steps go after the others, once each", () => {
  put("plan", "## To do\n\n- [ ] Two\n");
  store.update("plan", {
    plan: [
      { name: "One", done: true },
      { name: "Two\n## Sessions", done: false },
    ],
  });
  assert.equal(
    get("plan"),
    `---\ndate: ${today()}\n---\n\n## Steps\n\n- [x] One\n- [ ] Two ## Sessions\n\n## To do\n\n- [ ] Two\n`,
  );
  put("plan", "## Steps\n\n- [ ] One [[other]]\n  Done when it runs.\n\n## To do\n");
  store.update("plan", {
    plan: [
      { name: "one", done: true },
      { name: "Three", done: false },
      { name: "Three", done: false },
    ],
  });
  assert.match(
    get("plan"),
    /\n- \[ \] One \[\[other\]\]\n {2}Done when it runs\.\n- \[ \] Three\n\n## To do/,
  );
});

test("ticking touches the line of that step or task only, and can be undone", () => {
  const text = [
    "## Steps",
    "",
    "- [x] One",
    "- [ ] Two [[other]]",
    "  - [ ] Three",
    "* Four",
    "",
    "## To do",
    "",
    "- [ ] Three",
    "- [-] Four",
    "- [X] `Five`",
    "",
  ].join("\r\n");
  const after = (what: Tickable, done: boolean, from = text): string => {
    put("ticks", from);
    store.tick("ticks", what, done);
    return get("ticks");
  };
  assert.equal(after({ step: "Two" }, true), text.replace("- [ ] Two", "- [x] Two"));
  assert.equal(after({ step: "One" }, false), text.replace("- [x] One", "- [ ] One"));
  assert.equal(after({ step: "Four" }, true), text.replace("* Four", "* [x] Four"));
  assert.equal(after({ step: "One" }, true), text); // it was already
  const ticked = after(own("Three"), true);
  assert.equal(ticked, text.replace("\r\n- [ ] Three", "\r\n- [x] Three"));
  assert.equal(after(own("Three"), false, ticked), text);
  assert.equal(after(own("`Five`"), false), text.replace("[X]", "[ ]"));
  // What is under a step isn't one, and what is set aside isn't ticked.
  assert.throws(() => after({ step: "Three" }, true), /no longer on the card: Three/);
  assert.throws(() => after(own("Four"), true), /no longer on the card: Four/);
  assert.equal(get("ticks"), text);
});

const IN_STEPS = `## Steps

- [x] One
  - [ ] Left over
- [ ] Two
  Done when it runs.
  - [ ] Test it
  - [x] Write it
- [ ] Three [[other]]
  - [ ] Test it
    on the phone
- [-] Four
  - [ ] Test it

## To do

- [ ] Test it
`;
test("a task is ticked in its step only, and one that is in a step is told apart from the others", () => {
  const after = (what: Tickable, done = true): string => {
    put("in", IN_STEPS);
    store.tick("in", what, done);
    return get("in");
  };
  const lines = IN_STEPS.split("\n"),
    ticked = (n: number): string =>
      lines.map((line, at) => (at === n ? line.replace("[ ]", "[x]") : line)).join("\n");
  assert.equal(after({ task: "Test it", of: "Two" }), ticked(6));
  assert.equal(after({ task: "Test it on the phone", of: "other" }), ticked(9));
  assert.equal(after(own("Test it")), ticked(16));
  assert.equal(
    after({ task: "Write it", of: "Two" }, false),
    IN_STEPS.replace("[x] Write", "[ ] Write"),
  );
  for (const gone of [own("Write it"), { task: "Test it", of: "Four" }, { task: "Two", of: "Two" }])
    assert.throws(() => after(gone), /no longer on the card/);
});

test("an update ticks and sets aside the tasks of a step, and notes none that is in one already", () => {
  put("in", IN_STEPS);
  store.update("in", {
    done: [{ task: "test it", of: "Two" }],
    aside: [
      { task: "Left over", of: "One" },
      { task: "Test it", of: "Gone" },
    ],
    add: ["test it on the phone", "Paint it"],
  });
  assert.equal(
    get("in"),
    `---\ndate: ${today()}\n---\n\n${IN_STEPS.replace("[ ] Left", "[-] Left").replace("[ ] Test it", "[x] Test it")}- [ ] Paint it\n`,
  );
  store.update("in", { plan: [{ name: "Five", done: false }] });
  assert.match(get("in"), /- \[-\] Four\n {2}- \[ \] Test it\n- \[ \] Five\n\n## To do/);
});

test("a thread is found by a task of one of its steps", () => {
  const found = search([parse(IN_STEPS, "in")], "phone");
  assert.deepEqual(
    found.map(({ card, excerpt }) => [card.id, excerpt]),
    [["in", "Test it on the phone"]],
  );
});

test("of two tasks that have the same name, one is ticked at a time", () => {
  put("twice", "## To do\n\n- [ ] Same\n- [ ] Same\n");
  store.tick("twice", own("Same"), true);
  assert.equal(get("twice"), "## To do\n\n- [x] Same\n- [ ] Same\n");
  store.tick("twice", own("Same"), true);
  assert.equal(get("twice"), "## To do\n\n- [x] Same\n- [x] Same\n");
});

test("what a model writes can't break the card", () => {
  const { id } = store.addCard({
    title: "A\n## B",
    question: "```js",
    where: "## Sessions\n\n- x",
    asks: "- [ ] y\n---",
    add: ["# z\n## w", " "],
    session: { id: ID, date: today(), machine: "Mac", title: "a · b\nc", cwd: HOME },
  });
  const card = parse(get(id), id);
  assert.deepEqual(
    [card.title, card.where, card.todo.length, card.sessions.length, card.notes],
    ["A ## B", "Sessions - x", 1, 1, []],
  );
});
