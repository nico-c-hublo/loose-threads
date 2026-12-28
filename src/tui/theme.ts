// The panel's colors, taken from the terminal's own theme so it fits whatever Rex shows, light or
// dark. The terminal is asked for its text and background colors (OSC 10 and 11) and for six of
// its palette's colors (OSC 4); everything else is mixed from those.
//
//   THEME_QUERY -> written to the terminal; its answers come back on the input
//   parseThemeReply(raw) -> { fg, bg, red, green, yellow, blue, magenta, cyan }  (null when unanswered)
//   makeTheme(colors) -> { bg, fg, muted, faint, surface, hover, selected, accent, ok, failed,
//                          pending, info, violet, plain, dim, light, chip(tone) -> { fg, bg } }

const ESC = "\x1b", ST = "\x1b\\";
const PALETTE = { red: 1, green: 2, yellow: 3, blue: 4, magenta: 5, cyan: 6 };

// Primary Device Attributes (DA1) goes last: every terminal answers it, and in order, so once its
// answer is in, the others have come or never will.
export const THEME_QUERY = `${ESC}]10;?${ST}${ESC}]11;?${ST}`
  + Object.values(PALETTE).map((i) => `${ESC}]4;${i};?${ST}`).join("") + `${ESC}[c`;
export const DA1_REPLY = /\x1b\[\?[\d;]*c/;

// "rgb:ffff/8080/0000" (1 to 4 hex digits per channel) -> [255, 128, 0]
export function parseColor(spec) {
  const m = /rgb:([\da-f]{1,4})\/([\da-f]{1,4})\/([\da-f]{1,4})/i.exec(spec ?? "");
  return m ? m.slice(1).map((h) => Math.round((parseInt(h, 16) / (16 ** h.length - 1)) * 255)) : null;
}

export function parseThemeReply(raw) {
  const osc = (prefix) => parseColor(new RegExp(`\\x1b\\]${prefix};([^\\x07\\x1b]*)`).exec(raw)?.[1]);
  const colors = { fg: osc("10"), bg: osc("11") };
  for (const [name, i] of Object.entries(PALETTE)) colors[name] = osc(`4;${i}`);
  return colors;
}

// Writes the query and gathers the answers, for `timeout` ms at most. Leaves `input` as it found it.
export function readTheme(input, output, timeout = 1000) {
  return new Promise((resolve) => {
    let raw = "";
    const done = () => { input.off("data", onData); clearTimeout(timer); resolve(parseThemeReply(raw)); };
    const onData = (d) => { raw += d.toString("latin1"); if (DA1_REPLY.test(raw)) done(); };
    const timer = setTimeout(done, timeout);
    input.on("data", onData);
    output.write(THEME_QUERY);
  });
}

export const mix = (a, b, t) => a.map((v, i) => Math.round(v * (1 - t) + b[i] * t));

// What's used for the colors a terminal doesn't tell: a dark theme.
const FALLBACK = {
  fg: [205, 214, 244], bg: [30, 30, 46], red: [243, 139, 168], green: [166, 227, 161], yellow: [249, 226, 175],
  blue: [137, 180, 250], magenta: [203, 166, 247], cyan: [148, 226, 213],
};

export function makeTheme(colors = {}) {
  const c = Object.fromEntries(Object.entries(FALLBACK).map(([k, v]) => [k, colors[k] ?? v]));
  // A terminal that gives its palette but not its background: keep them together.
  if (!colors.bg || !colors.fg) { c.bg = FALLBACK.bg; c.fg = FALLBACK.fg; }
  const { fg, bg } = c;
  const light = bg[0] * 0.299 + bg[1] * 0.587 + bg[2] * 0.114 > 128;
  const t = {
    light, fg, bg,
    accent: c.blue, ok: c.green, failed: c.red, pending: c.yellow, info: c.cyan, violet: c.magenta,
    muted: mix(fg, bg, 0.42), faint: mix(fg, bg, 0.75),
    surface: mix(bg, fg, light ? 0.035 : 0.06),
    hover: mix(bg, c.blue, light ? 0.1 : 0.14),
    selected: mix(bg, c.blue, light ? 0.16 : 0.22),
  };
  t.plain = fg;
  t.dim = t.muted;
  // A tinted pill: the tone's color, a little toward the text color so it stays readable, on a wash
  // of it.
  t.chip = (tone) => {
    const base = t[tone] ?? fg;
    return { fg: mix(base, fg, light ? 0.35 : 0.1), bg: mix(bg, base, light ? 0.16 : 0.22) };
  };
  return t;
}
