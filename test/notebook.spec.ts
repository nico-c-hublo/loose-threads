import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, symlinkSync, utimesSync } from "node:fs";
import { transcriptOf } from "../src/claude-files.ts";
import { DAY } from "../src/dates.ts";
import { openNotebook, ownerOf, saveSettings, upToDate } from "../src/notebook.ts";
import { expand, inside } from "../src/paths.ts";
import { tabArgs } from "../src/rex.ts";
import { changesIn } from "../src/settings.ts";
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
  write(config, '{ "filingModel": "gpt" }');
  assert.throws(() => openNotebook(bad, {}), /"filingModel" must be "opus", "sonnet" or "haiku"/);
  write(config, '{ "name": "!" }');
  assert.throws(() => openNotebook(bad, {}), /config\.json: "name" must have a letter or a digit/);
  write(config, '{ "ticking": true }');
  assert.throws(() => openNotebook(bad, {}), /"ticking" must be a text/);
  write(config, '{ "ticking": "off" }');
  assert.throws(() => openNotebook(bad, {}), /"ticking" must be "ask" or "auto"/);
  write(config, '{ "sync": "git" }');
  assert.throws(() => openNotebook(bad, {}), /"sync" must be "on" or "off"/);
});

test("a notebook without a config.json has the usual settings, and says that none was chosen", () => {
  const root = folder(HOME, "fresh"),
    home = folder(root, ".loose-threads"),
    config = inside(home, "config.json"),
    fresh = openNotebook(root, {});
  assert.deepEqual([fresh.isSetUp, fresh.lang, fresh.filing], [false, "en", "off"]);
  assert.ok(fresh.machine);
  assert.equal(existsSync(config), false);
  saveSettings(fresh, { lang: "fr", machine: "Mac", filing: "ask" });
  assert.equal(
    readFileSync(config, "utf8"),
    '{\n  "lang": "fr",\n  "machine": "Mac",\n  "filing": "ask"\n}\n',
  );
  const { isSetUp, lang, machine, filing } = openNotebook(root, {});
  assert.deepEqual([isSetUp, lang, machine, filing], [true, "fr", "Mac", "ask"]);
  // The configuration of Claude Code has to be written by hand: the page still asks for the rest.
  write(config, '{ "claudeConfigDir": "~/fresh/.claude" }');
  assert.equal(openNotebook(root, {}).isSetUp, false);
});

test("changing a setting touches that line only", () => {
  const root = folder(HOME, "tabbed"),
    text = '{\n\t"claudeConfigDir": "~/x",\n\t"filing": "off",\n\t"mine": "kept"\n}\n',
    config = write(inside(root, ".loose-threads", "config.json"), text);
  saveSettings(openNotebook(root, {}), { filing: "auto" });
  assert.equal(readFileSync(config, "utf8"), text.replace('"off"', '"auto"'));
});

test("an emptied command leaves the file, and Claude is started as usual again", () => {
  const root = folder(HOME, "unwrapped"),
    config = write(
      inside(root, ".loose-threads", "config.json"),
      '{ "claudeCommand": "mine", "other": null }',
    );
  saveSettings(openNotebook(root, {}), changesIn({ claudeCommand: " " }) ?? {});
  assert.equal(readFileSync(config, "utf8"), '{\n  "other": null\n}\n');
  assert.equal(openNotebook(root, {}).claudeCommand, null);
});

test("a config.json that can't be read isn't written over", () => {
  const root = folder(HOME, "mended"),
    config = write(inside(root, ".loose-threads", "config.json"), "{}"),
    notebook = openNotebook(root, {});
  write(config, '{ "lang": "fr", }');
  assert.throws(() => saveSettings(notebook, { filing: "auto" }), /config\.json: /);
  assert.throws(() => upToDate(notebook), /config\.json: /);
  assert.equal(readFileSync(config, "utf8"), '{ "lang": "fr", }');
});

test("a notebook has its settings as the file says now, and is the same one when nothing changed", () => {
  const root = folder(HOME, "followed"),
    config = write(inside(root, ".loose-threads", "config.json"), '{ "machine": "Mac" }'),
    notebook = openNotebook(root, {});
  assert.equal(upToDate(notebook), notebook);
  write(
    config,
    '{ "machine": "Mac", "lang": "fr", "claudeCommand": "mine --here", "claudeConfigDir": "~/elsewhere" }',
  );
  const now = upToDate(notebook);
  assert.deepEqual(
    [now.lang, now.machine, now.claudeCommand, now.claudeDir],
    ["fr", "Mac", "mine --here", notebook.claudeDir],
  );
});

test("the settings that the page asks for are among the known ones, and a machine has a plain name", () => {
  const known = {
    name: "Perso",
    lang: "fr",
    claudeCommand: "my-claude_2",
    filing: "ask",
    filingModel: "haiku",
    ticking: "auto",
    sync: "on",
  };
  assert.deepEqual(changesIn(known), known);
  assert.deepEqual(changesIn({ machine: " My\n Mac \u001b[31m · 2 " }), {
    machine: "My Mac [31m - 2",
  });
  assert.equal(changesIn({ machine: "x".repeat(99) })?.machine?.length, 40);
  assert.deepEqual(changesIn({ name: " Été\n2027 " }), { name: "Été 2027" });
  assert.deepEqual(changesIn({ name: " " }), { name: null });
  for (const wrong of [
    ...[null, "fr", {}, { claudeConfigDir: "/x" }, { lang: "toString" }, { lang: "de" }],
    ...[
      { filing: "yes" },
      { filing: null },
      { filingModel: "gpt" },
      { ticking: "off" },
      { sync: "auto" },
      { claudeCommand: "claude --verbose" },
      { claudeCommand: "x;reboot" },
      { claudeCommand: "/bin/sh" },
      { claudeCommand: "-c" },
      { claudeCommand: 1 },
      { machine: " " },
      { machine: 1 },
      { name: "…" },
      { name: 1 },
    ],
    { lang: "fr", filing: "yes" },
  ])
    assert.equal(changesIn(wrong), null, JSON.stringify(wrong));
});
