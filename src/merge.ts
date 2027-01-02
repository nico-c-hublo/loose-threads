// Two versions of a file of the notebook, each changed on another machine since the one that both had, become one. What
// only one of them changed is as it wrote it. What both did goes together piece by piece: the lines at the top, the
// sections, the steps, the tasks, the sessions. Of a piece that both wrote, the latest wins: the other stays in the history
// of git. Nothing that one of them wrote is removed because the other didn't have it.
import { isDeepStrictEqual } from "node:util";
import { eolOf, frontOf } from "./front.ts";
import { fieldsOf, isText, listOf } from "./json.ts";
import { plain } from "./plain.ts";
import {
  LINK,
  UUID,
  boxed,
  isAside,
  isDone,
  itemsAt,
  paragraph,
  sectionOf,
  splitSections,
  stepNamed,
  stepsAt,
  unboxed,
} from "./written.ts";
import type { Item } from "./written.ts";

export type Side = "ours" | "theirs";
type Three<T> = { base: T; ours: T; theirs: T; latest: Side };
type Versions = Three<string>; // `base` is empty when both made the file
// Something that the two have. undefined when both made it.
type Both<T> = Omit<Three<T>, "base"> & { base: T | undefined };

// What one of the two changed, or what the latest says when both did.
function pick<T>({ base, ours, theirs, latest }: Both<T>): T {
  if (isDeepStrictEqual(theirs, base) || isDeepStrictEqual(ours, theirs)) return ours;
  if (isDeepStrictEqual(ours, base)) return theirs;
  return latest === "ours" ? ours : theirs;
}

// The pieces of a list, each known by its key.
type Piece<T> = { key: string; value: T };
// Two that have the same key are told apart by their place.
function numbered<T>(pieces: Piece<T>[]): Map<string, T> {
  const seen = new Map<string, number>();
  return new Map(
    pieces.map(({ key, value }) => {
      const n = (seen.get(key) ?? 0) + 1;
      seen.set(key, n);
      return [`${n} ${key}`, value];
    }),
  );
}
// Every key of both, in the order of the one that moved some, and ours when both did. One that only the other has goes
// after the one that it follows there or, as the first of them, before the one that follows it.
function keysOf({ base, ours, theirs }: Three<Map<string, unknown>>): string[] {
  const common = (one: Map<string, unknown>): string[] =>
    [...one.keys()].filter((key) => base.has(key) && ours.has(key) && theirs.has(key));
  const isMoved = (one: Map<string, unknown>): boolean =>
    !isDeepStrictEqual(common(one), common(base));
  const [first, second] = !isMoved(ours) && isMoved(theirs) ? [theirs, ours] : [ours, theirs],
    keys = [...first.keys()],
    others = [...second.keys()];
  let before: string | null = null;
  for (const [n, key] of others.entries()) {
    if (!keys.includes(key)) {
      const next = others.slice(n + 1).find((one) => keys.includes(one)),
        at = before !== null ? keys.indexOf(before) + 1 : next ? keys.indexOf(next) : keys.length;
      keys.splice(at, 0, key);
    }
    before = key;
  }
  return keys;
}
// `both` says what becomes of a piece that the two have. One that only one of them still has was made there, or removed by
// the other: it then stays only if what it says, which `saidBy` gives, has changed since.
function mergePieces<T>(
  { base, ours, theirs, latest }: Three<Piece<T>[]>,
  both: (three: Both<T>) => T = pick,
  saidBy: (value: T) => unknown = (value) => value,
): T[] {
  const three = {
    base: numbered(base),
    ours: numbered(ours),
    theirs: numbered(theirs),
    latest,
  };
  return keysOf(three).flatMap((key) => {
    const [was, here, there] = [three.base.get(key), three.ours.get(key), three.theirs.get(key)];
    if (here !== undefined && there !== undefined)
      return [both({ base: was, ours: here, theirs: there, latest })];
    const only = here ?? there;
    if (only === undefined) return [];
    return was !== undefined && isDeepStrictEqual(saidBy(only), saidBy(was)) ? [] : [only];
  });
}
const mapped = <T, U>({ base, ours, theirs, latest }: Three<T>, act: (one: T) => U): Three<U> => ({
  base: act(base),
  ours: act(ours),
  theirs: act(theirs),
  latest,
});

