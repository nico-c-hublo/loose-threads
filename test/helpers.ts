// What the panel's tests share: folders of their own, git repositories, transcripts, and requests to the
// bridge.
import { after } from "node:test";
import type { TestContext } from "node:test";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { request } from "node:http";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import type { AbsolutePath } from "../src/card.ts";
import { openSessionsOf, transcriptOf } from "../src/claude-files.ts";
import { expand, inside } from "../src/paths.ts";
import { readAnswer } from "../src/protocol.ts";
import type { Answer, Request } from "../src/protocol.ts";

// A folder for the tests of one file, removed after them.
export function tempFolder(): AbsolutePath {
  const dir = expand(realpathSync(mkdtempSync(join(tmpdir(), "loose-threads-"))));
  after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}
// The same, as the home of this process and of those it starts: what `~` stands for.
export function tempHome(): AbsolutePath {
  const home = tempFolder();
  process.env["HOME"] = home;
  delete process.env["XDG_CONFIG_HOME"]; // or else the settings of who runs the tests
  return home;
}
export function folder(dir: AbsolutePath, ...parts: string[]): AbsolutePath {
  const made = inside(dir, ...parts);
  mkdirSync(made, { recursive: true });
  return made;
}
export function write(file: AbsolutePath, text: string): AbsolutePath {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
  return file;
}

