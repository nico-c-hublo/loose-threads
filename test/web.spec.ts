// What the web interface works out before drawing: the rows of its tree, its timeline and its address.
import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { isDormant } from "../src/card.ts";
import type { Card, KeptSketch, KeptClaim, Project } from "../src/card.ts";
import { fieldsOf } from "../src/json.ts";
import { inOrder, putBefore } from "../src/order.ts";
import type { Snapshot } from "../src/snapshot.ts";
import { countLeft, leftIn, wayOf, waysOf } from "../src/steps.ts";
import { parse } from "../src/store.ts";
import { stringsFor } from "../src/strings/index.ts";
import { timelineOf } from "../src/timeline.ts";
import { isEpic, treeOf } from "../src/tree.ts";
import { besideOf } from "../web/src/beside.ts";
import { gapAt, linesOf, movedWith, nextTo, nudged } from "../web/src/gaps.ts";
import { linksFor, waitedBy } from "../web/src/links.ts";
import { blocksOf, spansOf, unmarked } from "../web/src/blocks.ts";
import { newlyYours } from "../web/src/calls.ts";
import { isAgain } from "../web/src/once.ts";
import { canFold, countClaims, isToConfirm } from "../web/src/claims.ts";
import type { Claims } from "../web/src/claims.ts";
import {
  destinationsFor,
  doersFor,
  joinableIn,
  taskDestinationsFor,
} from "../web/src/destinations.ts";
import { beforeWhich, rowsFor } from "../web/src/drop.ts";
import { DENSITIES, readDensity } from "../web/src/density.ts";
import { readPlace, writePlace } from "../web/src/place.ts";
import type { Place } from "../web/src/place.ts";
import { excerptOf } from "../web/src/excerpt.ts";
import { askedIn, nextIn } from "../web/src/found.ts";
import { KINDS, kindOf, kindsOf, shapeOf, turnOf } from "../web/src/kind.ts";
import type { Kind } from "../web/src/kind.ts";
import { askedBy, canHaveType, decisionsFor, movesOf } from "../web/src/moves.ts";
import { foldedAtFirst, idsIn, parentsIn, rowsOf, unfinished } from "../web/src/rows.ts";
import type { Row } from "../web/src/rows.ts";
import { longestWaitIn, resumeOf, toGoBackTo, waitingIn, yoursIn } from "../web/src/resume.ts";
import type { Group, Placed } from "../web/src/resume.ts";
import { briefOf, startOf } from "../web/src/start.ts";
import { iconOf, titleOf } from "../web/src/title.ts";
import { saidOf } from "../web/src/way.ts";
import { langOfReader } from "../web/src/words.ts";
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

const under = (parent: string): string[] => [`parent: ${parent}`];
test("a line goes on below a thread as long as others are left on it", () => {
  const cards = [
      card("a"),
      card("b", under("a")),
      card("c", under("b")),
      card("d", under("a")),
      card("e"),
    ],
    [tree] = treeOf(cards, []),
    roots = tree?.roots ?? [];
  const flat = (rows: Row[]): [string, boolean, boolean[]][] =>
    rows.flatMap((row): [string, boolean, boolean[]][] => [
      [row.id, row.first, row.goesOn],
      ...flat(row.under),
    ]);
  assert.deepEqual(flat(rowsOf(roots)), [
    ["a", true, [true]], // e is still to come beside a
    ["b", true, [true, true]], // and d beside b
    ["c", true, [true, true, false]],
    ["d", false, [true, false]],
    ["e", false, [false]],
  ]);
  assert.deepEqual(parentsIn(roots), ["a", "b"]);
});

test("a closed thread is left out of the tree, unless it is chosen or something is left under it", () => {
  const done = "status: done",
    aside = "status: aside";
  const cards = [
      card("a", [done]),
      card("b", [...under("a"), done]),
      card("c", under("a")),
      card("d", [done]),
      card("e", [...under("d"), done]),
      card("f", [aside]),
      card("g", under("f")),
      card("h", [...under("g"), aside]),
    ],
    [tree] = treeOf(cards, []),
    roots = tree?.roots ?? [];
  assert.deepEqual(idsIn(roots), ["a", "b", "c", "d", "e", "f", "g", "h"]);
  assert.deepEqual(idsIn(unfinished(roots)), ["a", "c", "f", "g"]);
  // The one that is chosen stays, with those above it.
  assert.deepEqual(idsIn(unfinished(roots, "b")), ["a", "b", "c", "f", "g"]);
  assert.deepEqual(idsIn(unfinished(roots, "e")), ["a", "c", "d", "e", "f", "g"]);
});

test("a branch is folded at first when all that is in it is dormant or paused", () => {
  const cards = [
    card("asleep"),
    card("a", under("asleep")),
    card("b", under("a")),
    card("awake"),
    card("c", under("awake")),
    card("d", under("c")),
    card("e", under("awake")),
    card("over"),
    card("f", under("over")),
  ];
  const kinds = new Map<string, Kind>([
    ["asleep", "active"], // what is under it counts, not itself
    ["a", "epic"],
    ["b", "paused"],
    ["awake", "epic"],
    ["c", "dormant"],
    ["d", "dormant"],
    ["e", "waiting"],
    ["over", "dormant"],
    ["f", "done"], // only there when the done ones are asked for
  ]);
  const [tree] = treeOf(cards, []);
  assert.deepEqual(foldedAtFirst(tree?.roots ?? [], kinds, TODAY), ["asleep", "a", "c"]);
});

test("a branch stays open for an epic that has sessions of its own, as long as they are recent", () => {
  const cards = [
      card("top"),
      card("recent", [...under("top"), "type: epic"], [TODAY]),
      card("a", under("recent")),
      card("other"),
      card("old", [...under("other"), "type: epic", "date: 2026-11-01"], ["2026-11-01"]),
      card("b", under("old")),
    ],
    kinds = new Map<string, Kind>([
      ["top", "active"],
      ["recent", "epic"],
      ["a", "dormant"],
      ["other", "active"],
      ["old", "epic"],
      ["b", "dormant"],
    ]),
    [tree] = treeOf(cards, []);
  assert.deepEqual(foldedAtFirst(tree?.roots ?? [], kinds, TODAY), ["recent", "other", "old"]);
});

test("a card that Claude puts in order is its own to move, then the person's", () => {
  const cards = [
      card("new", ["status: idea"]),
      card("big", ["type: epic"]),
      card("over", ["status: done"]),
    ],
    [tree] = treeOf(cards, []),
    asked = { at: "1", on: "Mac", wish: "", last: null };
  const kindsWith = (kept: KeptSketch) =>
    tree?.roots.map((node) =>
      kindOf(node, {
        ...{ today: TODAY, sessions: {}, claims: {} },
        sketches: { new: kept, big: kept, over: kept },
      }),
    );
  assert.deepEqual(kindsWith({ is: "asked", ...asked })?.toSorted(), ["busy", "busy", "done"]);
  const failed = kindsWith({ is: "failed", why: "", ...asked });
  assert.deepEqual(failed?.toSorted(), ["done", "sketched", "sketched"]);
  assert.equal(turnOf("sketched"), "yours");
});

