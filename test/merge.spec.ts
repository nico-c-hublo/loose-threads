import { test } from "node:test";
import assert from "node:assert/strict";
import { fieldsOf, listOf } from "../src/json.ts";
import * as merging from "../src/merge.ts";
import type { Side } from "../src/merge.ts";
import { parse } from "../src/store.ts";
import { uuid } from "./helpers.ts";

type Versions = { base: string | null; ours: string; theirs: string; latest: Side };
// The two have the file: one of them comes out.
const merge = (path: string, versions: Versions): string => merging.merge(path, versions) ?? "";

const session = (n: number, date: string, machine: string) =>
  `- ${date} · ${machine} · S${n} · \`${uuid(n)}\` · ~/app`;
const CARD = `---
title: "Slow CI"
status: active
date: 2026-12-20
parent: costs
---

## Question

Why is it slow?

## Where I was

The cache is cold.

## Claude asks

Which runner?

## Steps

- [x] Measure
- [ ] Warm the cache
  Done when a run takes two minutes.
  - [ ] Find the key
  - [ ] Write it down
- [ ] Tell the others

## To do

- [ ] Ask Paul
- [ ] Look at the bill

## What we know

- It was fast in May.

## Sessions

${session(1, "2026-12-20", "Mac")}
`;
// Each change is a passage and what takes its place.
type Edit = [from: string, to: string];
const edited = (edits: Edit[], text = CARD): string =>
  edits.reduce((now, [from, to]) => {
    assert.ok(now.includes(from), `not on the card: ${from}`);
    return now.replace(from, to);
  }, text);
const together = (ours: Edit[], theirs: Edit[], latest: Side = "theirs"): string =>
  merge("threads/ci.md", {
    base: CARD,
    ours: edited(ours),
    theirs: edited(theirs),
    latest,
  });

test("what only one of the two changed is as it wrote it, to the letter", () => {
  const changed = edited([["The cache is cold.", "It is warm.\n\n\nAlmost."]]);
  const one = { base: CARD, latest: "ours" } as const;
  assert.equal(merge("threads/ci.md", { ...one, ours: CARD, theirs: changed }), changed);
  assert.equal(merge("threads/ci.md", { ...one, ours: changed, theirs: CARD }), changed);
  assert.equal(merge("threads/ci.md", { ...one, ours: changed, theirs: changed }), changed);
});

test("a task ticked here and a card brought up to date there go together", () => {
  const text = together(
    [["- [ ] Ask Paul", "- [x] Ask Paul"]],
    [
      ["date: 2026-12-20", "date: 2026-12-24"],
      ["The cache is cold.", "The key is wrong."],
      ["- [ ] Look at the bill\n", "- [ ] Look at the bill\n- [ ] Clear the old keys\n"],
    ],
  );
  assert.equal(
    text,
    edited([
      ["date: 2026-12-20", "date: 2026-12-24"],
      ["The cache is cold.", "The key is wrong."],
      ["- [ ] Ask Paul", "- [x] Ask Paul"],
      ["- [ ] Look at the bill\n", "- [ ] Look at the bill\n- [ ] Clear the old keys\n"],
    ]),
  );
});

test("the sessions of both are kept, latest first, with the latest date", () => {
  const [old, mac, far] = [
    session(1, "2026-12-20", "Mac"),
    session(2, "2026-12-22", "Mac"),
    session(3, "2026-12-24", "far"),
  ];
  for (const latest of ["ours", "theirs"] as const) {
    const text = together(
      [
        ["date: 2026-12-20", "date: 2026-12-22"],
        [old, `${mac}\n${old}`],
      ],
      [
        ["date: 2026-12-20", "date: 2026-12-24"],
        [old, `${far}\n${old}`],
      ],
      latest,
    );
    assert.ok(text.endsWith(`## Sessions\n\n${far}\n${mac}\n${old}\n`));
    assert.equal(parse(text, "ci").date, "2026-12-24");
    assert.equal(text.match(/^date:/gm)?.length, 1);
  }
});

