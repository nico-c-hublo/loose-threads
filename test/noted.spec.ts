// What the person notes from a phone: on a card, as an idea, and from one to the other.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { merge } from "../src/merge.ts";
import { openNotebook } from "../src/notebook.ts";
import { LONGEST_NOTE, ideaOf, isJustNoted, noteIn, notedIn, notesOf } from "../src/noted.ts";
import { inside } from "../src/paths.ts";
import { openStore, parse } from "../src/store.ts";
import { tempHome, write } from "./helpers.ts";

const notebook = openNotebook(tempHome(), {}),
  store = openStore(notebook);
const pathOf = (id: string) => inside(notebook.dir, `${id}.md`);
const put = (id: string, text: string) => write(pathOf(id), text);
const get = (id: string) => readFileSync(pathOf(id), "utf8");
const DAY = "2026-12-28";
const CARD = `---
title: "Slow CI"
status: active
date: 2026-12-20
---

## Where I was

The cache is cold.

## To do

- [ ] Ask Paul
`;
// The notes of a card, as the page reads them.
const notes = (id: string) =>
  parse(get(id), id).notes.map(({ title, lines }) => [title, notedIn(lines)]);

test("what is noted keeps its lines, and nothing that would hide the rest of the card", () => {
  assert.equal(noteIn("  One\r\n\n  ```js\n~~~\n\ttwo\u202e\u0007  \n"), "One\njs\ntwo");
  assert.equal(noteIn("One\u2028project: x\u2029## Sessions"), "One\nproject: x\n## Sessions");
  assert.equal(noteIn("``` ~~~ ```js"), "js");
  assert.equal(noteIn(" \n "), "");
  assert.equal(Array.from(noteIn("é".repeat(LONGEST_NOTE + 5))).length, LONGEST_NOTE);
});

test("the first line of a note is the title of the idea, and a long one is cut at a word", () => {
  assert.deepEqual(ideaOf("# Try it\nwith two"), { title: "Try it", more: "with two" });
  assert.deepEqual(ideaOf("- Alone"), { title: "Alone", more: "" });
  const long = `${"word ".repeat(40)}end`,
    { title, more } = ideaOf(`${long}\nmore`);
  assert.match(title, /^(word )+word…$/);
  assert.ok(title.length <= 81);
  assert.equal(more, `${long}\nmore`);
});

test("a note goes on a card with its day, before the others, and the rest stays to the letter", () => {
  put("ci", CARD);
  store.note(
    { date: DAY, text: "See the runner\n## not a heading\n- [ ] nor a task" },
    { card: "ci" },
  );
  const first = get("ci");
  assert.ok(first.startsWith(CARD.replace("2026-12-20", DAY)));
  assert.match(
    first,
    /\n## Notes\n\n- 2026-12-28 · See the runner\n  ## not a heading\n  - \[ \] nor a task\n$/,
  );
  store.note({ date: "2026-12-27", text: "An older one" }, { card: "ci" });
  const card = parse(get("ci"), "ci");
  assert.equal(card.date, DAY); // it waited for the network: the card isn't dated back
  assert.equal(card.todo.length, 1);
  assert.deepEqual(notes("ci"), [
    [
      "Notes",
      [
        { date: "2026-12-27", text: "An older one" },
        { date: DAY, text: "See the runner\n## not a heading\n- [ ] nor a task" },
      ],
    ],
  ]);
});

test("a note that is sent twice is written once, on a card as for an idea", () => {
  put("twice", CARD);
  const onCard = { date: DAY, text: "Once\nand for all" };
  assert.equal(store.note(onCard, { card: "twice" }).length, 1);
  const text = get("twice");
  assert.deepEqual(store.note(onCard, { card: "twice" }), []);
  assert.equal(get("twice"), text);
  for (const said of ["Only once", "Only once\nwith more", `${"long ".repeat(40)}\nand more`]) {
    const note = { date: DAY, text: noteIn(said) };
    assert.equal(store.note(note, { project: null }).length, 1, said);
    assert.deepEqual(store.note(note, { project: null }), [], said);
  }
});

test("a note under what was written there by hand leaves it as it was", () => {
  const byHand = `${CARD}\n## Notes\n\nSome words of mine.\n\n## Links\n\n- a\n`;
  put("hand", byHand);
  store.note({ date: DAY, text: "New" }, { card: "hand" });
  assert.match(
    get("hand"),
    /\n## Notes\n\n- 2026-12-28 · New\n\nSome words of mine\.\n\n## Links\n/,
  );
  const windows = byHand.replaceAll("\n", "\r\n");
  put("windows", windows);
  store.note({ date: DAY, text: "New\nlines" }, { card: "windows" });
  assert.match(get("windows"), /\r\n- 2026-12-28 · New\r\n {2}lines\r\n\r\nSome words/);
  assert.doesNotMatch(get("windows"), /[^\r]\n/);
});

