// What the terminal sends: keys and, once mouse reporting is on, mouse events in the SGR form
// (mode 1006). Mode 1003 reports every movement, which is what hovering needs.
//
//   MOUSE_ON / MOUSE_OFF -> written to the terminal
//   parseInput(text) -> { events, rest }   `rest` is an unfinished sequence: prepend it to the next chunk
//   event: { type: "key", key }   key: a character ("q", "\r", "\t"), or "up", "down", "left", "right",
//            "shift-tab", "pageup", "pagedown", "home", "end", "escape", or the raw sequence
//          { type: "mouse", action: "press" | "release" | "move" | "drag" | "wheel",
//            button: "left" | "middle" | "right" | null, wheel: -1 (up) | 1 (down) | 0,
//            x, y (from 1), shift, alt, ctrl }

export const MOUSE_ON = "\x1b[?1003h\x1b[?1006h";
export const MOUSE_OFF = "\x1b[?1003l\x1b[?1006l";

const NAMED = {
  "\x1b[A": "up", "\x1b[B": "down", "\x1b[C": "right", "\x1b[D": "left", "\x1bOA": "up", "\x1bOB": "down",
  "\x1bOC": "right", "\x1bOD": "left", "\x1b[Z": "shift-tab", "\x1b[5~": "pageup", "\x1b[6~": "pagedown",
  "\x1b[H": "home", "\x1b[F": "end", "\x1b[1~": "home", "\x1b[4~": "end", "\x1bOH": "home", "\x1bOF": "end",
};
const BUTTONS = ["left", "middle", "right", null];

function mouse(code, x, y, final) {
  const base = { x, y, shift: Boolean(code & 4), alt: Boolean(code & 8), ctrl: Boolean(code & 16) };
  if (code & 64) return { type: "mouse", action: "wheel", button: null, wheel: [-1, 1, 0, 0][code & 3], ...base };
  const button = BUTTONS[code & 3];
  const action = code & 32 ? (button ? "drag" : "move") : final === "m" ? "release" : "press";
  return { type: "mouse", action, button, wheel: 0, ...base };
}

const MOUSE = /^\x1b\[<(\d+);(\d+);(\d+)([Mm])/;
const CSI = /^\x1b\[([0-9;?<>=$ ]*)([A-Za-z~])/;
const SS3 = /^\x1bO[A-Za-z]/;
const STRING = /^\x1b[\]_P][^\x07\x1b]*(\x07|\x1b\\)/; // OSC, APC, DCS: only ever a terminal's reply here
const UNFINISHED = /^\x1b(\[[0-9;?<>=$ ]*|O|[\]_P][^\x07\x1b]*\x1b?)?$/;

export function parseInput(text) {
  const events = [];
  let i = 0;
  while (i < text.length) {
    if (text[i] !== "\x1b") {
      const ch = String.fromCodePoint(text.codePointAt(i));
      events.push({ type: "key", key: ch });
      i += ch.length;
      continue;
    }
    const s = text.slice(i);
    let m;
    if ((m = MOUSE.exec(s))) events.push(mouse(+m[1], +m[2], +m[3], m[4]));
    else if ((m = CSI.exec(s))) {
      // A parameter starting with ? (or $ inside) is a reply to a query, not a key.
      if (!/[?$<>=]/.test(m[1])) events.push({ type: "key", key: NAMED[m[0]] ?? m[0] });
    } else if ((m = SS3.exec(s))) events.push({ type: "key", key: NAMED[m[0]] ?? m[0] });
    else if ((m = STRING.exec(s))) { /* a reply: dropped */ }
    // A sequence cut at the end of the chunk: the rest comes with the next one. (A lone ESC at the
    // very end too: the escape key is never needed on its own.)
    else if (UNFINISHED.test(s)) break;
    else {
      // ESC then something else: Alt with that key, or the escape key before another ESC.
      m = s[1] === "\x1b" ? ["\x1b"] : [s.slice(0, 2)];
      events.push({ type: "key", key: m[0] === "\x1b" ? "escape" : m[0] });
    }
    i += m[0].length;
  }
  return { events, rest: text.slice(i) };
}