test("of two that wrote the same passage, the latest wins, and the rest of both stays", () => {
  const ours: Edit[] = [
    ["The cache is cold.", "From here."],
    ["- [ ] Tell the others", "- [x] Tell the others"],
  ];
  const theirs: Edit[] = [
    ["The cache is cold.", "From there."],
    ["Which runner?", "Which key?"],
  ];
  for (const [latest, where] of [
    ["ours", "From here."],
    ["theirs", "From there."],
  ] as const) {
    const card = parse(together(ours, theirs, latest), "ci");
    assert.deepEqual([card.where, card.asks], [where, "Which key?"]);
    assert.equal(card.steps.at(-1)?.done, true);
  }
});

test("a question that one settled is gone, unless the other has asked another since", () => {
  const settled: Edit = ["## Claude asks\n\nWhich runner?\n\n", ""],
    asked: Edit = ["Which runner?", "Which key?"],
    told: Edit = ["The cache is cold.", "It is warm."];
  assert.equal(parse(together([settled], [told]), "ci").asks, "");
  assert.equal(parse(together([settled], [asked], "theirs"), "ci").asks, "Which key?");
  assert.equal(parse(together([settled], [asked], "ours"), "ci").asks, "");
});

test("the tasks of a step go together, as do what is said under it and the thread that it became", () => {
  const text = together(
    [
      ["  - [ ] Find the key", "  - [x] Find the key"],
      ["- [ ] Tell the others", "- [ ] Tell the others [[news]]"],
    ],
    [
      ["  - [ ] Write it down\n", "  - [-] Write it down\n  - [ ] Try it\n"],
      ["two minutes.", "two minutes.\n  Or three."],
      ["- [ ] Tell the others", "- [x] Tell the others"],
    ],
  );
  const [, warm, tell] = parse(text, "ci").steps;
  assert.deepEqual(warm?.tasks, {
    todo: ["Try it"],
    done: ["Find the key"],
    aside: ["Write it down"],
  });
  assert.equal(warm?.detail, "Done when a run takes two minutes. Or three.");
  assert.deepEqual([tell?.name, tell?.thread, tell?.done], ["Tell the others", "news", true]);
});

test("what one removed is gone, but not what the other has changed since", () => {
  const text = together(
    [
      ["- [ ] Ask Paul\n- [ ] Look at the bill\n", ""],
      ["- It was fast in May.\n", "- It was fast in June.\n"],
    ],
    [
      ["- [ ] Look at the bill", "- [x] Look at the bill"],
      ["- It was fast in May.\n", "- It was fast in May.\n- The runner is old.\n"],
    ],
  );
  const { todo, done, known } = parse(text, "ci");
  assert.deepEqual([todo, done], [[], ["Look at the bill"]]);
  assert.deepEqual(known, ["It was fast in June.", "The runner is old."]);
});

test("the blank lines between tasks change nothing to what each machine did", () => {
  const list = (...lines: string[]): string => `## To do\n\n${lines.join("\n")}\n`,
    base = list("- [ ] A", "", "- [ ] B"),
    spaced = list("- [ ] A", "- [ ] New", "", "- [ ] B");
  for (const latest of ["ours", "theirs"] as const) {
    const both = (ours: string, theirs: string): string =>
      merge("threads/ci.md", { base, ours, theirs, latest });
    assert.equal(
      both(list("- [x] A", "", "- [ ] B"), spaced),
      list("- [x] A", "- [ ] New", "", "- [ ] B"),
    );
    assert.equal(both(list("- [ ] B"), spaced), list("- [ ] New", "", "- [ ] B")); // A is removed
    const steps = (...lines: string[]): string => `## Steps\n\n${lines.join("\n")}\n`;
    const text = merge("threads/ci.md", {
      base: steps("- [ ] One", "  - [ ] A", "", "- [ ] Two"),
      ours: steps("- [ ] One", "  - [x] A", "", "- [ ] Two"),
      theirs: steps("- [ ] One", "  - [ ] A", "  - [ ] New", "", "- [ ] Two"),
      latest,
    });
    assert.equal(text, steps("- [ ] One", "  - [x] A", "  - [ ] New", "", "- [ ] Two"));
    // A step that one removed, when the other only took away the line after it.
    const gone = merge("threads/ci.md", {
      base: steps("- [ ] One", "", "- [ ] Two"),
      ours: steps("- [ ] Two"),
      theirs: steps("- [ ] One", "- [ ] Two"),
      latest,
    });
    assert.equal(gone, steps("- [ ] Two"));
  }
});

