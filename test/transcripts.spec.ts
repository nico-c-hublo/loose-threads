import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const HOME = process.env.HOME = realpathSync(mkdtempSync(join(tmpdir(), "lt-")));
const { openInstance } = await import("../src/instance.ts");
const { listTranscripts } = await import("../src/transcripts.ts");
const own = join(HOME, "work"), other = join(HOME, "personal");
for (const d of [own, join(other, ".loose-threads")]) mkdirSync(d, { recursive: true });
const said = (type, content, over = {}) => ({ type, cwd: own, timestamp: "2026-12-20T12:00:00Z", message: { content }, ...over });
function put(id, cwd, lines) {
  const d = join(HOME, ".claude", "projects", cwd.replace(/[^a-zA-Z0-9]/g, "-"));
  mkdirSync(d, { recursive: true }); writeFileSync(join(d, `${id}.jsonl`), lines.map((l) => (typeof l === "string" ? l : JSON.stringify(l))).join("\n"));
}

test("a transcript gives the real questions and Claude's last word on each", () => {
  put("a", own, [
    said("user", "<command-name>/effort</command-name>"), said("user", "First?", { cwd: join(own, "sub") }), said("user", "hidden", { isMeta: true }),
    said("assistant", [{ type: "text", text: "Looking." }]), said("user", [{ type: "tool_result", content: "x" }]),
    said("assistant", [{ type: "text", text: "Answer one." }]), said("assistant", [{ type: "text", text: "Side" }], { isSidechain: true }),
    said("user", [{ type: "text", text: "<system-reminder>noise</system-reminder>Second?" }]), said("assistant", [{ type: "text", text: "Shall I?" }]),
    { type: "ai-title", aiTitle: "Auto" }, { type: "custom-title", customTitle: "Mine" }, '{"type":"user","mess',
  ]);
  const [s] = listTranscripts(openInstance(own, {}));
  assert.deepEqual([s.prompts, s.replies, s.title, s.date, s.cwd], [["First?", "Second?"], ["Answer one.", "Shall I?"], "Mine", "2026-12-20", own]);
});

test("sessions of another notebook, and empty ones, are left out", () => {
  put("b", other, [said("user", "Private", { cwd: other })]);
  put("c", own, [said("assistant", [{ type: "text", text: "nobody asked" }])]);
  assert.deepEqual(listTranscripts(openInstance(own, {})).map((s) => s.id), ["a"]);
});
