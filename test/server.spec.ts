// The server of the web interface, asked over HTTP. Rex, the browser and Claude Code are simulated.
import { test } from "node:test";
import type { TestContext } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer as createHttpServer, request } from "node:http";
import type { IncomingMessage } from "node:http";
import { json, text as textOf } from "node:stream/consumers";
import { chmodSync, existsSync, readFileSync, readdirSync, rmSync, utimesSync } from "node:fs";
import type { AbsolutePath, Claim } from "../src/card.ts";
import { today } from "../src/dates.ts";
import { fieldsOf } from "../src/json.ts";
import { openNotebook } from "../src/notebook.ts";
import type { Notebook } from "../src/notebook.ts";
import { inside, shorten } from "../src/paths.ts";
import { openServer } from "../src/server.ts";
import { SERVED, addServed, hostOf, loadServed } from "../src/served.ts";
import type { Served } from "../src/served.ts";
import { SHOWS, isHeard, isNews, shownAs } from "../src/snapshot.ts";
import type { News, Snapshot } from "../src/snapshot.ts";
import { openStore, parse } from "../src/store.ts";
import { stringsFor } from "../src/strings/index.ts";
import { runWeb } from "../src/web.ts";
import {
  NEW_PANE,
  SHOWN,
  fakeOpen,
  fakeRex,
  folder,
  freePort,
  git,
  goingOn,
  tempHome,
  uuid,
  write,
  writeOpen,
  writeTranscript,
} from "./helpers.ts";

const HOME = tempHome(),
  usualPath = process.env["PATH"];
process.env["DISPLAY"] = ":0"; // Linux opens no page without a screen, as on a server
let made = 0;

const servedAs = (notebook: Notebook): Served => ({ home: notebook.home, ok: true, notebook });
// A notebook with one card and its two sessions, the first of them in the pane "block:a".
async function served(context: TestContext, refuses = false) {
  const root = folder(HOME, `n${++made}`),
    book = folder(root, ".loose-threads"),
    cwd = folder(root, "app"),
    claudeDir = folder(root, ".claude"),
    page = folder(root, "page");
  write(inside(book, "config.json"), JSON.stringify({ claudeConfigDir: claudeDir, lang: "en" }));
  const session = (n: number) => `- 2026-12-1${n} · Mac · S${n} · \`${uuid(n)}\` · ${cwd}`;
  const card = write(
    inside(book, "threads", "ci.md"),
    ["---\ntitle: Slow CI\n---\n\n## Sessions\n", session(2), session(1), ""].join("\n"),
  );
  for (const id of [uuid(1), uuid(2)]) writeTranscript(claudeDir, cwd, id);
  writeOpen(claudeDir, uuid(1));
  write(inside(page, "index.html"), "<p>the page</p>");
  write(inside(page, "assets", "a.js"), "1;");
  const { asked, closeTab } = fakeRex(folder(root, "bin"), {
    panes: { "block:a": process.pid },
    refuses,
  });
  process.env["PATH"] = `${inside(root, "bin")}:${usualPath}`;

  const notebook = openNotebook(root, {}),
    port = await freePort(),
    server = await openServer({ served: () => [servedAs(notebook)], page, port });
  context.after(server.close);
  const ours = `${hostOf(notebook)}:${port}`;
  const ask = askOf(ours, port, book);
  const show = (what: unknown, origin = `http://${ours}`) =>
    ask("/api/show", { method: "POST", body: JSON.stringify(what), origin });
  const place = (what: unknown, origin = `http://${ours}`) =>
    ask("/api/order", { method: "POST", body: JSON.stringify(what), origin });
  const post = (path: string, what: unknown, origin = `http://${ours}`) =>
    ask(path, { method: "POST", body: JSON.stringify(what), origin });
  return { notebook, claudeDir, cwd, page, card, ours, asked, closeTab, ask, show, place, post };
}
type Asked = {
  method?: string;
  body?: string;
  host?: string;
  origin?: string;
  [SHOWS]?: string;
};
// Asks the server at `port` as the page of `book` does, at the address `ours`, unless a header says another.
const askOf =
  (ours: string, port: number, book: AbsolutePath) =>
  (path: string, { method = "GET", body = "", ...headers }: Asked = {}) =>
    new Promise<{ status: number | undefined; text: string }>((resolve, reject) => {
      const how = {
        port,
        path,
        method,
        host: "127.0.0.1",
        headers: { host: ours, [SHOWS]: shownAs(shorten(book)), ...headers },
      };
      const sent = request(how, (response) => {
        let text = "";
        response.setEncoding("utf8").on("data", (chunk: string) => (text += chunk));
        response.on("end", () => resolve({ status: response.statusCode, text }));
      });
      sent.on("error", reject).end(body);
    });

// One server for the notebooks of these folders, as the list has them. Each has a card, "own", that has its name.
async function servedTogether(context: TestContext, ...names: string[]) {
  const port = await freePort(),
    list = write(
      inside(HOME, ".config", "loose-threads", SERVED),
      names.map((name) => `~/${name}\n`).join(""),
    );
  const all = names.map((name) => {
    const root = folder(HOME, name),
      config = write(inside(root, ".loose-threads", "config.json"), "{}"),
      card = write(
        inside(root, ".loose-threads", "threads", "own.md"),
        `---\ntitle: ${name}\n---\n`,
      ),
      ours = `${name}.localhost:${port}`,
      ask = askOf(ours, port, inside(root, ".loose-threads"));
    const post = (path: string, what: unknown, more: Asked = {}) =>
      ask(path, { method: "POST", body: JSON.stringify(what), origin: `http://${ours}`, ...more });
    return { root, config, card, ours, ask, post };
  });
  const server = await openServer({ served: loadServed, page: folder(HOME, "page"), port });
  context.after(() => {
    server.close();
    rmSync(list, { recursive: true });
  });
  return { all, list, port };
}
const titlesIn = ({ cards }: Snapshot): string[] => cards.map(({ title }) => title);

// What answers at the address `ours`, as it comes. Not every system knows that a name in .localhost is this computer: the
// server is reached by its number, and told the name, which `fetch` would replace.
const reach = (ours: string, path: string, headers: Record<string, string> = {}) =>
  new Promise<IncomingMessage>((resolve, reject) => {
    const { port } = new URL(`http://${ours}`),
      how = { port, path, host: "127.0.0.1", headers: { host: ours, ...headers }, agent: false };
    request(how, resolve).on("error", reject).end();
  });
// Each thing that the server tells, until the one that is looked for. `then` is done after the first.
async function news(ours: string, until: (now: News) => boolean, then = (): void => {}) {
  const answer = await reach(ours, "/api/events");
  let text = "",
    first = true;
  for await (const chunk of answer.setEncoding("utf8")) {
    text += chunk;
    for (let end = text.indexOf("\n\n"); end >= 0; end = text.indexOf("\n\n")) {
      const now: unknown = JSON.parse(text.slice(text.indexOf("data: ") + "data: ".length, end));
      text = text.slice(end + 2);
      assert.ok(isNews(now));
      if (until(now)) return now;
      if (first) then();
      first = false;
    }
  }
  return assert.fail("the server stopped telling");
}
async function told(ours: string, until: (now: Snapshot) => boolean, then?: () => void) {
  const now = await news(ours, (one) => one.ok && until(one.snapshot), then);
  return now.ok ? now.snapshot : assert.fail(now.why);
}
const within = { timeout: 5000 };
// Which server it says it is, before the first thing that it tells.
async function idOf(ours: string): Promise<string | undefined> {
  const answer = await reach(ours, "/api/events");
  let text = "";
  for await (const chunk of answer.setEncoding("utf8")) {
    text += chunk;
    if (text.includes("\ndata: ")) break;
  }
  return /^id: (\S+)\n/.exec(text)?.[1];
}

test("a page that comes back can tell its server from another", within, async (context) => {
  const { ours } = await served(context),
    { ours: another } = await served(context),
    id = await idOf(ours);
  assert.ok(id);
  assert.equal(await idOf(ours), id);
  assert.notEqual(await idOf(another), id);
});

test(
  "a page that is out of sight is only told what is new since it last asked",
  within,
  async (context) => {
    const { ours, card } = await served(context),
      look = (known = "") => reach(ours, "/api/news", { "if-none-match": known });
    const first = await look(),
      said: unknown = await json(first),
      etag = first.headers.etag ?? assert.fail("it doesn't say which news it is");
    assert.ok(isHeard(said) && said.news.ok);
    assert.equal(said.server, await idOf(ours));
    const same = await look(etag);
    assert.deepEqual([same.statusCode, await textOf(same)], [304, ""]);
    const change = (): void => void write(card, "---\ntitle: Fast CI\n---\n");
    await told(ours, ({ cards }) => cards[0]?.title === "Fast CI", change);
    const next = await look(etag);
    assert.equal(next.statusCode, 200);
    assert.match(await textOf(next), /Fast CI/);
  },
);

test("the page is given to this computer only, under its own name", within, async (context) => {
  const { ask, ours } = await served(context);
  assert.deepEqual(await ask("/"), { status: 200, text: "<p>the page</p>" });
  assert.equal((await ask("/assets/a.js")).status, 200);
  const port = /\d+$/.exec(ours)?.[0] ?? "";
  const here = ["127.0.0.1", "localhost", "[::1]", "other.localhost"].map(
    (name) => `${name}:${port}`,
  );
  for (const host of ["evil.example", "evil.example:80", ours.replace(/\d+$/, "1"), ...here])
    for (const path of ["/", "/api/events", "/api/news", "/api/notebook"])
      assert.deepEqual(await ask(path, { host }), { status: 403, text: "" }, `${host} ${path}`);
});

