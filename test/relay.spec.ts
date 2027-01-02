// The machines of a notebook that tell one another what is open on them, through the one that is always on.
import { test } from "node:test";
import type { TestContext } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer, request } from "node:http";
import { copyFileSync, readFileSync, rmSync } from "node:fs";
import type { AbsolutePath } from "../src/card.ts";
import { openSessionsOf } from "../src/claude-files.ts";
import { fieldsOf } from "../src/json.ts";
import { openOthers, wordIn } from "../src/machines.ts";
import type { Word } from "../src/machines.ts";
import { openNotebook } from "../src/notebook.ts";
import { inside } from "../src/paths.ts";
import { SECRET, USER, phoneSecretOf } from "../src/phone.ts";
import { MACHINES, joinRelay, relaySecretOf, relaySecretPath } from "../src/relay.ts";
import { openServer } from "../src/server.ts";
import type { Served } from "../src/served.ts";
import { configIn } from "../src/settings.ts";
import { isHeard } from "../src/snapshot.ts";
import type { SessionState, Snapshot } from "../src/snapshot.ts";
import {
  folder,
  freePort,
  goingOn,
  listenTo,
  tempHome,
  twoMachines,
  until,
  uuid,
  write,
  writeOpen,
} from "./helpers.ts";

const HOME = tempHome(),
  within = { timeout: 5000 };
const COMMIT = "a".repeat(40);
const word = (machine: string, busy = true, n = 1): Word => ({
  ...{ machine, at: null },
  open: [{ id: uuid(n), busy, asks: false, since: null, inApp: null, name: "" }],
});

type Sent = { method?: string; body?: unknown; headers?: Record<string, string> };
type Got = { status: number | undefined; text: string };
const ask = (port: number, path: string, { method = "GET", body, headers = {} }: Sent = {}) =>
  new Promise<Got>((resolve, reject) => {
    const sent = request({ port, path, method, host: "127.0.0.1", headers }, (response) => {
      let text = "";
      response.setEncoding("utf8").on("data", (chunk: string) => (text += chunk));
      response.on("end", () => resolve({ status: response.statusCode, text }));
    });
    sent.on("error", reject).end(body === undefined ? "" : JSON.stringify(body));
  });

let made = 0;
// A notebook whose machine is the relay, unless `machines` is false, and another one that only a phone can reach.
async function relay(context: TestContext, machines = true) {
  const root = folder(HOME, `r${++made}`),
    door = await freePort(),
    address = `http://localhost:${door}`,
    phone = { address, user: "ana", listen: `127.0.0.1:${door}`, machines };
  const all = [
    { name: "one", phone },
    {
      name: "other",
      phone: { ...phone, address: `http://other.localhost:${door}`, machines: false },
    },
  ].map(({ name, phone }): Served => {
    const config = { machine: "Relay", lang: "en", claudeConfigDir: ".claude", phone };
    write(inside(root, name, ".loose-threads", "config.json"), JSON.stringify(config));
    const notebook = openNotebook(inside(root, name), {});
    return { home: notebook.home, ok: true, notebook };
  });
  const server = await openServer({ served: () => all, page: root, port: await freePort() });
  context.after(server.close);
  const letIn = { host: `localhost:${door}`, authorization: `Bearer ${relaySecretOf()}` };
  const say = (body: unknown, headers = letIn) =>
    ask(door, MACHINES, { method: "POST", body, headers });
  const follow = () => listenTo(context, { port: door, path: MACHINES, headers: letIn });
  return { door, address, letIn, say, follow };
}

test("the relay hands on to each machine what the others have open", within, async (context) => {
  const { say, follow } = await relay(context),
    { heard, type, until: untilHeard } = await follow();
  const last = (): unknown => JSON.parse(heard.at(-1) ?? "null");
  await untilHeard(() => heard.length > 0);
  assert.equal(type, "text/event-stream");
  const own = { machine: "Relay", at: null, open: [] };
  assert.deepEqual(last(), [own]);
  assert.equal((await say(word("Mac"))).status, 200);
  await untilHeard(() => heard.length > 1);
  assert.deepEqual(last(), [own, word("Mac")]);
  await say(word("Mac")); // the same again is no news
  await say(word("Mac", false));
  await untilHeard(() => heard.length > 2);
  assert.deepEqual(last(), [own, word("Mac", false)]);
});

