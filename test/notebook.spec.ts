import { test } from "node:test";
import assert from "node:assert/strict";
import { symlinkSync, utimesSync } from "node:fs";
import { transcriptOf } from "../src/claude-files.ts";
import { DAY } from "../src/dates.ts";
import { openNotebook, ownerOf } from "../src/notebook.ts";
import { expand, inside } from "../src/paths.ts";
import { tabArgs } from "../src/rex.ts";
import { openStore } from "../src/store.ts";
import { folder, tempHome, uuid, write, writeTranscript } from "./helpers.ts";

const HOME = tempHome(),
  perso = folder(HOME, "perso"),
  cad = folder(perso, "cad"),
  work = folder(HOME, "work", "app");
folder(perso, ".loose-threads");
folder(HOME, "perso-old");
write(
  inside(perso, ".loose-threads", "config.json"),
  JSON.stringify({ claudeConfigDir: "~/perso/.claude-perso", lang: "fr", machine: "Mac" }),
);
// The one of ~/perso, and the default one.
const personal = openNotebook(cad, {}),
  usual = openNotebook(work, {});
const ID = uuid(1);

test("launched inside, the folder's own notebook; anywhere else, the default one", () => {
  assert.deepEqual(
    [personal.root, personal.dir, personal.claudeDir, personal.lang],
    [perso, inside(perso, ".loose-threads", "threads"), inside(perso, ".claude-perso"), "fr"],
  );
  assert.deepEqual(
    [usual.root, usual.dir, usual.claudeDir, usual.lang],
    [null, inside(HOME, ".config", "loose-threads", "threads"), inside(HOME, ".claude"), "en"],
  );
  assert.equal(openNotebook(HOME, {}).root, null);
});

test("every path belongs to exactly one of the two", () => {
  const link = inside(HOME, "work", "link");
  symlinkSync(cad, link);
  for (const path of [
    perso,
    cad,
    inside(perso, "not", "created", "yet"),
    link,
    inside(work, "..", "..", "perso"),
  ])
    assert.deepEqual([personal.owns(path), usual.owns(path)], [true, false], path);
  for (const path of [
    HOME,
    work,
    inside(HOME, "perso-old"),
    inside(perso, "..", "work"),
    expand("/etc"),
    expand("/"),
  ])
    assert.deepEqual([personal.owns(path), usual.owns(path)], [false, true], path);
});

test("a folder nested in another has its own notebook", () => {
  const client = folder(perso, "client");
  folder(client, ".loose-threads");
  assert.equal(ownerOf(inside(client, "src")), client);
  assert.equal(personal.owns(client), false);
});

test("a Claude configuration left over from the other side is ignored", () => {
  assert.equal(
    openNotebook(work, { CLAUDE_CONFIG_DIR: inside(perso, ".claude-perso") }).claudeDir,
    inside(HOME, ".claude"),
  );
  assert.equal(
    openNotebook(work, { CLAUDE_CONFIG_DIR: inside(HOME, "work", ".claude-work") }).claudeDir,
    inside(HOME, "work", ".claude-work"),
  );
});

test("Claude is opened with the notebook's own configuration", () => {
  assert.ok(
    tabArgs(personal, "t", cad, ["claude"]).includes(
      `CLAUDE_CONFIG_DIR=${inside(perso, ".claude-perso")}`,
    ),
  );
  assert.ok(!tabArgs(usual, "t", work, ["claude"]).join(" ").includes("CLAUDE_CONFIG_DIR"));
});

test("neither shows the other's cards nor resumes its sessions, even with the transcript there", () => {
  for (const [notebook, own, other] of [
    [personal, cad, work],
    [usual, work, cad],
  ] as const) {
    const store = openStore(notebook),
      { machine } = notebook;
    write(inside(notebook.dir, "own.md"), `---\ntitle: own\ndir: ${own}\n---\n`);
    write(inside(notebook.dir, "other.md"), `---\ntitle: other\ndir: ${other}\n---\n`);
    assert.deepEqual(
      store.load().map((card) => card.title),
      ["own"],
    );
    for (const cwd of [own, other]) writeTranscript(notebook.claudeDir, cwd, ID);
    assert.equal(store.resumable({ id: ID, cwd: own, machine }).ok, true);
    assert.deepEqual(store.resumable({ id: ID, cwd: other, machine }), {
      ok: false,
      why: "outside",
    });
    assert.deepEqual(store.resumable({ id: ID, cwd: null, machine }), {
      ok: false,
      why: "outside",
    });
  }
});

test("a transcript about to be deleted is announced, a missing one explained", () => {
  const store = openStore(usual),
    { machine } = usual,
    old = new Date(Date.now() - 25 * DAY);
  utimesSync(transcriptOf(usual.claudeDir, work, ID), old, old);
  const found = store.resumable({ id: ID, cwd: work, machine });
  assert.ok(found.ok && found.until);
  assert.deepEqual(store.resumable({ id: uuid(2), cwd: work, machine: "elsewhere" }), {
    ok: false,
    why: "elsewhere",
  });
  assert.deepEqual(store.resumable({ id: uuid(2), cwd: work, machine }), {
    ok: false,
    why: "deleted",
  });
});

test("a broken configuration is reported, not ignored", () => {
  const bad = folder(HOME, "bad"),
    config = inside(bad, ".loose-threads", "config.json");
  write(config, "{");
  assert.throws(() => openNotebook(bad, {}), /config\.json/);
  write(config, '{ "claudeConfigDir": ["~/bad/.claude"] }');
  assert.throws(() => openNotebook(bad, {}), /config\.json: "claudeConfigDir" must be a text/);
  write(config, '{ "filing": "yes" }');
  assert.throws(
    () => openNotebook(bad, {}),
    /config\.json: "filing" must be "auto", "ask" or "off"/,
  );
});