test("nothing but the page's own files is given", within, async (context) => {
  const { ask, card } = await served(context);
  const paths = ["/assets/../../.loose-threads/threads/ci.md", "/assets/%2e%2e/index.html"];
  for (const path of [...paths, "/assets/", "/index.html", "/assets/b.js", card])
    assert.deepEqual(await ask(path), { status: 404, text: "" }, path);
});

test("another site can't have a session opened", within, async (context) => {
  const { ask, show, asked } = await served(context),
    what = { card: "ci", session: uuid(1) };
  for (const origin of ["http://evil.example", "null", ""])
    assert.equal((await show(what, origin)).status, 403, origin);
  const unsigned = { method: "POST", body: JSON.stringify(what) };
  assert.equal((await ask("/api/show", unsigned)).status, 403);
  assert.deepEqual(asked(), []);
});

test("only a session that is on the card is opened", within, async (context) => {
  const { show, asked } = await served(context),
    said = JSON.stringify({ ok: false, said: "This session is no longer on the card." });
  const wrong = [{ card: "ci", session: uuid(3) }, { card: "../ci", session: uuid(1) }, {}, null];
  for (const what of [...wrong, { card: "ci", session: "x".repeat(9000) }])
    assert.equal((await show(what)).text, said);
  assert.deepEqual(asked(), []);
});

test(
  "the session's tab is shown, whichever Rex session it is in, and only then Rex comes to the front",
  within,
  async (context) => {
    const { show, asked } = await served(context),
      { text } = await show({ card: "ci", session: uuid(1) });
    assert.deepEqual(JSON.parse(text), { ok: true, said: "Already open: Slow CI" });
    assert.deepEqual(asked(), ["rex focus -s block:a block:a", SHOWN, "open -a Rex"]);
  },
);

test(
  "when Rex doesn't show the tab, it stays behind and the page says why",
  within,
  async (context) => {
    const { show, asked } = await served(context, true);
    const said = async (n: number): Promise<unknown> =>
      JSON.parse((await show({ card: "ci", session: uuid(n) })).text);
    const why = "Rex didn't show the tab: Remote Control is off";
    assert.deepEqual(await said(1), { ok: false, said: `Already open: Slow CI. ${why}` });
    assert.deepEqual(await said(2), { ok: false, said: `Opened in a tab: Slow CI. ${why}` });
    assert.ok(!asked().includes("open -a Rex"));
  },
);

test(
  "a page that was started where Rex isn't found says where to start it instead",
  within,
  async (context) => {
    const { show, post, asked } = await served(context),
      answer = async (sent: Promise<{ text: string }>): Promise<unknown> =>
        JSON.parse((await sent).text);
    process.env["PATH"] = "/usr/bin:/bin"; // that of a terminal that isn't Rex's
    context.after(() => void (process.env["PATH"] = usualPath));
    const said = stringsFor("en").panel.rexNotFound;
    assert.match(said, /run loose-threads web in a tab of Rex/);
    for (const session of [uuid(1), uuid(2)])
      // open, and to be resumed
      assert.deepEqual(await answer(show({ card: "ci", session })), { ok: false, said });
    for (const path of ["/api/start", "/api/edit"])
      assert.deepEqual(await answer(post(path, { card: "ci", session: null })), {
        ok: false,
        said,
      });
    assert.deepEqual(asked(), []);
  },
);

test(
  "a project put before another is written in the notebook, and told",
  within,
  async (context) => {
    const { ours, notebook, place, card } = await served(context),
      order = inside(notebook.home, "order");
    for (const id of ["a", "b"]) write(inside(notebook.projectsDir, `${id}.md`), "");
    write(card, "---\nproject: unwritten\n---\n");
    const done = { status: 200, text: JSON.stringify({ ok: true, said: "" }) };
    assert.deepEqual(await place({ project: "unwritten", before: "a" }), done);
    assert.equal(readFileSync(order, "utf8"), "unwritten\na\nb\n");
    write(order, "b\ngone\na\n"); // by hand, with one that may come back
    await told(
      ours,
      (now) => now.order.join() === "gone,a,unwritten,b",
      () => void place({ project: "b", before: null }),
    );
  },
);

test("only the ids of projects are taken, and from the page alone", within, async (context) => {
  const { notebook, place, ask } = await served(context);
  write(inside(notebook.projectsDir, "a.md"), "");
  const what = { project: "a", before: null };
  for (const origin of ["http://evil.example", "null", ""])
    assert.equal((await place(what, origin)).status, 403, origin);
  assert.equal((await ask("/api/order", { method: "POST" })).status, 403);
  for (const wrong of [null, {}, { project: "a" }, { project: 1, before: null }, ["a"]])
    assert.equal((await place(wrong)).status, 400);
  for (const [project, before] of [
    ["../a", null],
    ["a", "b"],
    ["a\nb", null],
  ]) {
    const { ok, said } = fieldsOf(JSON.parse((await place({ project, before })).text));
    assert.equal(ok, false);
    assert.match(String(said), /^The project went back to its place: no such project/);
  }
  assert.equal(existsSync(inside(notebook.home, "order")), false);
});

test("what the page ticks is written on the card, and told", within, async (context) => {
  const { card, ours, post } = await served(context),
    text =
      "---\ntitle: CI\nstatus: active\n---\n\n## Steps\n\n- [ ] One\n  - [ ] Two\n- [ ] Three\n\n## To do\n\n- [ ] Two\n";
  write(card, text);
  const said = async (path: string, what: unknown) => {
    const { status, text: answer } = await post(path, what);
    return [status, answer ? fieldsOf(JSON.parse(answer)) : null];
  };
  await told(
    ours,
    ({ cards }) => cards[0]?.steps[1]?.done === true,
    () => void post("/api/tick", { card: "ci", step: "Three", done: true }),
  );
  assert.deepEqual(await said("/api/tick", { card: "ci", task: "Two", done: true }), [
    200,
    { ok: true, said: "Ticked: Two" },
  ]);
  assert.equal(
    readFileSync(card, "utf8"),
    text.replace("[ ] Three", "[x] Three").replace("\n- [ ] Two", "\n- [x] Two"),
  );
  assert.deepEqual(await said("/api/tick", { card: "ci", step: "One", done: true }), [
    200,
    { ok: false, said: 'The card stays as it was: "One" has something left over: Two' },
  ]);
  await post("/api/tick", { card: "ci", task: "Two", of: "One", done: true });
  await post("/api/tick", { card: "ci", step: "One", done: true });
  assert.equal(readFileSync(card, "utf8"), text.replaceAll("[ ]", "[x]"));
  assert.deepEqual(await said("/api/tick", { card: "ci", step: "Gone", done: true }), [
    200,
    { ok: false, said: "The card stays as it was: no longer on the card: Gone" },
  ]);
});

test(
  "what looks done is told to the page, which can say that it isn't",
  within,
  async (context) => {
    const { notebook, card, ours, post } = await served(context),
      text = "---\ntitle: CI\nstatus: active\n---\n\n## To do\n\n- [ ] Look\n",
      claim: Claim = {
        what: { task: "Look", of: null },
        is: "done",
        quote: "I looked.",
        isSure: true,
        missing: "",
      },
      ask = async (path: string, what: unknown) =>
        fieldsOf(JSON.parse((await post(path, what)).text));
    write(card, text);
    const { claims } = await told(
      ours,
      (now) => now.claims["ci"] !== undefined,
      () => openStore(notebook).claim("ci", uuid(1), [claim]),
    );
    assert.equal(claims["ci"]?.[0]?.quote, "I looked.");
    const refused = await ask("/api/refuse", { card: "ci", task: "Look" });
    assert.deepEqual([refused["ok"], refused["said"]], [true, "Still to do: Look"]);
    const after = await told(ours, (now) => !now.claims["ci"]);
    assert.deepEqual(after.tally, { right: 0, wrong: 1, inARow: 0 });
    await ask("/api/undo", { change: refused["undo"] });
    await told(ours, (now) => now.claims["ci"]?.length === 1);
    assert.equal(readFileSync(card, "utf8"), text);
    assert.deepEqual(await ask("/api/refuse", { card: "ci", task: "Gone" }), {
      ok: false,
      said: "The card stays as it was: nothing is said of it any more",
    });
    assert.equal((await post("/api/refuse", { card: "ci" })).status, 400);
    const other = await post("/api/refuse", { card: "ci", task: "Look" }, "http://evil.example");
    assert.equal(other.status, 403);
  },
);