// Neither the person's git configuration nor their hooks have a say in the tests' repositories.
const GIT_ALONE = { GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" };
const gitWith =
  (env: Record<string, string>) =>
  (dir: AbsolutePath, ...args: string[]): void => {
    execFileSync(
      "git",
      ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@example.com", ...args],
      { env: { ...process.env, ...GIT_ALONE, ...env }, stdio: "ignore" },
    );
  };
export const git = gitWith({});
// As if it were done on that date.
export const gitOn = (date: string) => gitWith({ GIT_COMMITTER_DATE: date });
export function newRepository(dir: AbsolutePath, run = git): AbsolutePath {
  mkdirSync(dir, { recursive: true });
  run(dir, "init", "-b", "main");
  run(dir, "commit", "--allow-empty", "-m", "start");
  return dir;
}

// A notebook on two machines, with one card, and the repository that they both reach: each is a folder of `root`. They
// name that repository from where they are, so that the whole can be copied.
type TwoMachines = Record<"mac" | "far" | "shared", AbsolutePath>;
export function twoMachines(root: AbsolutePath, card: string): TwoMachines {
  const shared = inside(root, "shared.git");
  git(folder(root), "init", "--bare", "-b", "main", shared);
  const machine = (name: string): AbsolutePath => {
    const home = folder(root, name, ".loose-threads");
    write(inside(home, "config.json"), JSON.stringify({ machine: name, lang: "en", sync: "on" }));
    git(home, "init", "-b", "main");
    git(home, "remote", "add", "origin", "../../shared.git");
    return home;
  };
  const [mac, far] = [machine("mac"), machine("far")];
  write(inside(mac, "threads", "ci.md"), card);
  git(mac, "add", "threads");
  git(mac, "commit", "-m", "start");
  git(mac, "push", "origin", "main");
  git(far, "pull", "origin", "main");
  return { mac: inside(mac, ".."), far: inside(far, ".."), shared };
}

// A program of bin/, to run it as it is.
export const program = (name: string): string =>
  fileURLToPath(new URL(`../bin/${name}`, import.meta.url));

export const uuid = (n: number): string => `3b5452ce-1e8d-42d8-bc86-${String(n).padStart(12, "0")}`;
// A line of a transcript: what one of the two said in a session of the folder `cwd`.
export const said = (
  type: "user" | "assistant",
  content: unknown,
  cwd: AbsolutePath,
  more: object = {},
): object => ({ type, cwd, timestamp: "2026-12-20T12:00:00Z", message: { content }, ...more });
// Puts a transcript where Claude Code keeps it. A line that is a text is written as it is.
export const writeTranscript = (
  claudeDir: AbsolutePath,
  cwd: AbsolutePath,
  id: string,
  lines: (object | string)[] = [],
): AbsolutePath =>
  write(
    transcriptOf(claudeDir, cwd, id),
    lines.map((line) => (typeof line === "string" ? line : JSON.stringify(line))).join("\n"),
  );

// A `rex` and the system's `open`, for the programs that run with this folder in their PATH. Rex knows the panes
// given, each with the process in front in it, and does what `onNewTab` says when a tab is opened. As the real one
// does, it finds a pane only when it is told its session, and its app shows no other tab unless it is asked, which
// it may refuse. Both note what they are asked to do.
// The tab that it opens stays, until the test closes it.
// Each pane shows the prompt of Claude Code, with what was `typed` there: Enter empties it, and does what `onEnter` says.
type FakeRex = {
  typed?: string;
  onEnter?: string;
  panes?: Record<string, number>;
  sessions?: string[];
  onNewTab?: string;
  refuses?: boolean;
};
export const NEW_PANE = "block:01a2bdcb-4c1f-7b74-bfc3-960fc419d296";
export function fakeRex(
  bin: AbsolutePath,
  {
    panes = {},
    sessions = ["session:1"],
    onNewTab = ":",
    refuses = false,
    typed = "",
    onEnter = ":",
  }: FakeRex = {},
) {
  const log = inside(bin, "asked.log"),
    closed = inside(bin, "closed"),
    prompt = inside(bin, "prompt"),
    blocks = Object.keys(panes).map((pane) => ({ block_id: pane })),
    say = (json: unknown): string => `echo '${JSON.stringify(json)}'`,
    app = (name: string, transport: string) => ({
      client_id: `client:${name}`,
      info: { kind: "app" },
      principal: { transport },
    });
  const processes = Object.entries(panes).map(
    ([pane, pid]) =>
      `"block call -s ${pane} -b ${pane} process") ${say({ foreground: { pid } })};;`,
  );
  write(log, "");
  write(prompt, typed);
  script(
    inside(bin, "rex"),
    `case "$*" in
ls*) ${say({ sessions: sessions.map((id) => ({ session_id: id })) })};;
"block ls"*) ${say({ blocks })};;
${processes.join("\n")}
"block call -s ${NEW_PANE} "*) if [ -e "${closed}" ]; then exit 1; fi; ${say({ foreground: null })};;
"focus -s ${NEW_PANE} "*) echo "rex $*" >> "${log}"; if [ -e "${closed}" ]; then exit 1; fi;;
"block call"* | "focus block:"* | "capture -b"* | "send -b"*) echo "not found" >&2; exit 1;;
"client ls"*) ${say({ clients: [app("phone", "tailscale"), app("mac", "unix")] })};;
"session inspect"*) ${say({ session_id: "session:1", active_window_id: "window:1" })};;
"window new"* | "new "*) echo "rex $*" >> "${log}"; ${onNewTab}; ${say({ block_ids: [NEW_PANE] })};;
capture*) printf '❯ %s\\n' "$(cat "${prompt}")";;
"send -s"*) echo "rex $*" >> "${log}"; cat > "${prompt}";;
send-key*) echo "rex $* on $(cat "${prompt}")" >> "${log}"; : > "${prompt}"; ${onEnter};;
*) echo "rex $*" >> "${log}"; ${refuses ? 'case "$1" in -C) echo "Remote Control is off" >&2; exit 1;; esac' : ":"};;
esac`,
  );
  fakeOpen(bin, `echo "open $*" >> "${log}"`);
  return {
    asked: (): string[] => readFileSync(log, "utf8").split("\n").filter(Boolean),
    closeTab: (): void => void write(closed, ""),
  };
}
// What opens an address, on macOS and on Linux.
export function fakeOpen(bin: AbsolutePath, text: string): void {
  for (const name of ["open", "xdg-open"]) script(inside(bin, name), text);
}
// What is asked of Rex for its app to show the tab of a pane.
export const SHOWN = "rex -C client:mac do session.select session_id=session:1 window_id=window:1";
export function script(file: AbsolutePath, text: string): void {
  chmodSync(write(file, `#!/bin/sh\n${text}\n`), 0o755);
}
// Claude Code's note of a session that is open in the process `pid`. With Remote Control, it has an id in the app of Claude.
// `more` is what else the note says.
export const writeOpen = (
  claudeDir: AbsolutePath,
  id: string,
  pid = process.pid,
  status = "idle",
  inApp?: string,
  more: object = {},
): AbsolutePath =>
  write(
    inside(openSessionsOf(claudeDir), `${pid}.json`),
    JSON.stringify({ pid, sessionId: id, status, bridgeSessionId: inApp, ...more }),
  );

// A port of this computer that nobody has.
export const freePort = (): Promise<number> =>
  new Promise((resolve) => {
    const probe = createServer().listen(0, "127.0.0.1", () => {
      const at = probe.address();
      probe.close(() => resolve(at && typeof at === "object" ? at.port : 0));
    });
  });

// What is said on a connection that stays open, as it comes. The test has to have a limit of its own.
type Listening = { port: number; path: string; headers: Record<string, string> };
export async function listenTo(context: TestContext, { port, path, headers }: Listening) {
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
  return { heard, type, until: (isSo: () => boolean) => until(context, isSo) };
}
export async function until({ signal }: TestContext, isSo: () => boolean | Promise<boolean>) {
  while (!(await isSo())) await wait(20, undefined, { signal });
}

// A process that goes on until the end of the test, started in a pane of Rex or, without one, in another terminal.
export function goingOn(context: TestContext, pane?: string): number {
  const { REX_BLOCK: _, ...env } = process.env; // the tests may run in Rex
  const child = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], {
    env: pane === undefined ? env : { ...env, REX_BLOCK: pane },
    stdio: "ignore",
    detached: true, // each terminal has a group of processes of its own
  });
  context.after(() => child.kill());
  if (child.pid === undefined) throw new Error("node didn't start");
  return child.pid;
}

// What the bridge prints for a request, whether or not the request can be right. An error when it fails.
export function runBridge(request: unknown, env: Record<string, string> = {}): unknown {
  const { PATH, HOME } = process.env;
  const run = spawnSync(
    process.execPath,
    [fileURLToPath(new URL("../src/bridge.ts", import.meta.url))],
    { input: JSON.stringify(request), encoding: "utf8", env: { PATH, HOME, ...GIT_ALONE, ...env } },
  );
  if (run.status !== 0) throw new Error(run.stderr);
  return JSON.parse(run.stdout);
}
export const bridge = (request: Request, env: Record<string, string> = {}): Answer =>
  readAnswer(runBridge(request, env));
