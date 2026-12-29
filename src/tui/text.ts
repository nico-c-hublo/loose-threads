// Measuring and cutting text by terminal columns: a wide character (CJK, most emoji) takes two, a
// combining mark none. Nothing here knows about escape sequences: measure text before styling it.

const seg = new Intl.Segmenter();
const WIDE =
  /[ᄀ-ᅟ⺀-꓏가-힣豈-﫿︰-﹏＀-｠￠-￦]|\p{Emoji_Presentation}|\p{Extended_Pictographic}️/u;
const cell = (grapheme: string) =>
  WIDE.test(grapheme) ? 2 : /^\p{Mark}+$/u.test(grapheme) ? 0 : 1;

// The characters as they're seen: an emoji made of several, or a letter and its accent, is one.
export const graphemes = (text: string): string[] =>
  Array.from(seg.segment(text), (s) => s.segment);

// How many columns a string takes.
export const width = (text: string): number => {
  let w = 0;
  for (const { segment } of seg.segment(text)) w += cell(segment);
  return w;
};

// Cuts to `max` columns, with an ellipsis when something was cut.
export function fit(text: string, max: number): string {
  if (max <= 0) return "";
  if (width(text) <= max) return text;
  let out = "",
    w = 0;
  for (const { segment } of seg.segment(text)) {
    const c = cell(segment);
    if (w + c > max - 1) break;
    out += segment;
    w += c;
  }
  return `${out}…`;
}

// Wraps at spaces to lines of at most `max` columns; a word longer than that goes on over several.
export function wrap(text: string, max: number): string[] {
  const lines: string[] = [];
  if (max <= 0) return lines;
  let line = "",
    w = 0;
  const next = () => {
    if (line) lines.push(line);
    line = "";
    w = 0;
  };
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const long = width(word);
    if (line && w + 1 + long <= max) {
      line += ` ${word}`;
      w += 1 + long;
      continue;
    }
    next();
    if (long <= max) {
      line = word;
      w = long;
      continue;
    }
    for (const g of graphemes(word)) {
      if (w + width(g) > max) next();
      line += g;
      w += width(g);
    }
  }
  if (line) lines.push(line);
  return lines;
}
