// A one-line text field, and what the keys do in it. `at` is the cursor's place in characters as they're
// seen; when it isn't given, or there is none, the cursor is at the end.
import { clamp } from "./clamp.ts";
import { graphemes, width } from "./tui/text.ts";

export type Field = { text: string; at?: number | null };
type Edited = { text: string; at: number };

const WORD = /[\p{L}\p{N}_]/u;
type Action =
  | "left"
  | "right"
  | "home"
  | "end"
  | "wordLeft"
  | "wordRight"
  | "erase"
  | "erase next"
  | "erase word"
  | "erase before"
  | "erase after";
const ACTIONS: Record<string, Action> = {
  left: "left",
  right: "right",
  home: "home",
  end: "end",
  "\x01": "home",
  "\x05": "end", // Ctrl+A, Ctrl+E
  "\x1b[1;3D": "wordLeft",
  "\x1bb": "wordLeft",
  "\x1b[1;5D": "wordLeft", // Alt or Ctrl and an arrow
  "\x1b[1;3C": "wordRight",
  "\x1bf": "wordRight",
  "\x1b[1;5C": "wordRight",
  "\x7f": "erase",
  delete: "erase next",
  "\x17": "erase word",
  "\x1b\x7f": "erase word", // Ctrl+W, Alt+Backspace
  "\x15": "erase before",
  "\x0b": "erase after", // Ctrl+U, Ctrl+K
};
const place = (length: number, at: number | null | undefined) => clamp(at ?? length, length);
export const atEnd = ({ text, at }: Field): boolean => {
  const { length } = graphemes(text);
  return place(length, at) === length;
};

function insert({ text, at }: Field, added: string): Edited {
  const cs = graphemes(text),
    i = place(cs.length, at),
    before = cs.slice(0, i).join("") + added;
  return { text: before + cs.slice(i).join(""), at: graphemes(before).length };
}

// The field after that key, or null when the key isn't for a field.
export function edit({ text, at }: Field, key: string): Edited | null {
  const cs = graphemes(text),
    n = cs.length,
    i = place(n, at);
  const inWord = (j: number) => WORD.test(cs[j] ?? "");
  const go = (to: number) => ({ text, at: clamp(to, n) });
  const cut = (from: number, to: number) => ({
    text: [...cs.slice(0, from), ...cs.slice(to)].join(""),
    at: from,
  });
  const back = () => {
    let j = i;
    while (j && !inWord(j - 1)) j--;
    while (j && inWord(j - 1)) j--;
    return j;
  };
  const on = () => {
    let j = i;
    while (j < n && !inWord(j)) j++;
    while (j < n && inWord(j)) j++;
    return j;
  };
  const action = ACTIONS[key];
  if (!action)
    return graphemes(key).length === 1 && key >= " " ? insert({ text, at: i }, key) : null;
  switch (action) {
    case "left":
      return go(i - 1);
    case "right":
      return go(i + 1);
    case "home":
      return go(0);
    case "end":
      return go(n);
    case "wordLeft":
      return go(back());
    case "wordRight":
      return go(on());
    case "erase":
      return cut(Math.max(0, i - 1), i);
    case "erase next":
      return cut(i, i + 1);
    case "erase word":
      return cut(back(), i);
    case "erase before":
      return cut(0, i);
    case "erase after":
      return cut(i, n);
  }
}

// Line breaks become spaces: a reply is typed into Claude's prompt, where one could send it.
export const paste = (field: Field, text: string): Edited =>
  insert(field, text.replace(/[\r\n]+$/, "").replace(/[\s\p{Cc}]+/gu, " "));

// What fits in `room` columns around the cursor; `under` is the character it is on, "" at the end.
export function visible(
  { text, at }: Field,
  room: number,
): { before: string; under: string; after: string } {
  const cs = graphemes(text),
    i = place(cs.length, at),
    under = cs[i] ?? "",
    wide = (j: number) => width(cs[j] ?? "");
  let from = i,
    to = Math.min(i + 1, cs.length),
    used = width(under);
  const further = (max: number) => {
    while (to < cs.length && used + wide(to) <= max) used += wide(to++);
  };
  further(Math.floor(room / 3)); // a little of what follows stays in sight
  while (from && used + wide(from - 1) <= room) used += wide(--from);
  further(room);
  return { before: cs.slice(from, i).join(""), under, after: cs.slice(i + 1, to).join("") };
}
