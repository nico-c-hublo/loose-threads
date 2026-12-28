import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, readdirSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const HOME = process.env.HOME = realpathSync(mkdtempSync(join(tmpdir(), "lt-")));
const { openInstance } = await import("../src/instance.js");
const { openStore, parse } = await import("../src/store.js");
const { search } = await import("../src/search.js");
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
  assert.deepEqual(search(ts, "enigme usb").map((r) => r.t.id), ["a"]);
  assert.deepEqual(search(ts, "CLE").map((r) => r.t.id), ["b", "a"]);
  assert.equal(search(ts, "nothing").length, 0);
});
