// The panel's colors, taken from the terminal's own theme so it fits whatever Rex shows, light or
// dark. The terminal is asked for its text and background colors (OSC 10 and 11) and for six of
// its palette's colors (OSC 4); everything else is mixed from those.
import { ESC, ST } from "./codes.ts";

export type Color = readonly [red: number, green: number, blue: number];
const PALETTE = { red: 1, green: 2, yellow: 3, blue: 4, magenta: 5, cyan: 6 };
type Name = "fg" | "bg" | keyof typeof PALETTE;
// What the terminal answered; null for a color it didn't tell.
export type Colors = Record<Name, Color | null>;

// The colors a text can be written in to say something.
export type Tone = "accent" | "ok" | "failed" | "pending" | "violet" | "muted";
export type Theme = Record<Tone | "fg" | "bg" | "faint" | "surface" | "selected", Color> & {
  light: boolean;
  chip: (tone: Tone) => { fg: Color; bg: Color };
};

// Primary Device Attributes (DA1) goes last: every terminal answers it, and in order, so once its
// answer is in, the others have come or never will.
const THEME_QUERY =
  `${ESC}]10;?${ST}${ESC}]11;?${ST}` +
  Object.values(PALETTE)
    .map((i) => `${ESC}]4;${i};?${ST}`)
    .join("") +
  `${ESC}[c`;
const DA1_REPLY = /\x1b\[\?[\d;]*c/;

// "rgb:ffff/8080/0000" (1 to 4 hex digits per channel) -> [255, 128, 0]
function parseColor(spec: string): Color | null {
  const [, red, green, blue] =
    /rgb:([\da-f]{1,4})\/([\da-f]{1,4})\/([\da-f]{1,4})/i.exec(spec) ?? [];
  const channel = (hex: string) => Math.round((parseInt(hex, 16) / (16 ** hex.length - 1)) * 255);
  return red && green && blue ? [channel(red), channel(green), channel(blue)] : null;
}

function parseThemeReply(raw: string): Colors {
  const osc = (prefix: string) =>
    parseColor(new RegExp(`\\x1b\\]${prefix};([^\\x07\\x1b]*)`).exec(raw)?.[1] ?? "");
  const named = (name: keyof typeof PALETTE) => osc(`4;${PALETTE[name]}`);
  return {
    fg: osc("10"),
    bg: osc("11"),
    red: named("red"),
    green: named("green"),
    yellow: named("yellow"),
    blue: named("blue"),
    magenta: named("magenta"),
    cyan: named("cyan"),
  };
}

// Writes the query and gathers the answers, for `timeout` ms at most. Leaves `input` as it found it.
type Listen = (event: "data", listener: (chunk: Buffer | string) => void) => unknown;
export function readTheme(
  input: { on: Listen; off: Listen },
  output: { write: (text: string) => unknown },
  timeout = 1000,
): Promise<Colors> {
  return new Promise((resolve) => {
    let raw = "";
    const done = () => {
      input.off("data", onData);
      clearTimeout(timer);
      resolve(parseThemeReply(raw));
    };
    const onData = (chunk: Buffer | string) => {
      raw += typeof chunk === "string" ? chunk : chunk.toString("latin1");
      if (DA1_REPLY.test(raw)) done();
    };
    const timer = setTimeout(done, timeout);
    input.on("data", onData);
    output.write(THEME_QUERY);
  });
}

// `share` of b in a, from 0 to 1.
export function mix(a: Color, b: Color, share: number): Color {
  const channel = (i: 0 | 1 | 2) => Math.round(a[i] * (1 - share) + b[i] * share);
  return [channel(0), channel(1), channel(2)];
}

// What's used for the colors a terminal doesn't tell: a dark theme.
const FALLBACK: Record<Name, Color> = {
  fg: [205, 214, 244],
  bg: [30, 30, 46],
  red: [243, 139, 168],
  green: [166, 227, 161],
  yellow: [249, 226, 175],
  blue: [137, 180, 250],
  magenta: [203, 166, 247],
  cyan: [148, 226, 213],
};

export function makeTheme(colors: Partial<Colors> = {}): Theme {
  // A terminal that gives its palette but not its background: keep them together.
  const { fg, bg } = colors.fg && colors.bg ? { fg: colors.fg, bg: colors.bg } : FALLBACK;
  const light = bg[0] * 0.299 + bg[1] * 0.587 + bg[2] * 0.114 > 128;
  const tones: Record<Tone, Color> = {
    accent: colors.blue ?? FALLBACK.blue,
    ok: colors.green ?? FALLBACK.green,
    failed: colors.red ?? FALLBACK.red,
    pending: colors.yellow ?? FALLBACK.yellow,
    violet: colors.magenta ?? FALLBACK.magenta,
    muted: mix(fg, bg, 0.42),
  };
  return {
    ...tones,
    light,
    fg,
    bg,
    faint: mix(fg, bg, 0.75),
    surface: mix(bg, fg, light ? 0.035 : 0.06),
    selected: mix(bg, tones.accent, light ? 0.16 : 0.22),
    // A tinted pill: the tone's color, a little toward the text color so it stays readable, on a wash of it.
    chip: (tone) => ({
      fg: mix(tones[tone], fg, light ? 0.35 : 0.1),
      bg: mix(bg, tones[tone], light ? 0.16 : 0.22),
    }),
  };
}
