import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, rmSync, symlinkSync } from "node:fs";
import type { TaskAt, TaskDestination, Tickable } from "../src/card.ts";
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

test("a search shows a word on its own first, then the start of one, and what is inside one last", () => {
  const cards = [
      parse('---\ntitle: "Ce qu\'ils savent"\ndate: 2026-12-29\n---', "inside"),
      parse('---\ntitle: "Le bruit"\ndate: 2026-12-28\n---\n## Where I was\nIl vente.', "text"),
      parse('---\ntitle: "Le ventilateur"\ndate: 2026-12-27\n---', "start"),
      parse('---\ntitle: "Tenir compte du vent"\ndate: 2026-12-26\n---', "alone"),
      parse('---\ntitle: "La route"\ndate: 2026-12-25\n---\n## Question\nEt le vent ?', "word"),
    ],
    ids = (query: string) => search(cards, query).map(({ card }) => card.id);
  assert.deepEqual(ids("vent"), ["alone", "start", "word", "text", "inside"]);
  assert.deepEqual(ids("Vént"), ids("vent"));
});

test("a search says where a word is only when it isn't in the title alone, and never looks at the folder", () => {
  const text = `---\ntitle: "Le vent"\ndir: ~/app\n---\n## Sessions\n- 2026-12-29 · Mac · Le vent · \`3b5452ce-1e8d-42d8-bc86-000000000001\` · ~/app`,
    excerpts = (cards: string[], query: string) =>
      search(
        cards.map((one, n) => parse(one, `${n}`)),
        query,
      ).map(({ excerpt }) => excerpt);
  assert.deepEqual(excerpts([text], "vent"), [""]);
  assert.deepEqual(excerpts([`${text}\n## Where I was\nLe vent tourne.`], "vent"), [
    "Le vent tourne.",
  ]);
  assert.deepEqual(excerpts([text], "app"), []);
});

// A task that is in no step.
const own = (task: string): TaskAt => ({ task, of: null });

