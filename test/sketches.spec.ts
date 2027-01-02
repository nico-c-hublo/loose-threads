// What Claude proposes for a card that was only noted: how it is read, kept and written, and how it is asked for. Claude Code is
// simulated, by a script that notes what it is given.
import { test } from "node:test";
import type { TestContext } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createTabs } from "../src/claude.ts";
import { fieldsOf, listOf } from "../src/json.ts";
import { openNotebook } from "../src/notebook.ts";
import { inside, shorten } from "../src/paths.ts";
import { openSketcher } from "../src/sketching.ts";
import { sketchFor, sketchIn } from "../src/sketches.ts";
import { openStore } from "../src/store.ts";
import { stringsFor } from "../src/strings/index.ts";
import { spotOf, treeOf } from "../src/tree.ts";
import { folder, script, tempHome, until, write } from "./helpers.ts";

const HOME = tempHome(),
  usualPath = process.env["PATH"],
  within = { timeout: 4000 };

const PLAN = {
  question: "The total stays wrong.",
  type: "bug",
  steps: [
    { name: "Find it", detail: "A test fails.", tasks: ["Read `total()`", "Write the test"] },
    { name: "Mend it", detail: "", tasks: [] },
  ],
  todo: ["Tell the support"],
  threads: [],
};

let made = 0;
function book() {
  const root = folder(HOME, `b${++made}`),
    dir = folder(root, ".loose-threads", "threads");
  write(inside(dir, "..", "config.json"), JSON.stringify({ lang: "en", machine: "Mac" }));
  const notebook = openNotebook(root, {}),
    store = openStore(notebook);
  const add = (id: string, front: string, body = ""): void =>
    void write(inside(dir, `${id}.md`), `---\n${front}\n---\n${body && `\n${body}\n`}`);
  const card = (id: string): string => readFileSync(inside(dir, `${id}.md`), "utf8");
  return { root, notebook, store, add, card };
}

test("what Claude answers is cut to what a card can hold", () => {
  const long = "a ".repeat(400),
    sketch = sketchIn({
      question: "Two\nlines [[other]]",
      type: "task",
      steps: [
        { name: "One", tasks: ["Do it", "do IT", "", 3] },
        { name: "one", detail: "Said twice" },
        { name: " " },
        "Two",
        { name: long, detail: long },
      ],
      todo: "Not a list",
      threads: null,
    });
  assert.equal(sketch?.question, "Two lines other");
  assert.equal(sketch.type, null);
  assert.deepEqual(sketch.steps[0], { name: "One", detail: "", tasks: ["Do it"] });
  assert.equal(sketch.steps.length, 2);
  assert.ok((sketch.steps[1]?.name.length ?? 999) <= 121);
  assert.deepEqual([sketch.todo, sketch.threads], [[], []]);
  for (const nothing of [null, "no", {}, { question: "Alone" }, { steps: [{ name: "" }] }])
    assert.equal(sketchIn(nothing), null, JSON.stringify(nothing));
});

test("what the card says already is never proposed again, and only an epic is given threads", () => {
  const { store, add } = book(),
    threads = [{ title: "A part", question: "What is it?" }],
    all = sketchIn({ ...PLAN, threads });
  add("new", "title: New\nstatus: idea");
  add("said", "title: Said\ntype: build", "## Question\n\nWhy?");
  const [fresh, said] = ["new", "said"].map((id) => store.load().find((card) => card.id === id));
  assert.ok(all && fresh && said);
  assert.deepEqual(sketchFor(fresh, false, all), { ...PLAN, threads: [] });
  assert.deepEqual(sketchFor(said, false, all), { ...PLAN, question: "", type: null, threads: [] });
  assert.deepEqual(sketchFor(fresh, true, all), {
    ...{ question: PLAN.question, type: null, steps: [], todo: [], threads },
  });
});

