// What the web interface works out before drawing: the rows of its tree, its timeline and its address.
import { test } from "node:test";
import assert from "node:assert/strict";
import { isDormant } from "../src/card.ts";
import type { Card, Project } from "../src/card.ts";
import { parse } from "../src/store.ts";
import { isUmbrella, treeOf } from "../src/tree.ts";
import { blocksOf, spansOf } from "../web/src/blocks.ts";
import { DENSITIES, readDensity } from "../web/src/density.ts";
import { readPlace, writePlace } from "../web/src/place.ts";
import type { Place } from "../web/src/place.ts";
import { excerptOf } from "../web/src/excerpt.ts";
import { parentsIn, rowsOf } from "../web/src/rows.ts";
import type { Row } from "../web/src/rows.ts";
import { FIRST, LEAST, readSize, sizeAt, writeSize } from "../web/src/size.ts";
import { resumeOf } from "../web/src/resume.ts";
import type { Placed } from "../web/src/resume.ts";
import { timelineOf } from "../web/src/timeline.ts";
import { uuid } from "./helpers.ts";

const TODAY = "2026-12-29";
const card = (id: string, lines: string[] = [], days: string[] = []): Card =>
  parse(
    [
      "---",
      "date: 2026-12-28",
      ...lines,
      "---",
      "## Sessions",
      ...days.map((day, n) => `- ${day} · Mac · S · ${uuid(n)} · ~/x`),
    ].join("\n"),
    id,
  );
const project = (id: string): Project => ({ id, title: id, dirs: [], description: "" });

test("a line goes down from a thread as long as others are left under it", () => {
  const under = (parent: string): string[] => [`parent: ${parent}`];
  const cards = [
      card("a"),
      card("b", under("a")),
      card("c", under("b")),
      card("d", under("a")),
      card("e"),
    ],
    [tree] = treeOf(cards, []),
    roots = tree?.roots ?? [];
  const flat = (rows: Row[]): [string, boolean[]][] =>
    rows.flatMap((row): [string, boolean[]][] => [[row.id, row.rails], ...flat(row.under)]);
  assert.deepEqual(flat(rowsOf(roots)), [
    ["a", []],
    ["b", [true]], // d is still to come under a
    ["c", [true, false]],
    ["d", [false]],
    ["e", []],
  ]);
  assert.deepEqual(parentsIn(roots), ["a", "b"]);
});

test("an umbrella has threads under it and no session of its own", () => {
  const cards = [
      card("a"),
      card("b", ["parent: a"]),
      card("c", [], [TODAY]),
      card("d", ["parent: c"]),
    ],
    [tree] = treeOf(cards, []);
  assert.deepEqual(
    (tree?.roots ?? []).map((node) => [node.card.id, isUmbrella(node)]),
    [
      ["a", true],
      ["c", false],
    ],
  );
});

test("an active thread is dormant after a week with nothing new, and no other is", () => {
  const dormant = (date: string, status = "active"): boolean =>
    isDormant(card("a", [`status: ${status}`, `date: ${date}`]), TODAY);
  assert.deepEqual([dormant("2026-12-22"), dormant("2026-12-21")], [false, true]);
  assert.deepEqual(
    ["idea", "paused", "done"].map((status) => dormant("2026-01-01", status)),
    [false, false, false],
  );
});

test("the timeline counts sessions by day, those under a thread too, from the first one", () => {
  const cards = [
    card("a", ["project: app"], ["2026-12-19", "2026-12-24"]),
    card("b", ["parent: a"], ["2026-12-24", "one day"]),
    card("c", [], ["2026-12-29"]),
  ];
  const { from, strands, weeks } = timelineOf(
    treeOf(cards, [project("empty"), project("app")]),
    TODAY,
  );
  assert.equal(from, "2026-12-19");
  assert.deepEqual(
    strands.map((strand) => [strand.project?.id, strand.count, strand.marks]),
    [
      [
        "app",
        3,
        [
          { day: "2026-12-19", count: 1, at: 0 },
          { day: "2026-12-24", count: 2, at: 50 },
        ],
      ],
      [undefined, 1, [{ day: "2026-12-29", count: 1, at: 100 }]],
      ["empty", 0, []],
    ],
  );
  assert.deepEqual(weeks, [
    { day: "2026-12-22", at: 30 },
    { day: "2026-12-29", at: 100 },
  ]);
});

test("the timeline goes back six weeks at most, and stands with no session at all", () => {
  const old = timelineOf(treeOf([card("a", [], ["2025-01-01", TODAY])], []), TODAY);
  assert.deepEqual([old.from, old.strands[0]?.count], ["2026-11-17", 1]);
  assert.deepEqual(timelineOf([], TODAY), {
    from: TODAY,
    strands: [],
    weeks: [{ day: TODAY, at: 0 }],
  });
});

