import { width } from "./text.js";

// The panel's drawing surface: lines of styled text that remember where their clickable parts are,
// so a mouse position can be turned back into what's under it.
//
//   new Line({ bg }).add(text, style, hit).to(col).put(otherLine, col)
//   style: { fg, bg, bold, dim, italic, underline, link }   colors are [r, g, b]
//   hit: any object; it comes back from hitAt() with x0/x1 added. When hits overlap, the one added
//   last wins: add a whole card's area first, then the buttons on it.
//   paint(lines) -> the escape sequences that put them on screen, top left, in one go.

const ESC = "\x1b", ST = "\x1b\\";
export const RESET = `${ESC}[0m`;

export function sgr(style = {}, lineBg = null) {
  const p = ["0"];
  if (style.bold) p.push("1");
  if (style.dim) p.push("2");
  if (style.italic) p.push("3");
  if (style.underline) p.push("4");
  if (style.fg) p.push(`38;2;${style.fg.join(";")}`);
  const bg = style.bg ?? lineBg;
  if (bg) p.push(`48;2;${bg.join(";")}`);
  return `${ESC}[${p.join(";")}m`;
}

// A hyperlink (OSC 8): Rex opens it on Cmd+click.
const link = (url, text) => `${ESC}]8;;${url}${ST}${text}${ESC}]8;;${ST}`;

export class Line {
  constructor({ bg = null } = {}) {
    this.bg = bg;     // the background of everything added without one
    this.out = "";    // what's written to the terminal
    this.plain = "";  // the same, without styles: for tests and measuring
    this.x = 0;       // its width so far, in columns
    this.hits = [];
  }

  add(text, style = {}, hit = null) {
    if (!text) return this;
    const x0 = this.x;
    this.out += sgr(style, this.bg) + (style.link ? link(style.link, text) : text) + RESET;
    this.plain += text;
    this.x += width(text);
    if (hit) this.hits.push({ ...hit, x0, x1: this.x });
    return this;
  }

  // Spaces up to column `col` (in this line's background, or the style's).
  to(col, style = {}) { return col > this.x ? this.add(" ".repeat(col - this.x), style) : this; }

  // Another line's content, from column `col`: its hits move along with it.
  put(line, col) {
    this.to(col);
    const dx = this.x;
    this.out += line.out;
    this.plain += line.plain;
    this.x += line.x;
    for (const h of line.hits) this.hits.push({ ...h, x0: h.x0 + dx, x1: h.x1 + dx });
    return this;
  }
}

// What's at column x, line y (both from 1, as the terminal reports them) of lines drawn by paint().
export function hitAt(lines, x, y) {
  const hits = lines[y - 1]?.hits ?? [];
  for (let i = hits.length - 1; i >= 0; i--) if (x - 1 >= hits[i].x0 && x - 1 < hits[i].x1) return hits[i];
  return null;
}

// The lines, each at its row. Pass a full screen of them: nothing below the last one is cleared. Inside a synchronized update (DEC
// mode 2026), so the terminal shows the new screen at once instead of line by line.
export function paint(lines) {
  let o = `${ESC}[?2026h`;
  lines.forEach((l, y) => { o += `${ESC}[${y + 1};1H${l.out}${RESET}${ESC}[K`; });
  return `${o}${ESC}[?2026l`;
}
