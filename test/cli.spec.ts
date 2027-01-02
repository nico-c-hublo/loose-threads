// The commands as they run, in a process of their own.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync, symlinkSync } from "node:fs";
import { delimiter, dirname } from "node:path";
import type { AbsolutePath } from "../src/card.ts";
import { fieldsOf, listOf } from "../src/json.ts";
import { inside, shorten } from "../src/paths.ts";
import {
  folder,
  program,
  said,
  tempHome,
  twoMachines,
  uuid,
  write,
  writeTranscript,
} from "./helpers.ts";

const HOME = tempHome();
let made = 0;
type Book = { root: AbsolutePath; get: (id: string) => string; ids: () => string[] };
// A notebook of its own, whose cards have these lines at their top.
function notebookOf(cards: Record<string, string[]>, lang = "en"): Book {
  const root = folder(HOME, `n${++made}`),
    threads = folder(root, ".loose-threads", "threads"),
    file = (id: string) => inside(threads, `${id}.md`);
  write(inside(root, ".loose-threads", "config.json"), JSON.stringify({ lang }));
  for (const [id, lines] of Object.entries(cards))
    write(file(id), ["---", ...lines, "---", "", "By hand.", ""].join("\n"));
  return {
    root,
    get: (id) => readFileSync(file(id), "utf8"),
    ids: () => readdirSync(threads).map((name) => name.slice(0, -3)),
  };
}
function run(
  { root }: Pick<Book, "root">,
  ...args: string[]
): { out: string; error: string; code: number | null } {
  const { PATH } = process.env;
  const done = spawnSync(process.execPath, [program("loose-threads.js"), ...args], {
    cwd: root,
    env: { PATH, HOME },
    encoding: "utf8",
    timeout: 5000,
  });
  return { out: done.stdout.trimEnd(), error: done.stderr.trimEnd(), code: done.status };
}
const sample = () =>
  notebookOf({
    ci: ['title: "Slow CI"', "status: active", "date: 2026-12-02", "project: app", "priority: 1"],
    cache: ['title: "Cache"', "status: done", "date: 2026-12-01", "parent: ci"],
    "node-26": ['title: "Node 26"', "status: idea", "date: 2026-12-03", "parent: ci"],
    boules: ['title: "Énigme"', "status: paused", "date: 2026-12-04"],
  });

test("tree shows every thread under its parent, with where it stands", () => {
  const book = sample(),
    { out, code } = run(book, "tree");
  assert.equal(code, 0);
  assert.deepEqual(out.split("\n").slice(2), [
    "",
    "app",
    "  ▶ [1] Slow CI  ci",
    "    ✦ Node 26  node-26",
    "    ✓ Cache  cache",
    "",
    "No project",
    "  ‖ Énigme  boules",
  ]);
  assert.match(out, /^Notebook: ~\/n\d+\/\.loose-threads\n/);
  assert.ok(!run(book, "tree", "app").out.includes("Énigme"));
});

test("tree tells a thread that was set aside from one that is done", () => {
  const book = notebookOf({ a: ["title: Move to Jira", "status: aside", "project: app"] });
  const { out } = run(book, "tree");
  assert.match(out, /✓ Done {3}– Set aside/);
  assert.ok(out.endsWith("\n  – Move to Jira  a"));
});

test("tree puts the projects in the person's order", () => {
  const book = notebookOf({ a: ["project: one"], b: ["project: two"], c: ["project: three"] });
  write(inside(book.root, ".loose-threads", "order"), "three\r\n\ngone\ntwo\n");
  const projects = listOf(JSON.parse(run(book, "tree", "--json").out)).map(
    (tree) => fieldsOf(fieldsOf(tree)["project"])["id"],
  );
  assert.deepEqual(projects, ["three", "two", "one"]);
});

test("show says what is around a card, then the card as it is written", () => {
  const book = sample();
  run(book, "needs", "ci", "node-26");
  const { out } = run(book, "show", "node");
  assert.deepEqual(out.split("\n\n---\n")[0]?.split("\n"), [
    `~/n${made}/.loose-threads/threads/node-26.md`,
    "app › Slow CI",
    "Needed by",
    "  ▶ [1] Slow CI  ci",
  ]);
  assert.ok(out.endsWith(book.get("node-26").trimEnd()));
});