const isBlank = (line: string): boolean => !line.trim();
// Without the blank lines around it.
function trimmed(lines: string[]): string[] {
  const first = lines.findIndex((line) => !isBlank(line)),
    last = lines.findLastIndex((line) => !isBlank(line));
  return first < 0 ? [] : lines.slice(first, last + 1);
}

// Some lines, and the blank ones after them. They are two things: a task added under another one takes the blank line that
// was there, and has changed nothing to what that other one says.
type Block = { said: string[]; gap: string[] };
function blockOf(lines: string[]): Block {
  const end = lines.findLastIndex((line) => !isBlank(line)) + 1;
  return { said: lines.slice(0, end), gap: lines.slice(end) };
}
const linesIn = ({ said, gap }: Block): string[] => [...said, ...gap];
const mergeBlocks = (three: Three<Piece<Block>[]>): Block[] =>
  mergePieces(
    three,
    ({ base, ours, theirs, latest }) => ({
      said: pick({ base: base?.said, ours: ours.said, theirs: theirs.said, latest }),
      gap: pick({ base: base?.gap, ours: ours.gap, theirs: theirs.gap, latest }),
    }),
    ({ said }) => said,
  );

// The items of a list, each with its lines and the blank ones that follow it.
function blocksOf<T extends Item>(lines: string[], found: T[]): { item: T; lines: string[] }[] {
  return found.map((item, n) => ({
    item,
    lines: lines.slice(item.first, found[n + 1]?.first ?? lines.length),
  }));
}
// A list, whose items go by what they say, whether they are ticked or not.
const mergeList = (three: Three<string[]>): string[] =>
  mergeBlocks(
    mapped(three, (lines) =>
      blocksOf(lines, itemsAt(lines)).map(({ item, lines: block }) => ({
        key: unboxed(item.text),
        value: blockOf(block),
      })),
    ),
  ).flatMap(linesIn);

const dateOf = (line = ""): string => /^\s*[-*] +(\d{4}-\d\d-\d\d) /.exec(line)?.[1] ?? "";
function mergeSessions(three: Three<string[]>): string[] {
  const lists = mapped(three, (lines) =>
    blocksOf(lines, itemsAt(lines)).map(({ item, lines: block }) => ({
      key: UUID.exec(item.text)?.[0] ?? item.text,
      value: blockOf(block),
    })),
  );
  const merged = mergeBlocks(lists).map(linesIn);
  // One without a date is where it was put by hand.
  return merged.some(([line]) => !dateOf(line))
    ? merged.flat()
    : merged.toSorted(([a], [b]) => dateOf(b).localeCompare(dateOf(a))).flat();
}