test(
  "a status is changed from the page, says what goes on, and can be taken back",
  within,
  async (context) => {
    const { card, notebook, post } = await served(context),
      text = "---\ntitle: CI\nstatus: paused\ndate: 2026-01-02\n---\n\n## To do\n\n- [x] Look\n",
      read = (): string => readFileSync(card, "utf8"),
      ask = async (path: string, what: unknown) =>
        fieldsOf(JSON.parse((await post(path, what)).text)),
      set = (status: string) => ask("/api/status", { card: "ci", status });
    write(card, text);
    write(inside(notebook.dir, "under.md"), "---\nparent: ci\n---\n");
    write(inside(notebook.dir, "further.md"), "---\nparent: under\nstatus: idea\n---\n");
    write(inside(notebook.dir, "over.md"), "---\nparent: ci\nstatus: done\n---\n");
    const ended = await set("done");
    assert.equal(ended["said"], "“CI” is done, 2 threads go on under it.");
    assert.equal(read(), text.replace("paused", "done"));
    // What Claude writes under the lines at the top meanwhile stays.
    write(card, `${read()}- [ ] Another\n`);
    const back = { ok: true, said: "It is as it was before." };
    assert.deepEqual(await ask("/api/undo", { change: ended["undo"] }), back);
    assert.equal(read(), `${text}- [ ] Another\n`);
    // Going on with it is something new: it isn't dormant.
    const goes = await set("active");
    assert.equal(goes["said"], "“CI” is in progress again.");
    assert.match(read(), new RegExp(`^status: active\ndate: ${today()}$`, "m"));
    await ask("/api/undo", { change: goes["undo"] });
    assert.equal(read(), `${text}- [ ] Another\n`);
    // One that is set aside isn't left to do either.
    await ask("/api/status", { card: "further", status: "aside" });
    const aside = await set("aside");
    assert.equal(aside["said"], "“CI” is set aside, 1 thread goes on under it.");
    assert.match(read(), /^status: aside$/m);
  },
);

test(
  "the page says in which other thread one was done, and takes it back",
  within,
  async (context) => {
    const { card, notebook, post } = await served(context),
      text = "---\ntitle: CI\nstatus: idea\n---\n",
      ask = async (path: string, what: unknown) =>
        fieldsOf(JSON.parse((await post(path, what)).text)),
      read = (): string => readFileSync(card, "utf8");
    write(card, text);
    write(inside(notebook.dir, "costs.md"), "---\ntitle: Costs\n---\n");
    write(inside(notebook.dir, "below.md"), "---\nparent: ci\n---\n");
    const status = "done",
      done = await ask("/api/status", { card: "ci", status, doneIn: "costs" });
    assert.equal(done["said"], "“CI” is done, in “Costs”, 1 thread goes on under it.");
    assert.equal(read(), "---\ntitle: CI\nstatus: done\ndone-in: costs\n---\n");
    await ask("/api/undo", { change: done["undo"] });
    assert.equal(read(), text);
    for (const doneIn of ["ci", "gone", "../ci"])
      assert.equal((await ask("/api/status", { card: "ci", status, doneIn }))["ok"], false);
    for (const wrong of [
      { status, doneIn: null },
      { status, doneIn: ["costs"] },
      { status: "aside", doneIn: "costs" },
      { status: "active", doneIn: "costs" },
    ])
      assert.equal((await post("/api/status", { card: "ci", ...wrong })).status, 400);
    assert.equal(read(), text);
  },
);

test(
  "a task goes elsewhere from the page, and a step becomes a thread",
  within,
  async (context) => {
    const { card, notebook, post } = await served(context),
      text =
        "---\ntitle: CI\n---\n\n## Steps\n\n- [ ] One\n  - [ ] Two\n- [ ] Three\n\n## To do\n\n- [ ] Four\n",
      other = write(inside(notebook.dir, "other.md"), "---\ntitle: Other\n---\n"),
      ask = async (path: string, what: unknown) =>
        fieldsOf(JSON.parse((await post(path, what)).text)),
      put = (what: object) => ask("/api/task", { card: "ci", task: "Two", of: "One", ...what }),
      read = (): string => readFileSync(card, "utf8");
    write(card, text);
    const moves = [
      [{ step: "Three", before: null }, "“Two” is now in the step “Three”."],
      [{ step: null, before: "Four" }, "“Two” is in no step now."],
      [{ other: "other" }, "“Two” is now a task of “Other”."],
    ] as const;
    for (const [to, said] of moves) {
      const moved = await put(to);
      assert.equal(moved["said"], said);
      assert.notEqual(read(), text);
      await ask("/api/undo", { change: moved["undo"] });
      assert.equal(read(), text);
    }
    assert.equal(readFileSync(other, "utf8"), "---\ntitle: Other\n---\n");
    // Its place among the others shows by itself.
    const same = await put({ task: "Four", of: null, step: null, before: null });
    assert.deepEqual([same["ok"], same["said"]], [true, ""]);
    assert.deepEqual(await put({ task: "Gone", step: null, before: null }), {
      ok: false,
      said: "The card stays as it was: no longer to do on the card: Gone",
    });

    const made = await ask("/api/thread", { card: "ci", step: "One" });
    assert.equal(made["said"], "“One” is a thread now, with its task.");
    assert.equal(
      readFileSync(inside(notebook.dir, "one.md"), "utf8").replace(/^date: .*\n/m, ""),
      '---\ntitle: "One"\nstatus: idea\nparent: ci\n---\n\n## To do\n\n- [ ] Two\n',
    );
    assert.match(read(), /- \[ \] One \[\[one\]\]\n- \[ \] Three\n/);
    await ask("/api/undo", { change: made["undo"] });
    assert.equal(read(), text);
    assert.ok(!existsSync(inside(notebook.dir, "one.md")));

    const isRefused = async (path: string, what: object, origin?: string) =>
      (await post(path, { card: "ci", ...what }, origin)).status;
    for (const to of [{}, { step: null }, { before: null }, { step: 1, before: null }])
      assert.equal(await isRefused("/api/task", { task: "Two", ...to }), 400);
    const both = { task: "Two", other: "other", step: null, before: null };
    assert.equal(await isRefused("/api/task", both), 400);
    assert.equal(await isRefused("/api/thread", {}), 400);
    const evil = "http://evil.example";
    assert.equal(await isRefused("/api/task", { task: "Two", other: "other" }, evil), 403);
    assert.equal(await isRefused("/api/thread", { step: "One" }, evil), 403);
    assert.equal(read(), text);
  },
);

test(
  "a thread is done once nothing is left over in it, and each thing left can be set aside",
  within,
  async (context) => {
    const { card, notebook, post } = await served(context),
      text =
        "---\ntitle: CI\nstatus: active\n---\n\n## Steps\n\n- [ ] One\n  - [ ] Two\n- [ ] Three [[other]]\n- [ ] Four\n  - [ ] Five\n\n## To do\n\n- [ ] Two\n",
      ask = async (path: string, what: object) =>
        fieldsOf(JSON.parse((await post(path, { card: "ci", ...what })).text)),
      read = (): string => readFileSync(card, "utf8");
    write(card, text);
    write(inside(notebook.dir, "other.md"), "---\ntitle: Other\n---\n");
    const refused = {
      ok: false,
      said: 'The card stays as it was: "ci" has something left over: One, Two, Three, Four, Five, Two',
    };
    assert.deepEqual(await ask("/api/status", { status: "done" }), refused);
    assert.deepEqual(await ask("/api/status", { status: "done", doneIn: "other" }), refused);
    assert.equal(read(), text);

    const task = await ask("/api/aside", { task: "Two", of: "One" });
    assert.equal(task["said"], "“Two” is set aside.");
    assert.equal(read(), text.replace("  - [ ] Two", "  - [-] Two"));
    await ask("/api/undo", { change: task["undo"] });
    assert.equal(read(), text);
    await ask("/api/aside", { task: "Two" });
    // What is in a step goes with it, and comes back with it.
    const step = await ask("/api/aside", { step: "One" }),
      without = read();
    assert.equal(step["said"], "“One” is set aside, with its task.");
    const back = await ask("/api/back", { step: "One" });
    assert.equal(back["said"], "“One” is to do again.");
    assert.equal(read(), without.replace("- [-] One", "- [ ] One"));
    await ask("/api/undo", { change: back["undo"] });
    assert.equal(read(), without);
    const said = "“Three” is no longer in the plan. Its thread goes on.";
    assert.equal((await ask("/api/aside", { step: "other" }))["said"], said);
    const made = await ask("/api/thread", { step: "Four", apart: true });
    assert.equal(made["said"], "“Four” is a thread of its own now, with its task.");
    assert.match(
      read(),
      /- \[-\] One\n {2}- \[ \] Two\n- \[-\] Three \[\[other\]\]\n- \[-\] Four \[\[four\]\]\n/,
    );
    // One that became a thread goes by it, and has the title of that thread when it has no name of its own.
    const four = await ask("/api/back", { step: "four" });
    assert.equal(four["said"], "“Four” is to do again.");
    await ask("/api/undo", { change: four["undo"] });
    assert.equal((await ask("/api/status", { status: "done" }))["ok"], true);
    assert.match(read(), /^status: done$/m);

    const status = async (path: string, what: object, origin?: string) =>
      (await post(path, { card: "ci", ...what }, origin)).status;
    assert.equal(await status("/api/aside", {}), 400);
    assert.equal(await status("/api/back", {}), 400);
    assert.equal(await status("/api/back", { step: "One" }, "http://evil.example"), 403);
    assert.equal(await status("/api/thread", { step: "Four", apart: "yes" }), 400);
    assert.equal(await status("/api/aside", { step: "Four" }, "http://evil.example"), 403);
  },
);

