import { test } from "node:test";
import { setTimeout as wait } from "node:timers/promises";
import assert from "node:assert/strict";
import { codeOf } from "../src/errors.ts";
import { run } from "../src/run.ts";

test("a program that takes too long is stopped, with those that it started", async () => {
  const start = Date.now(),
    { ok, out, err } = await run("/bin/sh", ["-c", "sleep 20 & echo $!; wait"], { timeout: 300 });
  assert.ok(Date.now() - start < 5000, "it waited for what the program had started");
  assert.deepEqual([ok, err], [false, "no answer after 0.3 s"]);
  // The system may take a moment to forget a program that was stopped.
  const isThere = (): boolean => {
    try {
      return process.kill(Number(out), 0);
    } catch (error) {
      if (codeOf(error) === "ESRCH") return false; // it is over
      throw error;
    }
  };
  while (isThere() && Date.now() - start < 5000) await wait(20);
  assert.equal(isThere(), false);
});

test("one that doesn't stop when it is asked to is killed", async () => {
  const start = Date.now();
  await run("/bin/sh", ["-c", "trap '' TERM; for n in $(seq 100); do sleep 0.1; done"], {
    timeout: 200,
  });
  assert.ok(Date.now() - start < 5000);
});

test("one is stopped once nobody waits for it, and runs in its folder", async () => {
  const control = new AbortController(),
    start = Date.now(),
    running = run("/bin/sh", ["-c", "sleep 20"], { signal: control.signal });
  control.abort();
  assert.equal((await running).ok, false);
  assert.ok(Date.now() - start < 5000);
  assert.equal((await run("/bin/sh", ["-c", "pwd"], { cwd: "/" })).out, "/\n");
  const { out } = await run("/bin/sh", ["-c", 'echo "${HOME-none}"'], { env: { HOME: undefined } });
  assert.equal(out, "none\n");
});

test("how a program ended is told", async () => {
  const no = await run("/bin/sh", ["-c", "echo why >&2; exit 3"]);
  assert.deepEqual([no.ok, no.code, no.err], [false, 3, "why"]);
  const stopped = await run("/bin/sh", ["-c", "kill -TERM $$"]);
  assert.deepEqual([stopped.ok, stopped.code, stopped.err], [false, null, "stopped by SIGTERM"]);
  const none = await run("no-such-program", []);
  assert.deepEqual([none.ok, none.code], [false, null]);
});
