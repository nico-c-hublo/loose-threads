import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { openSessionsOf } from "../src/claude-files.ts";
import { openSessions } from "../src/open-sessions.ts";
import { inside } from "../src/paths.ts";
import { tempFolder, uuid, write, writeOpen } from "./helpers.ts";

test("a session is open as long as its process runs", () => {
  const claudeDir = tempFolder();
  assert.deepEqual(openSessions(claudeDir), []);
  const { pid: ended } = spawnSync("true");
  writeOpen(claudeDir, uuid(1), process.pid, "busy");
  writeOpen(claudeDir, uuid(2), ended);
  write(inside(openSessionsOf(claudeDir), "123.json"), '{"pid":'); // being written
  write(inside(openSessionsOf(claudeDir), "123.abc.key"), "x");
  assert.deepEqual(openSessions(claudeDir), [{ id: uuid(1), pid: process.pid, busy: true }]);
});