test("show says in which thread one was done, and what was done in one", () => {
  const book = notebookOf({
      web: ["title: Web page", "status: active"],
      links: ["title: Link the cards", "status: done", "done-in: web"],
    }),
    around = (name: string) =>
      run(book, "show", name).out.split("\n\n---\n")[0]?.split("\n").slice(2);
  assert.deepEqual(around("links"), ["Done in", "  ▶ Web page  web"]);
  assert.deepEqual(around("web"), ["Done here", "  ✓ Link the cards  links"]);
  const shown = fieldsOf(JSON.parse(run(book, "show", "links", "--json").out));
  assert.deepEqual(
    listOf(shown["doneIn"]).map((one) => fieldsOf(one)["id"]),
    ["web"],
  );
});

test("what is read can be had as JSON", () => {
  const book = sample(),
    json = (...args: string[]): unknown => JSON.parse(run(book, ...args, "--json").out);
  const [app] = listOf(json("tree")),
    [root] = listOf(fieldsOf(app)["roots"]);
  assert.equal(fieldsOf(fieldsOf(app)["project"])["id"], "app");
  assert.deepEqual(
    [fieldsOf(root)["id"], fieldsOf(root)["priority"], listOf(fieldsOf(root)["under"]).length],
    ["ci", 1, 2],
  );
  assert.deepEqual(
    listOf(json("search", "enigme")).map((found) => fieldsOf(found)["id"]),
    ["boules"],
  );
  assert.deepEqual(json("search", "unheard", "of"), []);
  const shown = fieldsOf(json("show", "cache"));
  assert.equal(fieldsOf(shown["card"])["status"], "done");
  assert.equal(listOf(shown["above"]).length, 1);
});

test("a command changes the card and says how it is now", () => {
  const book = sample();
  assert.equal(
    run(book, "move", "enigme", "--under", "Slow CI").out,
    "“Énigme” is now in: app › Slow CI",
  );
  assert.match(book.get("boules"), /^parent: ci$/m);
  assert.equal(
    run(book, "move", "boules.md", "--project", "none").out,
    "“Énigme” is now in: No project",
  );
  assert.doesNotMatch(book.get("boules"), /parent|project/);
  assert.equal(
    run(book, "needs", "ci", "cache", "node-26").out,
    "“Slow CI” needs: “Cache”, “Node 26”",
  );
  assert.equal(run(book, "needs", "ci", "none").out, "“Slow CI” needs nothing.");
  assert.equal(
    run(book, "priority", "boules", "1").out,
    "“Énigme” is priority 1, instead of “Slow CI”.",
  );
  assert.equal(run(book, "priority", "boules", "none").out, "“Énigme” is no longer a priority.");
  assert.equal(run(book, "type", "ci", "build").out, "“Slow CI” is a build.");
  assert.match(book.get("ci"), /^type: build$/m);
  assert.equal(
    fieldsOf(fieldsOf(JSON.parse(run(book, "show", "ci", "--json").out))["card"])["type"],
    "build",
  );
  assert.equal(run(book, "type", "ci", "bug").out, "“Slow CI” is a bug.");
  assert.match(book.get("ci"), /^type: bug$/m);
  assert.equal(run(book, "type", "ci", "epic").out, "“Slow CI” is an epic.");
  assert.match(book.get("ci"), /^type: epic$/m);
  assert.equal(run(book, "type", "ci", "none").out, "“Slow CI” is an exploration.");
  assert.doesNotMatch(book.get("ci"), /^type/m);
  assert.match(
    run(book, "idea", "Two  words", "more").out,
    /^Idea noted: “Two words more”\. ~\/.*two-words-more\.md$/,
  );
  assert.ok(book.ids().includes("two-words-more"));
});

test("a past session goes on a card, which takes its date only if it is the latest", () => {
  const book = sample(),
    [first, second] = [uuid(71), uuid(72)] as const,
    here = folder(book.root, "app"),
    about = { type: "custom-title", customTitle: "Why is CI slow" };
  writeTranscript(inside(HOME, ".claude"), here, first, [said("user", "Why?", here), about]);
  writeTranscript(inside(HOME, ".claude"), here, second, [
    said("user", "Before", here, { timestamp: "2026-11-30T12:00:00Z" }),
  ]);
  assert.equal(
    run(book, "session", "ci", first).out,
    "The session “Why is CI slow”, of 2026-12-20, is now on “Slow CI”.",
  );
  assert.equal(run(book, "session", "Slow CI", second).code, 0);
  const text = book.get("ci"),
    lines = text.split("\n").filter((line) => line.startsWith("- 20"));
  assert.match(text, /^date: 2026-12-20$/m);
  assert.match(text, /^By hand\.$/m);
  assert.deepEqual(
    lines.map((line) => line.replace(/ · [^·]* · /, " · machine · ")),
    [
      `- 2026-12-20 · machine · Why is CI slow · \`${first}\` · ${shorten(here)}`,
      `- 2026-11-30 · machine · Slow CI · \`${second}\` · ${shorten(here)}`, // it had no title
    ],
  );

  for (const [id, called] of [
    [first, "Why is CI slow"],
    [second, second],
  ] as const) {
    const { error, code } = run(book, "session", "cache", id);
    assert.equal(code, 1);
    assert.ok(error.includes(`“${called}” is already on “Slow CI”`), error);
  }
  assert.doesNotMatch(book.get("cache"), /Sessions/);
});