test("a thread is put in one of the three places from the page", within, async (context) => {
  const { card, notebook, post } = await served(context),
    other = write(inside(notebook.dir, "other.md"), "---\ntitle: Other\npriority: 2\n---\n"),
    ask = async (path: string, what: unknown) =>
      fieldsOf(JSON.parse((await post(path, what)).text)),
    read = () => [readFileSync(card, "utf8"), readFileSync(other, "utf8")];
  write(card, "---\ntitle: CI\n---\n");
  const before = read(),
    { said, undo } = await ask("/api/priority", { card: "ci", place: 2 });
  assert.equal(said, "“CI” is priority 2, instead of “Other”.");
  assert.deepEqual(read(), ["---\ntitle: CI\npriority: 2\n---\n", "---\ntitle: Other\n---\n"]);
  await ask("/api/undo", { change: undo });
  assert.deepEqual(read(), before);
  const none = await ask("/api/priority", { card: "other", place: null });
  assert.equal(none["said"], "“Other” is no longer a priority.");
  for (const place of [0, 4, "1", undefined, [1]])
    assert.equal((await post("/api/priority", { card: "ci", place })).status, 400);
  assert.equal(
    (await post("/api/priority", { card: "ci", place: 1 }, "http://evil.example")).status,
    403,
  );
});

test("a thread is put elsewhere from the page, and comes back", within, async (context) => {
  const { card, notebook, post } = await served(context),
    text = "---\ntitle: CI\nproject: app\nbranch: x\n---\n",
    ask = async (path: string, what: unknown) =>
      fieldsOf(JSON.parse((await post(path, what)).text)),
    move = (to: object) => ask("/api/move", { card: "ci", ...to }),
    read = (): string => readFileSync(card, "utf8");
  write(card, text);
  write(inside(notebook.dir, "costs.md"), "---\ntitle: Costs\n---\n");
  write(inside(notebook.dir, "below.md"), "---\nparent: ci\n---\n");
  write(inside(notebook.dir, "..", "projects", "home.md"), "---\ntitle: At home\n---\n");
  const under = await move({ parent: "costs" });
  assert.equal(under["said"], "“CI” is now under “Costs”.");
  assert.equal(read(), "---\ntitle: CI\nbranch: x\nparent: costs\n---\n");
  await ask("/api/undo", { change: under["undo"] });
  assert.equal(read(), text);
  assert.equal(
    (await move({ project: "home" }))["said"],
    "“CI” is now at the root of the project “At home”.",
  );
  assert.equal((await move({ project: null }))["said"], "“CI” is no longer in a project.");
  assert.equal(read(), "---\ntitle: CI\nbranch: x\n---\n");
  for (const to of [{ parent: "below" }, { parent: "ci" }, { parent: "../ci" }, { project: "/" }])
    assert.equal((await move(to))["ok"], false);
  assert.equal(read(), "---\ntitle: CI\nbranch: x\n---\n");
  for (const to of [{}, { parent: null }, { project: 1 }, { parent: "costs", project: null }])
    assert.equal((await post("/api/move", { card: "ci", ...to })).status, 400);
  assert.equal(
    (await post("/api/move", { card: "ci", project: null }, "http://evil.example")).status,
    403,
  );
});

test("a thread is put in order, or after another, and comes back", within, async (context) => {
  const { card, notebook, post } = await served(context),
    order = inside(notebook.home, "thread-order"),
    made = (name: string, lines: string): AbsolutePath =>
      write(inside(notebook.dir, `${name}.md`), `---\ntitle: ${name}\n${lines}---\n`);
  const ask = async (path: string, what: unknown) =>
    fieldsOf(JSON.parse((await post(path, what)).text));
  write(card, "---\ntitle: CI\ndate: 2026-12-05\n---\n");
  const costs = made("costs", "date: 2026-12-04\n"),
    cache = made("cache", "parent: costs\n"),
    before = [card, costs, cache].map((file) => readFileSync(file, "utf8"));
  const placed = await ask("/api/move", { card: "ci", project: null, before: null });
  assert.equal(placed["said"], "“CI” has its new place.");
  assert.equal(readFileSync(order, "utf8"), "costs\nci\n");
  assert.equal((await ask("/api/undo", { change: placed["undo"] }))["ok"], true);
  assert.equal(readFileSync(order, "utf8"), "");
  const moved = await ask("/api/move", { card: "ci", parent: "costs", before: "cache" });
  assert.equal(moved["said"], "“CI” is now under “costs”.");
  assert.equal(readFileSync(order, "utf8"), "ci\ncache\n");
  await ask("/api/undo", { change: moved["undo"] });
  const linked = await ask("/api/link", { card: "ci", to: "cache", as: "after" });
  assert.equal(linked["said"], "“CI” now comes after “cache”.");
  assert.equal(readFileSync(order, "utf8"), "cache\nci\n");
  assert.match(
    readFileSync(card, "utf8"),
    /\nneeds: cache\nparent: costs\n|\nparent: costs\nneeds: cache\n/,
  );
  await ask("/api/undo", { change: linked["undo"] });
  assert.deepEqual(
    [card, costs, cache].map((file) => readFileSync(file, "utf8")),
    before,
  );
  for (const what of [
    { card: "costs", to: "cache", as: "after" },
    { card: "ci", to: "gone", as: "before" },
  ])
    assert.equal((await ask("/api/link", what))["ok"], false);
  for (const what of [{}, { card: "ci", to: "cache" }, { card: "ci", to: "cache", as: "part" }])
    assert.equal((await post("/api/link", what)).status, 400);
  assert.equal((await post("/api/move", { card: "ci", project: null, before: 1 })).status, 400);
});

test(
  "an idea is noted from the page, in its place, and can be taken back",
  within,
  async (context) => {
    const { card, notebook, post } = await served(context),
      ask = async (path: string, what: unknown) =>
        fieldsOf(JSON.parse((await post(path, what)).text)),
      file = inside(notebook.dir, "water-the-roof.md"),
      front = `---\ntitle: "Water the roof"\nstatus: idea\ndate: ${today()}\n`,
      title = "Water the roof";
    write(card, "---\ntitle: CI\n---\n");
    write(inside(notebook.projectsDir, "home.md"), "---\ntitle: At home\n---\n");
    const under = await ask("/api/idea", { title, parent: "ci" });
    assert.equal(under["said"], "Idea noted under “CI”.");
    assert.equal(readFileSync(file, "utf8"), `${front}parent: ci\n---\n`);
    assert.equal((await ask("/api/undo", { change: under["undo"] }))["ok"], true);
    assert.equal(existsSync(file), false);
    const inHome = await ask("/api/idea", { title, project: "home" });
    assert.equal(inHome["said"], "Idea noted at the root of the project “At home”.");
    assert.equal(readFileSync(file, "utf8"), `${front}project: home\n---\n`);
    // Something was written on it since, even under its lines at the top: it stays.
    write(file, `${readFileSync(file, "utf8")}\n## To do\n\n- [ ] Look\n`);
    assert.equal((await ask("/api/undo", { change: inHome["undo"] }))["ok"], false);
    assert.equal(existsSync(file), true);
    const none = await ask("/api/idea", { title: "Alone", project: null });
    assert.equal(none["said"], "Idea noted, in no project.");
  },
);

test("the title of an idea is only a title, whatever is typed", within, async (context) => {
  const { card, notebook, post } = await served(context),
    names = () => readdirSync(notebook.dir).toSorted(),
    note = async (title: unknown, to: object = { project: null }) => {
      const before = names(),
        { status } = await post("/api/idea", { title, ...to }),
        [made] = names().filter((name) => !before.includes(name));
      if (made === undefined) return { status };
      const text = readFileSync(inside(notebook.dir, made), "utf8");
      return { status, made, text, title: parse(text, "x").title };
    };
  write(card, "---\ntitle: CI\n---\n");
  // On one line, without what a terminal would obey, and not too long.
  assert.equal((await note("  Two\n lines\tand\u2028more ")).title, "Two lines and more");
  assert.equal((await note("Red \u001b[31m\u0007 \u202eback")).title, "Red [31m back");
  const long = await note("🙂é".repeat(150));
  assert.equal(long.title, "🙂é".repeat(100));
  // A path only gives its letters to the name of the file, which stays in the folder of the cards.
  const path = await note("../../.ssh/config");
  assert.equal(path.made, "ssh-config.md");
  assert.equal(path.title, "../../.ssh/config");
  assert.equal((await note("ci")).made, "ci-2.md");
  assert.equal(readFileSync(card, "utf8"), "---\ntitle: CI\n---\n");
  // Lines like those at the top of a card, or a command, are words of the title and nothing else.
  const lines = await note('x"\n---\ndir: /\nstatus: done\n---\n## To do\n$(rm -rf /)');
  assert.equal(lines.title, 'x" --- dir: / status: done --- ## To do $(rm -rf /)');
  const { dir, status, todo } = parse(lines.text ?? "", "x");
  assert.deepEqual([dir, status, todo], [null, "idea", []]);
  // It can be that of a bug, or of an epic.
  assert.match(
    (await note("It fails", { project: null, type: "bug" })).text ?? "",
    /\ntype: bug\n/,
  );
  assert.equal((await note("x", { project: null, type: "task" })).status, 400);
  const count = names().length;
  for (const wrong of ["", " \n ", "\u001b", 1, null, ["x"], undefined])
    assert.equal((await note(wrong)).status, 400);
  for (const to of [{}, { parent: 1 }, { parent: "ci", project: null }])
    assert.equal((await note("x", to)).status, 400);
  for (const to of [{ parent: "gone" }, { parent: "../ci" }, { project: "gone" }])
    assert.deepEqual(await note("x", to), { status: 200 }); // refused, with what is wrong
  const elsewhere = await post("/api/idea", { title: "x", project: null }, "http://evil.example");
  assert.equal(elsewhere.status, 403);
  assert.equal(names().length, count);
});