test("the order that one gave its tasks holds when the other only added one", () => {
  const swapped: Edit = [
    "- [ ] Ask Paul\n- [ ] Look at the bill\n",
    "- [ ] Look at the bill\n- [ ] Ask Paul\n",
  ];
  const added: Edit = ["- [ ] Look at the bill\n", "- [ ] Look at the bill\n- [ ] Buy a runner\n"];
  for (const [ours, theirs] of [
    [[swapped], [added]],
    [[added], [swapped]],
  ] as const) {
    const { todo } = parse(together([...ours], [...theirs]), "ci");
    assert.ok(todo.indexOf("Look at the bill") < todo.indexOf("Ask Paul"), todo.join());
    assert.equal(todo.length, 3);
  }
});

test("a section that only one has, and one of the person's own, stay", () => {
  const own = "## Notes\n\nA line.\nAnother.\n\n";
  const text = together(
    [["## Sessions", `${own}## Sessions`]],
    [["## What we know", "## Blocked by\n\nThe runner is down.\n\n## What we know"]],
  );
  assert.ok(text.includes(own));
  const { blocked, notes, known } = parse(text, "ci");
  assert.deepEqual([blocked, known], ["The runner is down.", ["It was fast in May."]]);
  assert.deepEqual(
    notes.map(({ title }) => title),
    ["Notes"],
  );
  const headings = [...text.matchAll(/^## (.+)$/gm)].map(([, title]) => title);
  assert.ok(headings.indexOf("Blocked by") < headings.indexOf("What we know"));
});

test("each line at the top goes its own way", () => {
  const text = together(
    [
      ["parent: costs\n", "project: app\n"],
      ["status: active", "status: paused"],
    ],
    [["parent: costs\n", "parent: costs\npriority: 1\n"]],
  );
  const { parent, project, status, priority } = parse(text, "ci");
  assert.deepEqual([parent, project, status, priority], [null, "app", "paused", 1]);
});

test("two cards made apart for the same thread are one", () => {
  const card = (where: string, n: number) =>
    `---\ntitle: CI\nstatus: active\ndate: 2026-12-2${n}\n---\n\n## Where I was\n\n${where}\n\n## Sessions\n\n${session(n, `2026-12-2${n}`, "Mac")}\n`;
  const text = merge("threads/ci.md", {
    base: null,
    ours: card("Here.", 1),
    theirs: card("There.", 2),
    latest: "theirs",
  });
  const { where, sessions, date } = parse(text, "ci");
  assert.deepEqual([where, sessions.length, date], ["There.", 2, "2026-12-22"]);
  assert.equal(text.match(/^---$/gm)?.length, 2);
});

test("the line ends stay those of this machine", () => {
  const windows = CARD.replaceAll("\n", "\r\n");
  const text = merge("threads/ci.md", {
    base: windows,
    ours: windows.replace("- [ ] Ask Paul", "- [x] Ask Paul"),
    theirs: edited([["The cache is cold.", "It is warm."]]),
    latest: "theirs",
  });
  assert.doesNotMatch(text, /(?<!\r)\n/);
  assert.equal(parse(text, "ci").where, "It is warm.");
});

test("the order of the projects has those that both put in place", () => {
  const text = merge("order", {
    base: "app\nshop\n",
    ours: "shop\napp\n",
    theirs: "app\nshop\ncad\n",
    latest: "theirs",
  });
  assert.deepEqual(text.split("\n"), ["shop", "cad", "app", ""]);
});

test("the order of the threads has those that each put in place", () => {
  const text = merge("thread-order", {
    ...{ base: "a\nb\nc\n", ours: "b\na\nc\n", theirs: "a\nb\nc\nd\n", latest: "ours" },
  });
  assert.deepEqual(text?.split("\n"), ["b", "a", "c", "d", ""]);
});

test("what a model said on each machine is kept, with what the person answered", () => {
  const claim = (task: string, ruling: object | null, quote = "Done.") => ({
    ...{ what: { task, of: null }, is: "done", quote, isSure: true, missing: "" },
    ...{ date: "2026-12-20", session: uuid(1), ruling },
  });
  const right = { is: "right", at: "2026-12-21T10:00:00.000Z" };
  const write = (claims: object[]): string => `${JSON.stringify(claims, null, 2)}\n`;
  const text = merge("claims/ci.json", {
    base: write([claim("Ask Paul", null), claim("Look at the bill", null)]),
    ours: write([claim("Ask Paul", right), claim("Look at the bill", null)]),
    theirs: write([
      claim("Ask Paul", null),
      claim("Look at the bill", null, "Looked at it."),
      claim("Tell the others", null),
    ]),
    latest: "theirs",
  });
  assert.equal(
    text,
    write([
      claim("Ask Paul", right),
      claim("Look at the bill", null, "Looked at it."),
      claim("Tell the others", null),
    ]),
  );
});

test("of what Claude proposes for a card on two machines, one stays whole", () => {
  const kept = (at: string, name: string): string =>
    JSON.stringify({ is: "ready", at, sketch: { steps: [{ name }] } });
  const base = kept("1", "a"),
    ours = kept("2", "b"),
    theirs = kept("3", "c");
  const of = (three: object) =>
    merge("sketches/ci.json", { ...{ base, ours, theirs, latest: "theirs" as const }, ...three });
  assert.equal(of({}), theirs);
  assert.equal(of({ latest: "ours" }), ours);
  assert.equal(of({ theirs: base }), ours);
});

test("of two claims that wait on the same task, the one that is sure stays, then the latest", () => {
  const claim = (quote: string, isSure: boolean, date: string) => ({
    ...{ what: { task: "Ask Paul", of: null }, is: "done", quote, isSure, missing: "", date },
    ...{ session: uuid(1), ruling: null },
  });
  const left = (ours: object, theirs: object): unknown[] => {
    const text = merge("claims/ci.json", {
      ...{ base: null, latest: "theirs" },
      ...{ ours: JSON.stringify([ours]), theirs: JSON.stringify([theirs]) },
    });
    return listOf(JSON.parse(text)).map((one) => fieldsOf(one)["quote"]);
  };
  const sure = claim("Sure.", true, "2026-12-20"),
    unsure = claim("Unsure.", false, "2026-12-23"),
    later = claim("Later.", true, "2026-12-22");
  assert.deepEqual([left(sure, unsure), left(unsure, sure)], [["Sure."], ["Sure."]]);
  assert.deepEqual([left(sure, later), left(later, sure)], [["Later."], ["Later."]]);
});

test("a file that one removed is gone, unless the other has changed it since", () => {
  const changed = edited([["The cache is cold.", "It is warm."]]),
    latest = "ours" as const;
  const outcome = (ours: string | null, theirs: string | null, base: string | null = CARD) =>
    merging.merge("threads/ci.md", { base, ours, theirs, latest });
  assert.equal(outcome(null, CARD), null);
  assert.equal(outcome(CARD, null), null);
  assert.equal(outcome(null, changed), changed);
  assert.equal(outcome(changed, null), changed);
  assert.equal(outcome(null, CARD, null), CARD);
});
