import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { transcriptOf } from "../src/claude-files.ts";

const HOME = realpathSync(mkdtempSync(join(tmpdir(), "lt-"))), BRIDGE = fileURLToPath(new URL("../src/bridge.ts", import.meta.url));
const at = (...p) => { const d = join(HOME, ...p); mkdirSync(d, { recursive: true }); return d; };
const perso = at("perso"), cad = at("perso", "cad"), work = at("work");
const PERSO = at("perso", ".loose-threads", "threads"), WORK = join(HOME, ".config", "loose-threads", "threads");
writeFileSync(join(perso, ".loose-threads", "config.json"), JSON.stringify({ claudeConfigDir: "~/perso/.claude-perso", lang: "fr", machine: "Mac" }));
const uuid = (n) => `3b5452ce-1e8d-42d8-bc86-${String(n).padStart(12, "0")}`;

function bridge(request, env = {}) {
  const r = spawnSync("node", [BRIDGE], { input: JSON.stringify(request), encoding: "utf8", env: { PATH: process.env.PATH, HOME, ...env } });
  if (r.status !== 0) throw new Error(r.stderr);
  return JSON.parse(r.stdout);
}
// A session of `folder`, with its transcript where the Claude configuration `config` keeps it.
function session(n, folder, config, said = []) {
  const transcript = transcriptOf(at(...config), folder, uuid(n)); mkdirSync(dirname(transcript), { recursive: true });
  writeFileSync(transcript, said.map(([type, content]) => JSON.stringify({ type, cwd: folder, timestamp: "2026-12-18T10:00:00Z", message: { content } })).join("\n"));
  return { session: uuid(n), folder, cwd: folder, transcript };
}

test("a session kept from the terminal gets a card, then finds it again", () => {
  const s = session(1, cad, ["perso", ".claude-perso"], [["user", "Can Claude do CAD?"], ["assistant", "Yes. Which printer?"]]);
  const none = bridge({ do: "find", ...s });
  assert.deepEqual([none.lang, none.card, none.mismatched], ["fr", null, undefined]);
  assert.match(none.today, /^\w+day \d{4}-\d\d-\d\d$/);
  const read = bridge({ do: "read", ...s });
  assert.deepEqual([read.prompts, read.reply, read.cards], [["Can Claude do CAD?"], "Yes. Which printer?", []]);
  const { card } = bridge({ do: "keep", ...s, title: "CAD with Claude", what: { question: "Can it?", where: "It can.", asks: "Which printer?", add: ["Try it"] } });
  assert.deepEqual([card.title, card.status, card.question, card.where, card.asks, card.todo], ["CAD with Claude", "active", "Can it?", "It can.", "Which printer?", ["Try it"]]);
  assert.match(readFileSync(join(PERSO, `${card.id}.md`), "utf8"), /\ndir: ~\/perso\/cad\n[\s\S]*## Sessions\n\n- \S+ · Mac · CAD with Claude · `3b5452ce\S+` · ~\/perso\/cad\n$/);
  assert.deepEqual(bridge({ do: "find", ...s }).card, card);
  assert.equal(bridge({ do: "keep", ...s, title: "Twice", what: {} }).card.id, card.id);
});

test("a session joins a card that exists; an idea is then under way", () => {
  writeFileSync(join(PERSO, "idea.md"), "---\ntitle: Idea\nstatus: idea\ndate: 2026-12-01\n---\n");
  const s = session(2, perso, ["perso", ".claude-perso"]), { card } = bridge({ do: "keep", ...s, card: "idea" });
  assert.deepEqual([card.id, card.status], ["idea", "active"]);
  const after = bridge({ do: "update", ...s, card: "idea", what: { where: "Started." } }).card;
  assert.equal(after.where, "Started.");
});

test("a session without a transcript yet can be kept; one that can't be read is an error", () => {
  const s = session(7, cad, ["perso", ".claude-perso"]), missing = { ...s, transcript: s.transcript.replace(".jsonl", "-new.jsonl") };
  assert.deepEqual(bridge({ do: "read", ...missing }).prompts, []);
  assert.throws(() => bridge({ do: "read", ...s, transcript: join(s.transcript, "..") }), /EISDIR/);
});

test("a request that can't be right is refused, and says why", () => {
  const s = session(8, cad, ["perso", ".claude-perso"]);
  for (const [request, why] of [[{ do: "find" }, /no session/], [{ do: "replied", ...s, said: "Yes." }, /no since/], [{ do: "keep", ...s }, /no title/],
    [{ do: "forget", ...s }, /unknown request: "forget"/], [{ do: "keep", ...s, card: "nowhere" }, /no such card: nowhere/]]) assert.throws(() => bridge(request), why);
});

test("each side writes in its own notebook", () => {
  const { card } = bridge({ do: "keep", ...session(3, work, [".claude"]), title: "Work", what: {} });
  assert.ok(readdirSync(WORK).includes(`${card.id}.md`));
  assert.ok(!readdirSync(PERSO).includes(`${card.id}.md`));
});

test("a session run with the other side's Claude is on neither notebook", () => {
  const before = [readdirSync(PERSO), readdirSync(WORK)], leftover = { CLAUDE_CONFIG_DIR: join(perso, ".claude-perso") };
  const crossed = [session(4, work, ["perso", ".claude-perso"]), session(5, cad, [".claude"]), { session: uuid(6), folder: cad, cwd: cad, transcript: "" }];
  for (const s of crossed) for (const env of [{}, leftover]) {
    assert.deepEqual([bridge({ do: "find", ...s }, env).mismatched, bridge({ do: "keep", ...s, title: "No", what: {} }, env).card], [true, null]);
  }
  assert.deepEqual([readdirSync(PERSO), readdirSync(WORK)], before);
});