test(
  "what a thread is for is said from the page, and can be taken back",
  within,
  async (context) => {
    const { card, post } = await served(context),
      text = "---\ntitle: CI\ntype: build\n---\n\n## To do\n\n- [ ] Look\n",
      read = (): string => readFileSync(card, "utf8"),
      ask = async (path: string, what: unknown) =>
        fieldsOf(JSON.parse((await post(path, what)).text));
    write(card, text);
    const made = await ask("/api/type", { card: "ci", type: "bug" });
    assert.equal(made["said"], "“CI” is a bug.");
    assert.equal(read(), text.replace("build", "bug"));
    await ask("/api/undo", { change: made["undo"] });
    assert.equal(read(), text);
    assert.equal(
      (await ask("/api/type", { card: "ci", type: "epic" }))["said"],
      "“CI” is an epic.",
    );
    assert.equal(
      (await ask("/api/type", { card: "ci", type: null }))["said"],
      "“CI” is an exploration.",
    );
    assert.equal(read(), text.replace("type: build\n", ""));
    assert.equal((await ask("/api/type", { card: "../ci", type: "epic" }))["ok"], false);
    for (const wrong of [{ card: "ci" }, { card: "ci", type: "task" }, { card: 1, type: "bug" }])
      assert.equal((await post("/api/type", wrong)).status, 400);
    const elsewhere = await post("/api/type", { card: "ci", type: "bug" }, "http://evil.example");
    assert.equal(elsewhere.status, 403);
  },
);

test(
  "the person says where a session that waits goes, and can take it back",
  within,
  async (context) => {
    const { card, cwd, ours, post, notebook } = await served(context),
      store = openStore(notebook),
      before = readFileSync(card, "utf8");
    write(inside(notebook.projectsDir, "app.md"), "---\ntitle: App\n---\n");
    const propose = (n: number, on: string | null) =>
      store.propose({
        ...{ card: on, title: `Slow ${n}`, question: "Why?", to: { project: "app" }, isSure: true },
        session: { id: uuid(n), date: "2026-12-20", machine: "Mac", title: `S${n}`, cwd },
      });
    const waiting = (count: number, then?: () => void) =>
      told(ours, (one) => one.proposals.length === count, then);
    const settle = async (path: string, what: object) => {
      const { ok, said, undo } = fieldsOf(JSON.parse((await post(path, what)).text));
      return { ok, said, undo };
    };
    const now = await waiting(3, () => {
      propose(7, "ci");
      propose(8, "gone");
      propose(9, null);
    });
    assert.deepEqual(
      new Map(now.proposals.map((one) => [one.session.id, [one.card, one.isSure]])),
      new Map([
        [uuid(7), ["ci", true]],
        [uuid(8), [null, false]], // the card that it named isn't there
        [uuid(9), [null, true]],
      ]),
    );
    assert.equal(now.folders[uuid(7)], shorten(cwd));

    const joined = await settle("/api/file", { session: uuid(7), card: "ci" });
    assert.deepEqual([joined.ok, joined.said], [true, "Session added to “Slow CI”."]);
    assert.match(readFileSync(card, "utf8"), new RegExp(`· S7 · \`${uuid(7)}\``));
    await waiting(2);
    const twice = await settle("/api/file", { session: uuid(7), card: null });
    assert.deepEqual([twice.ok, twice.said], [false, "This session no longer waits for you."]);
    await post("/api/undo", { change: joined.undo });
    assert.equal(readFileSync(card, "utf8"), before);

    const made = await settle("/api/file", { session: uuid(8), card: null });
    assert.equal(made.said, "“Slow 8” is a thread now.");
    const isMade = ({ id }: { id: string }): boolean => id === "slow-8",
      { cards } = await told(ours, (one) => one.cards.some(isMade)),
      fresh = cards.find(isMade);
    assert.deepEqual([fresh?.project, fresh?.question, fresh?.dir], ["app", "Why?", shorten(cwd)]);
    await post("/api/undo", { change: made.undo });
    assert.ok(!existsSync(inside(notebook.dir, "slow-8.md")));

    const left = await settle("/api/leave", { session: uuid(9) });
    assert.equal(left.said, "“Slow 9” is on no card, and won't be proposed again.");
    const isLeft = ({ session }: { session: { id: string } }): boolean => session.id === uuid(9);
    await told(ours, (one) => one.proposals.length === 2 && !one.proposals.some(isLeft));
    await post("/api/undo", { change: left.undo });
    await waiting(3);
  },
);

test("only a session that waits is filed, and from the page alone", within, async (context) => {
  const { cwd, post, notebook } = await served(context),
    store = openStore(notebook),
    session = { id: uuid(7), date: "2026-12-20", machine: "Mac", title: "S", cwd };
  store.propose({
    card: null,
    title: "T",
    question: "",
    to: { project: null },
    isSure: false,
    session,
  });
  for (const path of ["/api/file", "/api/leave"]) {
    const what = { session: uuid(7), card: null };
    assert.equal((await post(path, what, "http://evil.example")).status, 403);
    assert.equal((await post(path, { ...what, session: 7 })).status, 400);
  }
  for (const card of [undefined, 1, ["ci"]])
    assert.equal((await post("/api/file", { session: uuid(7), card })).status, 400);
  for (const [session, card] of [
    ["../threads/ci", "ci"],
    [uuid(1), "ci"],
    [uuid(7), "../ci"],
  ]) {
    const { text } = await post("/api/file", { session, card });
    assert.equal(fieldsOf(JSON.parse(text))["ok"], false);
  }
  assert.equal(store.loadProposals().length, 1);
});

test("a change is taken back once, and not over a later one", within, async (context) => {
  const { card, post } = await served(context),
    ask = async (path: string, what: unknown) =>
      fieldsOf(JSON.parse((await post(path, what)).text)),
    late = { ok: false, said: "It is too late to undo this." };
  write(card, "---\nstatus: active\n---\n");
  const { undo: change } = await ask("/api/status", { card: "ci", status: "paused" });
  write(card, "---\nstatus: done\n---\n");
  assert.deepEqual(await ask("/api/undo", { change }), {
    ok: false,
    said: 'This can\'t be undone: "ci" has changed since',
  });
  assert.equal(readFileSync(card, "utf8"), "---\nstatus: done\n---\n");
  write(card, "---\nstatus: paused\n---\n");
  assert.equal((await ask("/api/undo", { change }))["ok"], true);
  assert.deepEqual(await ask("/api/undo", { change }), late);
  assert.deepEqual(await ask("/api/undo", { change: "../ci" }), late);
  assert.equal((await post("/api/undo", {})).status, 400);
  assert.equal((await post("/api/undo", { change }, "http://evil.example")).status, 403);
});

test("only a card of the notebook is changed, and from the page alone", within, async (context) => {
  const { card, notebook, post } = await served(context),
    text = "## Steps\n\n- [ ] One\n",
    outside = write(inside(notebook.home, "outside.md"), text);
  write(card, text);
  for (const origin of ["http://evil.example", "null", ""]) {
    const tick = await post("/api/tick", { card: "ci", step: "One", done: true }, origin),
      done = await post("/api/status", { card: "ci", status: "done" }, origin);
    assert.deepEqual([tick.status, done.status], [403, 403], origin);
  }
  for (const wrong of [null, {}, { card: "ci", done: true }, { card: "ci", step: 1, done: true }])
    assert.equal((await post("/api/tick", wrong)).status, 400);
  for (const wrong of [null, { card: "ci" }, { card: 1, status: "done" }])
    assert.equal((await post("/api/status", wrong)).status, 400);
  for (const status of ["idea", "gone", "done\ndir: /", ["done"], true])
    assert.equal((await post("/api/status", { card: "ci", status })).status, 400);
  for (const [path, more] of [
    ["/api/tick", { step: "One" }],
    ["/api/status", { status: "done" }],
  ] as const) {
    const { text: answer } = await post(path, { card: "../outside", done: true, ...more });
    assert.deepEqual(fieldsOf(JSON.parse(answer)), {
      ok: false,
      said: "This card is no longer in the notebook.",
    });
  }
  assert.deepEqual([readFileSync(card, "utf8"), readFileSync(outside, "utf8")], [text, text]);
});

test("asked twice for a session that is closed, one tab opens", within, async (context) => {
  const { show, asked } = await served(context),
    what = { card: "ci", session: uuid(2) };
  const [one, two] = await Promise.all([show(what), show(what)]);
  assert.deepEqual(JSON.parse(one.text), { ok: true, said: "Opened in a tab: Slow CI" });
  assert.equal(two.text, one.text);
  const [tab, ...then] = asked();
  assert.match(tab ?? "", /^rex window new Slow CI /);
  assert.deepEqual(then, [SHOWN, "open -a Rex"]);
  await show(what); // Claude Code hasn't listed it yet
  assert.deepEqual(asked().slice(3), [
    `rex focus -s ${NEW_PANE} ${NEW_PANE}`,
    SHOWN,
    "open -a Rex",
  ]);
});

