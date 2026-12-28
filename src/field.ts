// A one-line text field: { text, at }, `at` being the cursor's place in characters as they're seen (at the
// end when it isn't given).
//
//   edit(field, key) -> the field after that key, or null when the key isn't for a field
//   paste(field, text) -> the field with that text in it, on one line
//   visible(field, room) -> { before, under, after }: what fits in `room` columns around the cursor
import { graphemes, width } from "./tui/text.ts";

const WORD = /[\p{L}\p{N}_]/u;
const ACTIONS = {
  left: "left", right: "right", home: "home", end: "end", "\x01": "home", "\x05": "end", // Ctrl+A, Ctrl+E
  "\x1b[1;3D": "wordLeft", "\x1bb": "wordLeft", "\x1b[1;5D": "wordLeft", // Alt or Ctrl and an arrow
  "\x1b[1;3C": "wordRight", "\x1bf": "wordRight", "\x1b[1;5C": "wordRight",
  "\x7f": "erase", delete: "erase next", "\x17": "erase word", "\x1b\x7f": "erase word", // Ctrl+W, Alt+Backspace
  "\x15": "erase before", "\x0b": "erase after", // Ctrl+U, Ctrl+K
};
const place = (cs, at) => Math.max(0, Math.min(at ?? cs.length, cs.length));
export const atEnd = ({ text, at }) => { const cs = graphemes(text); return place(cs, at) === cs.length; };

function insert({ text, at }, added) {
  const cs = graphemes(text), i = place(cs, at), before = cs.slice(0, i).join("") + added;
  return { text: before + cs.slice(i).join(""), at: graphemes(before).length };
}

export function edit({ text, at }, key) {
  const cs = graphemes(text), n = cs.length, i = place(cs, at);
  const go = (to) => ({ text, at: Math.max(0, Math.min(to, n)) });
  const cut = (from, to) => ({ text: [...cs.slice(0, from), ...cs.slice(to)].join(""), at: from });
  const back = () => { let j = i; while (j && !WORD.test(cs[j - 1])) j--; while (j && WORD.test(cs[j - 1])) j--; return j; };
  const on = () => { let j = i; while (j < n && !WORD.test(cs[j])) j++; while (j < n && WORD.test(cs[j])) j++; return j; };
  switch (ACTIONS[key]) {
    case "left": return go(i - 1);
    case "right": return go(i + 1);
    case "home": return go(0);
    case "end": return go(n);
    case "wordLeft": return go(back());
    case "wordRight": return go(on());
    case "erase": return cut(Math.max(0, i - 1), i);
    case "erase next": return cut(i, i + 1);
    case "erase word": return cut(back(), i);
    case "erase before": return cut(0, i);
    case "erase after": return cut(i, n);
  }
  return [...key].length === 1 && key >= " " ? insert({ text, at: i }, key) : null;
}

// Line breaks become spaces: a reply is typed into Claude's prompt, where one could send it.
export const paste = (field, text) => insert(field, text.replace(/[\r\n]+$/, "").replace(/[\s\p{Cc}]+/gu, " "));

export function visible({ text, at }, room) {
  const cs = graphemes(text), i = place(cs, at), under = cs[i] ?? "";
  let from = i, to = Math.min(i + 1, cs.length), used = width(under);
  const further = (max) => { while (to < cs.length && used + width(cs[to]) <= max) used += width(cs[to++]); };
  further(Math.floor(room / 3)); // a little of what follows stays in sight
  while (from && used + width(cs[from - 1]) <= room) used += width(cs[--from]);
  further(room);
  return { before: cs.slice(from, i).join(""), under, after: cs.slice(i + 1, to).join("") };
}
