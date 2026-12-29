// What the panel draws, what the bridge answers and what both write, byte for byte, while the code is reworked.
// reference/expected.txt holds one hash per output. When some differ on purpose: REFERENCE=update pnpm test.
// To see what changed, write the outputs of two versions and compare them: REFERENCE=/some/folder node --test ...
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { AbsolutePath } from "../src/card.ts";
import { transcriptOf } from "../src/claude-files.ts";
import { isText, listOf } from "../src/json.ts";
import { inside } from "../src/paths.ts";
import type { Request, RunningSession } from "../src/protocol.ts";
import type { Lang } from "../src/strings/index.ts";
import { GIT_ALONE, folder, tempFolder, uuid } from "./helpers.ts";
import { putNotebooks, sides } from "./reference/notebooks.ts";

type Output = [name: string, text: string];
const here = (path: string): string => fileURLToPath(new URL(path, import.meta.url)),
  root = tempFolder();
const { PATH, REFERENCE: mode = "compare" } = process.env,
  expected = here("reference/expected.txt");

function run(
  home: AbsolutePath,
  cwd: AbsolutePath,
  program: string,
  args: string[] = [],
  input = "",
): Promise<string> {
  const env = { PATH, HOME: home, TZ: "Europe/Paris", ...GIT_ALONE };
  return new Promise((resolve, reject) => {
    const child = execFile(
      process.execPath,
      ["--import", here("reference/clock.ts"), program, ...args],
      { cwd, env, maxBuffer: 2 ** 28 },
      (error, stdout) => (error ? reject(error) : resolve(stdout)),
    );
    child.stdin?.end(input);
  });
}
const written = (dir: AbsolutePath): string =>
  readdirSync(dir)
    .sort()
    .map((name) => `=== ${name}\n${readFileSync(join(dir, name), "utf8")}`)
    .join("\n");
function newHome(name: string): AbsolutePath {
  const home = folder(root, name);
  putNotebooks(home);
  return home;
}
function outputIn(json: unknown): Output {
  const [name, text] = listOf(json);
  assert.ok(isText(name) && isText(text));
  return [name, text];
}

async function panel(lang: Lang): Promise<Output[]> {
  const home = newHome(`panel-${lang}`),
    side = sides(home)[lang];
  return [
    ...listOf(JSON.parse(await run(home, side.folder, here("reference/panel.ts"), [lang]))).map(
      outputIn,
    ),
    [`${lang} cards left by the panel`, written(side.threads)],
  ];
}

async function bridge(lang: Lang): Promise<Output[]> {
  const home = newHome(`bridge-${lang}`),
    { en, fr } = sides(home),
    [side, other] = lang === "en" ? [en, fr] : [fr, en],
    results: Output[] = [];
  const app = inside(side.folder, "app"),
    ci = inside(side.folder, "app-ci"),
    since = Date.parse("2026-12-20T00:00:00Z");
  const session = (n: number, { claude } = side): RunningSession => ({
    session: uuid(n),
    folder: app,
    cwd: app,
    transcript: transcriptOf(claude, app, uuid(n)),
  });
  const requests: Request[] = [
    { do: "find", ...session(1) },
    { do: "find", ...session(6) },
    { do: "read", ...session(6) },
    { do: "read", ...session(99) },
    {
      do: "keep",
      ...session(6),
      title: "A new thread",
      what: {
        question: "Can it?",
        where: "It can.",
        asks: "Which one?",
        blocked: "",
        add: ["Try it", "Try it"],
      },
    },
    { do: "keep", ...session(6), title: "Twice", what: {} },
    { do: "keep", ...session(7), card: "idea-1" },
    { do: "replied", ...session(6), said: "Nothing.", since },
    { do: "replied", ...session(7), cwd: ci, said: "Pushed `fix/slow-ci`.", since },
    {
      do: "update",
      ...session(6),
      card: "a-new-thread",
      what: {
        where: "# Further\n## on",
        asks: "",
        blocked: "A part",
        done: ["try IT"],
        add: ["Next"],
      },
    },
    {
      do: "update",
      ...session(1),
      card: "slow-ci",
      what: { asks: "Another one?", done: ["Measure each step"] },
    },
    { do: "update", ...session(1), card: "bare", what: { where: "Here." } },
    { do: "find", ...session(6, other) },
    { do: "read", ...session(6) },
  ];
  for (const [i, request] of requests.entries())
    results.push([
      `${lang} bridge ${String(i).padStart(2, "0")} ${request.do}`,
      await run(home, app, here("../src/bridge.ts"), [], JSON.stringify(request)),
    ]);
  for (const args of [[], [uuid(1), uuid(6).slice(0, 35), "nope"]])
    results.push([
      `${lang} sessions ${args.length}`,
      await run(home, app, here("../bin/loose-threads-sessions.js"), args),
    ]);
  return [...results, [`${lang} cards left by the bridge`, written(side.threads)]];
}

test("nothing changed in what the programs show, answer and write", async () => {
  const outputs = (await Promise.all([panel("en"), panel("fr"), bridge("en"), bridge("fr")]))
    .flat()
    .map(([name, text]): Output => [name, text.replaceAll(root, "ROOT")]);
  const lines = outputs.map(
    ([name, text]) => `${createHash("sha256").update(text).digest("hex").slice(0, 12)}  ${name}`,
  );
  if (mode === "update") return writeFileSync(expected, `${lines.join("\n")}\n`);
  if (mode !== "compare") {
    mkdirSync(mode, { recursive: true });
    for (const [name, text] of outputs)
      writeFileSync(join(mode, name.replace(/[^\w .-]+/g, "_")), text);
  }
  const before = readFileSync(expected, "utf8").trimEnd().split("\n"),
    changed = lines.filter((line, i) => line !== before[i]);
  assert.equal(
    changed.length,
    0,
    `${changed.length} of ${lines.length} outputs changed, the first being: ${changed[0]}`,
  );
  assert.equal(lines.length, before.length);
});
