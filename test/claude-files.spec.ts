import { test } from "node:test";
import assert from "node:assert/strict";
import { transcriptOf } from "../src/claude-files.ts";
import { expand } from "../src/paths.ts";

// The other tests put their transcripts where this says; this one checks that it is where Claude Code does.
test("a transcript is in the folder that Claude Code names after the session's", () => {
  assert.equal(
    transcriptOf(expand("/home/u/.claude"), expand("/home/u/my_app.js/été"), "3b54"),
    "/home/u/.claude/projects/-home-u-my-app-js--t-/3b54.jsonl",
  );
});
