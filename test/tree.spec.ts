import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import type { AbsolutePath, Card } from "../src/card.ts";
import { openNotebook } from "../src/notebook.ts";
import { inside, shorten } from "../src/paths.ts";
import { openStore, parse } from "../src/store.ts";
import type { Store } from "../src/store.ts";
import { allUnder, prioritiesOf, treeOf, wouldLoop } from "../src/tree.ts";
import type { TreeNode } from "../src/tree.ts";
import { folder, tempHome, write } from "./helpers.ts";

const HOME = tempHome();
let made = 0;
// A notebook of its own, whose cards have these lines at their top.
function notebookOf(cards: Record<string, string[]>): { store: Store; root: AbsolutePath } {
  const root = folder(HOME, `n${++made}`);
  folder(root, ".loose-threads");
  const notebook = openNotebook(root, {});
  for (const [id, lines] of Object.entries(cards))
    write(inside(notebook.dir, `${id}.md`), text(id, lines));
  return { store: openStore(notebook), root };
}
const text = (id: string, lines: string[]) =>
  ["---", `title: "${id}"`, "mine: kept", ...lines, "---", "", "By hand.", ""].join("\n");
const get = (store: Store, id: string) => readFileSync(store.pathOf(id), "utf8");

// "project: root(child child(grandchild))", a line for each project.
const drawn = ({ card, under }: TreeNode): string =>
  card.id + (under.length ? `(${under.map(drawn).join(" ")})` : "");
const treeIn = (store: Store): string[] =>
  treeOf(
    store.load().toSorted((a, b) => a.id.localeCompare(b.id)),
    store.loadProjects(),
    store.loadThreadOrder(),
  ).map(({ project, roots }) => `${project?.title ?? "-"}: ${roots.map(drawn).join(" ")}`.trim());

test("a card says its project, its parent, what it needs and its priority", () => {
  const links = ({ project, parent, needs, priority }: Card) => [project, parent, needs, priority];
  assert.deepEqual(
    links(parse(text("a", ["project: p", "parent: b", "needs: c, d", "priority: 2"]), "a")),
    ["p", "b", ["c", "d"], 2],
  );
  assert.deepEqual(links(parse(text("a", ['needs: [c, "d"]', "priority: 4"]), "a")), [
    null,
    null,
    ["c", "d"],
    null,
  ]);
  assert.deepEqual(links(parse(text("a", ["project:", "parent:", "needs:", "priority:"]), "a")), [
    null,
    null,
    [],
    null,
  ]);
});

test("a card says that its thread is a build, a bug or an epic, and is an exploration otherwise", () => {
  const { store } = notebookOf({ a: [], b: ["type: build"], c: ["type: epic"], d: ["type: x"] });
  const types = () =>
    Object.fromEntries(store.load().map((card): [string, Card["type"]] => [card.id, card.type]));
  assert.deepEqual(types(), { a: null, b: "build", c: "epic", d: null });
  store.setType("a", "build");
  store.undo(store.setType("c", null));
  store.setType("b", null);
  assert.deepEqual(types(), { a: "build", b: null, c: "epic", d: null });
  assert.equal(get(store, "a"), text("a", ["type: build"]));
  assert.equal(get(store, "b"), text("b", []));
  store.setType("d", "bug");
  assert.equal(types()["d"], "bug");
});

test("a card that still says task is a build, and is only written again when its type changes", () => {
  const { store } = notebookOf({ a: ["type: task"] });
  assert.equal(store.load()[0]?.type, "build");
  store.setStatus("a", "paused");
  assert.match(get(store, "a"), /^type: task$/m);
  store.setType("a", "build");
  assert.match(get(store, "a"), /^type: build$/m);
});

test("a tree has every project, and a card is in the one of its parent", () => {
  const { store } = notebookOf({
    a: ["project: loose-threads"],
    b: ["parent: a"],
    c: ["parent: b", "project: ignored"],
    d: ["project: homelab"],
    e: [],
  });
  assert.deepEqual(treeIn(store), ["loose-threads: a(b(c))", "homelab: d", "-: e"]);
  assert.equal(store.addProject({ title: "Loose threads" }), "loose-threads");
  store.addProject({ title: "Nothing yet" });
  assert.deepEqual(treeIn(store).toSorted(), [
    "-: e",
    "Loose threads: a(b(c))",
    "Nothing yet:",
    "homelab: d",
  ]);
});

