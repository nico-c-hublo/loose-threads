// What the panel draws, what the bridge answers and what both write, byte for byte, while the code is reworked.
// reference/expected.txt holds one hash per output. When some differ on purpose: REFERENCE=update pnpm test.
// To see what changed, write the outputs of two versions and compare them: REFERENCE=/some/folder node --test ...
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { putNotebooks, sides, uuid } from "./reference/notebooks.js";

const here = (path) => fileURLToPath(new URL(path, import.meta.url)), root = realpathSync(mkdtempSync(join(tmpdir(), "lt-reference-")));
after(() => rmSync(root, { recursive: true, force: true }));
const source = (name) => (existsSync(here(`../src/${name}.ts`)) ? here(`../src/${name}.ts`) : here(`../src/${name}.js`));
const mode = process.env.REFERENCE ?? "compare", expected = here("reference/expected.txt");

function run(home, cwd, program, args = [], input = "") {
  const env = { PATH: process.env.PATH, HOME: home, TZ: "Europe/Paris", GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" };
  return new Promise((resolve, reject) => {
    const child = execFile(process.execPath, ["--import", here("reference/clock.js"), program, ...args], { cwd, env, maxBuffer: 2 ** 28 },
      (error, stdout) => (error ? reject(error) : resolve(stdout)));
    child.stdin.end(input);
  });
}
const written = (dir) => readdirSync(dir).sort().map((f) => `=== ${f}\n${readFileSync(join(dir, f), "utf8")}`).join("\n");
function newHome(name) { const home = join(root, name); mkdirSync(home); putNotebooks(home); return home; }

async function panel(lang) {
  const home = newHome(`panel-${lang}`), side = sides(home)[lang];
  return [...JSON.parse(await run(home, side.folder, here("reference/panel.js"), [lang])), [`${lang} cards left by the panel`, written(side.threads)]];
}

async function bridge(lang) {
  const home = newHome(`bridge-${lang}`), { en, fr } = sides(home), side = { en, fr }[lang], other = lang === "en" ? fr : en, results = [];
  const app = join(side.folder, "app"), ci = join(side.folder, "app-ci"), since = Date.parse("2026-12-20T00:00:00Z");
  const session = (n, { claude } = side) => ({ session: uuid(n), folder: app, cwd: app, transcript: join(claude, "projects", app.replace(/[^a-zA-Z0-9]/g, "-"), `${uuid(n)}.jsonl`) });
  const requests = [
    { do: "find", ...session(1) }, { do: "find", ...session(6) }, { do: "read", ...session(6) }, { do: "read", ...session(99) },
    { do: "keep", ...session(6), title: "A new thread", what: { question: "Can it?", where: "It can.", asks: "Which one?", blocked: "", add: ["Try it", "Try it"] } },
    { do: "keep", ...session(6), title: "Twice", what: {} }, { do: "keep", ...session(7), card: "idea-1" },
    { do: "replied", ...session(6), said: "Nothing.", since }, { do: "replied", ...session(7), cwd: ci, said: "Pushed `fix/slow-ci`.", since },
    { do: "update", ...session(6), card: "a-new-thread", what: { where: "# Further\n## on", asks: "", blocked: "A part", done: ["try IT"], add: ["Next"] } },
    { do: "update", ...session(1), card: "slow-ci", what: { asks: "Another one?", done: ["Measure each step"] } }, { do: "update", ...session(1), card: "bare", what: { where: "Here." } },
    { do: "find", ...session(6, other) }, { do: "read", ...session(6) },
  ];
  for (const [i, request] of requests.entries()) results.push([`${lang} bridge ${String(i).padStart(2, "0")} ${request.do}`, await run(home, app, source("bridge"), [], JSON.stringify(request))]);
  for (const args of [[], [uuid(1), uuid(6).slice(0, 35), "nope"]]) results.push([`${lang} sessions ${args.length}`, await run(home, app, here("../bin/loose-threads-sessions.js"), args)]);
  return [...results, [`${lang} cards left by the bridge`, written(side.threads)]];
}

test("nothing changed in what the programs show, answer and write", async () => {
  const outputs = (await Promise.all([panel("en"), panel("fr"), bridge("en"), bridge("fr")])).flat().map(([name, text]) => [name, text.replaceAll(root, "ROOT")]);
  const lines = outputs.map(([name, text]) => `${createHash("sha256").update(text).digest("hex").slice(0, 12)}  ${name}`);
  if (mode === "update") return writeFileSync(expected, `${lines.join("\n")}\n`);
  if (mode !== "compare") { mkdirSync(mode, { recursive: true }); for (const [name, text] of outputs) writeFileSync(join(mode, name.replace(/[^\w .-]+/g, "_")), text); }
  const before = readFileSync(expected, "utf8").trimEnd().split("\n"), changed = lines.filter((line, i) => line !== before[i]);
  assert.equal(changed.length, 0, `${changed.length} of ${lines.length} outputs changed, the first being: ${changed[0]}`);
  assert.equal(lines.length, before.length);
});
