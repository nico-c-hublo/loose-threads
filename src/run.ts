// Running another program: what it printed, and whether it went well. One that isn't there says so in `err`.
import { spawn } from "node:child_process";

export type Ran = { ok: boolean; out: string; err: string };
// `env` is what it has beside our own environment, and `timeout` how long it can take, in ms.
type How = { stdin?: string; env?: NodeJS.ProcessEnv; timeout?: number };
export const run = (
  program: string,
  args: string[],
  { stdin = "", env = {}, timeout = 15_000 }: How = {},
): Promise<Ran> =>
  new Promise((resolve) => {
    const child = spawn(program, args, {
      stdio: ["pipe", "pipe", "pipe"],
      env: { ...process.env, ...env },
      timeout,
    });
    let out = "",
      err = "";
    // A letter with an accent can be cut in two by the end of a chunk.
    child.stdout.setEncoding("utf8").on("data", (chunk: string) => {
      out += chunk;
    });
    child.stderr.setEncoding("utf8").on("data", (chunk: string) => {
      err += chunk;
    });
    child.stdin.on("error", () => {}); // stopped before reading it: "close" tells how it ended
    child.stdin.end(stdin);
    child.on("error", (error) => resolve({ ok: false, out, err: error.message }));
    child.on("close", (code, signal) =>
      resolve({ ok: code === 0, out, err: err.trim() || (signal ? `stopped by ${signal}` : "") }),
    );
  });