test("a card whose parent is gone, or that is under itself, is at the root and keeps its lines", () => {
  const { store } = notebookOf({
    gone: ["parent: nowhere", "project: p"],
    x: ["parent: y"],
    y: ["parent: x"],
    z: ["parent: y"],
    self: ["parent: self"],
  });
  assert.deepEqual(treeIn(store), ["p: gone", "-: self x y(z)"]);
  store.setStatus("gone", "paused");
  assert.equal(
    get(store, "gone"),
    text("gone", ["parent: nowhere", "project: p", "status: paused"]),
  );
});

test("moving a card changes where it is, and nothing else", () => {
  const { store } = notebookOf({
    a: ["project: p"],
    b: ["project: q", "branch: fix/x"],
    c: ["parent: b"],
  });
  store.move("b", { parent: "a" });
  assert.equal(get(store, "b"), text("b", ["branch: fix/x", "parent: a"]));
  assert.equal(get(store, "c"), text("c", ["parent: b"]));
  assert.deepEqual(treeIn(store), ["p: a(b(c))"]);
  store.move("c", { parent: "a" });
  assert.equal(get(store, "c"), text("c", ["parent: a"]));
  store.move("b", { project: "p" });
  assert.equal(get(store, "b"), text("b", ["branch: fix/x", "project: p"]));
  store.move("b", { project: null });
  assert.equal(get(store, "b"), text("b", ["branch: fix/x"]));
  assert.deepEqual(treeIn(store), ["p: a(c)", "-: b"]);
});

test("a card that was moved can go back to where it was", () => {
  const { store } = notebookOf({
      a: ["project: p"],
      b: ["parent: a", "branch: x"],
      c: ["project: q"],
    }),
    before = [get(store, "b"), get(store, "c")];
  const moves = [store.move("c", { parent: "b" }), store.move("b", { project: "p" })];
  assert.deepEqual(treeIn(store), ["p: a b(c)"]);
  for (const written of moves) store.undo(written);
  assert.deepEqual([get(store, "b"), get(store, "c")], before);
});