test("a thread is of one kind, and Claude working on it comes before the rest", () => {
  const asks = ["", "## Claude asks", "", "Which?"].join("\n");
  const one = (id: string, n: number, more: string[] = []): Card => ({
    ...card(id, more),
    asks,
    sessions: [{ id: uuid(n), date: TODAY, machine: "Mac", title: "S", cwd: null }],
  });
  const cards = [
    card("epic"),
    { ...one("active", 1, under("epic")), asks: "" },
    one("waiting", 2),
    one("busy", 3, ["date: 2026-11-01"]),
    one("dormant", 4, ["date: 2026-11-01"]),
    one("paused", 5, ["status: paused"]),
    card("idea", ["status: idea"]),
    card("over", ["status: done"]),
    card("last", [...under("over"), "status: done"]),
    one("aside", 6, ["status: aside", "date: 2026-11-01"]),
  ];
  const now = {
      today: TODAY,
      sessions: { [uuid(3)]: { is: "open", busy: true, inApp: null } },
      claims: {},
    } as const,
    [tree] = treeOf(cards, []),
    kinds = tree?.roots
      .flatMap((node) => [node, ...node.under])
      .map((node) => [node.card.id, kindOf(node, now)]);
  assert.deepEqual(Object.fromEntries(kinds ?? []), {
    epic: "epic",
    active: "active",
    waiting: "waiting",
    busy: "busy",
    dormant: "dormant",
    paused: "paused",
    idea: "idea",
    over: "done",
    last: "done",
    aside: "aside",
  });
});

test("an epic with sessions of its own keeps its sign, unless it is the person's to move", () => {
  const epic = (id: string, front: string[] = [], more: string[] = []): Card =>
    parse(
      [
        ...["---", `date: ${TODAY}`, "type: epic", ...front, "---", ...more],
        ...["## Sessions", `- ${TODAY} · Mac · S · ${uuid(1)} · ~/x`],
      ].join("\n"),
      id,
    );
  const asks = ["## Claude asks", "Which?"],
    old = "date: 2026-11-01";
  const cards = [
      epic("goes"),
      epic("asks", [], asks),
      epic("asked", [old], asks), // too long ago to be pressing
      epic("old", [old]),
      epic("paused", ["status: paused"], asks),
      epic("all", [], ["## Steps", "- [x] One"]),
      epic("over", ["status: done"], asks),
    ],
    kinds = kindsOf(treeOf(cards, []), { today: TODAY, sessions: {}, claims: {} }, waysOf(cards));
  assert.deepEqual(Object.fromEntries(kinds), {
    goes: "epic",
    asks: "waiting",
    asked: "epic",
    old: "epic",
    paused: "epic",
    all: "complete",
    over: "done",
  });
});

test("a thread whose steps are all done is the person's to move, until they say that it is done", () => {
  const plan = (id: string, last: string, front: string[] = [], more: string[] = []): Card =>
    parse(
      ["---", `date: ${TODAY}`, ...front, "---", "## Steps", "- [x] One", last, ...more].join("\n"),
      id,
    );
  const cards = [
      plan("all", "- [x] Two"),
      plan("some", "- [ ] Two"),
      plan("asks", "- [x] Two", [], ["## Claude asks", "Which?"]), // to be answered first
      plan("paused", "- [x] Two", ["status: paused"]),
      plan("old", "- [x] Two", ["date: 2026-11-01"]),
      plan("over", "- [x] Two", ["status: done"]),
      plan("epic", "- [x] Two"),
      plan("left", "- [x] Two", [], ["## To do", "- [ ] Paint it", "- [-] Sell it"]),
      plan("forgot", "- [x] Two\n  - [ ] Paint it"),
      card("under", ["parent: epic", "status: done"]),
    ],
    trees = treeOf(cards, []),
    kinds = kindsOf(trees, { today: TODAY, sessions: {}, claims: {} }, waysOf(cards));
  assert.deepEqual(Object.fromEntries(kinds), {
    all: "complete",
    some: "active",
    asks: "waiting",
    paused: "paused",
    old: "dormant",
    over: "done",
    epic: "complete",
    left: "active",
    forgot: "active",
    under: "done",
  });
  const { groups } = resumeOf(trees, kinds, waysOf(cards));
  assert.deepEqual(groups.flatMap(({ threads }) => threads.map((one) => one.card.id)).toSorted(), [
    "all",
    "asks",
    "epic",
  ]);
  assert.deepEqual(newlyYours(new Map([["all", "active"]]), new Map([["all", "complete"]])), [
    "all",
  ]);
});

test("a thread in which something looks done is the person's to move, after what it asks, and doesn't call", () => {
  const said = (is: "done" | "aside", ruling: KeptClaim["ruling"] = null): KeptClaim[] => [
    {
      ...{ what: { task: "Look", of: null }, is, quote: "", isSure: true, missing: "" },
      ...{ date: TODAY, session: "s1", ruling },
    },
  ];
  const asks = "Which?",
    cards = [
      card("claimed"),
      { ...card("asks"), asks },
      card("old", ["date: 2026-11-01"]),
      card("paused", ["status: paused"]),
      card("aside"), // it can wait until the card is opened
      card("alone"),
      card("epic", ["type: epic"]),
      card("asleep", ["type: epic", "date: 2026-11-01"]),
    ],
    claims = {
      ...Object.fromEntries(cards.map(({ id }) => [id, said("done")])),
      aside: said("aside"),
      alone: said("done", { is: "alone", at: "2026-12-29T10:00:00Z" }),
    },
    trees = treeOf(cards, []),
    kinds = kindsOf(trees, { today: TODAY, sessions: {}, claims }, waysOf(cards));
  assert.deepEqual(Object.fromEntries(kinds), {
    claimed: "claimed",
    asks: "waiting",
    old: "dormant",
    paused: "paused",
    aside: "active",
    alone: "active",
    epic: "claimed",
    asleep: "epic",
  });
  const { groups } = resumeOf(trees, kinds, waysOf(cards));
  assert.deepEqual(groups.flatMap(({ threads }) => threads.map((one) => one.card.id)).toSorted(), [
    "asks",
    "claimed",
    "epic",
  ]);
  assert.deepEqual(newlyYours(new Map([["claimed", "active"]]), kinds), ["asks"]);
});

