// What Claude does on a card with the tools of the mod, through the bridge: what is written, and what is refused.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import type { Closing } from "../src/card.ts";
import { openNotebook } from "../src/notebook.ts";
import { inside } from "../src/paths.ts";
import { readAdded, readLooked, readPrepared, readTouched } from "../src/protocol.ts";
import type { ToolRequest, Naming, RunningSession } from "../src/protocol.ts";
import { openStore } from "../src/store.ts";
import { folder, runBridge, tempHome, uuid, write, writeTranscript } from "./helpers.ts";

const HOME = tempHome(),
  app = folder(HOME, "app"),
  notebook = openNotebook(app, {}),
  store = openStore(notebook);
const running = (n: number): RunningSession => ({
  session: uuid(n),
  folder: app,
  cwd: app,
  transcript: writeTranscript(inside(HOME, ".claude"), app, uuid(n)),
  carried: null,
});
const TEXT = `---
title: "The parts"
status: active
date: 2026-12-01
---

## Question

How are they made?

## Rules

- Never by hand

## Steps

- [x] 1. Draw
- [ ] 2. Print
  Done when it holds.
  - [ ] Try the glue
  - [x] Buy the glue
- [ ] 3. Paint [[painting]]
- [ ] 4. Sell

## To do

- [ ] Ask Paul
- [ ] Try the glue
- [-] Rent a van

## What we know

- The first one broke on 2026-12-01.
  It was too thin.

## Sessions

- 2026-12-01 · Mac · The parts · \`${uuid(1)}\` · ~/app
`;
const put = (id: string, text = TEXT) => write(inside(notebook.dir, `${id}.md`), text);
const get = (id: string) => readFileSync(inside(notebook.dir, `${id}.md`), "utf8");
const ask = (request: ToolRequest, session = 1): unknown =>
  runBridge({ ...running(session), ...request });
put("parts");
put("painting", '---\ntitle: "The paint"\nstatus: active\ndate: 2026-12-01\n---\n');