// A step goes by its name, which it keeps when it becomes a thread. What is under it is a list of its own: its tasks, and
// each line of what else is said.
type WrittenOnce = { line: string; under: Piece<Block>[] };
function stepPieces(lines: string[]): Piece<WrittenOnce>[] {
  return blocksOf(lines, stepsAt(lines)).map(({ item, lines: block }) => {
    const tasks = new Map(item.tasks.map((task) => [task.first - item.first, task])),
      under: Piece<string[]>[] = [];
    let end = 0; // of the last task
    for (const [n, line] of block.entries()) {
      if (n === 0) continue;
      const task = tasks.get(n),
        last = under.at(-1);
      if (task) end = task.last - item.first;
      if (last && (isBlank(line) || (!task && n <= end))) last.value.push(line);
      else under.push({ key: task ? `task ${unboxed(task.text)}` : line.trim(), value: [line] });
    }
    const name = stepNamed(item.text) || (LINK.exec(item.text)?.[1] ?? "");
    return {
      key: name,
      value: {
        line: block[0] ?? "",
        under: under.map(({ key, value }) => ({ key, value: blockOf(value) })),
      },
    };
  });
}
const signOf = (text: string): "x" | "-" | " " => (isDone(text) ? "x" : isAside(text) ? "-" : " ");
// Whether a step is ticked and the thread that it became are two things: one machine can say each.
function mergeStepLine(three: Three<string>): string {
  const said = mapped(three, (line) => line.trim().replace(/^[-*] +/, "")),
    sign = pick(mapped(said, signOf)),
    thread = pick(mapped(said, (text) => LINK.exec(text)?.[1] ?? null)),
    isIt = (text: string): boolean =>
      signOf(text) === sign && (LINK.exec(text)?.[1] ?? null) === thread;
  if (isIt(said.ours)) return three.ours;
  if (isIt(said.theirs)) return three.theirs;
  const bare = three.ours.trimEnd().replace(LINK, "");
  return boxed(bare, sign) + (thread === null ? "" : ` [[${thread}]]`);
}
const NOTHING: WrittenOnce = { line: "", under: [] };
const mergeSteps = (three: Three<string[]>): string[] =>
  mergePieces(
    mapped(three, stepPieces),
    ({ base = NOTHING, ...both }) => {
      const step = { base, ...both };
      return {
        line: mergeStepLine(mapped(step, ({ line }) => line)),
        under: mergeBlocks(mapped(step, ({ under }) => under)).map((value) => ({ key: "", value })),
      };
    },
    ({ line, under }) => [line, ...under.flatMap(({ value }) => value.said)],
  ).flatMap(({ line, under }) => [line, ...under.flatMap(({ value }) => linesIn(value))]);