test("what the person keeps is written after what they noted, and taken back", () => {
  const { store, add, card } = book(),
    sketch = sketchIn(PLAN);
  assert.ok(sketch);
  add(
    "ci",
    "title: Total\nstatus: idea\ndate: 2026-12-01",
    "## Notes\n\n- 2026-12-01 · It's wrong",
  );
  const before = card("ci"),
    written = store.putSketch("ci", sketch);
  const [now] = store.load();
  assert.deepEqual([now?.type, now?.status, now?.question], ["bug", "idea", PLAN.question]);
  assert.match(
    card("ci"),
    /- \[ \] Find it\n {2}A test fails\.\n {2}- \[ \] Read `total\(\)`\n {2}- \[ \] Write the test\n- \[ \] Mend it\n/,
  );
  assert.deepEqual(now?.todo, ["Tell the support"]);
  assert.match(card("ci"), /- 2026-12-01 · It's wrong/);
  // Once more, as from another machine: nothing is there twice.
  store.putSketch("ci", sketch);
  assert.equal(card("ci").match(/Find it/g)?.length, 1);
  store.undo(written.map((one) => ({ ...one, after: card("ci") })));
  assert.equal(card("ci"), before);
});

test("the threads of an epic are ideas under it, in their order", () => {
  const { store, add, card } = book(),
    sketch = sketchIn({
      question: "How?",
      threads: [
        { title: "What is first", question: "What is first?" },
        { title: "And then", question: "" },
      ],
    });
  assert.ok(sketch);
  add("big", "title: Big\ntype: epic\nproject: app");
  const inTree = () =>
    spotOf(treeOf(store.load(), [], store.loadThreadOrder()), "big")?.under.map(({ id }) => id);
  const written = store.putSketch("big", sketch),
    under = store.load().filter(({ parent }) => parent === "big");
  assert.deepEqual(
    under.map(({ title, status, question }) => [title, status, question]),
    [
      ["And then", "idea", ""],
      ["What is first", "idea", "What is first?"],
    ],
  );
  assert.deepEqual(inTree(), ["what-is-first", "and-then"]);
  assert.match(card("big"), /How\?/);
  store.undo(written);
  assert.deepEqual(store.loadThreadOrder(), []);
  assert.deepEqual(
    store.load().map(({ id }) => id),
    ["big"],
  );
});

test("a proposal for a card that is gone or closed isn't told", () => {
  const { store, add } = book(),
    sketch = sketchIn(PLAN);
  assert.ok(sketch);
  add("ci", "title: CI");
  add("done", "title: Done\nstatus: done");
  for (const id of ["ci", "done", "gone"])
    store.sketches.change(id, () => ({ is: "ready", at: "1", on: "Mac", wish: "", sketch }));
  assert.deepEqual(Object.keys(store.loadSketches()), ["ci"]);
  write(inside(openNotebook(HOME, {}).sketchesDir, "ci.json"), "{");
  assert.throws(() => openStore(openNotebook(HOME, {})).sketches.load(), /sketches\/ci\.json: /);
});

// A notebook whose card has a folder, and a Claude that answers once the file `go` is there.
function asking(context: TestContext, answer: string) {
  const all = book(),
    bin = folder(all.root, "bin"),
    app = folder(all.root, "app"),
    log = (name: string) => inside(bin, name);
  script(
    log("claude"),
    `pwd > "${log("cwd")}"; printf '%s\\n' "$@" > "${log("args")}"; cat > "${log("told")}"
echo "$CLAUDE_CONFIG_DIR" > "${log("config")}"
while [ ! -e "${log("go")}" ]; do sleep 0.02; done
${answer}`,
  );
  context.after(() => void (process.env["PATH"] = usualPath));
  process.env["PATH"] = `${bin}:${usualPath}`;
  all.add("ci", `title: Wrong total\nstatus: idea\ndir: ${shorten(app)}`, "## Notes\n\n- It is 3");
  const { folderOf } = createTabs({
      notebook: all.notebook,
      store: all.store,
      strings: stringsFor("en").panel,
    }),
    { notebook, store } = all;
  let told = 0;
  const open = () =>
      openSketcher(
        () => ({ notebook, store, folderOf }),
        () => {
          told += 1;
        },
      ),
    sketcher = open();
  context.after(sketcher.stop);
  const read = (name: string): string => readFileSync(log(name), "utf8").trim(),
    kept = () => store.sketches.load().get("ci"),
    isAsked = (): Promise<void> => until(context, () => existsSync(log("config"))),
    go = (): void => void write(log("go"), "");
  return { ...all, app, sketcher, open, read, kept, isAsked, go, told: () => told };
}
const saying = (json: unknown): string => `cat <<'END'\n${JSON.stringify(json)}\nEND`;

test(
  "Claude reads the folder of the thread, can change nothing, and its answer waits",
  within,
  async (context) => {
    const { add, app, card, sketcher, read, kept, isAsked, go, told } = asking(
        context,
        saying({ is_error: false, structured_output: PLAN }),
      ),
      before = card("ci");
    add("other", "title: Another one");
    sketcher.ask("ci", "");
    assert.equal(kept()?.is, "asked");
    await isAsked();
    go();
    await until(context, () => told() > 0);
    const now = kept();
    assert.ok(now?.is === "ready");
    assert.deepEqual(now.sketch, PLAN);
    assert.equal(card("ci"), before);
    assert.equal(read("cwd"), app);
    const args = read("args").split("\n"),
      after = (flag: string): string | undefined => args[args.indexOf(flag) + 1];
    assert.equal(after("--tools"), "Read,Glob,Grep");
    assert.equal(after("--permission-prompts"), "none");
    for (const flag of ["--restricted", "--safe-mode", "--strict-mcp-config"])
      assert.ok(args.includes(flag), flag);
    assert.match(after("--settings") ?? "", /deny.*\.env/);
    assert.match(read("told"), /^The thread: Wrong total\n/);
    assert.match(read("told"), /- Another one\n/);
    assert.match(read("told"), /- It is 3/);
  },
);

test(
  "without a folder of its own, a thread is put in order from its card alone",
  within,
  async (context) => {
    const { add, sketcher, read, kept, isAsked, go } = asking(
      context,
      saying({ structured_output: PLAN }),
    );
    add("ci", "title: A plant\nstatus: idea\ntype: epic");
    go();
    sketcher.ask("ci", "");
    await isAsked();
    const args = read("args").split("\n");
    assert.equal(args[args.indexOf("--tools") + 1], "");
    const schema = fieldsOf(JSON.parse(args[args.indexOf("--json-schema") + 1] ?? ""));
    assert.deepEqual(listOf(schema["required"]), ["question", "threads"]);
    await until(context, () => kept()?.is === "failed"); // what it proposes isn't for an epic
  },
);

test(
  "what goes wrong is kept, and what the person wants otherwise is asked",
  within,
  async (context) => {
    const { store, sketcher, read, kept, go } = asking(
        context,
        saying({ is_error: true, result: "Usage limit" }),
      ),
      sketch = sketchIn(PLAN);
    assert.ok(sketch);
    store.sketches.change("ci", () => ({ is: "ready", at: "1", on: "Mac", wish: "", sketch }));
    go();
    sketcher.ask("ci", "Shorter");
    await until(context, () => kept()?.is === "failed");
    const now = kept();
    assert.ok(now?.is === "failed");
    assert.deepEqual([now.why, now.wish, now.last], ["Usage limit", "Shorter", PLAN]);
    assert.match(read("told"), /What you proposed before:\n[^]*Mend it[^]*otherwise:\nShorter$/);
  },
);

test(
  "one that the person stops is heard no more, and is asked again if they come back",
  within,
  async (context) => {
    const { sketcher, kept, isAsked, go } = asking(context, saying({ structured_output: PLAN }));
    sketcher.ask("ci", "");
    await isAsked();
    const putBack = sketcher.leave("ci");
    assert.equal(kept(), undefined);
    go();
    putBack();
    assert.equal(kept()?.is, "asked");
    await until(context, () => kept()?.is === "ready");
  },
);

test("a server that starts again asks again for what had no answer", within, async (context) => {
  const { store, sketcher, open, kept, isAsked, go } = asking(
    context,
    saying({ structured_output: PLAN }),
  );
  sketcher.ask("ci", "");
  await isAsked();
  sketcher.stop();
  store.sketches.change("far", () => ({ is: "asked", at: "1", on: "Other", wish: "", last: null }));
  go();
  const next = open();
  context.after(next.stop);
  next.goOn();
  await until(context, () => kept()?.is === "ready");
  assert.equal(store.sketches.load().get("far")?.is, "asked"); // another machine was asked for it
});