test("a card is read by the session that is on it, and by its name by any other", () => {
  const { done } = readLooked(ask({ do: "look", card: null }));
  assert.deepEqual(done?.on, {
    id: "parts",
    title: "The parts",
    path: "~/.config/loose-threads/threads/parts.md",
  });
  assert.equal(done?.text, TEXT);
  assert.throws(() => ask({ do: "look", card: null }, 2), /this session is on no card/);
  for (const name of ["parts", "the parts", "~/.config/loose-threads/threads/parts.md"])
    assert.equal(readLooked(ask({ do: "look", card: name }, 2)).done?.on.id, "parts");
  assert.throws(() => ask({ do: "look", card: "gone" }), /no card is called "gone"/);
  assert.throws(() => ask({ do: "look", card: "the pa" }), /could be any of these: "/);
});

test("a task goes in a step or in none, a fact after the others, and neither is written twice", () => {
  put("parts");
  const add = (what: { tasks?: string[]; step?: string; facts?: string[] }) =>
    readAdded(ask({ do: "add", card: null, tasks: [], step: null, facts: [], ...what })).done;
  assert.deepEqual(add({ tasks: ["Clean\nthe plate", "try the glue"], step: "print" })?.already, [
    "try the glue",
  ]);
  assert.deepEqual(
    add({ tasks: ["Call Ann"], facts: ["It holds since 2026-12-31."] })?.already,
    [],
  );
  assert.equal(
    get("parts"),
    TEXT.replace("  - [ ] Try the glue\n", "  - [ ] Try the glue\n  - [ ] Clean the plate\n")
      .replace("- [-] Rent a van\n", "- [-] Rent a van\n- [ ] Call Ann\n")
      .replace("  It was too thin.\n", "  It was too thin.\n- It holds since 2026-12-31.\n"),
  );
  const before = get("parts");
  assert.throws(() => add({ tasks: ["Late"], step: "Draw" }), /this step is done: 1\. Draw/);
  assert.throws(() => add({ tasks: ["Late"], step: "Paint" }), /thread of its own, .* "painting"/);
  assert.throws(
    () => add({ tasks: ["Late"], step: "Fly" }),
    /no step of this card is called "Fly"/,
  );
  assert.throws(() => add({ tasks: ["x".repeat(201)] }), /too long, 200 characters at most/);
  assert.throws(() => add({ tasks: ["Fine"], facts: [" "] }), /nothing is said/);
  assert.throws(() => add({}), /no task and no fact/);
  assert.equal(get("parts"), before);
});

test("a thread that is done takes a fact, but no task that nobody would look for", () => {
  put("over", '---\ntitle: "Over"\nstatus: done\ndate: 2026-12-01\n---\n');
  const add = (tasks: string[], facts: string[]) =>
    ask({ do: "add", card: "over", tasks, step: null, facts });
  assert.throws(() => add(["One more"], []), /"Over" is done or set aside/);
  add([], ["It was glued."]);
  assert.match(get("over"), /\n\n## What we know\n\n- It was glued\.\n$/);
});

test("a correction changes a passage and nothing else, whatever its section", () => {
  put("parts");
  const correct = (from: string, to: string) =>
    readTouched(ask({ do: "correct", card: null, from, to })).done?.on.id;
  let text = TEXT;
  for (const [from, to] of [
    ["- Never by hand", "- By hand when it is $& small\n- Never at night"],
    ["Done when it holds.", "Done when it holds a week."],
    ["The first one broke on 2026-12-01.\n  It was too thin.", "None broke."],
    ["Ask Paul", "Ask Paul or Ann"],
    ["- [ ] 4. Sell\n", "- [ ] 4. Pack\n- [ ] 5. Sell\n"], // the plan may get longer
    ["- None broke.\n", ""],
  ] as const) {
    assert.equal(correct(from, to), "parts");
    text = text.replace(from, () => to);
    assert.equal(get("parts"), text);
  }
});

test("a correction ticks nothing, loses nothing that is to do, and leaves the top and the sessions", () => {
  put("parts");
  const refused = (from: string, to: string, why: RegExp): void => {
    assert.throws(() => ask({ do: "correct", card: null, from, to }), why);
    assert.equal(get("parts"), TEXT, `${from} -> ${to}`);
  };
  const box = /can't tick, untick, set aside, move or remove/;
  refused("- [ ] Ask Paul", "- [x] Ask Paul", box);
  refused("- [ ] Ask Paul", "- [-] Ask Paul", box);
  refused("- [ ] Ask Paul\n", "", box);
  refused("Ask Paul", "", box);
  refused("- [x] 1. Draw", "- [ ] 1. Draw", box);
  refused("- [ ] 4. Sell\n", "", box);
  refused("  - [ ] Try the glue\n  - [x] Buy", "  - [x] Try the glue\n  - [ ] Buy", box);
  refused("- [ ] Ask Paul", "- [ ] Ask Paul\n- [x] Ask Ann", box);
  refused("## To do", "## Later", box);
  refused("[[painting]]", "", /a link to a card/);
  refused("## What we know", "```", /a session/); // the rest would no longer be read
  refused(uuid(1), uuid(3), /a session/);
  refused("status: active", "status: done", /the lines at the top/);
  refused("Ask Pete", "Ask Ann", /isn't on the card, to the letter/);
  refused("", "Ask Ann", /isn't on the card/);
  refused("Try the glue", "Try it", /2 times: give more of it/);
});

const NOTHING: Naming = { as: "done", tasks: [], steps: [], thread: false };
const prepare = (naming: Partial<Naming>, card: string | null = null) =>
  readPrepared(ask({ do: "prepare", card, closing: { ...NOTHING, ...naming } })).done;
const close = (closing: Closing, card: string | null = null) =>
  readTouched(ask({ do: "close", card, closing })).done;

test("what is to be closed is said first, and nothing changes until the person agrees", () => {
  put("parts");
  const asked = prepare({ steps: ["2"], tasks: ["print › try", "paul"] });
  assert.deepEqual(asked?.closing, {
    as: "done",
    thread: false,
    what: [
      { task: "Try the glue", of: "2. Print" },
      { task: "Ask Paul", of: null },
      { step: "2. Print" },
    ],
  });
  assert.deepEqual(asked?.left, { steps: 0, tasks: 0 });
  assert.equal(get("parts"), TEXT);
  assert.ok(asked && close(asked.closing));
  assert.equal(
    get("parts"),
    TEXT.replace("- [ ] 2. Print", "- [x] 2. Print")
      .replace("  - [ ] Try the glue", "  - [x] Try the glue")
      .replace("- [ ] Ask Paul", "- [x] Ask Paul"),
  );
});

test("a step or a thread with something left over isn't even asked about", () => {
  put("parts");
  assert.throws(() => prepare({ steps: ["Print"] }), /"2\. Print" has something left over: Try/);
  assert.throws(() => prepare({ thread: true }), /"parts" has something left over: 2\. Print, Try/);
  assert.throws(() => prepare({ steps: ["Paint"] }), /a thread of its own/);
  assert.throws(() => prepare({ steps: ["Draw"] }), /is done already/);
  assert.throws(() => prepare({ tasks: ["Rent a van"] }), /no task to do is called "Rent a van"/);
  assert.throws(
    () => prepare({ tasks: ["glue"] }),
    /could be any of these: "2\. Print › Try the glue", "Try the glue"/,
  );
  // In full, it is the one that is in no step.
  assert.deepEqual(prepare({ tasks: ["Try the glue"] })?.closing.what, [
    { task: "Try the glue", of: null },
  ]);
  assert.throws(() => prepare({}), /no task, step or thread to close/);
  assert.equal(get("parts"), TEXT);
});

test("what the card got since the person was asked is left over all the same", () => {
  put("parts");
  const asked = prepare({ steps: ["Print"], tasks: ["print › try"] });
  store.add("parts", { tasks: ["Sand it"], of: "2. Print", facts: [] });
  const before = get("parts");
  assert.throws(() => asked && close(asked.closing), /has something left over: Sand it/);
  assert.equal(get("parts"), before); // not even the task
});

test("a thread is done with the last things in it, or set aside with what is still to do", () => {
  put("parts");
  assert.deepEqual(prepare({ as: "aside", steps: ["Print"] })?.left, { steps: 0, tasks: 1 });
  assert.deepEqual(prepare({ as: "aside", thread: true })?.left, { steps: 3, tasks: 3 });
  const rest = prepare({ as: "aside", steps: ["Print", "Sell"], tasks: ["Paul"] });
  assert.ok(rest && close(rest.closing));
  assert.throws(() => prepare({ thread: true }), /left over: 3\. Paint, Try the glue/);
  store.setStatus("painting", "done"); // the step that became a thread is done with it
  const all = prepare({ tasks: ["Try the glue"], thread: true });
  assert.ok(all && close(all.closing));
  assert.match(
    get("parts"),
    /\nstatus: done\n[^]*\n- \[-\] 2\. Print\n[^]*\n- \[x\] Try the glue\n/,
  );
  assert.throws(() => prepare({ thread: true }), /"The parts" is done already/);
});

test("what the person agrees to tick tells that the model was right to say so", () => {
  put("parts");
  const what = { task: "Ask Paul", of: null };
  store.claim("parts", uuid(1), [{ what, is: "done", quote: "Asked.", isSure: true, missing: "" }]);
  assert.equal(store.loadClaims().tally.right, 0);
  close({ as: "done", what: [what], thread: false });
  assert.equal(store.loadClaims().tally.right, 1);
});

test("a session that belongs to no notebook has no card to change", () => {
  const stray = { ...running(1), transcript: "/elsewhere/s.jsonl" };
  const { done } = readTouched(
    runBridge({ ...stray, do: "correct", card: "parts", from: "Ask Paul", to: "Ask Ann" }),
  );
  assert.equal(done, null);
  assert.match(get("parts"), /Ask Paul/);
  assert.ok(!existsSync(inside(notebook.dir, "s.md")));
});