// Rex lets what ran in a tab go on for a minute once it is closed, and Claude Code still lists it.
test("a session whose tab was just closed is resumed in another, once", within, async (context) => {
  const { claudeDir, show, asked } = await served(context),
    what = { card: "ci", session: uuid(2) };
  writeOpen(claudeDir, uuid(2), goingOn(context, "block:closed"));
  const { text } = await show(what);
  assert.deepEqual(JSON.parse(text), { ok: true, said: "Opened in a tab: Slow CI" });
  assert.match(asked()[0] ?? "", new RegExp(`^rex window new .* claude --resume ${uuid(2)}$`));
  await show(what); // the only one that is listed is still the one of the closed tab
  assert.equal(asked().filter((line) => line.startsWith("rex window new")).length, 1);
});

test(
  "a session whose tab was closed before anything was said starts again from the card",
  within,
  async (context) => {
    const { card, claudeDir, cwd, show, asked } = await served(context);
    write(
      card,
      `---\ntitle: Slow CI\n---\n\n## Sessions\n\n- 2026-12-13 · Mac · S3 · \`${uuid(3)}\` · ${cwd}\n`,
    );
    writeOpen(claudeDir, uuid(3), goingOn(context, "block:closed"));
    const { text } = await show({ card: "ci", session: uuid(3) });
    assert.deepEqual(JSON.parse(text), {
      ok: true,
      said: "Typed into Claude's tab. Sending it is up to you.",
    });
    assert.match(asked()[0] ?? "", / --prefill=Read the card /);
  },
);

test(
  "the next step goes to the session that is there, and starts one when its tab was closed",
  within,
  async (context) => {
    const { claudeDir, post, asked } = await served(context),
      start = async (n: number): Promise<unknown> =>
        JSON.parse((await post("/api/start", { card: "ci", session: uuid(n) })).text);
    assert.deepEqual(await start(1), { ok: true, said: "Already open: Slow CI" });
    const note = writeOpen(claudeDir, uuid(2), goingOn(context));
    assert.deepEqual(await start(2), { ok: false, said: "This session is open, but not in Rex." });
    assert.ok(!asked().some((line) => line.startsWith("rex window new")));
    rmSync(note);
    writeOpen(claudeDir, uuid(2), goingOn(context, "block:closed"));
    assert.deepEqual(await start(2), {
      ok: true,
      said: "Typed into Claude's tab. Sending it is up to you.",
    });
    assert.match(asked().find((line) => line.startsWith("rex window new")) ?? "", / --prefill=/);
  },
);

test(
  "a session starts from its card, with its prompt filled, and in one tab",
  within,
  async (context) => {
    const { card, ours, asked, closeTab, post } = await served(context),
      start = async (): Promise<unknown> =>
        JSON.parse((await post("/api/start", { card: "ci" })).text);
    write(card, "---\ntitle: Slow CI\nstatus: active\n---\n");
    const [one, two] = await Promise.all([start(), start()]);
    assert.deepEqual(one, { ok: true, said: "Typed into Claude's tab. Sending it is up to you." });
    assert.deepEqual(two, one);
    const [tab = "", ...then] = asked(),
      id = /--session-id (\S+) --prefill=/.exec(tab)?.[1] ?? "";
    assert.ok(tab.endsWith(`--prefill=Read the card ${card} and let's pick this up.`), tab);
    assert.deepEqual(then, [SHOWN, "open -a Rex"]);
    // It is the one to go to at once, although Claude Code hasn't listed it.
    const now = await told(ours, ({ main }) => main["ci"] === id);
    assert.deepEqual(now.sessions, { [id]: { is: "starting" } });
    assert.deepEqual(await start(), { ok: true, said: "Already open: Slow CI" });
    closeTab();
    await start();
    assert.equal(asked().filter((line) => line.startsWith("rex window new")).length, 2);
    assert.equal(readFileSync(card, "utf8").match(/ · Slow CI · /g)?.length, 2);
  },
);

test("the step that a thread is at is in the prompt, on one line", within, async (context) => {
  const { card, notebook, asked, post } = await served(context),
    prompts = () => asked().flatMap((line) => /--prefill=(.*)$/.exec(line)?.[1] ?? []);
  write(
    card,
    "## Steps\n\n- [x] One\n- [ ] Sort “it”\x1b[A\r\n  Done when\tit is\n\n  sorted.\n  - [ ] By day\n  - [x] By name\n  - [ ] By size\n- [ ] Three\n",
  );
  const other = write(inside(notebook.dir, "other.md"), "## Steps\n\n- [ ] Sort it [[ci]]\n");
  for (const id of ["ci", "other"]) await post("/api/start", { card: id });
  assert.deepEqual(prompts(), [
    `Read the card ${card} and let's move on to the step “Sort “it” [A”. Done when it is sorted. Its open tasks: By day; By size.`,
    `Read the card ${other} and let's pick this up.`,
  ]);
});

test(
  "the card of an idea is in the prompt when it says more than its title, and so is the step it was",
  within,
  async (context) => {
    const { card, notebook, asked, post } = await served(context),
      idea = (name: string, more: string) =>
        write(
          inside(notebook.dir, `${name}.md`),
          `---\ntitle: ${name}\nstatus: idea\n---\n${more}`,
        );
    write(
      card,
      "## Steps\n\n- [ ] Sort all of it [[step]]\n  Done when it is sorted.\n  - [ ] By day\n",
    );
    idea("bare", "");
    const full = idea("full", "\n## To do\n\n- [ ] Look\n"),
      step = idea("step", "");
    for (const id of ["bare", "full", "step"]) await post("/api/start", { card: id });
    assert.deepEqual(
      asked().flatMap((line) => /--prefill=(.*)$/.exec(line)?.[1] ?? []),
      [
        "bare",
        `Read the card ${full} and let's pick this up.`,
        `Read the card ${step} and let's pick this up. It is the step “Sort all of it” of the card ${card}. Done when it is sorted. Its open tasks: By day.`,
      ],
    );
  },
);

test("a card opens in the person's editor, in a tab", within, async (context) => {
  const { card, asked, post } = await served(context),
    before = readFileSync(card, "utf8"),
    usual = process.env["EDITOR"];
  context.after(() => {
    if (usual === undefined) delete process.env["EDITOR"];
    else process.env["EDITOR"] = usual;
  });
  process.env["EDITOR"] = "code --wait";
  const { text } = await post("/api/edit", { card: "ci" });
  assert.deepEqual(JSON.parse(text), { ok: true, said: "Card opened in a tab." });
  const [tab = "", ...then] = asked();
  assert.match(tab, /^rex window new Card Slow CI /);
  assert.ok(tab.endsWith(` -- code --wait ${card}`), tab);
  assert.deepEqual(then, [SHOWN, "open -a Rex"]);
  assert.equal(readFileSync(card, "utf8"), before);
});

test("a tab opens for a card of the notebook, and from the page alone", within, async (context) => {
  const { notebook, post, asked } = await served(context),
    outside = write(inside(notebook.home, "outside.md"), "status: idea\n");
  for (const path of ["/api/start", "/api/edit"]) {
    for (const origin of ["http://evil.example", "null", ""])
      assert.equal((await post(path, { card: "ci" }, origin)).status, 403, origin);
    for (const wrong of [null, {}, { card: 1 }, { card: ["ci"] }])
      assert.equal((await post(path, wrong)).status, 400);
    for (const card of ["../outside", "gone", "--help"])
      assert.deepEqual(JSON.parse((await post(path, { card, text: "rm" })).text), {
        ok: false,
        said: "This card is no longer in the notebook.",
      });
  }
  assert.equal(readFileSync(outside, "utf8"), "status: idea\n");
  assert.deepEqual(asked(), []);
});

test("a card, a project or a session that changes is told at once", within, async (context) => {
  const { ours, notebook, card, claudeDir } = await served(context);
  const now = await told(ours, () => true);
  assert.deepEqual(now.sessions, {
    [uuid(1)]: { is: "open", busy: false, inApp: null },
    [uuid(2)]: { is: "closed", until: null },
  });
  assert.deepEqual(now.main, { ci: uuid(1) });
  await told(
    ours,
    ({ cards }) => cards[0]?.title === "Fast CI",
    () => write(card, "---\ntitle: Fast CI\n---\n"),
  );
  await told(
    ours,
    ({ projects }) => projects[0]?.id === "app",
    () => write(inside(notebook.projectsDir, "app.md"), ""),
  );
  await told(
    ours,
    ({ order }) => order[0] === "app",
    () => write(inside(notebook.home, "order"), "app\n"),
  );
  write(card, `---\ntitle: CI\n---\n\n## Sessions\n\n- a · b · c · ${uuid(1)} · ${notebook.cwd}\n`);
  const busyNow = ({ sessions }: Snapshot) => fieldsOf(sessions[uuid(1)])["busy"] === true;
  await told(ours, busyNow, () => writeOpen(claudeDir, uuid(1), process.pid, "busy"));
});

