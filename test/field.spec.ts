import { test } from "node:test";
import assert from "node:assert/strict";
import { edit, paste, visible, atEnd } from "../src/field.ts";
import type { Field } from "../src/field.ts";
import { parseInput } from "../src/tui/input.ts";
import { graphemes, width, wrap } from "../src/tui/text.ts";

// "ab|cd" -> a field with its cursor at the bar, and back.
const field = (drawn: string): Field => ({
  text: drawn.replace("|", ""),
  at: graphemes(drawn.slice(0, drawn.indexOf("|"))).length,
});
function shown({ text, at }: Field): string {
  const characters = graphemes(text),
    cursor = at ?? characters.length;
  return `${characters.slice(0, cursor).join("")}|${characters.slice(cursor).join("")}`;
}
const press = (drawn: string, ...keys: string[]): string =>
  shown(keys.reduce<Field>((now, key) => edit(now, key) ?? now, field(drawn)));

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
  for (const key of ["up", "shift-tab", "\t", "\x1b[25~"])
    assert.equal(edit(field("a|"), key), null);
});

test("a character that takes several codes moves and goes as one", () => {
  const dev = "👩‍💻",
    accented = "e\u0301";
  assert.equal(press(`a${dev}|b`, "\x7f"), "a|b");
  assert.equal(press(`a${accented}|`, "left"), `a|${accented}`);
  assert.equal(press("|", ...Array.from(dev), "!"), `${dev}!|`); // typed code by code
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
  const whole = "n\x1b[200~line one\rsq \x1b[A é\x1b[201~q",
    expected = [
      { type: "key", key: "n" },
      { type: "paste", text: "line one\rsq \x1b[A é" },
      { type: "key", key: "q" },
    ];
  for (let cut = 0; cut <= whole.length; cut++) {
    const first = parseInput(whole.slice(0, cut)),
      second = parseInput(first.rest + whole.slice(cut));
    assert.deepEqual([...first.events, ...second.events], expected, `cut at ${cut}`);
    assert.equal(second.rest, "");
  }
});

test("the cursor is always in sight, in the room there is", () => {
  for (const text of [
    "",
    "short",
    "a much longer text than the room there is",
    "漢字かな交じり文を長く書いてみる試験です",
  ])
    for (const room of [2, 5, 12, 40])
      for (let at = 0; at <= graphemes(text).length; at++) {
        const { before, under, after } = visible({ text, at }, room);
        assert.ok(width(before + under + after) <= room, `${text} ${room} ${at}`);
        assert.ok(text.includes(before + under + after));
        assert.equal(under, graphemes(text)[at] ?? "");
      }
  assert.deepEqual(visible({ text: "abcdefghij", at: 5 }, 6), {
    before: "bcde",
    under: "f",
    after: "g",
  });
});

test("a word longer than the line goes on over the next ones, whole", () => {
  const url = "https://example.com/a/very/long/path#and-more-of-it";
  const lines = wrap(`see ${url} then`, 20);
  assert.equal(lines.join(""), `see${url} then`);
  for (const line of lines) assert.ok(width(line) <= 20, line);
  for (const max of [2, 3, 7])
    for (const line of wrap("漢字かな交じり文 👩‍💻👩‍💻👩‍💻 e\u0301e\u0301e\u0301", max))
      assert.ok(width(line) <= max, `${max} ${line}`);
  assert.deepEqual(wrap("a b", 0), []);
});