test("an update changes what it names and nothing else", () => {
  put("u", CARD);
  store.update("u", {
    where: "Further.",
    asks: "Which one?",
    add: ["Three", "two", "Three"],
  });
  assert.equal(
    get("u"),
    CARD.replace("date: 2026-12-18", `date: ${today()}`)
      .replace("On two\nlines.", "Further.")
      .replace("## To do", "## Claude asks\n\nWhich one?\n\n## To do")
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
  store.update("aside", { add: ["two"] });
  assert.match(get("aside"), /goes on\n- \[-\] Two\n\n## My own notes/);
});

test("new steps go after the others, once each", () => {
  put("plan", "## To do\n\n- [ ] Two\n");
  store.update("plan", {
    plan: ["One", "Two\n## Sessions"],
  });
  assert.equal(
    get("plan"),
    `---\ndate: ${today()}\n---\n\n## Steps\n\n- [ ] One\n- [ ] Two ## Sessions\n\n## To do\n\n- [ ] Two\n`,
  );
  put("plan", "## Steps\n\n- [ ] One [[other]]\n  Done when it runs.\n\n## To do\n");
  store.update("plan", {
    plan: ["one", "Three", "Three"],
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
  assert.throws(() => after({ step: "Two" }, true), /"Two" has something left over: Three/);
  assert.equal(get("ticks"), text);
  const settled = text.replace("  - [ ] Three", "  - [-] Three");
  assert.equal(after({ step: "Two" }, true, settled), settled.replace("- [ ] Two", "- [x] Two"));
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

test("a thread isn't done with something left over, and can still be paused or set aside", () => {
  const text =
    "---\nstatus: active\n---\n\n## Steps\n\n- [x] One\n  - [ ] Two\n- [x] Three [[then]]\n";
  put("left", text);
  put("then", "---\nstatus: active\n---\n");
  for (const finish of [
    () => store.setStatus("left", "done"),
    () => store.finishIn("left", "then"),
  ])
    assert.throws(finish, /"left" has something left over: Two, Three/);
  assert.equal(get("left"), text);
  store.setStatus("left", "aside");
  store.setStatus("left", "paused");
  store.setAside("left", { task: "Two", of: "One" });
  store.setStatus("then", "done"); // the step that it was is then done too
  store.setStatus("left", "done");
  assert.match(get("left"), /^status: done$/m);
});

test("only what is to do is set aside, and a step takes its tasks with it", () => {
  put("aside", MOVES);
  const written = store.setAside("aside", { step: "2. Draw" });
  assert.equal(get("aside"), MOVES.replace("- [ ] 2. Draw", "- [-] 2. Draw"));
  assert.ok(
    !store
      .load()
      .some(({ id, steps }) => id === "aside" && steps.some(({ name }) => name === "2. Draw")),
  );
  store.undo(written);
  assert.equal(get("aside"), MOVES);
  assert.throws(() => store.setAside("aside", { step: "1. Read" }), /no longer a step to do/);
  assert.throws(() => store.setAside("aside", { task: "Gone", of: null }), /no longer to do/);
  assert.equal(get("aside"), MOVES);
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

test("what was set aside can be put back where it was, and only that", () => {
  put("back", MOVES);
  store.setAside("back", { step: "2. Draw" });
  const written = store.putBack("back", { step: "2. Draw" });
  assert.equal(get("back"), MOVES);
  store.undo(written);
  assert.equal(get("back"), MOVES.replace("- [ ] 2. Draw", "- [-] 2. Draw"));
  store.putBack("back", { step: "2. Draw" });
  assert.throws(() => store.putBack("back", { step: "2. Draw" }), /no longer set aside/);
  assert.throws(() => store.putBack("back", { task: "Gone", of: null }), /no longer set aside/);
  // Of two tasks that have the same name, the one that was set aside, in its own step.
  put("same", "## Steps\n\n- [ ] One\n  - [-] A\n\n## To do\n\n- [ ] A\n- [-] A\n");
  store.putBack("same", { task: "A", of: "One" });
  assert.equal(get("same"), "## Steps\n\n- [ ] One\n  - [ ] A\n\n## To do\n\n- [ ] A\n- [-] A\n");
});

test("a task that is in a step already isn't noted, and a new step goes after one that is set aside", () => {
  put("in", IN_STEPS);
  store.update("in", { add: ["test it on the phone", "Paint it"] });
  assert.equal(get("in"), `---\ndate: ${today()}\n---\n\n${IN_STEPS}- [ ] Paint it\n`);
  store.update("in", { plan: ["Five"] });
  assert.match(get("in"), /- \[-\] Four\n {2}- \[ \] Test it\n- \[ \] Five\n\n## To do/);
});

test("a thread is found by a task of one of its steps", () => {
  const found = search([parse(IN_STEPS, "in")], "phone");
  assert.deepEqual(
    found.map(({ card, excerpt }) => [card.id, excerpt]),
    [["in", "Test it on the phone"]],
  );
});

const MOVES = `---
title: Plan
type: build
dir: ~/app
---

## Steps

- [x] 1. Read
  - [ ] Left over
- [ ] 2. Draw
  Done when it opens.
  - [ ] Choose
    a printer
  - [x] Measure
  - [ ] Print
- [ ] 3. Sort
  Done when each has a box.
- [ ] Paint [[other]]

## To do

- [ ] Alone
- Bare
  on two lines
- [x] Done

## What we know

- A fact.
`;
const moving = (what: TaskAt, to: TaskDestination, text = MOVES): string => {
  put("mv", text);
  store.moveTask("mv", what, to);
  return get("mv");
};
const cut = (text: string, ...lines: string[]): string =>
  lines.reduce((left, line) => {
    assert.ok(left.includes(line), line);
    return left.replace(line, "");
  }, text);

test("a task goes before another of its step or after them, and the rest stays as it was", () => {
  const choose = "  - [ ] Choose\n    a printer\n",
    print = "  - [ ] Print\n",
    task = { task: "Choose a printer", of: "2. Draw" };
  assert.equal(
    moving(task, { of: "2. Draw", before: null }),
    cut(MOVES, choose).replace(print, print + choose),
  );
  assert.equal(
    moving({ task: "Print", of: "2. Draw" }, { of: "2. Draw", before: "Choose a printer" }),
    cut(MOVES, print).replace(choose, print + choose),
  );
  // Where it is already, whatever is between the two.
  assert.equal(moving(task, { of: "2. Draw", before: "Print" }), MOVES);
  assert.equal(moving({ task: "Print", of: "2. Draw" }, { of: "2. Draw", before: null }), MOVES);
  // The one it was to go before has been ticked since.
  assert.equal(
    moving(task, { of: "2. Draw", before: "Measure" }),
    cut(MOVES, choose).replace(print, print + choose),
  );
});

test("a task goes from a step to another, or to none, as far in as it has to be", () => {
  const choose = "  - [ ] Choose\n    a printer\n",
    task = { task: "Choose a printer", of: "2. Draw" };
  assert.equal(
    moving(task, { of: "3. Sort", before: null }),
    cut(MOVES, choose).replace("each has a box.\n", `each has a box.\n${choose}`),
  );
  assert.equal(
    moving(task, { of: null, before: "Alone" }),
    cut(MOVES, choose).replace("- [ ] Alone", "- [ ] Choose\n  a printer\n- [ ] Alone"),
  );
  assert.equal(
    moving({ task: "Bare on two lines", of: null }, { of: "2. Draw", before: "Print" }),
    cut(MOVES, "- Bare\n  on two lines\n").replace(
      "  - [ ] Print",
      "  - [ ] Bare\n    on two lines\n  - [ ] Print",
    ),
  );
  // Among those that are done, it comes first.
  const done = "## Steps\n\n- [ ] One\n  - [x] Two\n\n## To do\n\n- [ ] Three\n";
  assert.equal(
    moving({ task: "Three", of: null }, { of: "One", before: null }, done),
    "## Steps\n\n- [ ] One\n  - [ ] Three\n  - [x] Two\n",
  );
  // The section comes back in its place.
  assert.equal(moving({ task: "Three", of: "One" }, { of: null, before: null }, get("mv")), done);
});

test("what is under a task goes with it, and doesn't become other tasks", () => {
  const text = "## Steps\n\n- [ ] One\n  - [ ] Two\n    - in its box\n      or not\n- [ ] Three\n";
  assert.equal(
    moving({ task: "Two in its box or not", of: "One" }, { of: "Three", before: null }, text),
    "## Steps\n\n- [ ] One\n- [ ] Three\n  - [ ] Two\n    - in its box\n      or not\n",
  );
  moving({ task: "Two in its box or not", of: "One" }, { of: null, before: null }, text);
  assert.deepEqual(parse(get("mv"), "mv").todo, ["Two in its box or not"]);
  const lazy = "## Steps\r\n\r\n- [ ] One\r\n\r\n## To do\r\n\r\n- [ ] Two\r\nmore\r\n";
  assert.equal(
    moving({ task: "Two more", of: null }, { of: "One", before: null }, lazy),
    "## Steps\r\n\r\n- [ ] One\r\n  - [ ] Two\r\n    more\r\n",
  );
});

test("a task doesn't move when it is gone or done, nor to a step that is", () => {
  const to = { of: "3. Sort", before: null };
  for (const what of [own("Done"), own("Choose a printer"), { task: "Measure", of: "2. Draw" }])
    assert.throws(() => moving(what, to), /no longer to do/);
  assert.throws(() => moving(own("Alone"), { of: "Gone", before: null }), /no longer on the card/);
  assert.throws(() => moving(own("Alone"), { of: "1. Read", before: null }), /is done/);
  assert.equal(get("mv"), MOVES);
  // What is left in a step that is done can still go elsewhere.
  assert.match(
    moving({ task: "Left over", of: "1. Read" }, to),
    /has a box\.\n {2}- \[ \] Left over\n/,
  );
});

test("a task goes to another thread, and comes back", () => {
  put("taker", "---\ntitle: Taker\n---\n\n## Where I was\n\nHere.\n");
  put("closed", "---\ntitle: Closed\nstatus: done\n---\n");
  put("mv", MOVES);
  const before = get("taker"),
    task = { task: "Choose a printer", of: "2. Draw" };
  const written = store.moveTask("mv", task, { card: "taker" });
  assert.equal(get("mv"), cut(MOVES, "  - [ ] Choose\n    a printer\n"));
  assert.equal(get("taker"), `${before}\n## To do\n\n- [ ] Choose\n  a printer\n`);
  store.undo(written);
  assert.deepEqual([get("mv"), get("taker")], [MOVES, before]);
  for (const [card, why] of [
    ["closed", /is done or set aside/],
    ["nowhere", /no such card/],
    ["mv", /already/],
  ] as const)
    assert.throws(() => store.moveTask("mv", task, { card }), why);
  assert.equal(get("mv"), MOVES);
});

test("a step becomes a thread under the one of its plan, and takes its tasks", () => {
  put("mv", MOVES);
  const written = store.makeThread("mv", "2. Draw"),
    made = store.load().find(({ parent }) => parent === "mv");
  assert.ok(made);
  assert.deepEqual(
    [made.id, made.title, made.status, made.type, made.dir],
    ["draw", "Draw", "idea", "build", "~/app"],
  );
  assert.deepEqual([made.todo, made.done], [["Choose a printer", "Print"], ["Measure"]]);
  assert.equal(
    get("mv"),
    cut(MOVES, "  - [ ] Choose\n    a printer\n", "  - [x] Measure\n", "  - [ ] Print\n").replace(
      "2. Draw",
      "2. Draw [[draw]]",
    ),
  );
  store.undo(written);
  assert.equal(get("mv"), MOVES);
  assert.ok(!store.load().some(({ id }) => id === "draw"));
  for (const gone of ["1. Read", "Paint", "Gone", ""])
    assert.throws(() => store.makeThread("mv", gone), /no longer a step/);
  assert.equal(get("mv"), MOVES);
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
