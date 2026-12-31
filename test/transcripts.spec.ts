import { test } from "node:test";
import assert from "node:assert/strict";
import { openNotebook } from "../src/notebook.ts";
import { inside } from "../src/paths.ts";
import { findTranscript, listTranscripts } from "../src/transcripts.ts";
import { folder, said, tempHome, uuid, writeTranscript } from "./helpers.ts";

const HOME = tempHome(),
  claudeDir = inside(HOME, ".claude"),
  own = folder(HOME, "work"),
  other = folder(HOME, "personal");
folder(other, ".loose-threads");
const text = (written: string) => [{ type: "text", text: written }];

test("a transcript gives the real questions and Claude's last word on each", () => {
  writeTranscript(claudeDir, own, "a", [
    said("user", "<command-name>/effort</command-name>", own),
    said("user", "First?", inside(own, "sub")),
    said("user", "hidden", own, { isMeta: true }),
    said("assistant", text("Looking."), own),
    said("user", [{ type: "tool_result", content: "x" }], own),
    said("assistant", text("Answer one."), own),
    said("assistant", text("Side"), own, { isSidechain: true }),
    said("user", text("<system-reminder>noise</system-reminder>Second?"), own),
    said("assistant", text("Shall I?"), own),
    { type: "ai-title", aiTitle: "Auto" },
    { type: "custom-title", customTitle: "Mine" },
    '{"type":"user","mess',
  ]);
  const [found] = listTranscripts(openNotebook(own, {}));
  assert.ok(found);
  assert.deepEqual(
    [found.prompts, found.replies, found.title, found.date, found.cwd],
    [["First?", "Second?"], ["Answer one.", "Shall I?"], "Mine", "2026-12-20", own],
  );
});

test("sessions of another notebook, and empty ones, are left out", () => {
  writeTranscript(claudeDir, other, "b", [said("user", "Private", other)]);
  writeTranscript(claudeDir, own, "c", [said("assistant", text("nobody asked"), own)]);
  assert.deepEqual(
    listTranscripts(openNotebook(own, {})).map(({ id }) => id),
    ["a"],
  );
});

test("a session is found by its id or the start of it, in its own notebook only", () => {
  const id = uuid(5),
    notebook = openNotebook(own, {});
  writeTranscript(claudeDir, own, id, [said("user", "Mine", own)]);
  assert.equal(findTranscript(notebook, id)?.id, id);
  assert.equal(findTranscript(notebook, id.slice(0, 8))?.id, id);
  assert.equal(findTranscript(notebook, id.slice(0, 7)), null);
  assert.equal(findTranscript(openNotebook(other, {}), id), null);
});
