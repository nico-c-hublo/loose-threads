// Running another program: what it printed, and whether it went well. One that isn't there says so in `err`.
import { spawn } from "node:child_process";

export type Ran = { ok: boolean; out: string; err: string };
export const run = (program: string, args: string[], stdin = ""): Promise<Ran> =>
  new Promise((resolve) => {
    const child = spawn(program, args, { stdio: ["pipe", "pipe", "pipe"], timeout: 15000 });
    let out = "",
      err = "";
    child.stdout.on("data", (chunk: Buffer) => {
      out += chunk.toString();
    });
    child.stderr.on("data", (chunk: Buffer) => {
      err += chunk.toString();
    });
    child.stdin.on("error", () => {}); // stopped before reading it: "close" tells how it ended
    child.stdin.end(stdin);
    child.on("error", (error) => resolve({ ok: false, out, err: error.message }));
    child.on("close", (code) => resolve({ ok: code === 0, out, err: err.trim() }));
  });