test("a thread that is done with something left over is shown among what to go back to, apart", () => {
  const over = (id: string, date: string, ...more: string[]): Card =>
    parse(["---", "status: done", `date: ${date}`, "---", ...more].join("\n"), id);
  const cards = [
      over("task", "2026-11-01", "## To do", "- [ ] Paint it"),
      over("step", "2026-12-01", "## Steps", "- [ ] One", "- [-] Two"),
      over("clear", "2026-12-01", "## To do", "- [x] Paint it", "- [-] Sell it"),
      over("thread", "2026-10-01", "## Steps", "- [x] One [[goes-on]]"),
      card("goes-on", ["parent: thread"]),
      { ...over("gone", "2026-12-01", "## To do", "- [ ] Paint it"), status: "aside" as const },
    ],
    trees = treeOf(cards, []),
    ways = waysOf(cards),
    { groups, left } = resumeOf(
      trees,
      kindsOf(trees, { today: TODAY, sessions: {}, claims: {} }, ways),
      ways,
    );
  assert.deepEqual(titled(left), [[undefined, ["step", "task", "thread"]]]);
  assert.deepEqual(groups, []);
});

test("what is left over is told by step, then in none, and a step that became a thread is one", () => {
  const cards = [
      parse(
        "## Steps\n- [x] One\n  - [ ] Forgotten\n- [x] Two\n- [ ] Three\n- [x] Four [[four]]\n- [ ] Five [[five]]\n- [ ] Six [[six]]\n- [-] Seven\n  - [ ] Test\n## To do\n- [ ] Paint\n- [-] Sell\n",
        "plan",
      ),
      card("four"),
      card("five", ["status: done"]),
      card("six", ["status: aside"]),
      card("below", ["parent: plan"]),
    ],
    [plan] = cards;
  assert.ok(plan);
  const left = leftIn(plan, wayOf(plan, cards));
  assert.deepEqual(
    left.map(({ step, tasks }) => [step?.name, step?.done, tasks]),
    [
      ["One", true, ["Forgotten"]],
      ["Three", false, []],
      ["Four", false, []],
      [undefined, undefined, ["Paint"]],
    ],
  );
  assert.deepEqual(countLeft(left), [2, 2]);
});

test("a thread is gone back to in its session, or starts one when none can be resumed", () => {
  const thread = card("a"),
    over = parse("## Steps\n- [x] One", "a"),
    session = uuid(1);
  const moves = (one: Card, kind: Kind, state?: "open" | "closed" | "starting"): object[] =>
    movesOf(one, kind, waysOf([one]), {
      main: state ? { a: session } : {},
      sessions: state ? { [session]: { is: state, busy: false, until: null, inApp: null } } : {},
    });
  const go = { is: "go", card: "a", session },
    resume = { is: "resume", card: "a", session },
    end = { is: "end", card: "a" };
  assert.deepEqual(moves(thread, "active", "open"), [go]);
  assert.deepEqual(moves(thread, "active", "starting"), [go]); // its tab is there, and no other is opened
  assert.deepEqual(moves(thread, "active", "closed"), [resume]);
  for (const kind of ["active", "waiting", "idea", "paused", "dormant"] as const)
    assert.deepEqual(moves(thread, kind), [{ is: "start", card: "a" }], kind);
  for (const kind of ["epic", "done"] as const) assert.deepEqual(moves(thread, kind), [], kind);
  assert.deepEqual(moves(over, "complete", "closed"), [end, resume]);
  assert.deepEqual(moves(over, "busy", "open"), [go]);
  assert.deepEqual(moves(over, "complete"), [end]);
});

test("a thread can go where it isn't yet, and never under itself nor under a closed one", () => {
  const cards = [
      card("top", ["title: Garden", "project: p"]),
      card("it", ["title: Water the garden", ...under("top")]),
      card("below", ["title: Garden hose", ...under("it")]),
      card("over", ["title: Old garden", "project: p", "status: done"]),
      card("left", ["title: Garden wall", "project: p", "status: aside"]),
      card("old", ["title: Jardin d'été, GÁRDEN", "project: p", "date: 2026-01-01"]),
      card("far", ["title: A garden far away", "project: q"]),
      card("other", ["title: Bread", "project: q"]),
    ],
    trees = treeOf(cards, [project("q"), project("p")]);
  const to = (id: string, query: string) => {
    const { threads, projects } = destinationsFor(trees, id, query, "None");
    return [threads.map((one) => one.card.id), projects.map((one) => one?.id ?? null)];
  };
  // Nothing typed: its own project first, then the others in their order, and none.
  assert.deepEqual(to("it", " "), [[], ["p", "q", null]]);
  assert.deepEqual(to("top", ""), [[], ["q", null]]); // it is at the root of its own already
  // The threads of its project come first. Its parent isn't offered.
  assert.deepEqual(to("it", "garden"), [["old", "far"], []]);
  assert.deepEqual(to("below", "GARDEN"), [["top", "old", "far"], []]);
  assert.deepEqual(to("it", "away far"), [["far"], []]);
  assert.deepEqual(to("it", "non"), [[], [null]]);
});

test("a session can go on with any thread that isn't closed, those of its project first", () => {
  const cards = [
      card("late", ["date: 2026-12-29"]),
      card("early", ["date: 2026-12-01", "project: app"]),
      card("below", ["parent: early"]),
      card("done", ["project: app", "status: done"]),
    ],
    trees = treeOf(cards, [project("app")]),
    offered = (query: string) => joinableIn(trees, "app", query).threads.map((one) => one.card.id);
  assert.deepEqual(offered(""), ["below", "early"]);
  assert.deepEqual(offered("l"), ["below", "early", "late"]);
  assert.deepEqual(offered("done"), []);
});

test("a thread may have been done in any other, those above it first", () => {
  const cards = [
      card("web", ["title: Web page", "project: p", "date: 2026-01-01"]),
      card("tree", ["title: Tree of the page", ...under("web"), "date: 2026-01-01"]),
      card("it", ["title: Link the cards", ...under("tree")]),
      card("over", ["title: First page", "project: p", "status: done"]),
      card("left", ["title: Old page", "project: p", "status: aside"]),
      card("part", ["title: A part of the page", "project: p", "status: done", "done-in: it"]),
      card("far", ["title: Another page", "project: q"]),
      card("moved", ["title: Moved page", "project: q", "status: done", "done-in: far"]),
    ],
    trees = treeOf(cards, [project("q"), project("p")]);
  const from = (id: string, query: string) =>
    doersFor(trees, id, query).threads.map((one) => one.card.id);
  assert.deepEqual(from("it", ""), ["tree", "web", "over"]);
  assert.deepEqual(from("it", "PAGE"), ["tree", "web", "over", "far", "moved"]);
  assert.deepEqual(from("moved", "another"), []); // it was done there already
  assert.deepEqual(from("far", ""), []);
});