test(
  "only a machine that has the secret is heard, and it gets nothing else",
  within,
  async (context) => {
    const { door, letIn, say } = await relay(context),
      { host, authorization } = letIn;
    const front = { host, [SECRET]: phoneSecretOf(), [USER]: "ana" };
    for (const wrong of [
      { host },
      { host, authorization: "" },
      { host, authorization: `${authorization}x` },
      { host, authorization: authorization.replace("Bearer ", "") },
      { host: "other.example.net", authorization },
      front, // who signed in isn't a machine
    ]) {
      const told = JSON.stringify(wrong);
      assert.deepEqual(
        await ask(door, MACHINES, { headers: wrong }),
        { status: 403, text: "" },
        told,
      );
      const sent = { method: "POST", body: word("Mac"), headers: wrong };
      assert.equal((await ask(door, MACHINES, sent)).status, 403, told);
    }
    for (const path of [
      "/phone/news",
      "/phone/",
      "/",
      "/api/news",
      "/machines/",
      "/machines?a",
      "//machines",
    ])
      assert.equal((await ask(door, path, { headers: letIn })).status, 403, path);
    for (const wrong of [
      null,
      {},
      [],
      { ...word("Mac"), at: "--help" },
      { ...word("Mac"), machine: " " },
    ])
      assert.equal((await say(wrong)).status, 400, JSON.stringify(wrong));
    assert.equal((await ask(door, MACHINES, { method: "PUT", headers: letIn })).status, 400);
    assert.equal((await ask(door, "/phone/machines", { headers: front })).status, 404);
  },
);

test("no machine is let in a notebook that hasn't asked for it", within, async (context) => {
  const { say, letIn, door } = await relay(context);
  assert.equal((await say(word("Mac"), { ...letIn, host: `other.localhost:${door}` })).status, 403);
  const alone = await relay(context, false);
  assert.equal((await alone.say(word("Mac"))).status, 403);
});

test("a machine joins the relay, and again once it is back", within, async (context) => {
  const { address, follow, say } = await relay(context),
    { heard, until: untilHeard } = await follow();
  const told: Word[][] = [];
  let ours = word("Mac");
  const link = joinRelay({ relay: address, word: () => ours, hear: (words) => told.push(words) });
  context.after(link.stop);
  await untilHeard(() => heard.at(-1)?.includes('"Mac"') === true);
  assert.ok(link.isUp());
  assert.equal(link.trouble(), null);
  ours = word("Mac", false);
  link.tell();
  await untilHeard(() => heard.at(-1)?.includes('"busy":false') === true);
  await say(word("Élan", true, 2)); // its letters arrive whole
  await until(context, () => told.at(-1)?.some(({ machine }) => machine === "Élan") === true);
});