test(
  "the sessions that are open are told, on a card or not, but for those of another notebook",
  within,
  async (context) => {
    const { ours, notebook, claudeDir, cwd } = await served(context),
      { machine } = notebook;
    const open = (n: number, status: string, dir: string, entrypoint = "cli"): unknown =>
      writeOpen(claudeDir, uuid(n), goingOn(context), status, undefined, {
        ...{ name: `S${n}`, cwd: dir, entrypoint, statusUpdatedAt: n },
      });
    open(3, "waiting", cwd);
    open(4, "busy", inside(notebook.home, "..", "..", "elsewhere"));
    open(5, "busy", cwd, "sdk-cli"); // a program asked for it
    open(6, "busy", cwd);
    const { running } = await told(ours, (now) => now.running.length > 2),
      here = { on: machine, inApp: null };
    assert.deepEqual(
      running.toSorted((a, b) => a.id.localeCompare(b.id)),
      [
        { ...here, id: uuid(1), name: "", folder: null, is: "rests", since: null }, // on its card
        { ...here, id: uuid(3), name: "S3", folder: "app", is: "asks", since: 3 },
        { ...here, id: uuid(6), name: "S6", folder: "app", is: "busy", since: 6 },
      ],
    );
  },
);

test("a notebook that can't be read says why, and is back when it can", within, async (context) => {
  const { ours, notebook } = await served(context),
    inTheWay = inside(notebook.dir, "folder.md");
  const failed = await news(
    ours,
    (now) => !now.ok,
    () => folder(inTheWay),
  );
  assert.match(failed.ok ? "" : failed.why, /^That didn't work: EISDIR/);
  await told(
    ours,
    ({ cards }) => cards.length === 1,
    () => rmSync(inTheWay, { recursive: true }),
  );
});

test(
  "the settings change from the page, and what is said and written follows",
  within,
  async (context) => {
    const { ours, notebook, card, post, asked } = await served(context),
      config = inside(notebook.home, "config.json"),
      before = readFileSync(config, "utf8");
    const first = await told(ours, () => true);
    const { machine } = notebook;
    assert.deepEqual(first.settings, {
      lang: "en",
      machine,
      claudeCommand: null,
      name: null,
      filing: "off",
      filingModel: "opus",
      ticking: "ask",
      sync: "off",
    });
    assert.equal(first.isSetUp, true);
    assert.equal(first.claudeDir, shorten(notebook.claudeDir));

    const chosen = {
      name: "Perso",
      lang: "fr",
      machine: "Mini",
      claudeCommand: "lclaude",
      filing: "ask",
      filingModel: "sonnet",
      ticking: "auto",
      sync: "off",
    };
    const { text } = await post("/api/settings", chosen);
    assert.deepEqual(JSON.parse(text), { ok: true, said: "" });
    assert.deepEqual((await told(ours, () => true)).settings, chosen);
    assert.deepEqual(JSON.parse(readFileSync(config, "utf8")), {
      ...fieldsOf(JSON.parse(before)),
      ...chosen,
    });
    write(card, "---\ntitle: Slow CI\n---\n");
    await post("/api/start", { card: "ci", session: null });
    assert.match(
      asked()[0] ?? "",
      / -ic set \+m; lclaude "\$@"; .* lclaude --session-id .* --prefill=Lis la fiche /,
    );
    assert.match(readFileSync(card, "utf8"), / · Mini · Slow CI · /);

    // The person may write them too.
    await told(
      ours,
      ({ settings }) => settings.lang === "en",
      () => write(config, before),
    );
  },
);

test(
  "a tab on its way is still the same one once the settings have changed",
  within,
  async (context) => {
    const { show, post, asked } = await served(context),
      what = { card: "ci", session: uuid(2) };
    await show(what);
    await post("/api/settings", { lang: "fr" });
    await show(what); // Claude Code hasn't listed it yet
    assert.equal(asked().filter((line) => line.startsWith("rex window new")).length, 1);
  },
);

test(
  "only the settings that are known change, and from the page alone",
  within,
  async (context) => {
    const { notebook, post, ours } = await served(context),
      config = inside(notebook.home, "config.json"),
      before = readFileSync(config, "utf8");
    for (const wrong of [
      {},
      { lang: "de" },
      { filing: "yes" },
      { ticking: "yes" },
      { sync: true },
      { claudeConfigDir: "/tmp" },
    ])
      assert.equal((await post("/api/settings", wrong)).status, 400);
    assert.equal((await post("/api/settings", { lang: "fr" }, "http://evil.example")).status, 403);
    assert.equal(readFileSync(config, "utf8"), before);

    const isBroken = (now: News): boolean => !now.ok;
    const broken = await news(ours, isBroken, () => write(config, "{"));
    assert.match(broken.ok ? "" : broken.why, /config\.json/);
    const { ok, said } = fieldsOf(JSON.parse((await post("/api/settings", { lang: "fr" })).text));
    assert.deepEqual([ok, /^The settings stay as they were: /.test(String(said))], [false, true]);
    assert.equal(readFileSync(config, "utf8"), "{");
  },
);

test(
  "a notebook is synchronized once it has a repository, and the page says what goes wrong",
  within,
  async (context) => {
    const { notebook, post, ours } = await served(context),
      config = inside(notebook.home, "config.json"),
      before = readFileSync(config, "utf8");
    const turnOn = async () =>
      fieldsOf(JSON.parse((await post("/api/settings", { sync: "on" })).text));
    const { ok, said } = await turnOn();
    assert.equal(ok, false);
    assert.match(String(said), /isn't a git repository/);
    assert.equal(readFileSync(config, "utf8"), before);

    git(notebook.home, "init", "-b", "main"); // that leads nowhere
    assert.deepEqual(await turnOn(), { ok: true, said: "" });
    const { trouble, settings } = await told(ours, (now) => now.trouble !== null);
    assert.equal(settings.sync, "on");
    assert.match(trouble ?? "", /^Not synchronized with your other machines since .+: git fetch: /);
    await post("/api/settings", { sync: "off" });
    await told(ours, (now) => now.trouble === null);
  },
);

test("the name in the address says which notebook answers", within, async (context) => {
  const { all, list } = await servedTogether(context, "work", "perso"),
    [work, perso] = all;
  assert.ok(work && perso);
  assert.deepEqual(titlesIn(await told(work.ours, () => true)), ["work"]);
  assert.deepEqual(titlesIn(await told(perso.ours, () => true)), ["perso"]);

  // One can come and go while the server runs.
  write(list, "~/work\n");
  assert.equal((await perso.ask("/api/news")).status, 403);
  assert.equal((await work.ask("/api/news")).status, 200);
});

test("a page neither reads nor changes another notebook", within, async (context) => {
  const { all } = await servedTogether(context, "mine", "theirs"),
    [mine, theirs] = all;
  assert.ok(mine && theirs);
  write(inside(theirs.root, ".loose-threads", "threads", "secret.md"), "---\ntitle: Secret\n---\n");
  const before = readFileSync(theirs.card, "utf8"),
    said = async (path: string, what: object, more?: Asked) => {
      const { status, text } = await mine.post(path, what, more);
      return { status, ...(text && { ok: fieldsOf(JSON.parse(text))["ok"] }) };
    };
  // What only the other one has isn't there.
  assert.doesNotMatch((await mine.ask("/api/news")).text, /theirs|Secret/);
  for (const [path, what] of [
    ["/api/status", { status: "done" }],
    ["/api/edit", {}],
    ["/api/start", { session: null }],
    ["/api/type", { type: "bug" }],
  ] as const)
    assert.deepEqual(
      await said(path, { card: "secret", ...what }),
      { status: 200, ok: false },
      path,
    );

  // Nor does its page have a say at the address of the other one.
  for (const path of ["/api/status", "/api/settings", "/api/idea", "/api/show", "/api/undo"])
    assert.deepEqual(
      await said(path, { card: "own", status: "done", lang: "fr" }, { host: theirs.ours }),
      { status: 403 },
      path,
    );
  assert.equal(readFileSync(theirs.card, "utf8"), before);
  assert.equal(readFileSync(theirs.config, "utf8"), "{}");

  // What one has changed can't be taken back from the other.
  const { text } = await mine.post("/api/status", { card: "own", status: "done" }),
    { undo } = fieldsOf(JSON.parse(text));
  assert.match((await theirs.post("/api/undo", { change: undo })).text, /"ok":false/);
  assert.match((await mine.post("/api/undo", { change: undo })).text, /"ok":true/);
});

test(
  "a session only opens from its own notebook, and with its own Claude",
  within,
  async (context) => {
    const { all } = await servedTogether(context, "home", "office"),
      [home, office] = all;
    assert.ok(home && office);
    const { asked } = fakeRex(folder(HOME, "together", "bin"));
    process.env["PATH"] = `${inside(HOME, "together", "bin")}:${usualPath}`;
    context.after(() => void (process.env["PATH"] = usualPath));
    for (const [n, { root, config, card }] of [home, office].entries()) {
      const claudeDir = folder(root, ".claude");
      write(config, JSON.stringify({ claudeConfigDir: claudeDir }));
      writeTranscript(claudeDir, root, uuid(n));
      write(
        card,
        `---\ntitle: T\n---\n\n## Sessions\n\n- 2026-12-11 · Mac · S · \`${uuid(n)}\` · ${root}\n`,
      );
    }
    const show = async (from: typeof home, n: number): Promise<unknown> =>
      fieldsOf(JSON.parse((await from.post("/api/show", { card: "own", session: uuid(n) })).text))[
        "ok"
      ];
    assert.equal(await show(home, 1), false);
    assert.deepEqual(asked(), []);
    assert.equal(await show(home, 0), true);
    assert.equal(await show(office, 1), true);
    const opened = asked().filter((line) => line.startsWith("rex window new"));
    assert.equal(opened.length, 2);
    assert.match(opened[0] ?? "", /CLAUDE_CONFIG_DIR=\S*\/home\/\.claude /);
    assert.match(opened[1] ?? "", /CLAUDE_CONFIG_DIR=\S*\/office\/\.claude /);
  },
);

test("settings that can't be read keep no other notebook from working", within, async (context) => {
  const { all } = await servedTogether(context, "torn", "whole"),
    [torn, whole] = all;
  assert.ok(torn && whole);
  const works = async (): Promise<void> => {
    assert.deepEqual(titlesIn(await told(whole.ours, () => true)), ["whole"]);
    assert.match(
      (await whole.post("/api/status", { card: "own", status: "active" })).text,
      /"ok":true/,
    );
  };
  // From the start, nothing says at which address it is.
  write(torn.config, "{");
  assert.equal((await torn.ask("/api/news")).status, 403);
  await works();

  // Mended, it is there. Broken again, its page says why.
  write(torn.config, "{}");
  assert.deepEqual(titlesIn(await told(torn.ours, () => true)), ["torn"]);
  const { why } = {
    why: "",
    ...(await news(
      torn.ours,
      ({ ok }) => !ok,
      () => write(torn.config, "{"),
    )),
  };
  assert.match(why, /torn\/\.loose-threads\/config\.json: /);
  await works();
});

test("a notebook that changes its name tells its page where to go", within, async (context) => {
  const { all, port } = await servedTogether(context, "before", "other"),
    [before, other] = all;
  assert.ok(before && other);
  assert.equal((await told(before.ours, () => true)).host, "before.localhost");
  await before.post("/api/settings", { name: "Après" });
  assert.equal((await told(before.ours, () => true)).host, "apres.localhost");
  assert.deepEqual(titlesIn(await told(`apres.localhost:${port}`, () => true)), ["before"]);

  // The name that it left can be another's.
  await other.post("/api/settings", { name: "before" });
  assert.deepEqual(titlesIn(await told(before.ours, () => true)), ["other"]);
  // A page that still shows the one before, as in a computer that was asleep, changes nothing there.
  const { status, text } = await before.post("/api/status", { card: "own", status: "done" });
  assert.equal(status, 409);
  assert.match(text, /Reload/);
  assert.doesNotMatch(readFileSync(other.card, "utf8"), /done/);
});

test("a page stays on its notebook when another one takes its name", within, async (context) => {
  const { all } = await servedTogether(context, "taker", "rightful"),
    [taker, rightful] = all;
  assert.ok(taker && rightful);
  assert.deepEqual(titlesIn(await told(rightful.ours, () => true)), ["rightful"]);
  write(taker.config, '{ "name": "rightful" }'); // by hand: the page would refuse it
  await rightful.post("/api/status", { card: "own", status: "done" });
  assert.match(readFileSync(rightful.card, "utf8"), /status: done/);
  assert.doesNotMatch(readFileSync(taker.card, "utf8"), /done/);
  assert.deepEqual(titlesIn(await told(rightful.ours, () => true)), ["rightful"]);
});

test("a name that comes to the address of another notebook is refused", within, async (context) => {
  const { all } = await servedTogether(context, "one", "two"),
    [one, two] = all;
  assert.ok(one && two);
  const { ok, said } = fieldsOf(
    JSON.parse((await two.post("/api/settings", { name: "One!" })).text),
  );
  assert.equal(ok, false);
  assert.match(String(said), /one\.localhost/);
  assert.equal(readFileSync(two.config, "utf8"), "{}");

  // Written in the file, it doesn't send the page to the other one.
  write(two.config, '{ "name": "one" }');
  assert.equal((await told(two.ours, ({ settings }) => settings.name === "one")).host, null);
});

test("what goes wrong as the page is answered is said in a sentence", within, async (context) => {
  const { all, list } = await servedTogether(context, "failing"),
    [failing] = all;
  assert.ok(failing);
  const said = async (path: string) => {
    const { status, text } = await failing.ask(path);
    return [status, String(fieldsOf(JSON.parse(text))["said"])];
  };
  chmodSync(write(inside(failing.root, ".loose-threads", "icon.svg"), ""), 0o000);
  write(failing.config, '{ "lang": "fr" }');
  await told(failing.ours, ({ settings }) => settings.lang === "fr");
  const [status, french] = await said("/icon.svg");
  assert.equal(status, 500);
  assert.match(String(french), /^Ça n'a pas marché : EACCES/);
  rmSync(list);
  folder(list);
  assert.match(String((await said("/"))[1]), /^That didn't work: EISDIR/);
});

test("a notebook has its own icon, or else that of the page", within, async (context) => {
  const { ask, ours, notebook, page } = await served(context),
    icon = async () => (await ask("/icon.svg")).text;
  assert.equal((await ask("/icon.svg")).status, 404);
  write(inside(page, "icon.svg"), "<svg>page</svg>");
  assert.equal(await icon(), "<svg>page</svg>");
  const own = inside(notebook.home, "icon.svg"),
    first = await told(
      ours,
      (now) => now.icon !== null, // for the top of the page
      () => write(own, "<svg>own</svg>"),
    );
  // Another one is told too, for the browser to let go of the one that it keeps.
  await told(
    ours,
    (now) => now.icon !== null && now.icon !== first.icon,
    () => {
      write(own, "<svg>new</svg>");
      utimesSync(own, 1, 1);
    },
  );
  assert.equal(await icon(), "<svg>new</svg>");
  assert.equal((await ask("/icon.svg?1000")).text, "<svg>new</svg>");
});

test("a notebook without settings says so, until they are chosen", within, async (context) => {
  const { ours, notebook, post } = await served(context);
  await told(
    ours,
    ({ isSetUp }) => !isSetUp,
    () => rmSync(inside(notebook.home, "config.json")),
  );
  await post("/api/settings", { lang: "fr", machine: "Mac", filing: "off" });
  assert.equal((await told(ours, () => true)).isSetUp, true);
});

test("web opens the page, and the same one when asked again", within, async (context) => {
  const { notebook, page, asked } = await served(context),
    said: string[] = [],
    note = (text: string): void => void said.push(text);
  context.mock.method(console, "log", note);
  context.mock.method(console, "error", note);
  await assert.rejects(
    runWeb(notebook, { page: inside(page, "nowhere") }),
    /pnpm install, then pnpm build$/,
  );
  assert.deepEqual(asked(), []);
  const port = await freePort(),
    server = await runWeb(notebook, { page, port });
  context.after(() => server?.close());
  utimesSync(inside(page, "index.html"), 1, 1);
  assert.equal(await runWeb(notebook, { page, port }), null);
  assert.ok(server);
  const [address = "", again] = asked().map((line) => line.replace("open ", ""));
  assert.ok(address.startsWith(`http://${hostOf(notebook)}:`), address);
  assert.equal(again, address);
  assert.equal(said[0], `The notebook is at ${address}. Ctrl-C stops it.`);
  assert.match(said[1] ?? "", /^The web interface is older than its sources/);
  assert.equal(said[2], `The notebook is open already, at ${address}.`);
});

test(
  "web opens the page of its own notebook, on the server of another",
  within,
  async (context) => {
    const { notebook, page } = await served(context),
      { notebook: other, asked } = await served(context),
      port = await freePort();
    context.mock.method(console, "log", () => {});
    context.mock.method(console, "error", () => {});
    const server = await runWeb(notebook, { page, port });
    context.after(() => server?.close());
    assert.equal(await runWeb(other, { page, port }), null);
    assert.equal(asked().at(-1), `open http://${hostOf(other)}:${port}`);
    assert.deepEqual(titlesIn(await told(`${hostOf(other)}:${port}`, () => true)), ["Slow CI"]);
  },
);

test("web says why a notebook can't be served", within, async (context) => {
  const { notebook, page, asked } = await served(context),
    { notebook: other } = await served(context),
    port = await freePort(),
    web = (one: Notebook) => runWeb(one, { page, port });
  context.mock.method(console, "log", () => {});
  context.mock.method(console, "error", () => {});
  addServed(other);
  await assert.rejects(
    web({ ...notebook, name: hostOf(other).split(".")[0] ?? "" }),
    /another name/i,
  );
  // The server that both share can't have the configuration that one terminal names.
  await assert.rejects(
    web({ ...notebook, claudeDir: inside(HOME, "mine") }),
    /"claudeConfigDir": "~\/mine"$/,
  );
  const stranger = createHttpServer((_, response) => response.end("hello")).listen(
    port,
    "127.0.0.1",
  );
  context.after(() => void stranger.close());
  await once(stranger, "listening");
  await assert.rejects(web(notebook), /port \d+ is taken/);
  assert.deepEqual(asked(), []);
});

test("web says at once that the page can't reach Rex", within, async (context) => {
  const { notebook, page } = await served(context),
    bin = folder(HOME, "without-rex"),
    said: string[] = [];
  fakeOpen(bin, ":"); // or else the browser of who runs the tests
  process.env["PATH"] = `${bin}:/usr/bin:/bin`;
  context.after(() => void (process.env["PATH"] = usualPath));
  context.mock.method(console, "log", () => {});
  context.mock.method(console, "error", (text: string) => void said.push(text));
  const server = await runWeb(notebook, { page, port: await freePort() });
  context.after(() => server?.close());
  assert.deepEqual(said, [stringsFor("en").panel.rexNotFound]);
});
