// The plan of a thread: its steps as they are written on its card, and how far it is.
import { test } from "node:test";
import assert from "node:assert/strict";
import { stepAt, wayOf } from "../src/steps.ts";
import { parse } from "../src/store.ts";

const PLAN = `
- [x] Draw the tree
- [ ] Launch from the page
  Done when the page does all that
  - the panel does
- [-] Split the view
* [ ] Sort the sessions [[sorting]]
- [ ] [[filing]]
- Drop the panel
`;
const NONE = { todo: [], done: [], aside: [] };
const card = (id: string, status: string, plan = "") =>
  parse(`---\ntitle: The ${id}\nstatus: ${status}\n---\n## Steps\n${plan}`, id);

test("each dash is a step, and what is further in says more about it", () => {
  const { steps, stepsAside, todo, notes } = card("web", "active", PLAN);
  assert.deepEqual(steps, [
    { name: "Draw the tree", detail: "", tasks: NONE, done: true, thread: null },
    {
      name: "Launch from the page",
      detail: "Done when the page does all that the panel does",
      tasks: NONE,
      done: false,
      thread: null,
    },
    { name: "Sort the sessions", detail: "", tasks: NONE, done: false, thread: "sorting" },
    { name: "", detail: "", tasks: NONE, done: false, thread: "filing" },
    { name: "Drop the panel", detail: "", tasks: NONE, done: false, thread: null },
  ]);
  assert.deepEqual([stepsAside.map(({ name }) => name), todo, notes], [["Split the view"], [], []]);
});

test("a box under a step is a task of that step, and the rest says more about it", () => {
  const plan = `
- [ ] Launch from the page
  - [ ] Start a session
    - in its folder
  - [x] Go to one
  Done when the page does that
    and no less
\t- [-] Reply from it
    - [ ] Try it
  - [x](https://example.com) says how
- [ ] Sort
`;
  const { steps, todo, done, aside } = card("web", "active", plan);
  assert.deepEqual(steps[0], {
    name: "Launch from the page",
    detail: "Done when the page does that and no less [x](https://example.com) says how",
    tasks: {
      todo: ["Start a session in its folder", "Try it"],
      done: ["Go to one"],
      aside: ["Reply from it"],
    },
    done: false,
    thread: null,
  });
  assert.deepEqual(steps[1]?.tasks, NONE);
  assert.deepEqual([todo, done, aside], [[], [], []]);
});

test("a thread is at its first step that isn't done", () => {
  const web = card("web", "active", PLAN);
  const names = (way = wayOf(web, [web])) => way?.steps.map(({ name }) => name);
  assert.equal(stepAt(wayOf(web, [web]))?.name, "Launch from the page");
  assert.deepEqual(names()?.slice(2, 4), ["Sort the sessions", "filing"]);
  assert.equal(wayOf(card("bare", "active"), []), null);
  assert.equal(stepAt(null), null);
});

test("a step that became a thread is done when that thread is, whatever its box says", () => {
  const plan =
    "- [x] [[sorting]]\n- [ ] File them [[filing]]\n- [x] Gone [[nowhere]]\n- [x] [[web]]";
  const web = card("web", "active", plan),
    done = (...others: ReturnType<typeof card>[]) =>
      wayOf(web, [web, ...others])?.steps.map((step) => step.done);
  assert.deepEqual(done(card("sorting", "active"), card("filing", "done")), [
    false,
    true,
    true, // there is only its box to go by
    true,
  ]);
  const way = wayOf(web, [web, card("sorting", "done"), card("filing", "done")]);
  assert.deepEqual([way?.at, stepAt(way), way?.steps[0]?.name], [4, null, "The sorting"]);
});

test("a step whose thread is set aside is no longer in the plan", () => {
  const web = card("web", "active", "- [x] Draw\n- [ ] [[sorting]]\n- [ ] [[filing]]"),
    way = wayOf(web, [web, card("sorting", "aside"), card("filing", "active")]);
  assert.deepEqual([way?.steps.length, way?.at, stepAt(way)?.name], [2, 1, "The filing"]);
  // Nor is there a plan once nothing is left of it: the thread isn't complete for all that.
  const only = card("only", "active", "- [ ] [[sorting]]");
  assert.equal(wayOf(only, [only, card("sorting", "aside")]), null);
});
