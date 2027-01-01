// The service that keeps the server running. launchctl, systemctl and the browser are simulated, and what is said to launchd
// is read back by macOS itself.
import { test } from "node:test";
import type { TestContext } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import dns from "node:dns";
import { once } from "node:events";
import { createServer } from "node:net";
import { existsSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
import { fieldsOf } from "../src/json.ts";
import { openNotebook } from "../src/notebook.ts";
import { inside } from "../src/paths.ts";
import { SERVED, loadServed } from "../src/served.ts";
import { openServer } from "../src/server.ts";
import type { Server } from "../src/server.ts";
import { launchd, nodePath, plistOf, systemd, unitOf } from "../src/service.ts";
import { installWeb, runWeb, serveAll, uninstallWeb } from "../src/web.ts";
import { stringsFor } from "../src/strings/index.ts";
import { fakeRex, folder, freePort, program, script, tempHome, write } from "./helpers.ts";

const HOME = tempHome(),
  PLIST = inside(HOME, "Library", "LaunchAgents", "loose-threads.web.plist");
const readPlist = (file: string): Record<string, unknown> =>
  fieldsOf(
    JSON.parse(
      execFileSync("/usr/bin/plutil", ["-convert", "json", "-o", "-", file], { encoding: "utf8" }),
    ),
  );
const isMac = process.platform === "darwin";

test("launchd is told what the page needs, whatever is in it", { skip: !isMac }, () => {
  const odd = "/tmp/a & b <c>",
    file = write(
      inside(HOME, "odd.plist"),
      plistOf([odd, "web"], { PATH: `${odd}:/bin:/bin`, EDITOR: 'nvim "x"', SECRET: "no" }),
    ),
    { ProgramArguments: command, EnvironmentVariables: env, ...when } = readPlist(file);
  assert.deepEqual(command, [odd, "web"]);
  assert.deepEqual(env, { PATH: `${odd}:/bin`, EDITOR: 'nvim "x"' });
  assert.equal(when["StandardErrorPath"], inside(HOME, "Library", "Logs", "loose-threads.log"));
  assert.deepEqual([when["RunAtLoad"], when["KeepAlive"]], [true, true]);
});

test("Node goes by a path that an update leaves there, when it has one", () => {
  const real = write(inside(HOME, "node", "26.1.0", "bin", "node"), ""),
    latest = inside(HOME, "node", "26"),
    other = write(inside(HOME, "other", "node"), "");
  symlinkSync(inside(HOME, "node", "26.1.0"), latest);
  const path = [inside(other, ".."), inside(real, ".."), `${latest}/bin`, "/nowhere"].join(":");
  assert.equal(nodePath(real, path), `${latest}/bin/node`);
  assert.equal(nodePath(real, "/nowhere"), real);
});

// A test that has taken too long stops waiting too: the file would never end.
const soon = ({ signal }: TestContext): Promise<void> => wait(20, undefined, { signal });

test(
  "the service is installed, installed again only when asked, and removed",
  { timeout: 10_000 },
  async (context) => {
    const root = folder(HOME, "perso"),
      page = folder(HOME, "page"),
      bin = folder(HOME, "bin"),
      loaded = inside(HOME, "loaded"),
      port = await freePort(),
      usualPath = process.env["PATH"],
      service = launchd,
      said: string[] = [];
    write(inside(root, ".loose-threads", "config.json"), "{}");
    write(inside(page, "index.html"), "");
    const { asked } = fakeRex(bin);
    script(
      inside(bin, "launchctl"),
      `echo "launchctl $1" >> "${bin}/asked.log"
case "$1" in
print) [ -e "${loaded}" ];;
bootstrap) touch "${loaded}";;
bootout) rm "${loaded}";;
esac`,
    );
    process.env["PATH"] = `${bin}:/usr/bin:/bin`;
    context.after(() => void (process.env["PATH"] = usualPath));
    context.mock.method(console, "log", (text: string) => void said.push(text));
    context.mock.method(console, "error", () => {});
    const notebook = openNotebook(root, {});
    const times = (what: string): number => asked().filter((line) => line === what).length;
    // What launchd does with it.
    async function started(count: number): Promise<Server> {
      while (times("launchctl bootstrap") < count) await soon(context);
      const server = await openServer({ served: loadServed, page, port });
      context.after(server.close);
      return server;
    }

    const [server] = await Promise.all([started(1), installWeb(notebook, { page, port, service })]);
    assert.match(
      readFileSync(PLIST, "utf8"),
      /bin\/loose-threads\.js<\/string><string>web<\/string>/,
    );
    assert.match(
      said.at(-1) ?? "",
      /^The notebook is at http:\/\/perso\.localhost:\d+\. Its server now .*~\/Library\/Logs\/loose-threads\.log\.$/,
    );
    if (isMac) assert.equal(asked().at(-1), `open http://perso.localhost:${port}`);

    // It should be there, and isn't.
    server.close();
    const before = readFileSync(PLIST, "utf8");
    await assert.rejects(runWeb(notebook, { page, port, service }), /web --install$/);
    assert.equal(readFileSync(PLIST, "utf8"), before);
    assert.equal(times("launchctl bootstrap"), 1);
    const [again] = await Promise.all([started(2), installWeb(notebook, { page, port, service })]);
    assert.equal(times("launchctl bootout"), 1);

    // As long as the page is open from elsewhere, there is no room for the service.
    await assert.rejects(installWeb(notebook, { page, port, service }), /port \d+ is taken/);
    again.close();

    await uninstallWeb(notebook, service);
    assert.equal(existsSync(PLIST), false);
    assert.equal(existsSync(loaded), false);
  },
);

test("systemd is told what the page needs, whatever is in it", () => {
  const unit = unitOf(["/opt/a b/node", '/x/100%/$me/"q"/\\.js', "web"], {
    PATH: "/a b:/bin:/bin",
    EDITOR: 'nvim "x" 50%',
    SECRET: "no",
  });
  assert.match(
    unit,
    /^ExecStart="\/opt\/a b\/node" "\/x\/100%%\/\$\$me\/\\"q\\"\/\\\\\.js" "web"$/m,
  );
  assert.deepEqual(unit.match(/^Environment=.*$/gm), [
    'Environment="PATH=/a b:/bin"',
    'Environment="EDITOR=nvim \\"x\\" 50%%"',
  ]);
  assert.match(unit, /^Restart=always$/m);
});

test(
  "on Linux too, the service is installed, installed again only when asked, and removed",
  { timeout: 10_000 },
  async (context) => {
    const root = folder(HOME, "linux"),
      page = folder(HOME, "page"),
      bin = folder(HOME, "linux", "bin"),
      unit = inside(HOME, ".config", "systemd", "user", "loose-threads.service"),
      port = await freePort(),
      usualPath = process.env["PATH"],
      service = systemd,
      said: string[] = [];
    write(inside(root, ".loose-threads", "config.json"), "{}");
    write(inside(page, "index.html"), "");
    const { asked } = fakeRex(bin);
    script(inside(bin, "systemctl"), `echo "systemctl $*" >> "${bin}/asked.log"`);
    script(inside(bin, "loginctl"), "echo no");
    process.env["PATH"] = `${bin}:/usr/bin:/bin`;
    context.after(() => void (process.env["PATH"] = usualPath));
    context.mock.method(console, "log", (text: string) => void said.push(text));
    context.mock.method(console, "error", (text: string) => void said.push(text));
    // There, a name that ends in .localhost may be known to the browser only.
    const { lookup } = dns;
    context.mock.method(dns, "lookup", (name: string, ...rest: unknown[]) => {
      const done = rest.at(-1);
      if (!name.endsWith(".localhost")) Reflect.apply(lookup, dns, [name, ...rest]);
      else if (typeof done === "function")
        Reflect.apply(done, null, [new Error(`ENOTFOUND ${name}`)]);
    });
    const notebook = openNotebook(root, {});
    const told = (): string[] => asked().filter((line) => line.startsWith("systemctl"));
    async function started(): Promise<Server> {
      while (!told().at(-1)?.includes("enable --now")) await soon(context);
      const server = await openServer({ served: loadServed, page, port });
      context.after(server.close);
      return server;
    }
    const [server] = await Promise.all([started(), installWeb(notebook, { page, port, service })]);
    assert.match(readFileSync(unit, "utf8"), /loose-threads\.js" "web" "--serve"$/m);
    assert.deepEqual(told(), [
      "systemctl --user daemon-reload",
      "systemctl --user enable --now loose-threads.service",
    ]);
    assert.ok(said.some((text) => text.includes("journalctl --user -u loose-threads.service")));
    assert.ok(said.some((text) => text.includes("loginctl enable-linger")));

    server.close();
    await assert.rejects(runWeb(notebook, { page, port, service }), /web --install$/);

    await uninstallWeb(notebook, service);
    assert.equal(existsSync(unit), false);
    assert.deepEqual(told().slice(-2), [
      "systemctl --user disable --now loose-threads.service",
      "systemctl --user daemon-reload",
    ]);
    await uninstallWeb(notebook, service); // there is nothing left to stop
    assert.equal(told().length, 4);
  },
);

test("the service says which notebooks can't be shown", async (context) => {
  const said: string[] = [],
    page = folder(HOME, "page"),
    list = inside(HOME, ".config", "loose-threads", SERVED),
    config = (name: string, text: string) =>
      write(inside(HOME, name, ".loose-threads", "config.json"), text);
  write(inside(page, "index.html"), "");
  config("first", '{ "name": "Garden" }');
  config("second", '{ "name": "garden" }');
  config("broken", "{");
  write(list, "~/first\n~/second\n~/broken\n");
  context.after(() => rmSync(list));
  context.mock.method(console, "error", (text: string) => void said.push(text));
  const holder = createServer().listen(0, "127.0.0.1"); // for it to end at once
  context.after(() => void holder.close());
  await once(holder, "listening");
  const at = holder.address();
  assert.ok(at && typeof at === "object");
  await assert.rejects(serveAll({ page, port: at.port }));
  const clash = said.filter((text) => text.includes("garden.localhost"));
  assert.equal(clash.length, 1);
  assert.match(clash[0] ?? "", /second\/\.loose-threads\/config\.json: /);
  assert.ok(said.some((text) => text.includes("broken/.loose-threads/config.json: ")));
});

test(
  "the service is said to be gone only once macOS has stopped it",
  { timeout: 15_000, skip: !isMac },
  () => {
    const root = folder(HOME, "asked"),
      bin = folder(HOME, "asked", "bin"),
      loaded = write(inside(root, "loaded"), ""),
      launchctl = (bootout: string): void =>
        script(
          inside(bin, "launchctl"),
          `case "$1" in\nprint) [ -e "${loaded}" ];;\nbootout) ${bootout};;\nesac`,
        );
    write(inside(root, ".loose-threads", "config.json"), "{}");
    write(PLIST, "");
    const web = (...options: string[]) =>
      spawnSync(process.execPath, [program("loose-threads.js"), "web", ...options], {
        cwd: root,
        encoding: "utf8",
        env: { HOME, PATH: `${bin}:/usr/bin:/bin` },
        timeout: 10_000,
      });
    launchctl('echo "Boot-out failed: 5" >&2; exit 5');
    const kept = web("--uninstall");
    assert.equal(kept.status, 1);
    assert.match(kept.stderr, /^That didn't work: launchctl: Boot-out failed: 5/);
    assert.equal(existsSync(PLIST), true);

    launchctl(`rm "${loaded}"`);
    const gone = web("--uninstall");
    assert.deepEqual([gone.status, gone.stderr], [0, ""]);
    assert.match(gone.stdout, /has stopped/);
    assert.equal(existsSync(PLIST), false);
  },
);

test("the service is asked for by one option, in a terminal that has Rex", () => {
  const web = (...options: string[]) => {
    const { status, stderr } = spawnSync(
      process.execPath,
      [program("loose-threads.js"), "web", ...options],
      { cwd: folder(HOME, "options"), encoding: "utf8", env: { HOME, PATH: "/usr/bin:/bin" } },
    );
    assert.equal(status, 1);
    return stderr;
  };
  assert.match(web("--install", "--uninstall"), /web --install/); // how it is used
  assert.ok(web("--install").includes(stringsFor("en").panel.rexNotFound));
  assert.equal(existsSync(PLIST), false);
});

test("what goes wrong in the service is written with its time", () => {
  const config = folder(HOME, "unreadable");
  folder(config, "loose-threads", SERVED); // no file: it ends before it takes the port of who runs the tests
  const { status, stderr } = spawnSync(
    process.execPath,
    [program("loose-threads.js"), "web", "--serve"],
    {
      encoding: "utf8",
      env: { HOME, PATH: "/usr/bin:/bin", XDG_CONFIG_HOME: config },
      timeout: 10_000,
    },
  );
  assert.equal(status, 1);
  assert.match(stderr, /^\d{4}-\d\d-\d\dT\S+Z That didn't work: EISDIR/);
});

test(
  "the server leaves its place once the page is built again",
  { timeout: 10_000 },
  async (context) => {
    const page = folder(HOME, "web", "dist"),
      port = await freePort(),
      answers = async (): Promise<boolean> =>
        fetch(`http://127.0.0.1:${port}`).then(
          () => true,
          () => false,
        );
    write(inside(page, "index.html"), "before");
    context.mock.method(console, "error", () => {});
    context.after(() => void write(inside(page, "index.html"), "over")); // or else it would go on
    let isOver = false;
    const serving = serveAll({ page, port }).then(() => (isOver = true));
    while (!(await answers())) await soon(context);
    // Neither its sources nor a build that has only begun end it.
    write(inside(page, "..", "src", "App.tsx"), "");
    rmSync(page, { recursive: true });
    await wait(800);
    assert.equal(isOver, false);
    write(inside(page, "index.html"), "after");
    await serving;
    assert.equal(await answers(), false);
  },
);
