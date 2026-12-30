// The panel as it runs, in a process of its own: keys in, screen out. Rex is simulated by a script.
import { test } from "node:test";
import type { TestContext } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { readFileSync, readdirSync, rmSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
import type { AbsolutePath } from "../src/card.ts";
import { inside } from "../src/paths.ts";
import {
  NEW_PANE,
  SHOWN,
  fakeRex,
  folder,
  goingOn,
  program,
  tempFolder,
  uuid,
  write,
  writeOpen,
  writeTranscript,
} from "./helpers.ts";

const root = tempFolder();

// A home of its own with one card, and a `rex` that does what `onNewTab` says when a tab is opened.
type Home = {
  dir: AbsolutePath;
  threads: AbsolutePath;
  card: AbsolutePath;
  claudeDir: AbsolutePath;
  asked: () => string[]; // what Rex was asked to do
  env: Record<string, string>;
};
// `sessions` are the ids of those on the card.
type Given = {
  settings?: string | null;
  sessions?: string[];
  panes?: Record<string, number>;
  onNewTab?: string;
};
function home(name: string, { settings = null, sessions = [], ...rex }: Given = {}): Home {
  const dir = folder(root, name),
    bin = folder(dir, "bin"),
    threads = folder(dir, ".config", "loose-threads", "threads");
  const { asked } = fakeRex(bin, rex);
  const card = write(
    inside(threads, "cad.md"),
    [
      "---\ntitle: CAD\nstatus: active\ndate: 2026-12-18\n---\n",
      "## Sessions\n",
      ...sessions.map((id) => `- 2026-12-18 · Mac · CAD · \`${id}\` · ~/cad`),
    ].join("\n"),
  );
  const claudeDir = folder(dir, ".claude");
  if (settings !== null) write(inside(claudeDir, "settings.json"), settings);
  return {
    dir,
    threads,
    card,
    claudeDir,
    asked,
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

test("a session that is open is gone to, not opened twice, and a reply is typed into it", async (context) => {
  const place = home("already", {
      sessions: [uuid(1), uuid(2)],
      panes: { "block:a": 1, "block:b": process.pid },
    }),
    cwd = folder(place.dir, "cad");
  for (const id of [uuid(1), uuid(2)]) writeTranscript(place.claudeDir, cwd, id);
  writeOpen(place.claudeDir, uuid(2)); // not the latest: open, it goes first all the same
  write(place.card, `${readFileSync(place.card, "utf8")}\n## Claude asks\n\nWhich one?\n`);
  const panel = open(context, place);
  await panel.sees("CAD");
  panel.press("\r");
  await panel.sees("Already open: CAD");
  panel.press("ethe second\r");
  await panel.sees("Typed into Claude's tab");
  assert.deepEqual(place.asked(), [
    "rex focus -s block:b block:b",
    SHOWN,
    "rex focus -s block:b block:b",
    SHOWN,
    "rex send -s block:b -b block:b",
  ]);
  panel.press("q");
  assert.equal(await panel.ended, 0);
});

test("a session open outside of Rex is left alone, and a closed one is resumed once", async (context) => {
  const place = home("elsewhere", { sessions: [uuid(1)] }),
    cwd = folder(place.dir, "cad");
  writeTranscript(place.claudeDir, cwd, uuid(1));
  const note = writeOpen(place.claudeDir, uuid(1), goingOn(context));
  const panel = open(context, place);
  await panel.sees("CAD");
  panel.press("\r");
  await panel.sees("This session is open, but not in Rex.");
  assert.deepEqual(place.asked(), []);
  rmSync(note);
  panel.press("\r");
  await panel.sees("Opened in a tab: CAD");
  panel.press("\r"); // Claude Code hasn't listed it yet
  await panel.sees("Already open: CAD");
  const [tab, ...then] = place.asked();
  assert.match(
    tab ?? "",
    new RegExp(`^rex window new CAD .*-c ${cwd} -- claude --resume ${uuid(1)}$`),
  );
  assert.deepEqual(then, [SHOWN, `rex focus -s ${NEW_PANE} ${NEW_PANE}`, SHOWN]);
  panel.press("q");
  assert.equal(await panel.ended, 0);
});

test("a session starts with its prompt filled, on the card, and once", async (context) => {
  const place = home("starting"),
    cwd = folder(place.dir, "cad");
  write(place.card, "---\ntitle: CAD\nstatus: active\ndir: ~/cad\n---\n");
  const panel = open(context, place);
  await panel.sees("CAD");
  panel.press("\r");
  await panel.sees("Typed into Claude's tab. Sending it is up to you.");
  panel.press("\r"); // Claude Code hasn't listed it yet
  await panel.sees("Already open: CAD");
  const [tab = "", ...then] = place.asked(),
    [, id = "", prompt] =
      /^rex window new CAD .*-c \S+ -- claude --session-id (\S+) --prefill=(.*)$/.exec(tab) ?? [];
  assert.equal(prompt, `Read the card ${place.card} and let's pick this up.`);
  assert.match(tab, new RegExp(` -c ${cwd} -- `));
  assert.match(readFileSync(place.card, "utf8"), new RegExp(` · CAD · \`${id}\` · ~/cad\n`));
  assert.deepEqual(then, [SHOWN, `rex focus -s ${NEW_PANE} ${NEW_PANE}`, SHOWN]); // nothing is typed
  panel.press("q");
  assert.equal(await panel.ended, 0);
});

test("an idea starts from its title, and a reply without a session from its text", async (context) => {
  for (const [name, card, keys, prompt] of [
    ["idea", "---\ntitle: A lamp\nstatus: idea\n---\n", "\r", "A lamp"],
    ["answer", "## Claude asks\n\nWhich one?\n", "e-the second\r", "-the second"],
  ] as const) {
    const place = home(name);
    write(place.card, card);
    const panel = open(context, place);
    await panel.sees(name === "idea" ? "A lamp" : "Which one?");
    panel.press(keys);
    await panel.sees("Typed into Claude's tab");
    assert.ok(place.asked()[0]?.endsWith(` --prefill=${prompt}`), place.asked()[0]);
    assert.doesNotMatch(readFileSync(place.card, "utf8"), /^status: idea$/m);
    panel.press("q");
    await panel.ended;
  }
});

test("a session whose folder is gone is resumed in its project's folder", async (context) => {
  const place = home("gone", { sessions: [uuid(1)] }),
    app = folder(place.dir, "app");
  writeTranscript(place.claudeDir, inside(place.dir, "cad"), uuid(1));
  write(
    place.card,
    readFileSync(place.card, "utf8").replace("title: CAD", "title: CAD\nproject: app\ndir: ~/gone"),
  );
  write(inside(place.threads, "..", "projects", "app.md"), "---\ndirs: ~/gone-too, ~/app\n---\n");
  const panel = open(context, place);
  await panel.sees("CAD");
  panel.press("\r");
  await panel.sees("Opened in ~/app, as its own folder is gone: CAD");
  assert.match(place.asked()[0] ?? "", new RegExp(` -c ${app} -- claude --resume ${uuid(1)}$`));
  panel.press("q");
  assert.equal(await panel.ended, 0);
});

test("the key of the status leaves out done as long as something is left over, and says so", async (context) => {
  const place = home("left-over"),
    text = "---\ntitle: CAD\nstatus: paused\ndate: 2026-12-18\n---\n\n## To do\n\n- [ ] Print\n";
  write(place.card, text);
  const panel = open(context, place);
  await panel.sees("CAD");
  panel.press("s");
  await panel.sees("Not done, as there is something left: 1 task. CAD : in progress");
  assert.equal(readFileSync(place.card, "utf8"), text.replace("paused", "active"));
  write(place.card, text.replace("[ ]", "[x]").replace("CAD", "Printed"));
  await panel.sees("Printed");
  panel.press("s");
  await panel.sees("Printed : done");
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
