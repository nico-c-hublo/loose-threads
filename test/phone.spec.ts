// The notebook at its address for a phone, outside this computer. The program in front, which asks who is there, is
// simulated by the headers that it adds.
import { test } from "node:test";
import type { TestContext } from "node:test";
import assert from "node:assert/strict";
import { createServer, request } from "node:http";
import { basename } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { existsSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { openSessionsOf, transcriptOf } from "../src/claude-files.ts";
import { today } from "../src/dates.ts";
import { messageOf } from "../src/errors.ts";
import { fieldsOf } from "../src/json.ts";
import { openNotebook, saveSettings } from "../src/notebook.ts";
import { inside, shorten } from "../src/paths.ts";
import { SECRET, USER, phoneSecretOf, phoneSecretPath } from "../src/phone.ts";
import { hostOf } from "../src/served.ts";
import type { Served } from "../src/served.ts";
import { openServer } from "../src/server.ts";
import { configIn } from "../src/settings.ts";
import { SHOWS, isHeard, shownAs } from "../src/snapshot.ts";
import { stringsFor } from "../src/strings/index.ts";
import type { Snapshot } from "../src/snapshot.ts";
import {
  NEW_PANE,
  fakeRex,
  folder,
  freePort,
  goingOn,
  listenTo,
  script,
  tempHome,
  until,
  uuid,
  write,
  writeOpen,
  writeTranscript,
} from "./helpers.ts";

const HOME = tempHome(),
  within = { timeout: 5000 };
const ADDRESS = "https://threads.example.net",
  HOST = "threads.example.net";

type Sent = { method?: string; body?: unknown; headers?: Record<string, string> };
type Got = Record<"location" | "etag", string | undefined> & {
  status: number | undefined;
  text: string;
};
const ask = (port: number, path: string, { method = "GET", body, headers = {} }: Sent = {}) =>
  new Promise<Got>((resolve, reject) => {
    const how = { port, path, method, host: "127.0.0.1", headers, agent: false }; // the server may start again
    const sent = request(how, (response) => {
      let text = "";
      response.setEncoding("utf8").on("data", (chunk: string) => (text += chunk));
      response.on("end", () =>
        resolve({
          ...{ status: response.statusCode, text },
          ...{ location: response.headers.location, etag: response.headers.etag },
        }),
      );
    });
    sent.on("error", reject).end(body === undefined ? "" : JSON.stringify(body));
  });

// Two notebooks, and only the first has an address for a phone.
type Chosen = { beat?: number; sessions?: boolean };
let made = 0;
async function served(context: TestContext, { beat, sessions = false }: Chosen = {}) {
  const root = folder(HOME, `n${++made}`),
    page = folder(root, "page"),
    door = await freePort(),
    port = await freePort();
  const [book, other] = ["mine", "other"].map((name) => {
    const home = folder(root, name, ".loose-threads");
    const phone = { address: ADDRESS, user: "ana", listen: `127.0.0.1:${door}`, sessions };
    write(
      inside(home, "config.json"),
      JSON.stringify({
        ...{ lang: "en", machine: "Server", name: `${name} ${made}`, claudeConfigDir: ".claude" },
        ...(name === "mine" && { phone }),
      }),
    );
    write(inside(home, "threads", "ci.md"), `---\ntitle: ${name}\n---\n`);
    const notebook = openNotebook(inside(home, ".."), {});
    folder(openSessionsOf(notebook.claudeDir)); // Claude Code was there before: the server watches it from the start
    return notebook;
  });
  assert.ok(book && other);
  write(inside(page, "index.html"), "the page");
  write(inside(page, "phone", "index.html"), "the phone's page");
  write(inside(page, "phone", "manifest.webmanifest"), "{}");
  write(inside(page, "phone", "assets", "a.js"), "1;");
  const all: Served[] = [book, other].map((notebook) => ({
    ...{ home: notebook.home, ok: true, notebook },
  }));
  const open = () =>
    openServer({ served: () => servedNow(all), page, port, ...(beat && { beat }) });
  let server = await open();
  context.after(() => server.close());
  const restart = async (): Promise<void> => {
    server.close();
    server = await open();
  };
  const letIn = { host: HOST, [SECRET]: phoneSecretOf(), [USER]: "ana" },
    shows = { [SHOWS]: shownAs(shorten(book.home)) };
  const get = (path: string, headers: Record<string, string> = letIn) =>
    ask(door, path, { headers });
  const post = (path: string, body: unknown, more: Record<string, string> = {}) =>
    ask(door, path, {
      method: "POST",
      body,
      headers: { ...letIn, ...shows, origin: ADDRESS, ...more },
    });
  const cards = (): string[] => readdirSync(book.dir).toSorted();
  const card = (id: string): string => readFileSync(inside(book.dir, `${id}.md`), "utf8");
  return { book, other, door, port, letIn, get, post, cards, card, restart };
}
// As the list of the notebooks is read: each time, with the settings of then.
const servedNow = (all: Served[]): Served[] =>
  all.map((one) => {
    if (!one.ok) return one;
    const { home } = one;
    try {
      return { home, ok: true, notebook: openNotebook(inside(home, ".."), {}) };
    } catch (error) {
      return { home, ok: false, why: messageOf(error) };
    }
  });

test("only who the program in front has let in sees the notebook", within, async (context) => {
  const { get, letIn } = await served(context);
  assert.equal((await get("/phone/")).text, "the phone's page");
  for (const wrong of [
    { [SECRET]: "" },
    { [SECRET]: `${phoneSecretOf()}x` },
    { [USER]: "" },
    { [USER]: "bob" },
    { [USER]: "ana, bob" },
    { host: "other.example.net" },
    { host: "127.0.0.1" },
  ]) {
    const { status, text } = await get("/phone/", { ...letIn, ...wrong });
    assert.deepEqual([status, text], [403, ""], JSON.stringify(wrong));
  }
  for (const missing of [SECRET, USER]) {
    const headers = Object.fromEntries(Object.entries(letIn).filter(([name]) => name !== missing));
    assert.equal((await get("/phone/news", headers)).status, 403, missing);
  }
});

test(
  "nothing that opens a session, nor the settings, can be asked from a phone",
  within,
  async (context) => {
    const { get, post, book } = await served(context),
      config = readFileSync(inside(book.home, "config.json"), "utf8");
    for (const path of [
      ...["/index.html", "/api/events", "/api/news", "/api/notebook", "/icon.svg"],
      ...["/assets/a.js", "/phone/../api/news", "/phone/%2e%2e/api/news"],
    ])
      assert.equal((await get(path)).status, 404, path);
    const doing = { card: "ci", name: "New", session: "x", title: "T", prompt: "Go", at: 1 };
    for (const what of [
      "prepare",
      "send",
      "settings",
      "show",
      "start",
      "edit",
      "order",
      "file",
      "idea",
      "sync",
    ])
      assert.equal((await post(`/api/${what}`, doing)).status, 404, what);
    assert.equal(readFileSync(inside(book.home, "config.json"), "utf8"), config);
  },
);

test("a phone is led to its own page, and only gets its files", within, async (context) => {
  const { get, door, port, book } = await served(context);
  for (const path of ["/", "/phone", "/phone/sign-in"]) {
    const { status, location } = await get(path);
    assert.deepEqual([status, location], [302, "/phone/"], path);
  }
  assert.equal((await get("/phone/assets/a.js")).text, "1;");
  for (const path of ["/phone/../index.html", "/phone/%2e%2e/index.html", "/phone/assets/../../a"])
    assert.notEqual((await get(path)).status, 200, path);
  // It can be tried here too, where nobody has to be let in.
  const here = { headers: { host: `${hostOf(book)}:${port}` } };
  assert.equal((await ask(port, "/phone/", here)).text, "the phone's page");
  assert.equal((await ask(port, "/", here)).text, "the page");
  // The address outside leads nowhere on the port of this computer, nor the other way round.
  assert.equal((await ask(port, "/", { headers: { host: HOST } })).status, 403);
  assert.equal((await ask(door, "/", here)).status, 403);
});

test(
  "a phone is told that something is new as it happens, and nothing of what it is",
  within,
  async (context) => {
    const { book, door, letIn, get } = await served(context),
      { heard, type, until } = await listenTo(context, {
        port: door,
        path: "/phone/events",
        headers: letIn,
      });
    assert.equal(type, "text/event-stream");
    await until(() => heard.length === 1);
    const etag = heard[0] ?? "";
    assert.equal((await get("/phone/news", { ...letIn, "if-none-match": etag })).status, 304);
    write(inside(book.dir, "new.md"), "---\ntitle: Something new\n---\n");
    await until(() => heard.length > 1);
    assert.match(heard.at(-1) ?? "", /^"[\w-]+ \d+"$/);
    assert.notEqual(heard.at(-1), etag);
    const { status, text } = await get("/phone/news", { ...letIn, "if-none-match": etag });
    assert.equal(status, 200);
    assert.match(text, /Something new/);
  },
);

test("a phone hears from the server even when nothing is new", within, async (context) => {
  const { door, letIn } = await served(context, { beat: 30 }),
    { heard, until } = await listenTo(context, {
      port: door,
      path: "/phone/events",
      headers: letIn,
    });
  await until(() => heard.length > 3);
  assert.equal(new Set(heard).size, 1);
});

test("a phone is told nothing of the computer", within, async (context) => {
  const { book, get, port } = await served(context),
    id = "3b5452ce-1e8d-42d8-bc86-000000000001",
    root = shorten(inside(book.home, "..")), // what is outside is never shown
    config = inside(book.home, "config.json");
  write(
    config,
    JSON.stringify({
      ...fieldsOf(JSON.parse(readFileSync(config, "utf8"))),
      ...{ claudeCommand: "TOKEN=s3cret claude", lang: "fr" },
    }),
  );
  write(
    inside(book.dir, "ci.md"),
    [
      ...[
        "---",
        "title: Slow CI",
        `dir: ${root}/the-folder`,
        "branch: the-branch",
        "project: app",
        "---",
      ],
      ...[
        "",
        "## Sessions",
        "",
        `- 2026-12-28 · Mac · Look at it · \`${id}\` · ${root}/the-session`,
        "",
      ],
    ].join("\n"),
  );
  write(inside(book.projectsDir, "app.md"), `---\ntitle: App\ndirs: ${root}/the-project\n---\n`);
  write(inside(book.dir, "new.md"), "---\ntitle: New\n---\n"); // told once the server has seen it
  const here = { headers: { host: `${hostOf(book)}:${port}` } };
  let all = "";
  while (!/Slow CI.*the-project/.test(all)) {
    await wait(20);
    all = (await ask(port, "/api/news", here)).text;
  }
  assert.match(all, /s3cret.*the-session/s); // it is there to be left out
  const { text } = await get("/phone/news"),
    { ok, snapshot } = fieldsOf(fieldsOf(JSON.parse(text))["news"]);
  assert.equal(ok, true);
  assert.deepEqual(Object.keys(fieldsOf(snapshot)).toSorted(), [
    "cards",
    "claims",
    "home",
    "lang",
    "order",
    "projects",
    "running",
    "sessions",
    "sketches",
    "startsOn",
    "threadOrder",
    "today",
  ]);
  assert.equal(fieldsOf(snapshot)["startsOn"], null); // it has to be asked for
  assert.doesNotMatch(text, /s3cret|the-folder|the-branch|the-session|the-project|\.claude/);
  for (const shown of [/Slow CI/, /Look at it/, /"title":"App"/, /"lang":"fr"/])
    assert.match(text, shown);
});

test(
  "a note from a phone is on the card, or is an idea, and can be taken back",
  within,
  async (context) => {
    const { get, post, cards, card } = await served(context),
      before = card("ci");
    const first = await post("/api/note", {
      text: "Try it\nété 🌱",
      date: "2026-12-30",
      card: "ci",
    });
    assert.equal(first.status, 200);
    assert.match(card("ci"), /- 2026-12-30 · Try it\n {2}été 🌱\n/);
    assert.match((await get("/phone/news")).text, /Try it/); // told before the answer
    const { undo } = fieldsOf(JSON.parse(first.text));
    assert.equal((await post("/api/undo", { change: undo })).status, 200);
    assert.equal(card("ci"), before);

    await post("/api/note", { text: "Plant a tree", date: "2999-01-01", project: null });
    assert.deepEqual(cards(), ["ci.md", "plant-a-tree.md"]);
    assert.match(card("plant-a-tree"), new RegExp(`date: "?${today()}`)); // not in the future
    await post("/api/attach", { card: "plant-a-tree", to: "ci" });
    assert.deepEqual(cards(), ["ci.md"]);
    assert.match(card("ci"), /· Plant a tree\n/);
  },
);

test("a bug is noted from a phone, under a thread too", within, async (context) => {
  const { post, card } = await served(context),
    note = { text: "It fails\nAt night", date: today(), type: "bug" };
  assert.equal((await post("/api/note", { ...note, parent: "ci" })).status, 200);
  assert.match(card("it-fails"), /\nparent: ci\ntype: bug\n|\ntype: bug\nparent: ci\n/);
  for (const wrong of [
    { type: "task" },
    { parent: "ci", card: "ci" },
    { project: null, card: "ci" },
  ])
    assert.equal((await post("/api/note", { ...note, ...wrong })).status, 400);
});

// What Claude answers when it is asked to put a card in order.
const PLAN = {
  ...{ question: "Why does it fail?", type: "bug", todo: [] },
  steps: ["Look", "Mend", "Check"].map((name) => ({ name, detail: "", tasks: [] })),
};
test(
  "Claude puts a card in order for a phone that can start sessions, and the person says what stays",
  within,
  async (context) => {
    const { post, get, card, cards, reply, root } = await starting(context);
    const answers = (json: object): void =>
      script(inside(root, "bin", "claude"), `cat > /dev/null; echo '${JSON.stringify(json)}'`);
    const sketchOf = async (id: string): Promise<Record<string, unknown>> => {
      const news: unknown = JSON.parse((await get("/phone/news")).text);
      return isHeard(news) && news.news.ok ? fieldsOf(news.news.snapshot.sketches[id]) : {};
    };
    const isNow = (id: string, is: string) =>
      until(context, async () => (await sketchOf(id))["is"] === is);
    answers({ is_error: true, result: `No room in ${root}` });
    const noted = await reply("/api/note", {
      ...{ text: "It fails\nAt night", date: today(), project: null, sketch: true },
    });
    await isNow("it-fails", "failed");
    assert.ok(!(await get("/phone/news")).text.includes(root)); // why is told on the computer alone
    answers({ structured_output: PLAN });
    assert.deepEqual(await reply("/api/sketch", { card: "it-fails", wish: "" }), {
      ok: true,
      said: "",
    });
    await isNow("it-fails", "ready");
    const before = card("it-fails"),
      { at } = await sketchOf("it-fails");
    assert.match(
      before,
      /^---\ntitle: "It fails"\nstatus: idea\ndate: [\d-]+\n---\n\n## Notes\n\n.*At night\n$/,
    );

    const late = await reply("/api/sketch/keep", { card: "it-fails", at: "before", dropped: [] });
    assert.equal(late["ok"], false);
    const kept = await reply("/api/sketch/keep", { card: "it-fails", at, dropped: [1] });
    assert.equal(kept["said"], "The card “It fails” is written.");
    assert.match(card("it-fails"), /- \[ \] Look\n- \[ \] Check\n/);
    assert.deepEqual(await sketchOf("it-fails"), {});
    const again = await reply("/api/sketch", { card: "it-fails", wish: "" });
    assert.match(String(again["said"]), /it has steps already/);
    await reply("/api/undo", { change: kept["undo"] });
    assert.equal(card("it-fails"), before);
    assert.equal((await sketchOf("it-fails"))["at"], at);

    const left = await reply("/api/sketch/leave", { card: "it-fails" });
    assert.deepEqual([await sketchOf("it-fails"), card("it-fails")], [{}, before]);
    await reply("/api/undo", { change: left["undo"] });
    assert.equal((await sketchOf("it-fails"))["is"], "ready");
    // The note that was taken back leaves with what was asked for it.
    await reply("/api/undo", { change: noted["undo"] });
    assert.deepEqual(cards(), ["ci.md"]);
    assert.equal((await post("/api/sketch/keep", { card: "ci" })).status, 400);
  },
);

test("a phone that can start nothing has no card put in order", within, async (context) => {
  const { book, post, get } = await served(context);
  assert.equal((await post("/api/sketch", { card: "ci", wish: "" })).status, 404);
  await post("/api/note", { text: "Plant", date: today(), project: null, sketch: true });
  assert.match((await get("/phone/news")).text, /"sketches":\{\}/);
  assert.deepEqual(readdirSync(inside(book.home, "sketches")), []);
});

test(
  "a phone says what a thread is for and puts it first, and can take it back",
  within,
  async (context) => {
    const { post, card } = await served(context),
      ask = async (what: string, body: object) =>
        fieldsOf(JSON.parse((await post(`/api/${what}`, body)).text)),
      before = card("ci");
    const typed = await ask("type", { card: "ci", type: "bug" });
    assert.match(card("ci"), /^type: bug$/m);
    await ask("undo", { change: typed["undo"] });
    const placed = await ask("priority", { card: "ci", place: 1 });
    assert.match(card("ci"), /^priority: 1$/m);
    await ask("undo", { change: placed["undo"] });
    assert.equal(card("ci"), before);
  },
);

test("a note for what is gone is kept as an idea, and says so", within, async (context) => {
  const { post, cards, card } = await served(context),
    { notedApart } = stringsFor("en").web;
  for (const [where, title] of [
    [{ card: "gone" }, "one"],
    [{ project: "gone" }, "two"],
  ] as const) {
    const { text } = await post("/api/note", { text: title, date: "2026-12-30", ...where });
    const { ok, said } = fieldsOf(JSON.parse(text));
    assert.deepEqual([ok, said], [true, notedApart]);
    assert.ok(cards().includes(`${title}.md`));
    assert.doesNotMatch(card(title), /project/);
  }
});

test(
  "a note that was changed after it arrived without an answer is there once",
  within,
  async (context) => {
    const { post, cards, card } = await served(context),
      date = "2026-12-30";
    const long = (letter: string): string => letter.repeat(5000); // four times in the request
    for (const to of [{ card: "ci" }, { project: null }]) {
      const where = "card" in to ? "ci" : "first";
      await post("/api/note", { text: "First\none", date, ...to });
      // the second never arrived
      for (const [text, tried] of [
        ["Third", ["Second", "First\none"]],
        ["Third", ["Third", "Second", "First\none"]],
        [long("🌱"), ["Third", "Second", "First\none"]],
        ["Last", [long("🌱"), long("🌳"), long("🌵")]],
      ] as const)
        assert.equal((await post("/api/note", { text, date, tried, ...to })).status, 200);
      assert.equal(card(where).match(/Last/g)?.length, 1);
      assert.doesNotMatch(card(where), /First|Second|Third|🌱/u);
    }
    assert.deepEqual(cards(), ["ci.md", "first.md"]);
    // It was changed on the computer meanwhile: that one stays, beside what the phone has to say.
    await post("/api/note", { text: "Mine", date, tried: ["Before"], card: "ci" });
    assert.match(card("ci"), /· Mine\n- 2026-12-30 · Last\n/);
  },
);

test("a note says something, and goes to one place", within, async (context) => {
  const { post, cards } = await served(context);
  for (const wrong of [
    { text: " \n ", project: null },
    { text: 3, project: null },
    { text: "a" },
    { text: "a", card: "ci", project: null },
    { text: "a", card: 1 },
    { text: "a".repeat(20_000), project: null },
  ])
    assert.equal((await post("/api/note", wrong)).status, 400, JSON.stringify(wrong).slice(0, 50));
  assert.deepEqual(cards(), ["ci.md"]);
});

test(
  "a note is changed or taken away from a phone, as the person saw it",
  within,
  async (context) => {
    const { post, card } = await served(context),
      { noteChanged, noCard } = stringsFor("en").web;
    const reply = async (what: object): Promise<Record<string, unknown>> =>
      fieldsOf(JSON.parse((await post("/api/rewrite", what)).text));
    const long = "🌱".repeat(5000); // twice in the request
    await post("/api/note", { text: long, date: "2026-12-30", card: "ci" });
    const was = { date: "2026-12-30", text: long },
      noted = card("ci");
    const { ok, undo } = await reply({ card: "ci", was, text: `${"🌳".repeat(4990)}\n  a ` });
    assert.equal(ok, true);
    assert.match(card("ci"), /- 2026-12-30 · (🌳)+\n {2}a\n/u);
    const late = await reply({ card: "ci", was, text: null });
    assert.deepEqual([late["ok"], late["said"]], [false, noteChanged]);
    assert.equal((await post("/api/undo", { change: undo })).status, 200);
    assert.equal(card("ci"), noted);
    assert.equal((await reply({ card: "ci", was, text: null }))["ok"], true);
    assert.doesNotMatch(card("ci"), /Notes/);
    assert.equal((await reply({ card: "gone", was, text: "a" }))["said"], noCard);
    for (const wrong of [
      { card: "ci", was, text: " \n " },
      { card: "ci", was },
      { card: "ci", was: { ...was, date: "soon" }, text: "a" },
      { card: "ci", text: "a" },
      { was, text: "a" },
    ])
      assert.equal((await post("/api/rewrite", wrong)).status, 400);
  },
);

test("another site can't write in the notebook through the phone", within, async (context) => {
  const { post, other, cards } = await served(context),
    note = { text: "a", project: null };
  for (const origin of ["https://other.example.net", "http://threads.example.net", "null"])
    assert.equal((await post("/api/note", note, { origin })).status, 403, origin);
  const wrong = { [SHOWS]: shownAs(shorten(other.home)) };
  assert.equal((await post("/api/note", note, wrong)).status, 409);
  assert.deepEqual(cards(), ["ci.md"]);
});

test(
  "what asks again is told that nothing is new, through what compresses it too",
  within,
  async (context) => {
    const { port, book } = await served(context),
      headers = { host: `${hostOf(book)}:${port}` };
    for (const path of ["/api/news", "/phone/news"]) {
      const { etag = "" } = await ask(port, path, { headers });
      for (const known of [etag, `W/${etag}`]) {
        const again = await ask(port, path, { headers: { ...headers, "if-none-match": known } });
        assert.deepEqual([again.status, again.text], [304, ""]);
      }
    }
  },
);

// A notebook that lets a phone start a session, with a Rex that notes each tab on one line.
const usualPath = process.env["PATH"];
async function starting(context: TestContext) {
  const all = await served(context, { sessions: true }),
    { book, post, get } = all,
    root = inside(book.home, ".."),
    bin = folder(root, "bin"),
    given = inside(root, "given");
  // What Claude is given, each thing between brackets: a prompt has lines of its own.
  const { asked } = fakeRex(bin, {
    onNewTab: `while [ "$1" != -- ]; do shift; done; printf '[%s]' "$@" >> "${given}"`,
  });
  context.after(() => void (process.env["PATH"] = usualPath));
  process.env["PATH"] = `${bin}:${usualPath}`;
  write(given, "");
  const app = folder(root, "app");
  write(inside(book.dir, "ci.md"), `---\ntitle: Slow CI\ndir: ${shorten(app)}\n---\n`);
  const reply = async (path: string, what: object): Promise<Record<string, unknown>> =>
    fieldsOf(JSON.parse((await post(path, what)).text));
  const sessions = async (): Promise<Snapshot["sessions"]> => {
    const news: unknown = JSON.parse((await get("/phone/news")).text);
    return isHeard(news) && news.news.ok ? news.news.snapshot.sessions : {};
  };
  const tabs = (): string[] => asked().filter((line) => line.startsWith("rex window new"));
  return {
    ...all,
    root,
    app,
    asked,
    tabs,
    reply,
    sessions,
    given: () => readFileSync(given, "utf8"),
  };
}

test("a phone is proposed a prompt, and the folder is only named", within, async (context) => {
  const { book, root, reply, get, tabs } = await starting(context);
  assert.deepEqual(await reply("/api/prepare", { card: "ci" }), {
    ok: true,
    prompt: `Read the card ${shorten(book.dir)}/ci.md and let's pick this up.`,
    folder: "app",
  });
  // Nothing says where: it is the folder of the notebook.
  write(inside(book.dir, "free.md"), "---\ntitle: Plant\nstatus: idea\n---\n");
  assert.deepEqual(await reply("/api/prepare", { card: "free" }), {
    ...{ ok: true, prompt: "Plant", folder: basename(root) },
  });
  assert.match((await get("/phone/news")).text, /"startsOn":"Server"/);
  assert.deepEqual(tabs(), []);
});

test(
  "what the phone sends starts a session that is on the card, and can be gone to in the app",
  within,
  async (context) => {
    const { book, app, asked, tabs, reply, card, given, sessions } = await starting(context),
      sent = { card: "ci", prompt: "Look at it,\n\n- then say", at: 1 };
    assert.deepEqual(await reply("/api/send", sent), {
      ok: true,
      said: "Sent to Claude, on Server.",
    });
    const id = /\[--session-id\]\[([\w-]{36})\]/.exec(given())?.[1] ?? "";
    assert.equal(
      given(),
      `[--][claude][--session-id][${id}][--remote-control=Slow CI][--][Look at it,\n\n- then say]`,
    );
    assert.match(tabs()[0] ?? "", new RegExp(` -c ${app} `));
    assert.match(card("ci"), new RegExp(`· Server · Slow CI · \`${id}\` · `));
    assert.ok(!asked().some((line) => /session.select|^open|focus/.test(line))); // nobody is in front of it
    assert.deepEqual(await sessions(), { [id]: { is: "starting" } });
    // Claude Code lists it a moment before the app of Claude has it, and a phone can go nowhere until then.
    writeOpen(book.claudeDir, id, process.pid, "busy");
    await wait(1500);
    assert.deepEqual(await sessions(), { [id]: { is: "starting" } });
    writeOpen(book.claudeDir, id, process.pid, "busy", "session_01Ab");
    await until(context, async () => (await sessions())[id]?.is === "open");
    assert.deepEqual(await sessions(), {
      [id]: { is: "open", busy: true, inApp: "session_01Ab" },
    });
  },
);

test(
  "asked again for the same, as when the answer was lost, a phone starts one session",
  within,
  async (context) => {
    const { reply, tabs, root, restart } = await starting(context),
      what = { card: "ci", prompt: "Go", at: 1 };
    const [one, two] = await Promise.all([reply("/api/send", what), reply("/api/send", what)]);
    assert.deepEqual([one, two, await reply("/api/send", what)], [one, one, one]);
    assert.equal(tabs().length, 1);
    await restart();
    assert.deepEqual(await reply("/api/send", what), one);
    assert.equal(tabs().length, 1);
    await reply("/api/send", { ...what, at: 2 });
    assert.equal(tabs().length, 2);
    // One that didn't start can be tried again.
    script(
      inside(root, "bin", "rex"),
      'case "$1" in ls) echo "{}";; *) echo "no room" >&2; exit 1;; esac',
    );
    const log = context.mock.method(console, "error", () => {});
    assert.deepEqual(await reply("/api/send", { ...what, at: 3 }), {
      ...{ ok: false, said: "It didn't start. The log of the server, on Server, says why." },
    });
    assert.deepEqual(log.mock.calls[0]?.arguments, ["no room"]);
    script(inside(root, "bin", "rex"), `echo '{"block_ids":["${NEW_PANE}"]}'`);
    assert.equal((await reply("/api/send", { ...what, at: 3 }))["ok"], true);
  },
);

test(
  "a tab that Rex opens without saying so in time isn't opened twice",
  within,
  async (context) => {
    const { book, root, reply, card } = await starting(context),
      file = inside(openSessionsOf(book.claudeDir), `${process.pid}.json`);
    script(
      inside(root, "bin", "rex"),
      `case "$1" in ls) echo "{}"; exit;; esac
echo open >> "${root}/opened"
while [ "$1" != --session-id ]; do shift; done
printf '{"pid":${process.pid},"sessionId":"%s","bridgeSessionId":"session_01Ab"}' "$2" > "${file}"
exit 1`,
    );
    const what = { card: "ci", prompt: "Go", at: 1 },
      said = { ok: true, said: "Sent to Claude, on Server." };
    assert.deepEqual(
      [await reply("/api/send", what), await reply("/api/send", what)],
      [said, said],
    );
    assert.equal(readFileSync(inside(root, "opened"), "utf8"), "open\n");
    assert.equal(card("ci").match(/· Server · Slow CI ·/g)?.length, 1);
  },
);

// A session that is on the card and ran in its folder.
async function withSession(context: TestContext) {
  const all = await starting(context),
    { book, app } = all,
    id = uuid(1);
  writeTranscript(book.claudeDir, app, id);
  const ran = `- 2026-12-28 · Server · S · \`${id}\` · ${shorten(app)}`;
  write(inside(book.dir, "ci.md"), `---\ntitle: Slow CI\n---\n\n## Sessions\n\n${ran}\n`);
  return { ...all, id, what: { card: "ci", session: id } };
}
// The same, open in a pane without Remote Control, with what is `typed` at its prompt. Claude is at rest.
async function withOpenSession(context: TestContext, typed: string) {
  const all = await withSession(context),
    { book, root, id } = all,
    pane = "block:a",
    pid = goingOn(context, pane),
    file = writeOpen(book.claudeDir, id, pid);
  const inApp = { pid, sessionId: id, status: "idle", bridgeSessionId: "session_01Ab" };
  const { asked } = fakeRex(inside(root, "bin"), {
    ...{ panes: { [pane]: pid }, typed },
    onEnter: `echo '${JSON.stringify(inApp)}' > "${file}"`,
  });
  return { ...all, pid, asked };
}

test(
  "a session that the app of Claude has lost is there again once a phone asks for it",
  within,
  async (context) => {
    // What Claude Code proposes in an empty prompt isn't something that the person wrote.
    const hint = "\u001b[0m\u001b[2mTry this\u001b[0m",
      { id, what, asked, reply, sessions } = await withOpenSession(context, hint);
    assert.deepEqual(await sessions(), { [id]: { is: "open", busy: false, inApp: null } });
    const two = await Promise.all([reply("/api/resume", what), reply("/api/resume", what)]);
    assert.deepEqual(
      [...two, await reply("/api/resume", what)],
      Array(3).fill({ ok: true, said: "" }),
    );
    assert.deepEqual(await sessions(), {
      [id]: { is: "open", busy: false, inApp: "session_01Ab" },
    });
    assert.deepEqual(asked(), [
      "rex send -s block:a -b block:a",
      "rex send-key -s block:a -b block:a enter on /remote-control",
    ]);
  },
);

test(
  "a phone has nothing typed over what the person has begun, nor while Claude works or asks",
  within,
  async (context) => {
    const { book, id, pid, what, asked, reply, root } = await withOpenSession(
      context,
      "Half a sent",
    );
    assert.deepEqual(await reply("/api/resume", what), {
      ok: false,
      said: "Something is already written at the prompt of this session. Send it or erase it in Rex, then try again.",
    });
    write(inside(root, "bin", "prompt"), "");
    for (const status of ["busy", "waiting"]) {
      writeOpen(book.claudeDir, id, pid, status);
      assert.deepEqual(await reply("/api/resume", what), {
        ok: false,
        said: "Claude is working in this session, or waits for an answer there. Try again once it has finished.",
      });
    }
    assert.deepEqual(asked(), []);
  },
);

test(
  "a closed session is resumed once in the app of Claude, in its folder",
  within,
  async (context) => {
    const { book, app, id, what, tabs, asked, given, get, reply, sessions } =
      await withSession(context);
    assert.match((await get("/phone/news")).text, new RegExp(`"main":{"ci":"${id}"}`));
    const two = await Promise.all([reply("/api/resume", what), reply("/api/resume", what)]);
    assert.deepEqual(
      [...two, await reply("/api/resume", what)],
      Array(3).fill({ ok: true, said: "" }),
    );
    assert.equal(tabs().length, 1);
    assert.match(tabs()[0] ?? "", new RegExp(` -c ${app} `));
    assert.equal(given(), `[--][claude][--resume][${id}][--remote-control=Slow CI]`);
    assert.ok(!asked().some((line) => /session.select|^open|focus|send/.test(line)));
    assert.deepEqual(await sessions(), { [id]: { is: "starting" } });
    writeOpen(book.claudeDir, id, process.pid, "idle", "session_01Ab");
    await until(context, async () => (await sessions())[id]?.is === "open");
  },
);

test(
  "a phone resumes neither a session whose folder is gone, nor one that isn't on the card",
  within,
  async (context) => {
    const { book, app, what, tabs, reply, post } = await withSession(context);
    rmSync(app, { recursive: true });
    assert.deepEqual(await reply("/api/resume", what), {
      ...{ ok: false, said: "The folder of this thread, “app”, isn't on Server." },
    });
    for (const wrong of [{ session: uuid(2) }, { card: "nothing" }])
      assert.equal((await reply("/api/resume", { ...what, ...wrong }))["ok"], false);
    assert.equal((await post("/api/resume", { ...what, session: 1 })).status, 400);
    rmSync(transcriptOf(book.claudeDir, app, uuid(1)));
    assert.equal((await reply("/api/resume", what))["ok"], false);
    assert.deepEqual(tabs(), []);
  },
);

test(
  "a long prompt is cut where the person can see it, and what they see can be sent",
  within,
  async (context) => {
    const { book, reply, given } = await starting(context),
      tasks = Array.from(
        { length: 400 },
        (_, n) => `  - [ ] The task number ${n}, with some words`,
      );
    write(
      inside(book.dir, "long.md"),
      `---\ntitle: Long\n---\n\n## Steps\n\n- [ ] One\n${tasks.join("\n")}\n`,
    );
    const { ok, prompt } = await reply("/api/prepare", { card: "long" });
    assert.ok(ok && typeof prompt === "string" && prompt.startsWith("Read the card "));
    assert.ok(prompt.length > 4900 && prompt.length <= 5000, String(prompt.length));
    assert.equal((await reply("/api/send", { card: "long", prompt, at: 1 }))["ok"], true);
    assert.ok(given().endsWith(`[--][${prompt}]`));
  },
);

test(
  "a phone can start sessions, or no longer, as soon as the settings say so",
  within,
  async (context) => {
    const { book, get, post, reply, tabs, letIn } = await starting(context),
      file = inside(book.home, "config.json"),
      config = readFileSync(file, "utf8"),
      what = { card: "ci", prompt: "Go", at: 1 };
    const known = fieldsOf(JSON.parse(config)),
      off = { ...known, phone: { ...fieldsOf(known["phone"]), sessions: false } };
    const { text, etag = "" } = await get("/phone/news");
    assert.match(text, /"startsOn":"Server"/);
    write(file, JSON.stringify(off));
    for (const path of ["/api/prepare", "/api/send", "/api/resume"])
      assert.equal((await post(path, what)).status, 404, path);
    // It asks with what it knows already, and hears of it all the same.
    const news = await get("/phone/news", { ...letIn, "if-none-match": etag });
    assert.match(news.text, /"startsOn":null/);
    assert.doesNotMatch(news.text, /"main"/);
    assert.deepEqual(tabs(), []);
    write(file, config);
    assert.equal((await reply("/api/send", what))["ok"], true);
  },
);

test(
  "settings that can't be read for a moment don't tell a phone that it is somebody else's",
  within,
  async (context) => {
    const { book, get, letIn } = await served(context),
      file = inside(book.home, "config.json"),
      config = readFileSync(file, "utf8");
    write(file, config.slice(0, 20));
    assert.equal((await get("/phone/news")).status, 503);
    write(file, config);
    assert.equal((await get("/phone/news")).status, 200);
    assert.equal((await get("/phone/news", { ...letIn, [USER]: "bob" })).status, 403);
  },
);

test(
  "what a phone sends is only ever a text for Claude, never an option nor a command",
  within,
  async (context) => {
    const { reply, given } = await starting(context);
    let at = 0;
    for (const [prompt, is] of [
      ["--dangerously-skip-permissions", "--dangerously-skip-permissions"],
      ["mcp", "mcp"],
      ["$(id) `id` ; \"a\" 'b' $HOME", "$(id) `id` ; \"a\" 'b' $HOME"],
      [" a\u0000b\u001b[2J\u202ec\r\nd\te ", "a b [2Jc\nd e"],
      // What nobody sees goes, and what makes one sign of several stays.
      ["a\u200bb\u2060c\u{e0041}\u{e0100}d\u00ade", "abcde"],
      ["\u2764\ufe0f\u200d\u{1f525}", "\u2764\ufe0f\u200d\u{1f525}"],
    ]) {
      const before = given().length;
      assert.equal((await reply("/api/send", { card: "ci", prompt, at: ++at }))["ok"], true);
      assert.ok(given().slice(before).endsWith(`[--remote-control=Slow CI][--][${is}]`), is);
    }
  },
);

test(
  "a phone starts nothing in another folder than the thread's, nor from what isn't a card",
  within,
  async (context) => {
    const { book, other, reply, post, tabs, given } = await starting(context),
      gone = "The folder of this thread, “gone”, isn't on Server.",
      what = { prompt: "Go", at: 1 };
    const [root, outside] = [book, other].map(({ home }) => shorten(inside(home, "..")));
    write(inside(book.dir, "a.md"), `---\ntitle: A\ndir: ${root}/gone\n---\n`);
    // Its last session was in a folder that is there, and is of another notebook.
    const ran = `- 2026-12-28 · Mac · S · \`3b5452ce-1e8d-42d8-bc86-000000000001\` · ${outside}`;
    write(inside(book.dir, "b.md"), `---\ntitle: B\n---\n\n## Sessions\n\n${ran}\n`);
    for (const [card, said] of [
      ["a", gone],
      ["b", gone.replace("gone", "other")],
    ])
      for (const path of ["/api/prepare", "/api/send"])
        assert.deepEqual(await reply(path, { ...what, card }), { ok: false, said });
    for (const card of ["../config", "nothing"])
      for (const path of ["/api/prepare", "/api/send"])
        assert.deepEqual(await reply(path, { ...what, card }), {
          ok: false,
          said: "This card is no longer in the notebook.",
        });
    for (const wrong of [
      ...[{ prompt: " \n\u0000" }, { prompt: 1 }, { prompt: undefined }, { at: "1" }, { card: 1 }],
    ])
      assert.equal((await post("/api/send", { card: "ci", ...what, ...wrong })).status, 400);
    assert.deepEqual([tabs(), given()], [[], ""]);
  },
);

test(
  "only the phone's page has a session started, and not that of this computer",
  within,
  async (context) => {
    const { book, other, port, post, tabs } = await starting(context),
      what = { card: "ci", prompt: "Go", at: 1 };
    for (const origin of ["https://other.example.net", "null", ""])
      assert.equal((await post("/api/send", what, { origin })).status, 403, origin);
    assert.equal((await post("/api/send", what, { [USER]: "bob" })).status, 403);
    assert.equal((await post("/api/send", what, { [SECRET]: "x" })).status, 403);
    const wrong = { [SHOWS]: shownAs(shorten(other.home)) };
    assert.equal((await post("/api/send", what, wrong)).status, 409);
    const host = `${hostOf(book)}:${port}`,
      headers = { host, origin: `http://${host}`, [SHOWS]: shownAs(shorten(book.home)) };
    for (const path of ["/api/prepare", "/api/send", "/api/resume"])
      assert.equal((await ask(port, path, { method: "POST", body: what, headers })).status, 404);
    assert.deepEqual(tabs(), []);
  },
);

test("the secret is made once, for this person alone", () => {
  const env = { HOME, XDG_CONFIG_HOME: folder(HOME, "elsewhere") },
    secret = phoneSecretOf(env);
  assert.match(secret, /^[\w-]{43}$/);
  assert.equal(phoneSecretOf(env), secret);
  assert.equal(statSync(phoneSecretPath(env)).mode & 0o777, 0o600);
});

test(
  "a notebook without an address for a phone opens no other port, and makes no secret",
  within,
  async (context) => {
    const root = folder(HOME, "alone"),
      env = process.env["XDG_CONFIG_HOME"];
    process.env["XDG_CONFIG_HOME"] = folder(root, "config");
    context.after(() => {
      if (env === undefined) delete process.env["XDG_CONFIG_HOME"];
      else process.env["XDG_CONFIG_HOME"] = env;
    });
    write(inside(root, ".loose-threads", "config.json"), "{}");
    const notebook = openNotebook(root, {});
    const all: Served[] = [{ home: notebook.home, ok: true, notebook }];
    const server = await openServer({ served: () => all, page: root, port: await freePort() });
    context.after(server.close);
    assert.equal(existsSync(phoneSecretPath()), false);
  },
);

test(
  "a port for the phone that is taken is named, and nothing stays open",
  within,
  async (context) => {
    const holder = createServer().listen(0, "127.0.0.1");
    context.after(() => void holder.close());
    await new Promise((resolve) => holder.once("listening", resolve));
    const at = holder.address();
    assert.ok(at && typeof at === "object");
    const root = folder(HOME, "taken"),
      port = await freePort(),
      phone = { address: ADDRESS, user: "ana", listen: `127.0.0.1:${at.port}` };
    write(inside(root, ".loose-threads", "config.json"), JSON.stringify({ phone }));
    const notebook = openNotebook(root, {}),
      all: Served[] = [{ home: notebook.home, ok: true, notebook }];
    await assert.rejects(
      openServer({ served: () => all, page: root, port }),
      new RegExp(`^Error: 127\\.0\\.0\\.1:${at.port}: .*EADDRINUSE`),
    );
    await assert.rejects(ask(port, "/"), /ECONNREFUSED/);
  },
);

test("the address for a phone is in https, for one person, and written by hand", () => {
  const phone = (more: object): unknown =>
    configIn({ phone: { address: ADDRESS, user: "ana", ...more } }).phone;
  assert.deepEqual(phone({}), {
    origin: ADDRESS,
    user: "ana",
    host: "127.0.0.1",
    port: 4391,
    machines: false,
    sessions: false,
  });
  assert.deepEqual(phone({ address: `${ADDRESS}/`, listen: "[::]:80" }), {
    ...{ origin: ADDRESS, user: "ana", host: "::", port: 80, machines: false, sessions: false },
  });
  assert.ok(phone({ address: "http://phone.localhost:4477" }));
  for (const wrong of [
    { address: "http://threads.example.net" },
    { address: "threads.example.net" },
    { address: `${ADDRESS}/here` },
    { user: "" },
    { user: undefined },
    { listen: "4391" },
    { listen: "0.0.0.0:0" },
    { listen: 4391 },
    { sessions: "yes" },
  ])
    assert.throws(() => phone(wrong), /"phone"/, JSON.stringify(wrong));
  assert.equal(configIn({}).phone, null);

  const root = folder(HOME, "by-hand"),
    config = inside(root, ".loose-threads", "config.json");
  write(config, JSON.stringify({ phone: { address: ADDRESS, user: "ana" } }));
  const notebook = openNotebook(root, {});
  assert.equal(notebook.isSetUp, false); // the page still asks for the others
  saveSettings(notebook, { lang: "fr" });
  assert.deepEqual(openNotebook(root, {}).phone, notebook.phone);
});
