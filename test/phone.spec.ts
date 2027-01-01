// The notebook at its address for a phone, outside this computer. The program in front, which asks who is there, is
// simulated by the headers that it adds.
import { test } from "node:test";
import type { TestContext } from "node:test";
import assert from "node:assert/strict";
import { createServer, request } from "node:http";
import { setTimeout as wait } from "node:timers/promises";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { today } from "../src/dates.ts";
import { fieldsOf } from "../src/json.ts";
import { openNotebook, saveSettings } from "../src/notebook.ts";
import { inside, shorten } from "../src/paths.ts";
import { SECRET, USER, secretOf, secretPath } from "../src/phone.ts";
import { hostOf } from "../src/served.ts";
import type { Served } from "../src/served.ts";
import { openServer } from "../src/server.ts";
import { configIn } from "../src/settings.ts";
import { SHOWS, shownAs } from "../src/snapshot.ts";
import { stringsFor } from "../src/strings/index.ts";
import { folder, freePort, tempHome, write } from "./helpers.ts";

const HOME = tempHome(),
  within = { timeout: 5000 };
const ADDRESS = "https://threads.example.net",
  HOST = "threads.example.net";

type Sent = { method?: string; body?: unknown; headers?: Record<string, string> };
type Got = { status: number | undefined; text: string; location: string | undefined };
const ask = (port: number, path: string, { method = "GET", body, headers = {} }: Sent = {}) =>
  new Promise<Got>((resolve, reject) => {
    const how = { port, path, method, host: "127.0.0.1", headers };
    const sent = request(how, (response) => {
      let text = "";
      response.setEncoding("utf8").on("data", (chunk: string) => (text += chunk));
      response.on("end", () =>
        resolve({ status: response.statusCode, text, location: response.headers.location }),
      );
    });
    sent.on("error", reject).end(body === undefined ? "" : JSON.stringify(body));
  });

// What is said on a connection that stays open, as it comes.
async function listenTo(
  context: TestContext,
  port: number,
  path: string,
  headers: Record<string, string>,
) {
  const heard: string[] = [];
  const sent = request({ port, path, host: "127.0.0.1", headers });
  context.after(() => void sent.destroy());
  const type = await new Promise<string | undefined>((resolve, reject) => {
    sent.on("error", reject).on("response", (response) => {
      response.setEncoding("utf8").on("data", (chunk: string) => {
        for (const event of chunk.split("\n\n").filter(Boolean))
          heard.push(event.replace("data: ", ""));
      });
      resolve(response.headers["content-type"]);
    });
    sent.end();
  });
  const until = async (isSo: () => boolean): Promise<void> => {
    while (!isSo()) await wait(20); // the test has a limit of its own
  };
  return { heard, type, until };
}

// Two notebooks, and only the first has an address for a phone.
let made = 0;
async function served(context: TestContext, beat?: number) {
  const root = folder(HOME, `n${++made}`),
    page = folder(root, "page"),
    door = await freePort(),
    port = await freePort();
  const [book, other] = ["mine", "other"].map((name) => {
    const home = folder(root, name, ".loose-threads");
    const phone = { address: ADDRESS, user: "ana", listen: `127.0.0.1:${door}` };
    write(
      inside(home, "config.json"),
      JSON.stringify({ lang: "en", name: `${name} ${made}`, ...(name === "mine" && { phone }) }),
    );
    write(inside(home, "threads", "ci.md"), `---\ntitle: ${name}\n---\n`);
    return openNotebook(inside(home, ".."), {});
  });
  assert.ok(book && other);
  write(inside(page, "index.html"), "the page");
  write(inside(page, "phone", "index.html"), "the phone's page");
  write(inside(page, "phone", "manifest.webmanifest"), "{}");
  write(inside(page, "phone", "assets", "a.js"), "1;");
  const all: Served[] = [book, other].map((notebook) => ({
    ...{ home: notebook.home, ok: true, notebook },
  }));
  const server = await openServer({ served: () => all, page, port, ...(beat && { beat }) });
  context.after(server.close);
  const letIn = { host: HOST, [SECRET]: secretOf(), [USER]: "ana" },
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
  return { book, other, door, port, letIn, get, post, cards, card };
}

test("only who the program in front has let in sees the notebook", within, async (context) => {
  const { get, letIn } = await served(context);
  assert.equal((await get("/phone/")).text, "the phone's page");
  for (const wrong of [
    { [SECRET]: "" },
    { [SECRET]: `${secretOf()}x` },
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
    const doing = { card: "ci", name: "New", session: "x", title: "T" };
    for (const what of [
      "settings",
      "show",
      "start",
      "edit",
      "order",
      "file",
      "idea",
      "priority",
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
      { heard, type, until } = await listenTo(context, door, "/phone/events", letIn);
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
  const { door, letIn } = await served(context, 30),
    { heard, until } = await listenTo(context, door, "/phone/events", letIn);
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
    "sessions",
    "today",
  ]);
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
      const response = await fetch(`http://${headers.host}${path}`),
        etag = response.headers.get("etag") ?? "";
      for (const known of [etag, `W/${etag}`]) {
        const again = await ask(port, path, { headers: { ...headers, "if-none-match": known } });
        assert.deepEqual([again.status, again.text], [304, ""]);
      }
    }
  },
);

test("the secret is made once, for this person alone", () => {
  const env = { HOME, XDG_CONFIG_HOME: folder(HOME, "elsewhere") },
    secret = secretOf(env);
  assert.match(secret, /^[\w-]{43}$/);
  assert.equal(secretOf(env), secret);
  assert.equal(statSync(secretPath(env)).mode & 0o777, 0o600);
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
    assert.equal(existsSync(secretPath()), false);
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
  assert.deepEqual(phone({}), { origin: ADDRESS, user: "ana", host: "127.0.0.1", port: 4391 });
  assert.deepEqual(phone({ address: `${ADDRESS}/`, listen: "[::]:80" }), {
    ...{ origin: ADDRESS, user: "ana", host: "::", port: 80 },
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
