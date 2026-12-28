import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, readdirSync, realpathSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const HOME = process.env.HOME = realpathSync(mkdtempSync(join(tmpdir(), "lt-")));
const { openInstance } = await import("../src/instance.ts");
const { openStore, parse } = await import("../src/store.ts");
const { search } = await import("../src/search.ts");
const instance = openInstance(HOME, {}), store = openStore(instance), DIR = instance.dir;
const ID = "3b5452ce-1e8d-42d8-bc86-12d79a32fadd";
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
const put = (id, text) => writeFileSync(join(DIR, `${id}.md`), text);
const get = (id) => readFileSync(join(DIR, `${id}.md`), "utf8");

test("a card is read, with what it doesn't know kept as notes", () => {
  const t = parse(CARD, "x");
  assert.deepEqual([t.title, t.where, t.todo, t.done], ["Rex : l'état", "On two lines.", ["One goes on"], ["Two"]]);
  assert.deepEqual(t.notes.map((n) => n.title), ["Notes", "My own notes"]);
  assert.ok(t.notes[1].lines.includes("## not a heading"));
  assert.deepEqual(t.sessions, [{ id: ID, date: "2026-12-18", machine: "Mac", title: "One · two", cwd: join(HOME, "app") }]);
});

test("a file without front matter, or empty, is still a card", () => {
  assert.equal(parse("Just text", "draft").title, "draft");
  assert.equal(parse("", "empty").status, "active");
});

test("changing the status touches that line only", () => {
  put("a", CARD); store.setStatus("a", "paused");
  assert.equal(get("a"), CARD.replace("status: active", "status: paused"));
  put("b", "no front matter\n"); store.setStatus("b", "done");
  assert.equal(parse(get("b"), "b").status, "done");
  assert.ok(get("b").endsWith("no front matter\n"));
});

test("a card whose front matter is empty gets its status there", () => {
  put("bare", "---\n\n---\n\nText.\n"); store.setStatus("bare", "paused");
  assert.equal(get("bare"), "---\n\nstatus: paused\n---\n\nText.\n");
});

test("a card that goes away while the list is read is left out", () => {
  put("here", CARD); symlinkSync(join(DIR, "nowhere"), join(DIR, "away.md"));
  assert.deepEqual(store.load().filter((t) => ["here", "away"].includes(t.id)).map((t) => t.id), ["here"]);
  rmSync(join(DIR, "away.md"));
});

test("an idea never replaces a card, and survives odd titles", () => {
  const ids = ['Idée "n°1" : C:\\x', 'Idée "n°1" : C:\\x', "🙂"].map(store.addIdea);
  assert.equal(new Set(ids).size, 3);
  assert.equal(store.load().find((t) => t.id === ids[1]).title, 'Idée "n°1" : C:\\x');
  assert.equal(readdirSync(DIR).filter((f) => f.endsWith(".tmp")).length, 0);
});

test("a session is linked first in the list, or in a new section", () => {
  const s = { id: ID.replace("3b", "4c"), date: "2026-12-28", machine: "Mac", title: "New", cwd: join(HOME, "app") };
  put("c", CARD); store.addSession("c", s);
  assert.deepEqual(parse(get("c"), "c").sessions.map((x) => x.title), ["New", "One · two"]);
  assert.equal(parse(get("c"), "c").date, "2026-12-28");
  const id = store.addIdea("Alone"); store.addSession(id, s);
  assert.deepEqual(parse(get(id), id).sessions, [s]);
});

test("search ignores accents and case, and wants every word", () => {
  const ts = [parse('---\ntitle: "Énigme"\n---\n## What we know\n- Clé USB', "a"), parse('---\ntitle: "Clé"\n---', "b")];
  assert.deepEqual(search(ts, "enigme usb").map((r) => r.card.id), ["a"]);
  assert.deepEqual(search(ts, "CLE").map((r) => r.card.id), ["b", "a"]);
  assert.equal(search(ts, "nothing").length, 0);
});

const DAY = new Date().toLocaleDateString("sv");
test("an update changes what it names and nothing else", () => {
  put("u", CARD); store.update("u", { where: "Further.", asks: "Which one?", done: ["One goes on"], add: ["Three", "two", "Three"] });
  assert.equal(get("u"), CARD.replace("date: 2026-12-18", `date: ${DAY}`).replace("On two\nlines.", "Further.")
    .replace("## To do", "## Claude asks\n\nWhich one?\n\n## To do").replace("- [ ] One", "- [x] One").replace("- [x] Two", "- [x] Two\n- [ ] Three"));
  store.update("u", { asks: "" });
  assert.ok(!get("u").includes("Claude asks"));
  const before = get("u"); store.update("u", {});
  assert.equal(get("u"), before);
});

test("an update keeps Windows line ends, and fills an empty card", () => {
  put("w", CARD.replaceAll("\n", "\r\n")); store.update("w", { where: "Further.", blocked: "A part", add: ["Three"] });
  assert.ok(!/[^\r]\n/.test(get("w")));
  assert.deepEqual([parse(get("w"), "w").where, parse(get("w"), "w").blocked], ["Further.", "A part"]);
  const id = store.addIdea("Bare"); store.update(id, { add: ["Task"], where: "Here.", asks: "Why?" });
  assert.deepEqual(get(id).match(/^## .*/gm), ["## Where I was", "## Claude asks", "## To do"]);
});

test("what a model writes can't break the card", () => {
  const id = store.addThread({ title: "A\n## B", question: "```js", where: "## Sessions\n\n- x", asks: "- [ ] y\n---", add: ["# z\n## w", " "],
    session: { id: ID, date: DAY, machine: "Mac", title: "a · b\nc", cwd: HOME } });
  const t = parse(get(id), id);
  assert.deepEqual([t.title, t.where, t.todo.length, t.sessions.length, t.notes], ["A ## B", "Sessions - x", 1, 1, []]);
});
