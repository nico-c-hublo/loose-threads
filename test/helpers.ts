// What the panel's tests share: folders of their own, git repositories, transcripts, and requests to the
// bridge.
import { after } from "node:test";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { AbsolutePath } from "../src/card.ts";
import { transcriptOf } from "../src/claude-files.ts";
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
