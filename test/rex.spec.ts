import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { openNotebook } from "../src/notebook.ts";
import { inside } from "../src/paths.ts";
import { claudeArgs, paneOf, tabArgs, whereToOpen } from "../src/rex.ts";
import { fakeRex, folder, goingOn, tempHome, write } from "./helpers.ts";

const HOME = tempHome(),
  usualPath = process.env["PATH"];
// What an interactive bash reads: a function that says what it was given, and an alias.
write(inside(HOME, ".bashrc"), `mine() { printf '<%s>' "$@"; }\nalias short='mine --light'\n`);
const PROMPT = `--prefill=l'idée "a" $HOME \`id\` ; b`;

const said = (claudeCommand: string | null): string => {
  const [program = "", ...args] = claudeArgs({ claudeCommand }, ["--resume", PROMPT], "/bin/bash");
  return execFileSync(program, args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
};

test("Claude is started by its name, or by a function or an alias, with the same arguments", () => {
  assert.deepEqual(claudeArgs({ claudeCommand: null }, ["--resume", PROMPT]), [
    "claude",
    "--resume",
    PROMPT,
  ]);
  assert.equal(said("mine"), `<--resume><${PROMPT}>`);
  assert.equal(said("short"), `<--light><--resume><${PROMPT}>`);
  assert.equal(said("mine --more"), `<--more><--resume><${PROMPT}>`);
});

test("a command that isn't found says so until Enter", { timeout: 5000 }, async () => {
  const [program = "", ...args] = claudeArgs({ claudeCommand: "mnie" }, [], "/bin/bash"),
    shell = spawn(program, args);
  let told = "";
  for await (const chunk of shell.stderr) {
    told += String(chunk);
    if (told.includes("mnie: command not found")) break;
  }
  assert.equal(shell.exitCode, null);
  shell.stdin.end("\n");
  await once(shell, "exit");
});

test("a session is found in its pane, whether a shell started it or not", async (context) => {
  const alone = goingOn(context),
    elsewhere = goingOn(context);
  const shell = spawn("/bin/sh", ["-c", "sleep 60 & echo $!; wait"], {
    detached: true,
    stdio: ["ignore", "pipe", "ignore"],
  });
  assert.ok(shell.pid);
  const leader = shell.pid;
  context.after(() => process.kill(-leader)); // the shell, and what it started
  let within = 0;
  for await (const chunk of shell.stdout) {
    within = Number(String(chunk));
    break;
  }
  fakeRex(folder(HOME, "bin"), { panes: { "block:a": alone, "block:b": leader } });
  process.env["PATH"] = `${inside(HOME, "bin")}:${usualPath}`;
  assert.deepEqual(await Promise.all([alone, within, elsewhere].map(paneOf)), [
    "block:a",
    "block:b",
    null,
  ]);
});

test("a tab opened from no pane goes beside a session of the notebook, or in the first one", async (context) => {
  const alone = goingOn(context),
    elsewhere = goingOn(context),
    bin = folder(HOME, "several"),
    several = { panes: { "block:a": alone }, sessions: ["session:1", "session:2"] };
  context.after(() => void (process.env["PATH"] = usualPath));
  process.env["PATH"] = `${bin}:${usualPath}`;
  fakeRex(bin, several);
  assert.equal(await whereToOpen(() => [elsewhere, alone], {}), "block:a");
  assert.equal(await whereToOpen(() => [elsewhere], {}), "session:1");
  // Where Rex knows by itself, it isn't told.
  assert.equal(await whereToOpen(() => [alone], { REX_BLOCK: "block:b" }), null);
  fakeRex(bin, { ...several, sessions: ["session:1"] });
  assert.equal(await whereToOpen(() => [alone], {}), null);
});

test("without any session of Rex, a tab comes with one of its own", async (context) => {
  const bin = folder(HOME, "none"),
    dir = folder(HOME, "app");
  context.after(() => void (process.env["PATH"] = usualPath));
  process.env["PATH"] = `${bin}:${usualPath}`;
  fakeRex(bin, { sessions: [] });
  const where = await whereToOpen(() => [], {});
  assert.equal(where, "new");
  const args = tabArgs(openNotebook(HOME, {}), "Slow CI", dir, ["claude", "--x"], where);
  assert.deepEqual(args, [
    ...["new", "Slow CI", "--window", "Slow CI", "--json", "--interactive", "-c", dir],
    ...["--", "claude", "--x"],
  ]);
});
