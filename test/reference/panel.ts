// Runs the panel of the current folder's notebook in this process, at several sizes, through a series of keys
// and clicks. Prints what it wrote to the terminal at each one: [[name, output], ...].
// Nothing here waits, so no timer and no change of a file comes in between.
import { EventEmitter } from "node:events";
import { homedir } from "node:os";
import { runApp } from "../../src/app.ts";
import { expand } from "../../src/paths.ts";
import { langOf } from "../../src/strings/index.ts";
import { putCards, sides } from "./notebooks.ts";

const lang = langOf(process.argv[2]),
  side = sides(expand(homedir()))[lang];
const SIZES = [
  [140, 45],
  [100, 30],
  [92, 24],
  [80, 24],
  [60, 40],
  [40, 15],
  [20, 8],
] as const;
const LIGHT =
  "\x1b]10;rgb:2020/2020/2020\x1b\\\x1b]11;rgb:ffff/ffff/f0f0\x1b\\\x1b]4;4;rgb:0000/3030/c0c0\x1b\\";
const KEYS: Record<string, string> = {
  up: "\x1b[A",
  down: "\x1b[B",
  right: "\x1b[C",
  left: "\x1b[D",
  pageup: "\x1b[5~",
  pagedown: "\x1b[6~",
  home: "\x1b[H",
  escape: "\x1b\x1b[Z",
  enter: "\r",
};
const paste = (text: string): string => `\x1b[200~${text}\x1b[201~`;
const letters = (text: string): string[] => Array.from(text);
const click = (x: number, y: number): string => `\x1b[<0;${x};${y}M`,
  wheel = (x: number, y: number, by: number): string => `\x1b[<${by < 0 ? 64 : 65};${x};${y}M`;

const steps = (cols: number, rows: number): string[] => [
  ...Array<string>(24).fill("down"),
  "pageup",
  ...Array<string>(24).fill("k"),
  "pagedown",
  "pagedown",
  "pageup",
  "j",
  "right",
  "down",
  "down",
  "pagedown",
  "up",
  "left",
  "enter", // no Rex here: it says so
  wheel(5, 5, 1),
  wheel(cols - 5, 5, 1),
  wheel(5, 5, -1),
  "right",
  wheel(5, 5, 1),
  "left",
  "/",
  ...letters("ENIGME"),
  "enter",
  "escape",
  "/",
  ...letters("the of"),
  "down",
  "down",
  "up",
  "right",
  "left",
  "escape",
  "/",
  paste("nothing like\nthis"),
  "left",
  "left",
  "x",
  "home",
  "pagedown",
  "escape",
  "n",
  ...letters("an idea"),
  "left",
  "left",
  "\x7f",
  paste(" pasted\ntext "),
  "escape",
  paste("q"),
  ...Array<string>(24).fill("k"),
  "e",
  paste("a reply that is longer than the field it is typed in, whatever its width may be here"),
  "home",
  "enter",
  "s",
  "s",
  "s",
  "s",
  "n",
  paste("Noted from here"),
  "enter",
  "/",
  paste("Found nowhere"),
  "enter",
  ...Array.from({ length: rows - 2 }, (_, y) => click(5, y + 2)),
  "left",
  "escape",
  ...Array.from({ length: rows - 2 }, (_, y) => click(Math.round(cols * 0.38) + 8, y + 2)),
  "left",
  "escape",
  "q",
];

const results: [name: string, output: string][] = [],
  exit = process.exit.bind(process);
Object.assign(process, { exit: () => {} }); // `q` is the last step of each size, and others follow
process.setMaxListeners(0);
for (const [cols, rows, light] of [...SIZES, [100, 30, true], [60, 40, true]] as const) {
  putCards(side);
  const input = Object.assign(new EventEmitter(), { setEncoding() {}, resume() {} });
  let wrote = "";
  const out = Object.assign(new EventEmitter(), {
    columns: cols,
    rows,
    write(text: string) {
      wrote += text;
      if (text.endsWith("\x1b[c")) input.emit("data", Buffer.from(`${light ? LIGHT : ""}\x1b[?1c`)); // asked for its colors
    },
  });
  const keep = (name: string) => {
    results.push([`${lang} ${cols}x${rows}${light ? " light" : ""} ${name}`, wrote]);
    wrote = "";
  };
  await runApp({ out, input });
  keep("000 start");
  for (const [i, step] of steps(cols, rows).entries()) {
    input.emit("data", KEYS[step] ?? step);
    keep(`${String(i + 1).padStart(3, "0")} ${JSON.stringify(step)}`);
  }
}
process.stdout.write(JSON.stringify(results), () => exit(0));
