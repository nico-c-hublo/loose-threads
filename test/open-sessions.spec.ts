import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { openSessionsOf } from "../src/claude-files.ts";
import { openSessions } from "../src/open-sessions.ts";
import { inside } from "../src/paths.ts";
import { addressInApp } from "../src/snapshot.ts";
import { tempFolder, uuid, write, writeOpen } from "./helpers.ts";

test("a session is open as long as its process runs", () => {
  const claudeDir = tempFolder();
  assert.deepEqual(openSessions(claudeDir), []);
  const { pid: ended } = spawnSync("true");
  writeOpen(claudeDir, uuid(1), process.pid, "busy");
  writeOpen(claudeDir, uuid(2), ended);
  write(inside(openSessionsOf(claudeDir), "123.json"), '{"pid":'); // being written
  write(inside(openSessionsOf(claudeDir), "123.abc.key"), "x");
  assert.deepEqual(openSessions(claudeDir), [
    { id: uuid(1), pid: process.pid, busy: true, atRest: false, inApp: null },
  ]);
});

test("a session is at rest when Claude neither works nor asks something", () => {
  const claudeDir = tempFolder(),
    atRest = (status: string): boolean | undefined => {
      writeOpen(claudeDir, uuid(1), process.pid, status);
      return openSessions(claudeDir)[0]?.atRest;
    };
  assert.deepEqual(["idle", "busy", "waiting", "other"].map(atRest), [true, false, false, false]);
});

test("a session with Remote Control has an address in the app of Claude, and nothing else makes one", () => {
  const claudeDir = tempFolder(),
    inApp = (id: string): string | null | undefined => {
      writeOpen(claudeDir, uuid(1), process.pid, "idle", id);
      return openSessions(claudeDir)[0]?.inApp;
    };
  assert.equal(addressInApp(inApp("session_01Ab") ?? ""), "https://claude.ai/code/session_01Ab");
  for (const odd of ["", "01Ab", "session_", "session_a/../b", "session_a?b", "javascript:x"])
    assert.equal(inApp(odd), null, odd);
});
