// The panel's drawing surface: lines of styled text that remember where their clickable parts are,
// so a mouse position can be turned back into what's under it.
import { ESC } from "./codes.ts";
import { width } from "./text.ts";
import type { Color } from "./theme.ts";

export type Style = {
  fg?: Color;
  bg?: Color;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
};
// A clickable part, from column x0 up to x1, not included.
export type Placed<Hit> = Hit & { x0: number; x1: number };

const RESET = `${ESC}[0m`;

function sgr(style: Style, lineBg: Color | null): string {
  const codes = ["0"],
    bg = style.bg ?? lineBg;
  if (style.bold) codes.push("1");
  if (style.italic) codes.push("3");
  if (style.underline) codes.push("4");
  if (style.fg) codes.push(`38;2;${style.fg.join(";")}`);
  if (bg) codes.push(`48;2;${bg.join(";")}`);
  return `${ESC}[${codes.join(";")}m`;
}

export class Line<Hit extends object> {
  readonly bg: Color | null; // the background of everything added without one
  out = ""; // what's written to the terminal
  plain = ""; // the same, without styles: for tests and measuring
  x = 0; // its width so far, in columns
  // When hits overlap, the one added last wins: add a whole card's area first, then the buttons on it.
  hits: Placed<Hit>[] = [];

  constructor({ bg = null }: { bg?: Color | null } = {}) {
    this.bg = bg;
  }

  add(text: string, style: Style = {}, hit: Hit | null = null): this {
    if (!text) return this;
    const x0 = this.x;
    this.out += sgr(style, this.bg) + text + RESET;
    this.plain += text;
    this.x += width(text);
    if (hit) this.hits.push({ ...hit, x0, x1: this.x });
    return this;
  }

  // Spaces up to column `col` (in this line's background, or the style's).
  to(col: number, style: Style = {}): this {
    return col > this.x ? this.add(" ".repeat(col - this.x), style) : this;
  }

  // Another line's content, from column `col`: its hits move along with it.
  put(line: Line<Hit>, col: number): this {
    this.to(col);
    const dx = this.x;
    this.out += line.out;
    this.plain += line.plain;
    this.x += line.x;
    for (const hit of line.hits) this.hits.push({ ...hit, x0: hit.x0 + dx, x1: hit.x1 + dx });
    return this;
  }
}

// What's at column x, line y (both from 1, as the terminal reports them) of lines drawn by paint().
export const hitAt = <Hit extends object>(
  lines: readonly Line<Hit>[],
  x: number,
  y: number,
): Placed<Hit> | null =>
  lines[y - 1]?.hits.findLast((hit) => x - 1 >= hit.x0 && x - 1 < hit.x1) ?? null;

// The sequences that put the lines on screen, each at its row. Pass a full screen of them: nothing below
// the last one is cleared. Inside a synchronized update (DEC mode 2026), so the terminal shows the new
// screen at once instead of line by line.
export function paint(lines: readonly { out: string }[]): string {
  const rows = lines.map((line, y) => `${ESC}[${y + 1};1H${line.out}${RESET}${ESC}[K`);
  return `${ESC}[?2026h${rows.join("")}${ESC}[?2026l`;
}
