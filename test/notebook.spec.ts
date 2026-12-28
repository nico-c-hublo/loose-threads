import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, realpathSync, symlinkSync, writeFileSync, utimesSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const HOME = process.env.HOME = realpathSync(mkdtempSync(join(tmpdir(), "lt-")));
const { openNotebook, ownerOf } = await import("../src/notebook.ts");
const { openStore } = await import("../src/store.ts");
const { tabArgs } = await import("../src/claude.ts");
const { transcriptOf } = await import("../src/claude-files.ts");
const at = (...p) => { const d = join(HOME, ...p); mkdirSync(d, { recursive: true }); return d; };
const perso = at("perso"), cad = at("perso", "cad"), work = at("work", "app");
at("perso", ".loose-threads"); at("perso-old");
writeFileSync(join(perso, ".loose-threads", "config.json"), JSON.stringify({ claudeConfigDir: "~/perso/.claude-perso", lang: "fr", machine: "Mac" }));
const none = {}, inside = openNotebook(cad, none), outside = openNotebook(work, none);
const ID = "3b5452ce-1e8d-42d8-bc86-12d79a32fadd";

test("launched inside, the folder's own notebook; anywhere else, the default one", () => {
  assert.deepEqual([inside.root, inside.dir, inside.claudeDir, inside.lang], [perso, join(perso, ".loose-threads", "threads"), join(perso, ".claude-perso"), "fr"]);
  assert.deepEqual([outside.root, outside.dir, outside.claudeDir, outside.lang], [null, join(HOME, ".config", "loose-threads", "threads"), join(HOME, ".claude"), "en"]);
  assert.equal(openNotebook(HOME, none).root, null);
});

test("every path belongs to exactly one of the two", () => {
  symlinkSync(cad, join(HOME, "work", "link"));
  const mine = [perso, cad, join(perso, "not", "created", "yet"), join(HOME, "work", "link"), join(work, "..", "..", "perso")];
  const theirs = [HOME, work, join(HOME, "perso-old"), join(perso, "..", "work"), "/etc", "/"];
  for (const p of mine) assert.deepEqual([inside.owns(p), outside.owns(p)], [true, false], p);
  for (const p of theirs) assert.deepEqual([inside.owns(p), outside.owns(p)], [false, true], p);
});

test("a folder nested in another has its own notebook", () => {
  const client = at("perso", "client"); at("perso", "client", ".loose-threads");
  assert.equal(ownerOf(join(client, "src")), client);
  assert.equal(inside.owns(client), false);
});

test("a Claude configuration left over from the other side is ignored", () => {
  const env = { CLAUDE_CONFIG_DIR: join(perso, ".claude-perso") };
  assert.equal(openNotebook(work, env).claudeDir, join(HOME, ".claude"));
  assert.equal(openNotebook(work, { CLAUDE_CONFIG_DIR: join(HOME, "work", ".claude-work") }).claudeDir, join(HOME, "work", ".claude-work"));
});

test("Claude is opened with the notebook's own configuration", () => {
  assert.ok(tabArgs(inside, "t", cad, ["claude"]).includes(`CLAUDE_CONFIG_DIR=${join(perso, ".claude-perso")}`));
  assert.ok(!tabArgs(outside, "t", work, ["claude"]).join(" ").includes("CLAUDE_CONFIG_DIR"));
});

test("neither shows the other's cards nor resumes its sessions, even with the transcript there", () => {
  for (const [me, own, other] of [[inside, cad, work], [outside, work, cad]]) {
    const store = openStore(me);
    writeFileSync(join(me.dir, "own.md"), `---\ntitle: own\ndir: ${own}\n---\n`);
    writeFileSync(join(me.dir, "other.md"), `---\ntitle: other\ndir: ${other}\n---\n`);
    assert.deepEqual(store.load().map((t) => t.title), ["own"]);
    for (const cwd of [own, other]) {
      const file = transcriptOf(me.claudeDir, cwd, ID);
      mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, "");
    }
    assert.equal(store.resumable({ id: ID, cwd: own }).ok, true);
    assert.deepEqual(store.resumable({ id: ID, cwd: other }), { ok: false, why: "outside" });
    assert.equal(store.resumable({ id: ID, cwd: null }).why, "outside");
  }
});

test("a transcript about to be deleted is announced, a missing one explained", () => {
  const store = openStore(outside), file = transcriptOf(outside.claudeDir, work, ID);
  const old = new Date(Date.now() - 25 * 864e5); utimesSync(file, old, old);
  assert.ok(store.resumable({ id: ID, cwd: work }).until instanceof Date);
  const deleted = ID.replace("3b", "4c");
  assert.equal(store.resumable({ id: deleted, cwd: work, machine: "elsewhere" }).why, "elsewhere");
  assert.equal(store.resumable({ id: deleted, cwd: work, machine: outside.machine }).why, "deleted");
});

test("a broken configuration is reported, not ignored", () => {
  const bad = at("bad"); at("bad", ".loose-threads"); writeFileSync(join(bad, ".loose-threads", "config.json"), "{");
  assert.throws(() => openNotebook(bad, none), /config\.json/);
  writeFileSync(join(bad, ".loose-threads", "config.json"), '{ "claudeConfigDir": ["~/bad/.claude"] }');
  assert.throws(() => openNotebook(bad, none), /config\.json: "claudeConfigDir" must be a text/);
});