test("a machine that isn't let in says why", within, async (context) => {
  const { address } = await relay(context),
    secret = relaySecretOf();
  const why = async (relay = address): Promise<string> => {
    const link = joinRelay({ relay, word: () => word("Mac"), hear: () => {} });
    try {
      await until(context, () => link.trouble() !== null);
      return link.trouble()?.why ?? "";
    } finally {
      link.stop();
    }
  };
  context.after(() => void write(relaySecretPath(), secret));
  write(relaySecretPath(), "another");
  assert.equal(await why(), `${address}/machines: 403`);
  write(relaySecretPath(), `${secret}\nanother\n`); // it isn't shown
  assert.equal(
    await why(),
    "~/.config/loose-threads/relay-secret isn't a secret: copy it again from the relay",
  );
  rmSync(relaySecretPath());
  assert.equal(
    await why(),
    "~/.config/loose-threads/relay-secret isn't there: copy it from the relay",
  );
  write(relaySecretPath(), secret);
  assert.match(await why(`http://localhost:${await freePort()}`), /ECONNREFUSED/);
  const asked: (string | undefined)[] = [];
  let page: string | null = null;
  const front = createServer(({ url }, response) => {
    asked.push(url);
    if (page === null) response.writeHead(302, { location: "/sign-in" }).end();
    else response.end(page);
  }).listen(0, "127.0.0.1");
  context.after(() => void front.close());
  await new Promise((resolve) => front.once("listening", resolve));
  const at = front.address(),
    port = at && typeof at === "object" ? at.port : 0;
  assert.match(await why(`http://localhost:${port}`), /machines: 302, it asks to sign in$/);
  assert.deepEqual([...new Set(asked)], [MACHINES]); // it isn't led anywhere with the secret
  for (page of ["<p>Who is there?</p>", "data: []\n\n", ""])
    assert.match(await why(`http://localhost:${port}`), /it isn't the relay that answers$/, page);
});

test("what the relay didn't take is told again soon", within, async (context) => {
  write(relaySecretPath(), relaySecretOf());
  const told: string[] = [];
  const server = createServer((request, response) => {
    if (request.method === "GET") {
      response.writeHead(200, { "content-type": "text/event-stream" });
      return void response.write(`data: ${JSON.stringify([word("Relay")])}\n\n`);
    }
    request.setEncoding("utf8").on("data", (text: string) => told.push(text));
    request.on("end", () => response.writeHead(told.length > 1 ? 200 : 502).end());
  }).listen(0, "127.0.0.1");
  context.after(() => {
    server.close();
    server.closeAllConnections();
  });
  await new Promise((resolve) => server.once("listening", resolve));
  const at = server.address(),
    relay = `http://localhost:${at && typeof at === "object" ? at.port : 0}`;
  const link = joinRelay({ relay, word: () => word("Mac"), hear: () => {} });
  context.after(link.stop);
  await until(context, () => told.length === 2);
  assert.equal(told[1], told[0]);
});

test("a commit is told even when there was nothing to watch at first", within, async (context) => {
  const { address, follow } = await relay(context),
    { heard, until: untilHeard } = await follow();
  const root = folder(HOME, `joined${made}`),
    repository = inside(root, ".loose-threads", ".git");
  write(
    inside(root, ".loose-threads", "config.json"),
    JSON.stringify({ machine: "Mac", claudeConfigDir: ".claude", relay: address }),
  );
  const notebook = openNotebook(root, {}),
    all: Served[] = [{ home: notebook.home, ok: true, notebook }];
  const server = await openServer({
    ...{ served: () => all, page: root, port: await freePort(), beat: 50 },
  });
  context.after(server.close);
  await untilHeard(() => heard.at(-1)?.includes('"Mac"') === true);
  write(inside(repository, "HEAD"), "ref: refs/heads/main\n");
  write(inside(repository, "refs", "remotes", "origin", "main"), `${COMMIT}\n`);
  await untilHeard(() => heard.at(-1)?.includes(COMMIT) === true);
});

test("what a machine said is forgotten when it stops saying it", () => {
  let now = 0;
  const others = openOthers(
    () => "Mac",
    () => now,
  );
  others.hear(word("Server"));
  others.hear(word("Mac", true, 2)); // our own, which came back
  assert.deepEqual(others.find(uuid(1)), { on: "Server", busy: true, inApp: null });
  assert.equal(others.find(uuid(2)), null);
  now = 90_000;
  others.hear(word("Server", false));
  now = 180_000;
  assert.deepEqual(others.find(uuid(1)), { on: "Server", busy: false, inApp: null });
  now = 300_000;
  assert.equal(others.find(uuid(1)), null);
  assert.deepEqual(others.words(), []);
  for (let n = 0; n < 100; n++) others.hear(word(`m${n}`));
  assert.equal(others.words().length, 16);
  others.hearAll([word("Server")]); // the relay names those that are there
  assert.deepEqual(others.words(), [word("Server")]);
});

test("what a machine says is checked", () => {
  const right = {
    ...{ machine: "Mac", at: COMMIT },
    open: [
      { id: uuid(1), busy: true, asks: false, since: 1, inApp: "session_01Ab", name: "Look at it" },
    ],
  };
  assert.deepEqual(wordIn(right), right);
  // One that has an older version says less.
  const older = { ...right, open: [{ id: uuid(1), busy: true, inApp: null, since: "1" }] };
  assert.deepEqual(wordIn(older)?.open, word("Mac").open);
  const odd = { ...right, open: [{ id: "../x", busy: true }, { id: uuid(2) }, 3, ...right.open] };
  assert.deepEqual(wordIn(odd), right);
  // It makes a link of it: nothing but an id goes through.
  for (const inApp of ["https://other.example.net", "session_1/../x", "session_", "x", 3, null]) {
    const open = [{ id: uuid(1), busy: true, inApp }];
    assert.equal(wordIn({ ...right, open })?.open[0]?.inApp, null, String(inApp));
  }
  assert.deepEqual(wordIn({ ...right, machine: "Ma\nc", open: null }), {
    ...{ machine: "Ma c", at: COMMIT, open: [] },
  });
  for (const at of [undefined, "", "main", `${COMMIT}\n`, `-${COMMIT}`, 3])
    assert.equal(wordIn({ ...right, at }), null, String(at));
});

test("the address of the relay is in https, and the relay has none", () => {
  const address = "https://threads.example.net";
  assert.equal(configIn({ relay: `${address}/` }).relay, address);
  assert.equal(configIn({}).relay, null);
  for (const wrong of [
    "http://threads.example.net",
    "threads.example.net",
    `${address}/x`,
    3,
    true,
  ])
    assert.throws(() => configIn({ relay: wrong }), /"relay"/, String(wrong));
  const phone = { address, user: "ana", machines: true };
  assert.equal(configIn({ phone }).phone?.machines, true);
  assert.throws(() => configIn({ phone: { ...phone, machines: "yes" } }), /"machines"/);
  assert.throws(() => configIn({ phone, relay: address }), /this one is the relay/);
});

// The two machines are two servers here, each with a home of its own, as they are for real.
const SERVER = `
const [{ openServer }, { loadServed }] = await Promise.all([
  import(process.env.SRC + "server.ts"),
  import(process.env.SRC + "served.ts"),
]);
await openServer({ served: () => loadServed(), page: process.env.HOME, port: Number(process.env.PORT) });
console.log("ready");`;
async function start(context: TestContext, home: AbsolutePath, config: object): Promise<number> {
  const port = await freePort(),
    had = fieldsOf(JSON.parse(readFileSync(inside(home, ".loose-threads", "config.json"), "utf8")));
  write(inside(home, ".loose-threads", "config.json"), JSON.stringify({ ...had, ...config }));
  write(inside(home, ".config", "loose-threads", "notebooks"), "~\n");
  const env = {
    ...{ PATH: process.env["PATH"], HOME: home, PORT: String(port) },
    ...{ SRC: new URL("../src/", import.meta.url).href, GIT_CONFIG_GLOBAL: "/dev/null" },
  };
  const child = spawn(process.execPath, ["--input-type=module", "-e", SERVER], {
    ...{ env, cwd: home, stdio: ["ignore", "pipe", "inherit"] },
  });
  context.after(() => void child.kill());
  await new Promise((resolve) => child.stdout?.once("data", resolve));
  return port;
}

test(
  "a session is seen at work on the other machine, and a card that changes is there at once",
  { timeout: 20_000 },
  async (context) => {
    const session = `- 2026-12-20 · mac · S1 · \`${uuid(1)}\` · ~/app`,
      card = `---\ntitle: CI\nstatus: active\n---\n\n## Sessions\n\n${session}\n`,
      { mac, far } = twoMachines(folder(HOME, "both"), card),
      door = await freePort(),
      address = `http://localhost:${door}`;
    const phone = { address, user: "ana", listen: `127.0.0.1:${door}`, machines: true };
    const farPort = await start(context, far, { phone }),
      secret = relaySecretPath({ HOME: far, XDG_CONFIG_HOME: inside(far, ".config") });
    const macSecret = relaySecretPath({ HOME: mac, XDG_CONFIG_HOME: inside(mac, ".config") });
    write(macSecret, "");
    copyFileSync(secret, macSecret);
    folder(openSessionsOf(inside(mac, ".claude"))); // as long as it isn't there, it isn't watched
    const macPort = await start(context, mac, { relay: address });

    const snapshotAt = async (port: number, name: string): Promise<Snapshot> => {
      const headers = { host: `${name}.localhost:${port}` },
        { text } = await ask(port, "/api/news", { headers }),
        heard: unknown = JSON.parse(text);
      assert.ok(isHeard(heard) && heard.news.ok, text);
      return heard.news.snapshot;
    };
    const stateAt = async (port: number, name: string): Promise<SessionState | undefined> =>
      (await snapshotAt(port, name)).sessions[uuid(1)];
    assert.deepEqual(await stateAt(farPort, "far"), { is: "lost", why: "elsewhere" });
    const inApp = "session_01Ab";
    writeOpen(inside(mac, ".claude"), uuid(1), process.pid, "busy", inApp);
    await until(context, async () => (await stateAt(farPort, "far"))?.is === "away");
    assert.deepEqual(await stateAt(farPort, "far"), {
      ...{ is: "away", on: "mac", busy: true, inApp },
    });
    assert.deepEqual(await stateAt(macPort, "mac"), { is: "open", busy: true, inApp });

    // One that is on no card is told too, by its name: nothing else says what it is about.
    writeOpen(inside(mac, ".claude"), uuid(2), goingOn(context), "waiting", undefined, {
      ...{ name: "Look at it", cwd: inside(mac, "app"), statusUpdatedAt: 5 },
    });
    await until(context, async () => (await snapshotAt(farPort, "far")).running.length === 2);
    const told = { on: "mac", folder: null };
    assert.deepEqual(
      (await snapshotAt(farPort, "far")).running.toSorted((a, b) => a.id.localeCompare(b.id)),
      [
        { ...told, id: uuid(1), name: "", is: "busy", since: null, inApp },
        { ...told, id: uuid(2), name: "Look at it", is: "asks", since: 5, inApp: null },
      ],
    );

    // Without that, each would only look again after a minute.
    const at = (home: AbsolutePath): AbsolutePath =>
        inside(home, ".loose-threads", "threads", "ci.md"),
      textOf = (home: AbsolutePath): string => readFileSync(at(home), "utf8");
    write(at(far), card.replace("title: CI", "title: From far"));
    await until(context, () => textOf(mac).includes("From far"));
    write(at(mac), textOf(mac).replace("From far", "From here"));
    await until(context, () => textOf(far).includes("From here"));
  },
);