test("the menu offers the statuses that make sense, and not what the yellow button does", () => {
  const thread = (status: string, days: string[] = ["2026-12-01"]): Card =>
      card("a", [`status: ${status}`], days),
    below = [card("b", under("a"))];
  assert.deepEqual(decisionsFor(thread("active"), below, []), ["paused", "done", "aside"]);
  assert.deepEqual(decisionsFor(thread("paused"), [], []), ["active", "done", "aside"]);
  assert.deepEqual(decisionsFor(thread("idea", []), [], []), ["active", "done", "aside"]);
  assert.deepEqual(decisionsFor(thread("done"), below, []), ["active"]);
  assert.deepEqual(decisionsFor(thread("aside"), below, []), ["active"]);
  assert.deepEqual(decisionsFor(thread("active", []), below, []), ["done", "aside"]); // an epic
  const end = { is: "end", card: "a" } as const;
  assert.deepEqual(decisionsFor(thread("active"), [], [end]), ["paused", "aside"]);
  assert.deepEqual(decisionsFor(thread("active", []), below, [end]), ["aside"]);
});

test("a thread says what it is for whatever its sessions, when that changes something", () => {
  const below = [card("b", under("a"))],
    thread = (front: string[], days: string[] = [TODAY]): Card => card("a", front, days);
  assert.equal(canHaveType(thread([]), []), true);
  assert.equal(canHaveType(thread(["type: build"]), below), true);
  assert.equal(canHaveType(thread(["type: epic"]), below), true);
  assert.equal(canHaveType(thread(["type: epic"], []), []), true);
  // With threads under it and no session of its own, it is an epic anyway.
  assert.equal(canHaveType(thread([], []), below), false);
  assert.equal(canHaveType(thread(["type: epic"], []), below), false);
  assert.equal(canHaveType(thread(["status: done"]), below), false);
});

test("the sign of a build is a square, that of a bug a diamond, and an epic has neither", () => {
  const shapes = (kind: Kind): unknown[] =>
    (["build", "bug", "epic", null] as const).map((type) => shapeOf(kind, { type }));
  for (const kind of ["active", "idea", "waiting", "done"] as const)
    assert.deepEqual(shapes(kind), ["build", "bug", null, null], kind);
  assert.deepEqual(shapes("epic"), [null, null, null, null]);
});

test("the next step starts in a session of its own, on the card of the thread that it became", () => {
  const plan = (id: string, ...steps: string[]): Card =>
    parse(["## Steps", ...steps].join("\n"), id);
  const cards = [
      plan("a", "- [x] One", "- [ ] Two"),
      plan("up", "- [ ] Down [[down]]", "- [ ] Then"),
      plan("down", "- [ ] Leaf [[leaf]]"),
      card("leaf"),
      plan("one", "- [ ] Two [[two]]"),
      plan("two", "- [ ] One [[one]]"), // written by hand, they lead to each other
    ],
    ways = waysOf(cards),
    [mine, its] = [uuid(1), uuid(2)];
  const moves = (id: string, kind: Kind, open: Record<string, string>, closed = {}): object[] =>
    movesOf(cards.find((one) => one.id === id) ?? card(id), kind, ways, {
      main: { ...closed, ...open },
      sessions: Object.fromEntries(
        Object.values(open).map((session) => [session, { is: "open", busy: false, inApp: null }]),
      ),
    });
  const next = { is: "next", card: "a", session: null };
  assert.deepEqual(moves("a", "active", {}), [next]);
  assert.deepEqual(moves("a", "epic", {}), [next]);
  assert.deepEqual(moves("a", "waiting", {}, { a: mine }), [
    next,
    { is: "resume", card: "a", session: mine },
  ]);
  assert.deepEqual(moves("a", "active", { a: mine }), [
    { is: "go", card: "a", session: mine },
    next,
  ]);
  assert.deepEqual(moves("a", "done", {}, { a: mine }), [
    { is: "resume", card: "a", session: mine },
  ]);
  assert.deepEqual(moves("up", "active", {}, { leaf: its }), [
    { is: "next", card: "leaf", session: null },
  ]);
  assert.deepEqual(moves("up", "active", { leaf: its }), [
    { is: "next", card: "leaf", session: its }, // it is on its way already
  ]);
  assert.deepEqual(moves("one", "active", {}), [{ is: "next", card: "two", session: null }]);
});

test("what Claude asks is answered in the session where it was asked, before anything new is started", () => {
  const asked = parse("## Claude asks\nHow many?\n## Steps\n- [ ] One\n- [ ] Two [[b]]", "a"),
    split = parse("## Claude asks\nHow many?\n## Steps\n- [ ] Two [[b]]", "a"),
    session = uuid(1);
  const moves = (one: Card, main: Record<string, string>): object[] =>
    movesOf(one, "waiting", waysOf([one, card("b")]), { main, sessions: {} });
  const resume = { is: "resume", card: "a", session };
  assert.deepEqual(moves(asked, { a: session }), [
    resume,
    { is: "next", card: "a", session: null },
  ]);
  assert.deepEqual(moves(split, { a: session }), [
    resume,
    { is: "next", card: "b", session: null },
  ]);
  assert.deepEqual(moves(asked, {}), [{ is: "next", card: "a", session: null }]); // none can be resumed
});

test("what looks done is checked first, with what else there is to do beside it", () => {
  const plain = card("a"),
    planned = parse("## Steps\n- [ ] One\n- [ ] Two", "a"),
    session = uuid(1);
  const moves = (one: Card, main: Record<string, string>): object[] =>
    movesOf(one, "claimed", waysOf([one]), { main, sessions: {} });
  const check = { is: "check", card: "a" },
    resume = { is: "resume", card: "a", session };
  assert.deepEqual(moves(plain, { a: session }), [check, resume]);
  assert.deepEqual(moves(plain, {}), [check, { is: "start", card: "a" }]);
  assert.deepEqual(moves(planned, { a: session }), [
    check,
    { is: "next", card: "a", session: null },
    resume,
  ]);
});

test("only a move that opens a tab is said to be opening", () => {
  assert.equal(askedBy({ is: "check", card: "a" }), null);
  assert.equal(askedBy({ is: "end", card: "a" }), null);
  assert.equal(askedBy({ is: "start", card: "a" }), "a");
  assert.equal(askedBy({ is: "next", card: "a", session: null }), "a");
  assert.equal(askedBy({ is: "resume", card: "a", session: uuid(1) }), uuid(1));
});

test("a notebook without a thread says what one is, except while searching or reviewing", () => {
  const nowhere = { isSearching: false, isReviewing: false, isInProject: false },
    empty = { ...nowhere, hasThreads: false },
    used = { ...nowhere, hasThreads: true };
  for (const view of ["projects", "project", "resume", "review"] as const)
    assert.equal(besideOf({ ...empty, view }), "empty");
  assert.equal(besideOf({ ...empty, view: "project", isInProject: true }), "empty");
  assert.equal(besideOf({ ...empty, view: "resume", isSearching: true }), "thread");
  assert.equal(besideOf({ ...empty, view: "review", isReviewing: true }), "proposal");
  // With one, the days are for the projects, and for one that is gone.
  assert.equal(besideOf({ ...used, view: "projects" }), "days");
  assert.equal(besideOf({ ...used, view: "project" }), "days");
  assert.equal(besideOf({ ...used, view: "project", isInProject: true }), "thread");
  assert.equal(besideOf({ ...used, view: "resume" }), "thread");
});