// Whether these lines are nothing but a list. A text that isn't could mean something else line by line.
const isList = (lines: string[]): boolean =>
  !lines.length ||
  (/^\s*[-*] +/.test(lines[0] ?? "") && !lines.some((line) => /^\s*(```|~~~)/.test(line)));

// What a section says, without the blank lines around it: none when the section isn't there.
function mergeBody(title: string, three: Three<string[]>): string[] {
  const section = sectionOf(title);
  switch (section) {
    case "question":
    case "where":
    case "asks":
    case "blocked": {
      // The latest says what there is now, and nothing at all when it took the section away.
      const said = pick(mapped(three, paragraph));
      return said === paragraph(three.ours) ? three.ours : three.theirs;
    }
    case "steps":
      return mergeSteps(three);
    case "sessions":
      return mergeSessions(three);
    case "todo":
      return mergeList(three);
    case "known":
    case "notes":
    case "links":
    case undefined: {
      const { base, ours, theirs } = three;
      if ([base, ours, theirs].every(isList)) return mergeList(three);
      const isRemoved = !ours.length || !theirs.length;
      if (!isRemoved || isDeepStrictEqual(ours, base) || isDeepStrictEqual(theirs, base))
        return pick(three);
      return ours.length ? ours : theirs;
    }
  }
}

type Written = { heading: string; title: string; lines: string[] };
function sectionsIn(text: string): Piece<Written>[] {
  const all = text.split("\n");
  return splitSections(text).map(({ title, at, lines }) => ({
    key: sectionOf(title) ?? `own ${plain(title)}`,
    value: { heading: all[at] ?? "", title, lines },
  }));
}
function mergeSections(three: Versions): string {
  const { base, ours, theirs } = mapped(three, (text) => numbered(sectionsIn(text))),
    same = { latest: three.latest };
  const merged = keysOf({ base, ours, theirs, ...same }).flatMap((key) => {
    const [was, here, there] = [base.get(key), ours.get(key), theirs.get(key)],
      shown = here ?? there;
    if (!shown) return [];
    const { heading, title } = shown,
      linesOf = (one: Written | undefined): string[] => trimmed(one?.lines ?? []),
      [mine, yours] = [linesOf(here), linesOf(there)],
      body = mergeBody(title, { base: linesOf(was), ours: mine, theirs: yours, ...same });
    if (!body.length && !(here && there)) return []; // one of them took it away
    const isAsIn = (lines: string[]): boolean => isDeepStrictEqual(body, lines);
    const lines =
      here && isAsIn(mine)
        ? here.lines
        : there && isAsIn(yours)
          ? there.lines
          : ["", ...trimmed(body), ""];
    return [{ heading, title, lines }];
  });
  return merged
    .flatMap(({ heading, title, lines }, n) => [
      ...(title ? [heading] : []),
      ...lines,
      // The one that was last may have had no blank line after it.
      ...(n < merged.length - 1 && title && !isBlank(lines.at(-1) ?? "") ? [""] : []),
    ])
    .join("\n");
}

const LATER = "date"; // of two dates, the latest is right, whoever wrote last
const keyOf = (line: string): string => /^([\w-]+):/.exec(line)?.[1] ?? line;
function mergeFront(three: Versions): string {
  const lists = mapped(three, (front) =>
    front
      .split("\n")
      .filter((line) => line && line.trim() !== "---")
      .map((line) => ({ key: keyOf(line), value: line })),
  );
  const lines = mergePieces(lists, (both) =>
    keyOf(both.ours) === LATER ? (both.ours > both.theirs ? both.ours : both.theirs) : pick(both),
  );
  return lines.length ? ["---", ...lines, "---", ""].join("\n") : "";
}

// A card, a project or a proposal: each has lines at its top, then a text.
function mergeCard(three: Versions): string {
  const bare = mapped(three, (text) => text.replaceAll("\r\n", "\n")),
    front = mapped(bare, frontOf),
    eol = eolOf(three.ours);
  const merged =
    mergeFront(front) +
    mergeSections({
      base: bare.base.slice(front.base.length),
      ours: bare.ours.slice(front.ours.length),
      theirs: bare.theirs.slice(front.theirs.length),
      latest: three.latest,
    });
  return eol === "\n" ? merged : merged.replaceAll("\n", eol);
}

// What is said of a step or of a task is known by all of it, but by what the person answered. Of two that wait for them
// about the same one, one is enough: one that was sure, as the count of how often it is right has to see it, then the
// latest.
function mergeClaims(three: Versions): string {
  let lists: Three<Record<string, unknown>[]>;
  try {
    lists = mapped(three, (text) => listOf(JSON.parse(text || "[]")).map(fieldsOf));
  } catch {
    return pick(three); // one of them can't be read: the notebook says so where it shows
  }
  const merged = mergePieces(
    mapped(lists, (claims) =>
      claims.map((value) => ({
        key: JSON.stringify([value["what"], value["is"], value["quote"], value["session"]]),
        value,
      })),
    ),
  );
  const weightOf = ({ isSure, date }: Record<string, unknown>): string =>
    `${isSure === true ? 1 : 0} ${isText(date) ? date : ""}`;
  const isOver = (claim: Record<string, unknown>, n: number): boolean =>
    !claim["ruling"] &&
    merged.some((one, at) => {
      if (at === n || one["ruling"] || !isDeepStrictEqual(one["what"], claim["what"])) return false;
      const [its, mine] = [weightOf(one), weightOf(claim)];
      return its > mine || (its === mine && at > n);
    });
  return `${JSON.stringify(
    merged.filter((one, n) => !isOver(one, n)),
    null,
    2,
  )}\n`;
}
function mergeLines(three: Versions): string {
  const lines = mapped(three, (text) =>
    text
      .split(/\r?\n/)
      .flatMap((line) => (isBlank(line) ? [] : [{ key: line.trim(), value: line }])),
  );
  return mergePieces(lines)
    .map((line) => `${line}\n`)
    .join("");
}

// `path` is that of the file in the notebook. A version is null when the file isn't there. Removed on one side and changed
// on the other, it stays.
export function merge(
  path: string,
  { base, ours, theirs, latest }: Three<string | null>,
): string | null {
  if (ours === theirs || theirs === base) return ours;
  if (ours === base || ours === null) return theirs;
  if (theirs === null) return ours;
  const three = { base: base ?? "", ours, theirs, latest };
  if (path.endsWith(".md")) return mergeCard(three);
  // What Claude proposes is one thing: two of them don't go together.
  if (path.startsWith("sketches/")) return pick(three);
  return path.endsWith(".json") ? mergeClaims(three) : mergeLines(three);
}
