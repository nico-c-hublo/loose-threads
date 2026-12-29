// The panel as it runs, in a process of its own: keys in, screen out. Rex is simulated by a script.
import { test } from "node:test";
import type { TestContext } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { chmodSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import type { AbsolutePath } from "../src/card.ts";
import { inside } from "../src/paths.ts";
import { folder, tempFolder, write } from "./helpers.ts";

const root = tempFolder();
const program = (name: string): string => fileURLToPath(new URL(`../bin/${name}`, import.meta.url));

// A home of its own with one card, and a `rex` that does what `onNewTab` says when a tab is opened.
type Home = {
  dir: AbsolutePath;
  threads: AbsolutePath;
  card: AbsolutePath;
  env: Record<string, string>;
};
function home(
  name: string,
  { onNewTab = ":", settings = null }: { onNewTab?: string; settings?: string | null } = {},
): Home {
  const dir = folder(root, name),
    bin = folder(dir, "bin"),
    threads = folder(dir, ".config", "loose-threads", "threads");
  chmodSync(
    write(
      inside(bin, "rex"),
      `#!/bin/sh
if [ "$1" = window ]; then ${onNewTab}; echo '{"id":"block:01a2bdcb-4c1f-7b74-bfc3-960fc419d296"}'; fi
`,
    ),
    0o755,
  );
  const card = write(
    inside(threads, "cad.md"),
    "---\ntitle: CAD\nstatus: active\ndate: 2026-12-18\n---\n",
  );
  if (settings !== null) write(inside(dir, ".claude", "settings.json"), settings);
  return {
    dir,
    threads,
    card,
    env: { HOME: dir, PATH: `${bin}:/usr/bin:/bin`, REX_BLOCK: "block:test" },
  };
}

function open(context: TestContext, { dir, env }: Home) {
  const panel = spawn(process.execPath, [program("loose-threads.js")], { cwd: dir, env });
  context.after(() => panel.kill("SIGKILL"));
  let shown = "",
    errors = "";
  panel.stdout.setEncoding("utf8").on("data", (text: string) => {
    shown += text;
  });
  panel.stderr.setEncoding("utf8").on("data", (text: string) => {
    errors += text;
  });
  const ended = new Promise<number | null>((resolve) => panel.on("close", resolve));
  panel.stdin.on("error", () => {}); // the panel has stopped: `ended` says so
  panel.stdin.write("\x1b[?1c"); // the terminal's answer to the question about its colors
  return {
    ended,
    press: (keys: string) => panel.stdin.write(keys),
    async sees(text: string): Promise<void> {
      for (const limit = Date.now() + 5000; !shown.includes(text);) {
        if (panel.exitCode !== null)
          assert.fail(`the panel stopped (${panel.exitCode}) before showing "${text}": ${errors}`);
        if (Date.now() > limit) assert.fail(`"${text}" never showed`);
        await wait(20);
      }
    },
  };
}

test("a card that goes away while its tab opens is said, and the panel goes on", async (context) => {
  const panel = open(
    context,
    home("vanishing", { onNewTab: 'rm "$HOME/.config/loose-threads/threads/cad.md"' }),
  );
  await panel.sees("CAD");
  panel.press("\r");
  await panel.sees("Tab opened, but the card “CAD” wasn't updated: ENOENT");
  panel.press("q");
  assert.equal(await panel.ended, 0);
});

test("a change that fails is said, and the panel goes on", async (context) => {
  const place = home("removed"),
    panel = open(context, place);
  await panel.sees("CAD");
  rmSync(place.card);
  panel.press("s");
  await panel.sees("That didn't work: ENOENT");
  panel.press("q");
  assert.equal(await panel.ended, 0);
});

test("Claude Code's settings that can't be read are said, and the cards shown", async (context) => {
  const panel = open(context, home("settings", { settings: "{" }));
  await panel.sees("CAD");
  await panel.sees("Claude Code's settings can't be read");
  panel.press("q");
  assert.equal(await panel.ended, 0);
});

test("pasting several lines notes one idea, and presses no shortcut", async (context) => {
  const place = home("pasting"),
    panel = open(context, place),
    before = readFileSync(place.card, "utf8");
  await panel.sees("\x1b[?2004h");
  panel.press("\x1b[200~sq\rq\x1b[201~"); // no field is open
  panel.press("n\x1b[200~line one\rsq and the rest\r\x1b[201~!\r");
  await panel.sees("Idea noted.");
  panel.press("\x03");
  await panel.ended;
  await panel.sees("\x1b[?2004l");
  assert.deepEqual(readdirSync(place.threads).sort(), ["cad.md", "line-one-sq-and-the-rest.md"]);
  assert.match(
    readFileSync(inside(place.threads, "line-one-sq-and-the-rest.md"), "utf8"),
    /title: "line one sq and the rest!"\nstatus: idea/,
  );
  assert.equal(readFileSync(place.card, "utf8"), before);
});

test("on a Node that is too old, each program says which one it needs", () => {
  const { dir, env } = home("old-node");
  const pretend =
    "data:text/javascript,Object.defineProperty(process,'versions',{value:{...process.versions,node:'20.20.2'}})";
  for (const name of ["loose-threads.js", "loose-threads-sessions.js"]) {
    const run = spawnSync(process.execPath, ["--import", pretend, program(name)], {
      cwd: dir,
      env,
      encoding: "utf8",
      input: "",
      timeout: 5000,
    });
    assert.deepEqual(
      [run.status, run.stdout, run.stderr],
      [1, "", "loose-threads: Node 20.20.2 is too old: it needs 26 or later\n"],
      name,
    );
  }
});