test("the threads that are beside one another stay in the order of the person, the new ones first", () => {
  const { store, root } = notebookOf({
      a: ["date: 2026-12-05"],
      b: ["date: 2026-12-04"],
      c: ["date: 2026-12-03"],
      d: ["parent: b", "date: 2026-12-03"],
      e: ["parent: b", "date: 2026-12-02"],
    }),
    file = inside(root, ".loose-threads", "thread-order");
  assert.equal(existsSync(file), false);
  // All are written down as they were seen: the latest first.
  const first = store.arrange("c", { before: "b" });
  assert.equal(readFileSync(file, "utf8"), "a\nc\nb\n");
  assert.deepEqual(treeIn(store), ["-: a c b(d e)"]);
  const second = store.arrange("d", { after: "e" });
  assert.deepEqual(treeIn(store), ["-: a c b(e d)"]);
  assert.throws(first, /has changed since/);
  second();
  assert.deepEqual(treeIn(store), ["-: a c b(d e)"]);
  store.arrange("a", { before: null });
  write(store.pathOf("new"), text("new", []));
  assert.deepEqual(treeIn(store), ["-: new c b(d e) a"]);
  // Where it goes, one that is given no place is a new one.
  store.move("a", { parent: "b" });
  store.arrange("a", null);
  assert.deepEqual(treeIn(store), ["-: new c b(a d e)"]);
  for (const at of [{ before: "d" }, { after: "gone" }])
    assert.throws(() => store.arrange("c", at), /isn't beside/);
});

test("a thread comes after another: it goes beside it, and needs it", () => {
  const { store } = notebookOf({
    a: ["project: p"],
    b: ["parent: a"],
    c: ["project: q", "needs: a"],
    d: [],
  });
  const written = store.link("c", "b", "after");
  assert.equal(get(store, "c"), text("c", ["needs: a, b", "parent: a"]));
  store.link("d", "b", "before");
  assert.equal(get(store, "d"), text("d", ["parent: a"]));
  assert.equal(get(store, "b"), text("b", ["parent: a", "needs: d"]));
  // Each would wait for the other.
  assert.throws(() => store.link("c", "d", "before"), /wait for each other/);
  assert.throws(() => store.link("a", "b", "after"), /under itself/);
  store.undo(written);
  assert.equal(get(store, "c"), text("c", ["project: q", "needs: a"]));
});

test("a move that makes no sense is refused, and writes nothing", () => {
  const { store } = notebookOf({ a: [], b: ["parent: a"], c: ["parent: b"] });
  assert.throws(() => store.move("a", { parent: "a" }), /under itself/);
  assert.throws(() => store.move("a", { parent: "c" }), /under itself/);
  assert.throws(() => store.move("a", { parent: "nowhere" }), /no such card: nowhere/);
  assert.throws(() => store.move("a", { project: "p\nstatus: done" }), /no such project/);
  assert.equal(get(store, "a"), text("a", []));
  assert.equal(wouldLoop(store.load(), "parent", "a", "c"), true);
  assert.equal(wouldLoop(store.load(), "parent", "c", "a"), false);
});

test("all that is under a card is known, however far down, even in a loop", () => {
  const { store } = notebookOf({
    a: [],
    b: ["parent: a"],
    c: ["parent: b"],
    d: ["parent: gone"],
    e: ["parent: f"],
    f: ["parent: e"],
  });
  const under = (id: string) => allUnder(store.load(), id).map((card) => card.id);
  assert.deepEqual(under("a").toSorted(), ["b", "c"]);
  assert.deepEqual([under("c"), under("d"), under("e")], [[], [], ["f"]]);
});

test("cards can't wait for each other", () => {
  const { store } = notebookOf({ a: [], b: ["needs: gone"], c: [], "d, e": [] });
  store.setNeeds("a", ["b", "c", "b"]);
  assert.equal(get(store, "a"), text("a", ["needs: b, c"]));
  assert.throws(() => store.setNeeds("c", ["a"]), /wait for each other/);
  assert.throws(() => store.setNeeds("c", ["nowhere"]), /no such card/);
  assert.throws(() => store.setNeeds("c", ["d, e"]), /comma/);
  store.setNeeds("b", ["gone", "c"]); // the one that went away was there already
  assert.equal(get(store, "b"), text("b", ["needs: gone, c"]));
  store.setNeeds("a", []);
  assert.equal(get(store, "a"), text("a", []));
});

test("each of the three places has one card, and a closed one leaves it", () => {
  const { store } = notebookOf({ a: ["priority: 1"], b: ["priority: 2"], c: [] });
  const places = () => prioritiesOf(store.load()).map((card) => card?.id ?? null);
  assert.deepEqual(places(), ["a", "b", null]);
  store.setPriority("c", 1);
  assert.deepEqual(places(), ["c", "b", null]);
  assert.equal(get(store, "a"), text("a", []));
  store.setStatus("b", "done");
  assert.deepEqual(places(), ["c", null, null]);
  assert.throws(() => store.setPriority("b", 1), /done/);
  store.setPriority("a", 2);
  store.setStatus("b", "active"); // too late: its place was taken
  assert.deepEqual(places(), ["c", "a", null]);
  store.setPriority("c", null);
  assert.deepEqual(places(), [null, "a", null]);
  store.setStatus("a", "aside");
  assert.deepEqual(places(), [null, null, null]);
  assert.throws(() => store.setPriority("a", 1), /set aside/);
});

test("a done card can say in which other it was done, as long as it is done", () => {
  const { store } = notebookOf({
      idea: ["status: idea", "parent: web"],
      web: [],
      byHand: ["status: paused", "done-in: web"], // it isn't done: that says nothing
      lost: ["status: done", "done-in: gone"],
    }),
    doneIn = () => Object.fromEntries(store.load().map((card) => [card.id, card.doneIn])),
    before = get(store, "idea");
  assert.deepEqual(doneIn(), { idea: null, web: null, byHand: null, lost: "gone" });
  const written = store.finishIn("idea", "web"),
    finished = text("idea", ["status: done", "parent: web", "done-in: web"]);
  assert.equal(get(store, "idea"), finished);
  assert.equal(doneIn()["idea"], "web");
  store.undo(written);
  assert.equal(get(store, "idea"), before);
  // Whatever it becomes next, it is no longer done there.
  for (const change of [
    () => store.goOn("idea"),
    () => store.setStatus("idea", "aside"),
    () => store.setStatus("idea", "done"),
  ]) {
    store.finishIn("idea", "web");
    change();
    assert.doesNotMatch(get(store, "idea"), /done-in/);
  }
});

test("a card can't be done in itself, in one that is gone, nor in one that was done in it", () => {
  const { store } = notebookOf({ a: [], b: ["status: done", "done-in: a"], c: [] });
  store.finishIn("c", "b");
  assert.throws(() => store.finishIn("a", "a"), /can't be done in/);
  assert.throws(() => store.finishIn("a", "c"), /each would be done in the other/);
  assert.throws(() => store.finishIn("a", "nowhere"), /no such card: nowhere/);
  assert.equal(get(store, "a"), text("a", []));
});

test("a place that was taken can be given back, to both cards or to none", () => {
  const lines = {
    a: ["priority: 1", "branch: x"],
    b: ["priority: 2"],
    c: ["status: done", "priority: 1"],
  };
  const { store } = notebookOf(lines);
  const all = () => Object.keys(lines).map((id) => get(store, id)),
    before = all();
  const written = store.setPriority("b", 1);
  assert.deepEqual(all(), [
    text("a", ["branch: x"]),
    text("b", ["priority: 1"]),
    text("c", ["status: done"]),
  ]);
  const given = get(store, "a");
  store.setPriority("a", 3);
  assert.throws(() => store.undo(written), /"a" has changed since/);
  assert.equal(get(store, "b"), text("b", ["priority: 1"]));
  write(store.pathOf("a"), given);
  store.undo(written);
  assert.deepEqual(all(), before);
});

test("of two cards written in the same place, the latest has it", () => {
  const { store } = notebookOf({
    old: ["priority: 1", "date: 2026-12-01"],
    new: ["priority: 1", "date: 2026-12-02"],
  });
  assert.deepEqual(
    prioritiesOf(store.load()).map((card) => card?.id ?? null),
    ["new", null, null],
  );
});

test("a link taken from a card keeps its Windows line ends, and its last line", () => {
  const { store } = notebookOf({ a: [], b: [] });
  const only = "---\r\nparent: b\r\n---\r\n\r\nBy hand.\r\n";
  write(store.pathOf("a"), only);
  store.setPriority("a", 3);
  store.setPriority("a", null);
  assert.equal(get(store, "a"), only);
  store.move("a", { project: null });
  assert.equal(get(store, "a"), "---\r\n---\r\n\r\nBy hand.\r\n");
  store.move("a", { parent: "b" });
  assert.equal(get(store, "a"), only);
});

test("a project is a file beside the cards, without the folders of another notebook", () => {
  const { store, root } = notebookOf({}),
    app = shorten(folder(root, "app")),
    other = shorten(HOME),
    file = inside(root, ".loose-threads", "projects", "mods.md");
  assert.equal(existsSync(inside(file, "..")), false);
  assert.deepEqual(store.loadProjects(), []);
  store.addProject({ title: "Mods", dirs: [app, other], description: "Mods\n\nand skills" });
  assert.equal(
    readFileSync(file, "utf8"),
    `---\ntitle: "Mods"\ndirs: ${app}, ${other}\n---\n\nMods\n\nand skills\n`,
  );
  assert.deepEqual(store.loadProjects(), [
    { id: "mods", title: "Mods", dirs: [app], description: "Mods\n\nand skills" },
  ]);
  assert.equal(store.addProject({ title: "Mods" }), "mods-2");
});