test("what can't be done is refused with the reason, and changes nothing", () => {
  const book = sample(),
    before = book.ids().map(book.get);
  for (const [args, why] of [
    [["move", "ci", "--under", "cache"], /under itself/],
    [["needs", "ci", "ci"], /wait for each other/],
    [["show", "nowhere"], /nothing here is called “nowhere”/],
    [["show", "c"], /“c” could be any of 2: ci, cache/],
    [["move", "ci", "--project", "new"], /no project is called “new”.*\.loose-threads\/projects\//],
    [["priority", "cache", "2"], /done/],
    [["session", "ci", uuid(99)], /no session of this notebook has the id/],
    [["tree", "--colour"], /--colour/],
    // These say how the commands are written.
    [["needs", "ci"], /^loose-threads needs/m],
    [["priority", "ci", "4"], /^loose-threads priority/m],
    [["type", "ci", "umbrella"], /^loose-threads type/m],
    [["type", "ci"], /^loose-threads type/m],
    [["session", "ci"], /^loose-threads session/m],
    [["move", "ci"], /^loose-threads move/m],
    [["move", "ci", "--under", "cache", "--project", "app"], /^loose-threads move/m],
    [["idea", " "], /^loose-threads idea/m],
    [["idea", "x", "--json"], /^loose-threads idea/m],
    [["toString"], /^loose-threads tree/m],
  ] as const) {
    const { out, error, code } = run(book, ...args);
    assert.deepEqual([out, code], ["", 1], args.join(" "));
    assert.match(error, why);
  }
  assert.deepEqual(book.ids().map(book.get), before);
});

test("the commands speak the notebook's language, and see its cards only", () => {
  sample();
  const book = notebookOf({ seule: ["title: Seule"] }, "fr"),
    { out, code } = run(book, "--help");
  assert.equal(code, 0);
  assert.match(out, /ouvrir le panneau/);
  assert.deepEqual(run(book, "tree").out.split("\n").slice(3), ["Hors projet", "  ▶ Seule  seule"]);
  assert.equal(run(book, "show", "ci").error, "Ça n'a pas marché : rien ici ne s'appelle « ci »");
});

// Claude Code puts the folder bin/ of a mod on the PATH of its Bash. For their own terminal, the person makes a link.
test("the command runs by its name, from the folder of the program or through a link", () => {
  const { root } = sample(),
    linked = folder(HOME, "linked");
  symlinkSync(program("loose-threads"), inside(linked, "loose-threads"));
  for (const bin of [dirname(program("loose-threads")), linked]) {
    const PATH = [bin, dirname(process.execPath), "/usr/bin", "/bin"].join(delimiter),
      done = spawnSync("loose-threads", ["tree", "app"], {
        cwd: root,
        env: { PATH, HOME },
        encoding: "utf8",
        timeout: 5000,
      });
    assert.match(done.stdout, /Slow CI/, `${bin}: ${done.stderr}`);
  }
});

test("sync exchanges the cards now, or says why it can't", () => {
  const { mac, far } = twoMachines(inside(HOME, "machines"), "---\ntitle: CI\n---\n"),
    there = inside(far, ".loose-threads", "threads", "ci.md");
  write(inside(mac, ".loose-threads", "threads", "ci.md"), "---\ntitle: Slow CI\n---\n");
  for (const root of [mac, far])
    assert.equal(run({ root }, "sync").out, "The notebook is synchronized.");
  assert.match(readFileSync(there, "utf8"), /Slow CI/);
  const { error, code } = run(notebookOf({}), "sync");
  assert.match(error, /isn't a git repository/);
  assert.equal(code, 1);
  assert.equal(run({ root: mac }, "sync", "--json").code, 1);
});
