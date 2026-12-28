import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { edit, paste, visible, atEnd } from "../src/field.ts";
import { parseInput } from "../src/tui/input.ts";
import { width, wrap } from "../src/tui/text.ts";

// "ab|cd" -> a field with its cursor at the bar, and back.
const field = (s) => ({ text: s.replace("|", ""), at: [...new Intl.Segmenter().segment(s.split("|")[0])].length });
const shown = (f) => { const cs = [...new Intl.Segmenter().segment(f.text)].map((x) => x.segment); return `${cs.slice(0, f.at).join("")}|${cs.slice(f.at).join("")}`; };
const press = (s, ...keys) => shown(keys.reduce((f, k) => edit(f, k) ?? f, field(s)));

test("a field is edited where its cursor is", () => {
  assert.equal(press("ab|", "c"), "abc|");
  assert.equal(press("abc|", "left", "left", "x"), "ax|bc");
  assert.equal(press("|abc", "left"), "|abc");
  assert.equal(press("abc|", "right"), "abc|");
  assert.equal(press("ab|c", "home"), "|abc");
  assert.equal(press("ab|c", "\x05"), "abc|");
  assert.equal(press("ab|c", "\x7f"), "a|c");
  assert.equal(press("|abc", "\x7f"), "|abc");
  assert.equal(press("a|bc", "delete"), "a|c");
  assert.equal(press("slow CI, été|", "\x1b[1;3D"), "slow CI, |été");
  assert.equal(press("slow| CI, été", "\x1bf"), "slow CI|, été");
  assert.equal(press("slow CI |", "\x17"), "slow |");
  assert.equal(press("slow| CI", "\x15"), "| CI");
  assert.equal(press("slow| CI", "\x0b"), "slow|");
  for (const k of ["up", "shift-tab", "\t", "\x1b[25~"]) assert.equal(edit(field("a|"), k), null);
});

test("a character that takes several codes moves and goes as one", () => {
  const dev = "👩‍💻", e = "e\u0301";
  assert.equal(press(`a${dev}|b`, "\x7f"), "a|b");
  assert.equal(press(`a${e}|`, "left"), `a|${e}`);
  assert.equal(press("|", ...dev, "!"), `${dev}!|`); // typed code by code
});

test("without a cursor, a field is at its end", () => {
  assert.deepEqual(edit({ text: "ab" }, "c"), { text: "abc", at: 3 });
  assert.ok(atEnd({ text: "ab", at: null }) && !atEnd({ text: "ab", at: 1 }));
});

test("pasted text goes in on one line", () => {
  assert.equal(shown(paste(field("a |z"), "one\r\n\ttwo\rthree\n")), "a one two three|z");
  assert.equal(shown(paste(field("|"), "a\x1b[31mb\x07")), "a [31mb |");
});

test("a paste is one event, however it's cut into chunks", () => {
  const whole = "n\x1b[200~line one\rsq \x1b[A é\x1b[201~q", expected = [{ type: "key", key: "n" }, { type: "paste", text: "line one\rsq \x1b[A é" }, { type: "key", key: "q" }];
  for (let cut = 0; cut <= whole.length; cut++) {
    const a = parseInput(whole.slice(0, cut)), b = parseInput(a.rest + whole.slice(cut));
    assert.deepEqual([...a.events, ...b.events], expected, `cut at ${cut}`);
    assert.equal(b.rest, "");
  }
});

test("the cursor is always in sight, in the room there is", () => {
  for (const text of ["", "short", "a much longer text than the room there is", "漢字かな交じり文を長く書いてみる試験です"]) for (const room of [2, 5, 12, 40]) for (let at = 0; at <= [...text].length; at++) {
    const { before, under, after } = visible({ text, at }, room);
    assert.ok(width(before + under + after) <= room, `${text} ${room} ${at}`);
    assert.ok(text.includes(before + under + after));
    assert.equal(under, [...text][at] ?? "");
  }
  assert.deepEqual(visible({ text: "abcdefghij", at: 5 }, 6), { before: "bcde", under: "f", after: "g" });
});

test("a word longer than the line goes on over the next ones, whole", () => {
  const url = "https://example.com/a/very/long/path#and-more-of-it";
  const lines = wrap(`see ${url} then`, 20);
  assert.equal(lines.join(""), `see${url} then`);
  for (const l of lines) assert.ok(width(l) <= 20, l);
  for (const max of [2, 3, 7]) for (const l of wrap("漢字かな交じり文 👩‍💻👩‍💻👩‍💻 e\u0301e\u0301e\u0301", max)) assert.ok(width(l) <= max, `${max} ${l}`);
  assert.deepEqual(wrap("a b", 0), []);
});

test("pasting several lines notes one idea, and presses no shortcut", async () => {
  const home = realpathSync(mkdtempSync(join(tmpdir(), "loose-threads-"))), cards = join(home, ".loose-threads", "threads");
  mkdirSync(cards, { recursive: true });
  const env = { ...process.env, HOME: home };
  for (const k of ["REX_BLOCK", "CLAUDE_CONFIG_DIR", "XDG_CONFIG_HOME"]) delete env[k];
  const p = spawn(process.execPath, [new URL("../bin/loose-threads.js", import.meta.url).pathname], { cwd: home, env });
  let out = "";
  p.stdout.setEncoding("utf8").on("data", (d) => { out += d; });
  const ended = new Promise((r) => p.on("close", r));
  const until = async (ok) => { for (let i = 0; i < 250 && !ok(); i++) await new Promise((r) => setTimeout(r, 20)); assert.ok(ok(), out.slice(-400)); };
  try {
    await until(() => out.includes("\x1b[c"));
    p.stdin.write("\x1b[?62c"); // the terminal's answer to the theme query
    await until(() => out.includes("\x1b[?2004h"));
    p.stdin.write("\x1b[200~sq\rq\x1b[201~"); // no field is open
    p.stdin.write("n\x1b[200~line one\rsq and the rest\r\x1b[201~!\r");
    await until(() => readdirSync(cards).length);
    p.stdin.write("\x03");
    await ended;
    assert.deepEqual(readdirSync(cards), ["line-one-sq-and-the-rest.md"]);
    assert.match(readFileSync(join(cards, "line-one-sq-and-the-rest.md"), "utf8"), /title: "line one sq and the rest!"\nstatus: idea/);
    assert.ok(out.includes("\x1b[?2004l"));
  } finally { p.kill(); rmSync(home, { recursive: true, force: true }); }
});