test("a card's text keeps its lists, its code and its links", () => {
  assert.deepEqual(
    blocksOf(["One", "line", "", "- a", "  goes on", "* b", "", "~~~", "- c", "", "~~~", "End"]),
    [
      { is: "text", text: "One line" },
      { is: "list", items: ["a goes on", "b"] },
      { is: "code", text: "- c\n" },
      { is: "text", text: "End" },
    ],
  );
  assert.deepEqual(spansOf("Run `a b`, see (https://x.dev/a?b=1)."), [
    { is: "text", text: "Run " },
    { is: "code", text: "a b" },
    { is: "text", text: ", see (" },
    { is: "link", text: "https://x.dev/a?b=1" },
    { is: "text", text: ")." },
  ]);
  assert.deepEqual(spansOf("javascript:alert(1) `"), [
    { is: "text", text: "javascript:alert(1) `" },
  ]);
});

test("what to go back to starts with the three places, then what waits this week", () => {
  const asks = ["", "## Claude asks", "", "Which?"].join("\n");
  const waiting = (id: string, date: string, more: string[] = []): Card => ({
    ...card(id, [`date: ${date}`, ...more], [TODAY]),
    asks,
  });
  const cards = [
    waiting("new", "2026-12-28", ["parent: top"]),
    waiting("newer", "2026-12-29"),
    waiting("old", "2026-12-01"),
    waiting("paused", "2026-12-28", ["status: paused"]),
    card("older", ["date: 2026-11-01"], [TODAY]),
    card("second", ["date: 2026-11-01", "priority: 2"], [TODAY]), // neither what it asks nor its age counts
    card("quiet", [], [TODAY]),
    card("top", ["date: 2026-11-01", "project: app"]),
  ];
  const { yours, busy, dormant } = resumeOf(treeOf(cards, [project("app")]), {
      today: TODAY,
      sessions: {},
    }),
    ids = (placed: Placed[]) => placed.map((one) => one.card.id);
  assert.deepEqual(ids(yours), ["second", "newer", "new"]);
  assert.equal(yours[2]?.project?.id, "app"); // the one above it says so
  assert.deepEqual(ids(busy), []);
  assert.deepEqual(ids(dormant), ["older", "old"]); // the longest asleep first
});

test("a thread that Claude is working on is no longer the person's to move", () => {
  const one = (id: string, n: number, more: string[] = []): Card => ({
    ...card(id, more),
    asks: "Which?",
    sessions: [{ id: uuid(n), date: TODAY, machine: "Mac", title: "S", cwd: null }],
  });
  const cards = [one("works", 1, ["priority: 1"]), one("open", 2), one("closed", 3)];
  const { yours, busy } = resumeOf(treeOf(cards, []), {
    today: TODAY,
    sessions: {
      [uuid(1)]: { is: "open", busy: true },
      [uuid(2)]: { is: "open", busy: false },
      [uuid(3)]: { is: "closed", until: null },
    },
  });
  assert.deepEqual(
    [yours, busy].map((placed) => placed.map((thread) => thread.card.id)),
    [["open", "closed"], ["works"]],
  );
});

test("an excerpt starts a little before the word that was searched for", () => {
  const shown = (text: string, ...words: string[]) =>
    excerptOf(text, words)
      .map((part) => (part.marked ? `[${part.text}]` : part.text))
      .join("");
  assert.equal(shown("Une clé\n  ici", "cle"), "Une [clé] ici");
  assert.equal(shown("aucun mot"), "aucun mot");
  const long = `${"avant ".repeat(40)}cible ${"apres ".repeat(60)}`;
  assert.match(shown(long, "cible"), /^…(avant ){9,10}\[cible\] (apres )+.*…$/);
  assert.match(shown(`${"x".repeat(100)}cible`, "cible"), /\[cible\]$/);
});

test("a density that isn't known is the normal one", () => {
  assert.deepEqual(DENSITIES.map(readDensity), [...DENSITIES]);
  for (const kept of [null, "", "huge"]) assert.equal(readDensity(kept), "normal");
});

test("the window's edge follows the pointer, and it is never too small to read", () => {
  const page = { width: 1600, height: 1000 },
    size = { width: 900, height: 700 };
  assert.deepEqual(sizeAt({ x: 1300, y: 40 }, page, "x", size), { width: 1000, height: 700 });
  assert.deepEqual(sizeAt({ x: 300, y: 900 }, page, "xy", size), { width: 1000, height: 800 }); // either side
  assert.deepEqual(sizeAt({ x: 800, y: 500 }, page, "xy", size), LEAST);
  assert.deepEqual(readSize(writeSize(size)), size);
  assert.deepEqual(readSize("10x99999"), { width: LEAST.width, height: 99999 }); // the styles hold it in the page
  for (const kept of [null, "", "900", "900x", "-900x700", "1e3x700"])
    assert.deepEqual(readSize(kept), FIRST);
});

test("the address brings back what was shown, whatever its name", () => {
  const places: Place[] = [
    { view: "resume", card: null },
    { view: "resume", card: "é & 100%#" },
    { view: "projects" },
    { view: "project", project: "a b", card: null },
    { view: "project", project: "a&card=b", card: "ci" },
    { view: "project", project: null, card: null },
    { view: "project", project: null, card: "project=x" },
  ];
  for (const place of places) assert.deepEqual(readPlace(writePlace(place)), place);
  for (const hash of ["", "#", "#card", "#card=%", "#other=x", "#projects=x"])
    assert.deepEqual(readPlace(hash), { view: "resume", card: null }, hash);
});