test("a thread is in a color only when someone is to move", () => {
  const those = (turn: string | undefined): Kind[] => KINDS.filter((kind) => turnOf(kind) === turn);
  assert.deepEqual(those("yours"), ["waiting", "complete", "claimed", "sketched"]);
  assert.deepEqual(those("busy"), ["busy"]);
  assert.equal(those(undefined).length, KINDS.length - 5);
});

test("a thread calls for the person when it starts to wait, not as long as it does", () => {
  const before = new Map<string, Kind>([
      ["still", "waiting"],
      ["starts", "busy"],
      ["settled", "waiting"],
      ["quiet", "active"],
    ]),
    now = new Map<string, Kind>([
      ["still", "waiting"],
      ["starts", "waiting"],
      ["settled", "active"],
      ["quiet", "active"],
      ["new", "waiting"],
    ]);
  assert.deepEqual(newlyYours(before, now), ["starts", "new"]);
  assert.deepEqual(newlyYours(now, now), []);
});

test("an epic says that it is one, or has threads under it and no session of its own", () => {
  const cards = [
      card("a"),
      card("b", ["parent: a"]),
      card("c", [], [TODAY]),
      card("d", ["parent: c"]),
      card("e", ["type: epic"], [TODAY]),
      card("f"),
    ],
    [tree] = treeOf(cards, []);
  assert.deepEqual(
    (tree?.roots ?? []).map((node) => [node.card.id, isEpic(node)]),
    [
      ["a", true],
      ["c", false],
      ["e", true],
      ["f", false],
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
  const { from, days, strands } = timelineOf(
    treeOf(cards, [project("empty"), project("app")]),
    TODAY,
  );
  assert.deepEqual([from, days], ["2026-12-19", 11]);
  assert.deepEqual(
    strands.map((strand) => [strand.project?.id, strand.count, strand.marks]),
    [
      ["empty", 0, []],
      [
        "app",
        3,
        [
          { day: "2026-12-19", count: 1, at: 0 },
          { day: "2026-12-24", count: 2, at: 50 },
        ],
      ],
      [undefined, 1, [{ day: "2026-12-29", count: 1, at: 100 }]],
    ],
  );
});

test("projects are in the person's order, then by their sessions, and what is in none comes last", () => {
  const cards = [
      card("a", ["project: few"], [TODAY]),
      card("b", ["project: many"], [TODAY, TODAY]),
      card("c", [], [TODAY, TODAY, TODAY]),
      card("d", ["project: unwritten"]),
    ],
    trees = treeOf(cards, [project("empty"), project("few"), project("many")]);
  const names = (order: string[]) => inOrder(trees, order, TODAY).map((tree) => tree.project?.id);
  assert.deepEqual(names([]), ["many", "few", "empty", "unwritten", undefined]);
  assert.deepEqual(names(["unwritten", "gone", "few"]), [
    "unwritten",
    "few",
    "many",
    "empty",
    undefined,
  ]);
});

test("a project goes where it is dropped, on either side of another", () => {
  const ids = ["a", "b", "c"];
  const drop = (moved: string, target: string, isAfter: boolean): string => {
    const before = beforeWhich(ids, moved, target, isAfter);
    return before === undefined ? "stays" : putBefore(ids, moved, before).join("");
  };
  assert.deepEqual(
    [drop("c", "a", false), drop("c", "a", true), drop("a", "c", true), drop("a", "b", true)],
    ["cab", "acb", "bca", "bac"],
  );
  assert.deepEqual([drop("a", "b", false), drop("b", "a", true)], ["abc", "abc"]);
  assert.deepEqual([drop("b", "b", false), drop("b", "b", true)], ["stays", "stays"]);
});

test("the timeline goes back six weeks at most, and stands with no session at all", () => {
  const old = timelineOf(treeOf([card("a", [], ["2025-01-01", TODAY])], []), TODAY);
  assert.deepEqual([old.from, old.strands[0]?.count], ["2026-11-17", 1]);
  assert.deepEqual(timelineOf([], TODAY), {
    from: TODAY,
    days: 1,
    strands: [],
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
    { is: "link", text: "https://x.dev/a?b=1", to: "https://x.dev/a?b=1" },
    { is: "text", text: ")." },
  ]);
  assert.deepEqual(spansOf("From [Ana](https://x.dev/a), [`b`](https://x.dev/b)."), [
    { is: "text", text: "From " },
    { is: "link", text: "Ana", to: "https://x.dev/a" },
    { is: "text", text: ", " },
    { is: "link", text: "b", to: "https://x.dev/b" },
    { is: "text", text: "." },
  ]);
  // Only an address leads somewhere: the rest is shown as it is written.
  for (const text of ["[x](javascript:alert(1))", "[ ] [[card]] (a)", "[x](notes.md)"])
    assert.deepEqual(spansOf(text), [{ is: "text", text }]);
  assert.deepEqual(spansOf("javascript:alert(1) `"), [
    { is: "text", text: "javascript:alert(1) `" },
  ]);
});

const titled = (groups: Group[]) =>
  groups.map(({ project: of, threads }) => [of?.id, threads.map((one) => one.card.id)]);
test("what to go back to starts with the three places, then what waits this week, by project", () => {
  const asks = ["", "## Claude asks", "", "Which?"].join("\n");
  const waiting = (id: string, date: string, more: string[] = []): Card => ({
    ...card(id, [`date: ${date}`, ...more], [TODAY]),
    asks,
  });
  const cards = [
    waiting("new", "2026-12-28", ["parent: top"]),
    waiting("also", "2026-12-27"),
    waiting("newer", "2026-12-29"),
    waiting("old", "2026-12-01"),
    waiting("paused", "2026-12-28", ["status: paused"]),
    card("older", ["date: 2026-11-01"], [TODAY]),
    card("second", ["date: 2026-11-01", "priority: 2"], [TODAY]), // neither what it asks nor its age counts
    card("quiet", [], [TODAY]),
    card("top", ["date: 2026-11-01", "project: app"]),
  ];
  const trees = treeOf(cards, [project("empty"), project("app")]),
    resume = resumeOf(
      trees,
      kindsOf(trees, { today: TODAY, sessions: {}, claims: {} }, waysOf(cards)),
      waysOf(cards),
    ),
    ids = (placed: Placed[]) => placed.map((one) => one.card.id);
  assert.deepEqual(ids(resume.first), ["second"]); // and not again below
  assert.deepEqual(titled(resume.groups), [
    ["app", ["new"]], // the one above it says so
    [undefined, ["newer", "also"]],
  ]);
  assert.deepEqual(titled(resume.dormant), [[undefined, ["older", "old"]]]); // the longest asleep first
  assert.deepEqual(ids(toGoBackTo(resume)), ["new", "newer", "also", "second"]);
  assert.deepEqual(ids(toGoBackTo(resume, "app")), ["new"]);
  assert.deepEqual(ids(toGoBackTo(resume, null)), ["newer", "also", "second"]);
  assert.deepEqual(ids(yoursIn(toGoBackTo(resume, null))), ["newer", "also"]); // a place is no move of theirs
  // The name of the tab counts the same ones, as it does for a page that is out of sight.
  const now = { cards, projects: [project("empty"), project("app")], today: TODAY };
  const count = waitingIn({ ...now, sessions: {}, claims: {}, proposals: [] });
  assert.equal(count, yoursIn(toGoBackTo(resume)).length);
});

test("a place comes first when it is the person's to move, and not when it is paused", () => {
  const asks = ["## Claude asks", "", "Which?"].join("\n");
  const cards = [
    card("paused", ["status: paused", "priority: 1"]),
    { ...card("asked", ["date: 2026-12-25", "priority: 2"]), asks },
    { ...card("latest", ["date: 2026-12-29"]), asks },
  ];
  const trees = treeOf(cards, []),
    ways = waysOf(cards),
    kinds = kindsOf(trees, { today: TODAY, sessions: {}, claims: {} }, ways),
    resume = resumeOf(trees, kinds, ways),
    ids = (placed: Placed[]) => placed.map((one) => one.card.id);
  assert.deepEqual(ids(resume.first), ["paused", "asked"]); // in the list, the places stay as they were given
  assert.deepEqual(ids(toGoBackTo(resume, null)), ["asked", "latest", "paused"]);
});

test("the question that has waited the longest is the one that is never left out", () => {
  const placed = (id: string, date: string, kind: Kind): Placed => ({
    ...{ card: card(id, [`date: ${date}`]), project: null, kind },
  });
  const threads = [
    placed("new", "2026-12-29", "waiting"),
    placed("old", "2026-12-23", "waiting"),
    placed("done", "2026-12-22", "complete"), // Claude asks nothing there
  ];
  assert.equal(longestWaitIn(threads)?.card.id, "old");
  assert.equal(longestWaitIn(threads.slice(2)), null);
});

test("the dormant threads are counted with those in which Claude asked something", () => {
  const { en, fr } = { en: stringsFor("en").web, fr: stringsFor("fr").web };
  assert.equal(en.dormant(1, 0), "1 dormant thread");
  assert.equal(en.dormant(1, 1), "1 dormant thread, with a question from Claude");
  assert.equal(en.dormant(12, 4), "12 dormant threads, 4 with a question from Claude");
  assert.equal(fr.dormant(12, 0), "12 fils endormis");
  assert.equal(fr.dormant(12, 4), "12 fils endormis, dont 4 avec une question de Claude");
});

test("what looks done is counted by steps and tasks, without what was ticked alone or may not matter", () => {
  const claim = (more: Partial<KeptClaim>): KeptClaim => ({
    ...{ what: { task: "A", of: null }, is: "done", quote: "", isSure: true, missing: "" },
    ...{ date: TODAY, session: uuid(1), ruling: null },
    ...more,
  });
  const claims = [
      claim({}),
      claim({ what: { step: "One" } }),
      claim({ is: "aside" }),
      claim({ ruling: { is: "alone", at: TODAY } }),
    ],
    count = countClaims(claims.filter(isToConfirm));
  assert.deepEqual(count, [1, 1]);
  assert.equal(stringsFor("en").web.lookDone(...count), "1 step and 1 task look done");
  assert.equal(stringsFor("fr").web.lookDone(0, 1), "1 tâche semble faite");
});

test("a thread that Claude is working on keeps its place, and is no longer the person's to move", () => {
  const one = (id: string, n: number, more: string[] = []): Card => ({
    ...card(id, more),
    asks: "Which?",
    sessions: [{ id: uuid(n), date: TODAY, machine: "Mac", title: "S", cwd: null }],
  });
  const cards = [
    one("first", 1, ["priority: 1"]),
    one("works", 1, ["date: 2026-11-01"]),
    one("open", 2),
    one("closed", 3, ["date: 2026-12-27"]),
  ];
  const trees = treeOf(cards, []),
    sessions: Snapshot["sessions"] = {
      [uuid(1)]: { is: "open", busy: true, inApp: null },
      [uuid(2)]: { is: "open", busy: false, inApp: null },
      [uuid(3)]: { is: "closed", until: null },
    },
    resume = resumeOf(
      trees,
      kindsOf(trees, { today: TODAY, sessions, claims: {} }, waysOf(cards)),
      waysOf(cards),
    );
  assert.deepEqual(titled(resume.groups), [[undefined, ["open", "closed", "works"]]]);
  assert.deepEqual(resume.dormant, []);
  assert.deepEqual(
    toGoBackTo(resume).map((thread) => [thread.card.id, thread.kind === "busy"]),
    [
      ["open", false],
      ["closed", false],
      ["first", true],
      ["works", true],
    ],
  );
});

test("a message says a name without its backticks, and leaves one that is alone", () => {
  assert.equal(
    unmarked("Read `logs/pump.csv`, then https://a.b/c"),
    "Read logs/pump.csv, then https://a.b/c",
  );
  assert.equal(unmarked("The ` key"), "The ` key");
  assert.equal(unmarked("Ask [Ana](https://a.b/c)"), "Ask Ana");
});

test("a search shows the first thread that it finds, until the person chooses one in it", () => {
  const found = [{ card: card("a") }, { card: card("b") }, { card: card("c") }];
  assert.equal(askedIn(found, "c", false), null); // it was on show before the search
  assert.equal(askedIn(found, "c", true), "c");
  assert.equal(askedIn(found, "gone", true), null);
});
test("the arrows go through what a search finds, and stop at both ends", () => {
  const found = [{ card: card("a") }, { card: card("b") }];
  assert.equal(nextIn(found, "a", 1), "b");
  assert.equal(nextIn(found, "b", 1), null);
  assert.equal(nextIn(found, "a", -1), null);
  assert.equal(nextIn(found, null, 1), "a");
  assert.equal(nextIn([], null, 1), null);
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

test("a long list is cut, unless only one would be left out", () => {
  assert.deepEqual(startOf([1, 2, 3, 4], 2), [1, 2]);
  assert.deepEqual(startOf([1, 2, 3], 2), [1, 2, 3]);
  assert.deepEqual(startOf([], 2), []);
});

test("a double click and a key that is held down act once", () => {
  assert.deepEqual(
    [1, 2, 3].map((detail) => isAgain({ detail })),
    [false, true, true],
  );
  assert.equal(isAgain({ detail: 0 }), false); // made by a key
  const isHeld = (key: string): boolean => isAgain({ key, repeat: true });
  assert.deepEqual([" ", "Enter", "ArrowDown"].map(isHeld), [true, true, false]); // the arrows go on
  assert.equal(isAgain({ key: "Enter", repeat: false }), false);
});

test("the tasks of a step that is done fold, unless something there is for the person to see", () => {
  const plan = parse(
      "## Steps\n- [x] One\n  - [x] A\n  - [-] B\n- [x] Two\n- [x] Three\n  - [x] C\n  - [ ] D\n- [ ] Four\n  - [x] E\n",
      "plan",
    ),
    claims = (all: KeptClaim[]): Claims => ({ all, accept: () => {}, refuse: () => {} }),
    folding = (all: KeptClaim[]): string[] =>
      (wayOf(plan, [plan])?.steps ?? [])
        .filter((step) => canFold(step, claims(all)))
        .map(({ name }) => name);
  assert.deepEqual(folding([]), ["One"]);
  // One that a model ticked without the person stays in sight, in that step only.
  const alone: KeptClaim = {
    what: { task: "A", of: "One" },
    is: "done",
    quote: "A works.",
    isSure: true,
    missing: "",
    date: "2026-12-29",
    session: uuid(1),
    ruling: { is: "alone", at: "2026-12-29T10:00:00Z" },
  };
  assert.deepEqual(folding([alone]), []);
  assert.deepEqual(folding([{ ...alone, what: { task: "E", of: "Four" } }]), ["One"]);
});

test("one that is never left out of a list stays in sight, wherever it is", () => {
  assert.deepEqual(
    briefOf([1, 2, 3, 4, 5], 2, (one) => one === 4),
    [1, 2, 4],
  );
  // Saying that there is one more would take the room of that one.
  assert.deepEqual(
    briefOf([1, 2, 3, 4], 2, (one) => one === 4),
    [1, 2, 3, 4],
  );
});

test("a task goes before the next one of the whole list, even when it has the name of another", () => {
  const rows = rowsFor(["Test", "Draw", "Test"]),
    ids = rows.map(({ id }) => id);
  assert.deepEqual(
    rows.map(({ said }) => said),
    ["Test", "Draw", "Test"],
  );
  assert.equal(new Set(ids).size, 3);
  const [first = "", draw = "", last = ""] = ids;
  assert.equal(beforeWhich(ids, first, draw, true), last);
  assert.equal(beforeWhich(ids, first, last, true), null);
  // One that comes from another list.
  assert.equal(beforeWhich(ids, "", draw, false), draw);
});

test("a task can go to the steps that aren't done, to none, and to the threads that aren't closed", () => {
  const cards = [
    parse(
      "---\nproject: home\n---\n## Steps\n- [x] One\n- [ ] Two\n- [ ] Three\n- [ ] Four [[four]]\n- [ ] Five [[gone]]\n",
      "plan",
    ),
    parse("---\ntitle: The fourth\nparent: plan\n---\n", "four"),
    parse("---\ntitle: Over\nstatus: done\nparent: plan\n---\n", "over"),
    parse("---\ntitle: Away\n---\n", "away"),
  ];
  const trees = treeOf(cards, []),
    way = wayOf(cards[0]!, cards);
  const from = (of: string | null, query = "") =>
    taskDestinationsFor(
      { trees, way, card: "plan", what: { task: "Test", of }, query },
      "In no step",
    );
  assert.deepEqual(from("Two").steps, [
    { name: "Three", to: { of: "Three", before: null } },
    { name: "Four", to: { card: "four" } },
    { name: "Five", to: { of: "gone", before: null } },
    { name: "In no step", to: { of: null, before: null } },
  ]);
  assert.deepEqual(
    from(null).steps.map(({ name }) => name),
    ["Two", "Three", "Four", "Five"],
  );
  // Its own steps are no way out when the thread is to be done.
  const what = { task: "Test", of: "Two" },
    leaving = taskDestinationsFor(
      { trees, way, card: "plan", what, query: "", isLeaving: true },
      "In no step",
    );
  assert.deepEqual([leaving.steps, leaving.threads.length], [[], 1]);
  const titles = (query: string): string[] => from("Two", query).threads.map((one) => one.card.id);
  assert.deepEqual(titles(""), ["four"]);
  assert.deepEqual(titles("away"), ["away"]);
  assert.deepEqual([titles("over"), titles("plan")], [[], []]);
  assert.deepEqual(
    from("Two", "no st").steps.map(({ name }) => name),
    ["In no step"],
  );
});

test("what a plan says changes with a step, and with a task in one", () => {
  const said = (...lines: string[]): string => {
    const plan = parse(["## Steps", ...lines].join("\n"), "plan");
    return saidOf(wayOf(plan, [plan]));
  };
  const all = [
    said("- [ ] One", "  - [ ] Two"),
    said("- [x] One", "  - [ ] Two"),
    said("- [ ] One", "  - [x] Two"),
    said("- [ ] One", "  - [-] Two"),
    said("- [ ] One"),
  ];
  assert.equal(new Set(all).size, all.length);
  assert.equal(saidOf(null), "");
});

test("the page is first in the language of who reads it, when it speaks it", () => {
  assert.equal(langOfReader(["de-DE", "fr-CA", "en"]), "fr");
  for (const none of [[], ["de"], ["toString"]]) assert.equal(langOfReader(none), "en");
});

const STYLES = ["theme.css", "style.css", "phone/phone.css"];
const styleOf = (file: string): string =>
  readFileSync(new URL(`../web/src/${file}`, import.meta.url), "utf8");

test("the density changes the room around things, never the size of a letter, of a sign or of the list", () => {
  const styles = styleOf("style.css"),
    blocks = [...styles.matchAll(/^:root\[data-density="(\w+)"\] \{\n(.*?)^\}/gms)];
  assert.deepEqual(
    blocks.map(([, density]) => density),
    DENSITIES.filter((one) => one !== "normal"),
  );
  for (const [, , inside = ""] of blocks)
    for (const line of inside.trim().split("\n"))
      assert.match(line, /^\s*--(stop|step|side|edge-in|edge-out|above|parts|between|near|rows): /);
});

test("DESIGN.md says every color, corner and size of letters that the styles have", () => {
  const styles = STYLES.map(styleOf).join("\n"),
    design = readFileSync(new URL("../DESIGN.md", import.meta.url), "utf8"),
    inStyles = [
      ...styles.matchAll(/#[\da-f]{3,8}\b/gi),
      ...styles.matchAll(/(?<=border-radius: |--(?:box|corner|pane|ends): )[\d.]+(?:px|rem)/g),
      ...styles.matchAll(/(?<=font-size: |--(?:name|title): )[\d.]+(?:px|rem|em)/g),
    ].map(([value]) => value);
  assert.ok(inStyles.length > 30);
  assert.deepEqual(
    [...new Set(inStyles)].filter((value) => !design.includes(value)),
    [],
  );
});

test("only the arc around what Claude works on goes on and on, and not for those who asked for less motion", () => {
  const styles = STYLES.map(styleOf).join("\n"),
    before = styles.slice(0, styles.indexOf("animation: lap")),
    around = [...before.matchAll(/^(\S.*) \{$/gm)].at(-1)?.[1];
  assert.deepEqual(
    styles.match(/[^;{]*\binfinite\b/g)?.map((one) => one.trim()),
    ["animation: lap 2400ms steps(72) infinite"],
  );
  assert.equal(around, "@media (prefers-reduced-motion: no-preference)");
});

test("the tab of the browser says which notebook it is, after how many wait in it", () => {
  assert.equal(titleOf("Work", 3), "(3) Work");
  assert.equal(titleOf("Work", 0), "Work");
  assert.equal(titleOf(null, 3), "(3) Loose threads");
});

test("the icon of the tab has another address each time it changes", () => {
  assert.equal(new Set([null, 1, 2].map(iconOf)).size, 3);
});

test("a density that isn't known is the normal one", () => {
  assert.deepEqual(DENSITIES.map(readDensity), [...DENSITIES]);
  for (const kept of [null, "", "large"]) assert.equal(readDensity(kept), "normal");
});

test("the address brings back what was shown, whatever its name", () => {
  const places: Place[] = [
    { view: "resume", card: null },
    { view: "resume", card: "é & 100%#" },
    { view: "review", session: uuid(1) },
    { view: "projects" },
    { view: "project", project: "a b", card: null },
    { view: "project", project: "a&card=b", card: "ci" },
    { view: "project", project: null, card: null },
    { view: "project", project: null, card: "project=x" },
  ];
  for (const place of places) assert.deepEqual(readPlace(writePlace(place)), place);
  assert.deepEqual(readPlace("#resume&card=%"), { view: "resume", card: null });
  for (const hash of ["", "#", "#card=x", "#other=x", "#projects=x", "#resumes", "#review="])
    assert.deepEqual(readPlace(hash), { view: "projects" }, hash);
});

test("a page that the server has refused asks it again by itself", async (context) => {
  const asked: Refused[] = [];
  class Refused extends EventTarget {
    static CLOSED = 2;
    readyState = Refused.CLOSED;
    constructor() {
      super();
      asked.push(this);
    }
    close(): void {}
  }
  // The page's own module, in what little it needs of a browser.
  const browser = {
    EventSource: Refused,
    document: { visibilityState: "visible", addEventListener() {} },
  };
  Object.assign(globalThis, browser);
  context.mock.timers.enable({ apis: ["setTimeout"] });
  const page = new URL("../web/src/connection.ts", import.meta.url).href;
  const module: unknown = await import(page),
    { connect } = fieldsOf(module);
  assert.ok(typeof connect === "function");
  Reflect.apply(connect, undefined, []);
  for (const count of [1, 2, 3]) {
    assert.equal(asked.length, count);
    asked.at(-1)?.dispatchEvent(new Event("error"));
    assert.equal(asked.length, count);
    context.mock.timers.tick(5000);
  }
});

test("a thread is put between two others, and where a branch ends, at the depth that is wanted", () => {
  // a(b(c) d-closed) e
  const cards = [
      card("a"),
      card("b", ["parent: a"]),
      card("c", ["parent: b"]),
      card("d", ["parent: a", "status: done"]),
      card("e"),
      card("x"),
    ],
    roots = treeOf(cards, [])[0]?.roots ?? [],
    lines = linesOf(rowsOf(unfinished(roots)), () => false).filter(({ id }) => id !== "x");
  assert.deepEqual(
    lines.map(({ id, depth }) => `${id}${depth}`),
    ["a0", "b1", "c2", "e0"],
  );
  const at = (n: number, wanted: number): unknown => {
    const gap = gapAt(lines, n, wanted, roots, "x");
    return gap && [gap.parent, gap.before, gap.depth];
  };
  assert.deepEqual(at(0, 3), [null, "a", 0]);
  assert.deepEqual(at(1, 0), ["a", "b", 1]); // under the one that is open
  // After c: in its branch, in that of b, before the one that doesn't show, or at the root.
  assert.deepEqual(
    [9, 2, 1, 0].map((wanted) => at(3, wanted)),
    [
      ["b", null, 2],
      ["b", null, 2],
      ["a", "d", 1],
      [null, "e", 0],
    ],
  );
  assert.equal(at(4, 0), null); // it is there already: the last of the root
  const whole = linesOf(rowsOf(roots), (id) => id === "a").map(({ id }) => id);
  assert.deepEqual(whole, ["a", "e", "x"]); // folded
  assert.deepEqual([...movedWith(roots, "a")], ["a", "b", "c", "d"]);
  assert.deepEqual(nextTo(roots, "b", "after", "x"), { parent: "a", before: "d" });
  assert.deepEqual(nextTo(roots, "a", "before", "x"), { parent: null, before: "a" });
  assert.deepEqual(nextTo(roots, "a", "after", "e"), { parent: null, before: "x" });
});

test("a thread goes one place up or down among those that show", () => {
  const beside = [card("a"), card("b", ["status: done"]), card("c"), card("d")],
    moved = (id: string): unknown[] => [nudged(beside, id, "up"), nudged(beside, id, "down")];
  assert.deepEqual(moved("a"), [undefined, "d"]);
  assert.deepEqual(moved("c"), ["a", null]);
  assert.deepEqual(moved("d"), ["c", undefined]);
});

test("the links that are offered between two threads are those that make sense", () => {
  const cards = [
    card("a"),
    card("b", ["parent: a", "needs: c"]),
    card("c"),
    card("idea", ["status: idea"]),
    card("over", ["status: done"]),
  ];
  const links = (id: string, other: string): string => linksFor(cards, id, other).join(" ");
  assert.equal(links("a", "c"), "part after before same");
  assert.equal(links("b", "a"), "after before same"); // it is under it already
  assert.equal(links("a", "b"), "same"); // the other is under it
  assert.equal(links("b", "c"), "part same"); // it waits for it already
  assert.equal(links("c", "b"), "part same");
  assert.equal(links("idea", "a"), "part after before note");
  assert.equal(links("a", "over"), "");
  assert.equal(links("a", "a"), "");
  assert.deepEqual(
    cards.map((one) => waitedBy(cards, one).map(({ id }) => id)),
    [[], ["c"], [], [], []],
  );
});
