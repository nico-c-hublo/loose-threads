// The panel as it runs, in a process of its own: keys in, screen out. Rex is simulated by a script.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = realpathSync(mkdtempSync(join(tmpdir(), "lt-panel-")));
after(() => rmSync(root, { recursive: true, force: true }));
const program = (name) => fileURLToPath(new URL(`../bin/${name}`, import.meta.url));

// A home of its own with one card, and a `rex` that does what `onNewTab` says when a tab is opened.
function home(name, { onNewTab = "", settings } = {}) {
  const dir = join(root, name), bin = join(dir, "bin"), threads = join(dir, ".config", "loose-threads", "threads");
  for (const d of [bin, threads, join(dir, ".claude")]) mkdirSync(d, { recursive: true });
  writeFileSync(join(bin, "rex"), `#!/bin/sh
if [ "$1" = window ]; then ${onNewTab || ":"}; echo '{"id":"block:01a2bdcb-4c1f-7b74-bfc3-960fc419d296"}'; fi
`, { mode: 0o755 });
  const card = join(threads, "cad.md");
  writeFileSync(card, "---\ntitle: CAD\nstatus: active\ndate: 2026-12-18\n---\n");
  if (settings) writeFileSync(join(dir, ".claude", "settings.json"), settings);
  return { dir, card, env: { HOME: dir, PATH: `${bin}:/usr/bin:/bin`, REX_BLOCK: "block:test" } };
}

function open(t, { dir, env }) {
  const panel = spawn(process.execPath, [program("loose-threads.js")], { cwd: dir, env });
  t.after(() => panel.kill("SIGKILL"));
  let shown = "", errors = "";
  panel.stdout.on("data", (d) => { shown += d; }); panel.stderr.on("data", (d) => { errors += d; });
  const ended = new Promise((resolve) => panel.on("close", (code) => resolve(code)));
  panel.stdin.on("error", () => {}); // the panel has stopped: `ended` says so
  panel.stdin.write("\x1b[?1c"); // the terminal's answer to the question about its colors
  return {
    ended, press: (keys) => panel.stdin.write(keys),
    async sees(text) {
      for (const limit = Date.now() + 5000; !shown.includes(text);) {
        if (panel.exitCode !== null) assert.fail(`the panel stopped (${panel.exitCode}) before showing "${text}": ${errors}`);
        if (Date.now() > limit) assert.fail(`"${text}" never showed`);
        await new Promise((r) => setTimeout(r, 20));
      }
    },
  };
}

test("a card that goes away while its tab opens is said, and the panel goes on", async (t) => {
  const panel = open(t, home("vanishing", { onNewTab: 'rm "$HOME/.config/loose-threads/threads/cad.md"' }));
  await panel.sees("CAD");
  panel.press("\r");
  await panel.sees("Tab opened, but the card “CAD” wasn't updated: ENOENT");
  panel.press("q");
  assert.equal(await panel.ended, 0);
});

test("a change that fails is said, and the panel goes on", async (t) => {
  const place = home("removed"), panel = open(t, place);
  await panel.sees("CAD");
  rmSync(place.card); panel.press("s");
  await panel.sees("That didn't work: ENOENT");
  panel.press("q");
  assert.equal(await panel.ended, 0);
});

test("Claude Code's settings that can't be read are said, and the cards shown", async (t) => {
  const panel = open(t, home("settings", { settings: "{" }));
  await panel.sees("CAD");
  await panel.sees("Claude Code's settings can't be read");
  panel.press("q");
  assert.equal(await panel.ended, 0);
});

test("on a Node that is too old, each program says which one it needs", () => {
  const { dir, env } = home("old-node");
  const pretend = "data:text/javascript,Object.defineProperty(process,'versions',{value:{...process.versions,node:'20.20.2'}})";
  for (const name of ["loose-threads.js", "loose-threads-sessions.js"]) {
    const run = spawnSync(process.execPath, ["--import", pretend, program(name)], { cwd: dir, env, encoding: "utf8", input: "", timeout: 5000 });
    assert.deepEqual([run.status, run.stdout, run.stderr], [1, "", "loose-threads: Node 20.20.2 is too old: it needs 26 or later\n"], name);
  }
});
