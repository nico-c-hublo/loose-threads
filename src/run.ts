// Running another program: what it printed, and whether it went well. One that isn't there says so in `err`.
import { spawn } from "node:child_process";
import { codeOf } from "./errors.ts";

// `code` is the one it ended with: null when it was stopped, or never started.
export type Ran = { ok: boolean; code: number | null; out: string; err: string };
// `env` is what it has beside our own environment, where undefined takes something out of it, `cwd` the folder that it runs in,
// and `timeout` how long it can take, in ms. `signal` stops it.
type How = {
  stdin?: string;
  env?: NodeJS.ProcessEnv;
  cwd?: string | undefined;
  timeout?: number;
  signal?: AbortSignal | undefined;
};
const GRACE = 1000; // ms, to end once it is asked to
export const run = (
  program: string,
  args: string[],
  { stdin = "", env = {}, cwd, timeout = 15_000, signal }: How = {},
): Promise<Ran> =>
  new Promise((resolve) => {
    const child = spawn(program, args, {
      stdio: ["pipe", "pipe", "pipe"],
      env: { ...process.env, ...env },
      cwd,
      detached: true, // in a group of its own, to stop it with what it started
    });
    let out = "",
      err = "",
      isLate = false;
    // What it started, as git does ssh, goes on without it, and "close" would wait for that.
    function stop(signal: NodeJS.Signals): void {
      try {
        if (child.pid) process.kill(-child.pid, signal);
      } catch (error) {
        if (codeOf(error) !== "ESRCH") throw error;
      } // all of them are over
    }
    const limits = [
      setTimeout(() => {
        isLate = true;
        stop("SIGTERM");
      }, timeout),
      setTimeout(() => stop("SIGKILL"), timeout + GRACE),
    ];
    const cancel = (): void => stop("SIGTERM");
    signal?.addEventListener("abort", cancel, { once: true });
    function end(code: number | null, why: string): void {
      signal?.removeEventListener("abort", cancel);
      for (const limit of limits) clearTimeout(limit);
      const said = isLate ? `no answer after ${timeout / 1000} s` : why;
      resolve({ ok: code === 0, code, out, err: said });
    }
    // A letter with an accent can be cut in two by the end of a chunk.
    child.stdout.setEncoding("utf8").on("data", (chunk: string) => {
      out += chunk;
    });
    child.stderr.setEncoding("utf8").on("data", (chunk: string) => {
      err += chunk;
    });
    child.stdin.on("error", () => {}); // stopped before reading it: "close" tells how it ended
    child.stdin.end(stdin);
    child.on("error", (error) => end(null, error.message));
    child.on("close", (code, signal) =>
      end(code, err.trim() || (signal ? `stopped by ${signal}` : "")),
    );
  });
