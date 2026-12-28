// Measuring and cutting text by terminal columns: a wide character (CJK, most emoji) takes two, a
// combining mark none. Nothing here knows about escape sequences: measure text before styling it.

const seg = new Intl.Segmenter();
const WIDE = /[ᄀ-ᅟ⺀-꓏가-힣豈-﫿︰-﹏＀-｠￠-￦]|\p{Emoji_Presentation}|\p{Extended_Pictographic}️/u;
const cell = (g) => (WIDE.test(g) ? 2 : /^\p{Mark}+$/u.test(g) ? 0 : 1);

// How many columns a string takes.
export const width = (text) => { let w = 0; for (const { segment } of seg.segment(text)) w += cell(segment); return w; };

// Cuts to `max` columns, with an ellipsis when something was cut.
export function fit(text, max) {
  if (max <= 0) return "";
  if (width(text) <= max) return text;
  let out = "", w = 0;
  for (const { segment } of seg.segment(text)) {
    const c = cell(segment);
    if (w + c > max - 1) break;
    out += segment; w += c;
  }
  return `${out}…`;
}

// Wraps at spaces to lines of at most `max` columns; a word longer than that is cut.
export function wrap(text, max) {
  const lines = [];
  let line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (line && width(line) + 1 + width(word) > max) { lines.push(line); line = ""; }
    line = line ? `${line} ${word}` : fit(word, max);
  }
  if (line) lines.push(line);
  return lines;
}
