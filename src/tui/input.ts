// What the terminal sends: keys and, once mouse reporting is on, mouse events in the SGR form
// (mode 1006). Mode 1003 reports every movement, which is what hovering needs. With bracketed paste
// (mode 2004), pasted text comes between two marks: without it, it can't be told from typed keys.
import { ESC } from "./codes.ts";

type Button = "left" | "middle" | "right";
type Place = { x: number; y: number; shift: boolean; alt: boolean; ctrl: boolean }; // x and y from 1
export type MouseInput = { type: "mouse" } & Place &
  (
    | { action: "press" | "release"; button: Button | null }
    | { action: "drag"; button: Button }
    | { action: "move" }
    | { action: "wheel"; wheel: -1 | 0 | 1 } // up, sideways, down
  );
// `key` is a character ("q", "\r", "\t"), a name of NAMED, "escape", or the raw sequence.
export type InputEvent =
  | { type: "key"; key: string }
  | { type: "paste"; text: string }
  | MouseInput;

export const MOUSE_ON = `${ESC}[?1003h${ESC}[?1006h`;
export const MOUSE_OFF = `${ESC}[?1003l${ESC}[?1006l`;
export const PASTE_ON = `${ESC}[?2004h`;
export const PASTE_OFF = `${ESC}[?2004l`;
const PASTED = `${ESC}[200~`,
  PASTE_END = `${ESC}[201~`;

const NAMED: Record<string, string> = {
  "\x1b[A": "up",
  "\x1b[B": "down",
  "\x1b[C": "right",
  "\x1b[D": "left",
  "\x1bOA": "up",
  "\x1bOB": "down",
  "\x1bOC": "right",
  "\x1bOD": "left",
  "\x1b[Z": "shift-tab",
  "\x1b[5~": "pageup",
  "\x1b[6~": "pagedown",
  "\x1b[3~": "delete",
  "\x1b[H": "home",
  "\x1b[F": "end",
  "\x1b[1~": "home",
  "\x1b[4~": "end",
  "\x1bOH": "home",
  "\x1bOF": "end",
};
const BUTTONS = ["left", "middle", "right"] as const;
const WHEEL = [-1, 1] as const;

function mouse(code: number, x: number, y: number, isRelease: boolean): MouseInput {
  const place = {
    type: "mouse",
    x,
    y,
    shift: Boolean(code & 4),
    alt: Boolean(code & 8),
    ctrl: Boolean(code & 16),
  } as const;
  if (code & 64) return { ...place, action: "wheel", wheel: WHEEL[code & 3] ?? 0 };
  const button = BUTTONS[code & 3] ?? null;
  if (code & 32)
    return button ? { ...place, action: "drag", button } : { ...place, action: "move" };
  return { ...place, action: isRelease ? "release" : "press", button };
}

const MOUSE = /^\x1b\[<(\d+);(\d+);(\d+)([Mm])/;
const CSI = /^\x1b\[([0-9;?<>=$ ]*)([A-Za-z~])/;
const SS3 = /^\x1bO[A-Za-z]/;
const STRING = /^\x1b[\]_P][^\x07\x1b]*(\x07|\x1b\\)/; // OSC, APC, DCS: only ever a terminal's reply here
const UNFINISHED = /^\x1b(\[[0-9;?<>=$ ]*|O|[\]_P][^\x07\x1b]*\x1b?)?$/;

// The sequence that `text` starts with: how long it is, and its event, null when it's a reply to a query.
// null when it's cut at the end of the chunk: the rest comes with the next one. (A lone ESC at the very
// end too: the escape key is never needed on its own.)
function sequence(text: string): { length: number; event: InputEvent | null } | null {
  const key = (raw: string) =>
    ({ length: raw.length, event: { type: "key", key: NAMED[raw] ?? raw } }) as const;
  if (text.startsWith(PASTED)) {
    const end = text.indexOf(PASTE_END);
    return end < 0
      ? null
      : {
          length: end + PASTE_END.length,
          event: { type: "paste", text: text.slice(PASTED.length, end) },
        };
  }
  const moused = MOUSE.exec(text);
  if (moused)
    return {
      length: moused[0].length,
      event: mouse(Number(moused[1]), Number(moused[2]), Number(moused[3]), moused[4] === "m"),
    };
  const csi = CSI.exec(text);
  // A parameter starting with ? (or $ inside) is a reply to a query, not a key.
  if (csi)
    return /[?$<>=]/.test(csi[1] ?? "") ? { length: csi[0].length, event: null } : key(csi[0]);
  const ss3 = SS3.exec(text);
  if (ss3) return key(ss3[0]);
  const reply = STRING.exec(text);
  if (reply) return { length: reply[0].length, event: null };
  if (UNFINISHED.test(text)) return null;
  // ESC then something else: the escape key before another ESC, or Alt with that key.
  return text[1] === ESC
    ? { length: 1, event: { type: "key", key: "escape" } }
    : key(text.slice(0, 2));
}

// `rest` is an unfinished sequence: prepend it to the next chunk.
export function parseInput(text: string): { events: InputEvent[]; rest: string } {
  const events: InputEvent[] = [];
  let at = 0,
    code: number | undefined;
  while ((code = text.codePointAt(at)) !== undefined) {
    const char = String.fromCodePoint(code);
    const next =
      char === ESC
        ? sequence(text.slice(at))
        : ({ length: char.length, event: { type: "key", key: char } } as const);
    if (!next) break;
    if (next.event) events.push(next.event);
    at += next.length;
  }
  return { events, rest: text.slice(at) };
}