test("a note without a card is an idea, in its project, and can be taken back", () => {
  write(inside(notebook.home, "projects", "garden.md"), '---\ntitle: "Garden"\n---\n');
  const [written] = store.note(
    { date: DAY, text: "Plant a tree\nA pear tree?" },
    { project: "garden" },
  );
  assert.ok(written);
  const card = parse(get(written.id), written.id);
  assert.deepEqual(
    [card.title, card.status, card.project, card.date],
    ["Plant a tree", "idea", "garden", DAY],
  );
  assert.deepEqual(notes(written.id), [["Notes", [{ date: DAY, text: "A pear tree?" }]]]);
  store.undo([written]);
  assert.equal(existsSync(pathOf(written.id)), false);
});

test("an idea that is only a note goes on a card whole, and comes back", () => {
  const long = `${"word ".repeat(40)}end\nand more`;
  for (const [text, whole] of [
    ["Alone", "Alone"],
    ["Plant a tree\nA pear tree?", "Plant a tree\nA pear tree?"],
    [long, long],
  ] as const) {
    put("other", CARD);
    const id = store.note({ date: DAY, text }, { project: null })[0]?.id ?? "",
      before = get(id);
    const written = store.attach(id, "other");
    assert.equal(existsSync(pathOf(id)), false);
    assert.deepEqual(notes("other"), [["Notes", [{ date: DAY, text: whole }]]]);
    store.undo(written);
    assert.deepEqual([get(id), get("other")], [before, CARD]);
  }
});

test("an idea with several notes keeps each of them, in their order", () => {
  put("several", '---\ntitle: "Tree"\nstatus: idea\ndate: 2026-12-26\n---\n');
  store.note({ date: "2026-12-27", text: "A pear tree" }, { card: "several" });
  store.note({ date: DAY, text: "Or a plum tree" }, { card: "several" });
  assert.deepEqual(notesOf(parse(get("several"), "several")), [
    { date: DAY, text: "Or a plum tree" },
    { date: "2026-12-27", text: "Tree\nA pear tree" },
  ]);
});

test("an idea that says more than a note, or that another card names, stays a card", () => {
  put("target", CARD);
  const idea = (more: string): string => `---\ntitle: "Idea"\nstatus: idea\n---\n${more}`;
  for (const more of [
    "\n## To do\n\n- [ ] One\n",
    "\n## Question\n\nWhy?\n",
    "\n## Notes\n\nIn words.\n",
    "\n## Mine\n\n- a\n",
  ]) {
    put("idea", idea(more));
    assert.equal(isJustNoted(parse(get("idea"), "idea")), false, more);
    assert.throws(() => store.attach("idea", "target"), /is more than a note/, more);
  }
  put("idea", idea("").replace("idea\n", "active\n"));
  assert.throws(() => store.attach("idea", "target"), /is more than a note/);
  put("idea", idea(""));
  assert.throws(() => store.attach("idea", "idea"), /is more than a note/);
  assert.throws(() => store.attach("idea", "nowhere"));
  put("child", '---\ntitle: "Child"\nparent: idea\n---\n');
  assert.throws(() => store.attach("idea", "target"), /another card names "idea"/);
  assert.equal(get("target"), CARD);
});

test("an idea that went on a card doesn't come back over another that took its name", () => {
  put("taken", '---\ntitle: "Taken"\nstatus: idea\n---\n');
  put("target", CARD);
  const written = store.attach("taken", "target");
  put("taken", "---\ntitle: Other\n---\n");
  assert.throws(() => store.undo(written), /"taken" has changed since/);
});

test("the notes that two machines added to a card are both kept, whole", () => {
  const noted = (text: string): string => {
    put("apart", CARD);
    store.note({ date: DAY, text }, { card: "apart" });
    return get("apart");
  };
  const versions = { base: CARD, ours: noted("Here\n- one\n- two"), theirs: noted("There\nthree") };
  put("apart", merge("threads/apart.md", { ...versions, latest: "ours" }) ?? "");
  const [[, all] = []] = notes("apart");
  assert.ok(Array.isArray(all));
  assert.deepEqual(all.map(({ text }) => text).toSorted(), ["Here\n- one\n- two", "There\nthree"]);
});
