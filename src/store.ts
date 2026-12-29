// The cards: one Markdown file per thread. A change reads the file again and touches only the lines
// concerned, so what was written by hand stays as it was.
import { mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isStatus, isWritten } from "./card.ts";
import type { AbsolutePath, Card, Change, Session, Start, Status } from "./card.ts";
import { transcriptOf } from "./claude-files.ts";
import { DAY, isDay, today } from "./dates.ts";
import { codeOf, isMissing, isOutOfReach, messageOf } from "./errors.ts";
import { fieldsOf, isText } from "./json.ts";
import type { Notebook } from "./notebook.ts";
import { expand, inside, shorten } from "./paths.ts";
import type { Work } from "./worktree.ts";

const UUID = /\b[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\b/;
// Lower case without accents, one output character per input character, so positions still match.
export const plain = (text: string): string =>
  Array.from(text, (letter) => letter.normalize("NFD").charAt(0).toLowerCase()).join("");

const FRONT = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;
const HEADINGS = {
  question: "Question",
  where: "Where I was",
  asks: "Claude asks",
  todo: "To do",
  blocked: "Blocked by",
  known: "What we know",
  links: "Links",
  sessions: "Sessions",
} as const;
const ORDER = [
  "question",
  "where",
  "asks",
  "todo",
  "blocked",
  "known",
  "links",
  "sessions",
] as const satisfies (keyof typeof HEADINGS)[]; // as they are written
type Section = (typeof ORDER)[number];
const TITLES = ORDER.map((section) => plain(HEADINGS[section]));
const rank = (title: string): number => TITLES.indexOf(plain(title)); // -1 for a section of the person's own
const sectionOf = (title: string): Section | undefined => ORDER[rank(title)];

// `at` is the line of the heading, -1 for what comes before the first one.
type Part = { title: string; at: number; lines: string[] };
function splitSections(text: string): Part[] {
  let part: Part = { title: "", at: -1, lines: [] },
    fenced = false;
  const parts = [part];
  for (const [at, line] of text.split(/\r?\n/).entries()) {
    if (/^\s*(```|~~~)/.test(line)) fenced = !fenced;
    const title = fenced ? undefined : /^## +(.+?)\s*$/.exec(line)?.[1];
    if (title) {
      part = { title, at, lines: [] };
      parts.push(part);
    } else part.lines.push(line);
  }
  return parts;
}
const paragraph = (lines: string[]): string =>
  lines
    .map((line) => line.trim())
    .filter(Boolean)
    .join(" ");
// A list's items, each with the lines it starts and ends on.
type Item = { text: string; first: number; last: number };
function itemsAt(lines: string[]): Item[] {
  const found: Item[] = [];
  for (const [at, line] of lines.entries()) {
    const bullet = /^\s*[-*] +(.*)$/.exec(line),
      text = (bullet?.[1] ?? line).trim(),
      item = found.at(-1);
    if (bullet || (text && !item)) found.push({ text, first: at, last: at });
    else if (text && item) {
      item.text += ` ${text}`;
      item.last = at;
    }
  }
  return found;
}
const items = (lines: string[]): string[] => itemsAt(lines).map((item) => item.text);
const isDone = (item: string): boolean => /^\[x\]/i.test(item);
const task = (item: string): string => item.replace(/^\[[ x]\]\s*/i, "");
// "2026-12-26 · Mac · Title · `uuid` · ~/projects/thing"
function sessionsIn(lines: string[]): Session[] {
  const isPath = (part: string): boolean => /^[~/]/.test(part);
  return items(lines).flatMap((item) => {
    const id = UUID.exec(item)?.[0],
      parts = item.split(" · ").map((part) => part.trim()),
      [date = "", machine = "", ...rest] = parts,
      last = parts.at(-1) ?? "";
    if (!id) return [];
    const title =
      rest.filter((part) => !part.includes(id) && !isPath(part)).join(" · ") || "Session";
    return [{ id, date, machine, title, cwd: isPath(last) ? expand(last) : null }];
  });
}

function unquoted(value: string): string {
  if (!value.startsWith('"')) return value;
  try {
    const text: unknown = JSON.parse(value);
    return isText(text) ? text : value;
  } catch {
    return value;
  } // not JSON: kept as written
}
function fieldsIn(front: string): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const line of front.split(/\r?\n/)) {
    const [, key, value] = /^([\w-]+):\s*(.*?)\s*$/.exec(line) ?? [];
    if (key && value !== undefined) fields[key] = unquoted(value);
  }
  return fields;
}

export function parse(text: string, id: string): Card {
  const [front = "", inner = ""] = FRONT.exec(text) ?? [],
    { title, status, date = "", dir, branch } = fieldsIn(inner);
  const card: Card = {
    id,
    title: title || id,
    status: isStatus(status) ? status : "active",
    date: isDay(date) ? date : today(),
    dir: isWritten(dir) ? dir : null,
    branch: branch || null,
    question: "",
    where: "",
    asks: "",
    blocked: "",
    todo: [],
    done: [],
    known: [],
    sessions: [],
    notes: [],
  };
  for (const { title: heading, lines } of splitSections(text.slice(front.length))) {
    const section = sectionOf(heading);
    switch (section) {
      case "question":
      case "where":
      case "asks":
      case "blocked":
        card[section] = paragraph(lines);
        break;
      case "todo":
        for (const item of items(lines)) (isDone(item) ? card.done : card.todo).push(task(item));
        break;
      case "known":
        card.known = items(lines);
        break;
      case "sessions":
        card.sessions = sessionsIn(lines);
        break;
      case "links":
      case undefined:
        if (lines.some((line) => line.trim()))
          card.notes.push({ title: heading || "Notes", lines });
    }
  }
  return card;
}

function setFront(text: string, key: string, value: string): string {
  const [front, inner] = FRONT.exec(text) ?? [],
    line = `${key}: ${value}`;
  if (front === undefined || inner === undefined) return `---\n${line}\n---\n\n${text}`;
  const old = new RegExp(`^${key}:.*$`, "m"),
    changed = old.test(inner) ? inner.replace(old, () => line) : `${inner}\n${line}`;
  const at = front.indexOf("\n") + 1; // after the first ---: looking for `inner` fails when it is empty
  return text.slice(0, at) + changed + text.slice(at + inner.length);
}

const eolOf = (text: string): string => (text.includes("\r\n") ? "\r\n" : "\n");
// One line that can't be read as a heading, a list or a fence, whoever wrote it.
function oneLine(text: string, max: number): string {
  const line = text
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(?:[#>*+-]+ +|`{3,}|~{3,})+/, "");
  return line.length > max ? `${line.slice(0, max - 1).trimEnd()}…` : line;
}

// Replaces what a section says; nothing to say removes it, and a new one goes where it usually stands.
function setSection(text: string, section: Section, body: string[]): string {
  const lines = text.split(/\r?\n/),
    parts = splitSections(text),
    old = parts.find((part) => sectionOf(part.title) === section);
  if (old && body.length) lines.splice(old.at + 1, old.lines.length, "", ...body, "");
  else if (old) lines.splice(old.at, old.lines.length + 1);
  else if (body.length) {
    const next = parts.find((part) => rank(part.title) > ORDER.indexOf(section));
    while (!next && lines.at(-1) === "") lines.pop();
    const at = next?.at ?? lines.length;
    lines.splice(
      at,
      0,
      ...(lines[at - 1]?.trim() ? [""] : []),
      `## ${HEADINGS[section]}`,
      "",
      ...body,
      "",
    );
  }
  return lines.join(eolOf(text));
}

// Ticks the tasks named in `done` and adds those of `more` that aren't listed yet.
function setTasks(text: string, done: string[], more: string[]): string {
  const part = splitSections(text).find(({ title }) => sectionOf(title) === "todo"),
    listed = itemsAt(part?.lines ?? []),
    last = listed.at(-1);
  const known = new Set(listed.map((item) => plain(task(item.text)))),
    added: string[] = [];
  for (const name of more)
    if (!known.has(plain(name))) {
      known.add(plain(name));
      added.push(`- [ ] ${name}`);
    }
  if (!part || !last) return added.length ? setSection(text, "todo", added) : text;
  const from = part.at + 1,
    finished = new Set(done.map(plain));
  const ticked = new Set(
    listed
      .filter((item) => !isDone(item.text) && finished.has(plain(task(item.text))))
      .map((item) => from + item.first),
  );
  const tick = (line: string): string =>
    line.replace(
      /^(\s*[-*] +)?(\[ \]\s*)?/,
      (_, dash: string | undefined) => `${dash ?? "- "}[x] `,
    );
  const lines = text.split(/\r?\n/).map((line, at) => (ticked.has(at) ? tick(line) : line));
  lines.splice(from + last.last + 1, 0, ...added);
  return lines.join(eolOf(text));
}

function withChange(
  text: string,
  { where = "", asks, blocked, done = [], add = [] }: Change,
): string {
  const now = parse(text, ""),
    said = {
      where: oneLine(where, 600),
      asks: oneLine(asks ?? "", 400),
      blocked: oneLine(blocked ?? "", 300),
    };
  let changed = setFront(text, "date", today());
  if (said.where && said.where !== now.where) changed = setSection(changed, "where", [said.where]);
  if (asks !== undefined && said.asks !== now.asks)
    changed = setSection(changed, "asks", said.asks ? [said.asks] : []);
  if (blocked !== undefined && said.blocked !== now.blocked)
    changed = setSection(changed, "blocked", said.blocked ? [said.blocked] : []);
  return setTasks(changed, done, add.map((name) => oneLine(name, 200)).filter(Boolean));
}

function withWork(text: string, dir: AbsolutePath | null, branch: string | null): string {
  const placed = dir ? setFront(text, "dir", shorten(dir)) : text;
  return branch ? setFront(placed, "branch", branch) : placed;
}

// A session that goes on a card, unlike one read from it, always has its folder.
type NewSession = Session & { cwd: AbsolutePath };
function withSession(text: string, { id, date, machine, title, cwd }: NewSession): string {
  const line = `- ${date} · ${machine} · ${oneLine(title, 120).replaceAll(" · ", " - ")} · \`${id}\` · ${shorten(cwd)}`;
  const dated = setFront(text, "date", date),
    heading = /^## +Sessions[ \t]*(?:\r?\n)+/im.exec(dated);
  if (!heading) return setSection(dated, "sessions", [line]);
  const at = heading.index + heading[0].length;
  return `${dated.slice(0, at)}${line}\n${dated.slice(at)}`;
}

// How many days Claude Code keeps a transcript. Settings that can't be read only cost the date a session
// goes away: the cards are shown all the same, and `trouble` says why.
function readKeepDays(claudeDir: AbsolutePath): { keepDays: number; trouble: string | null } {
  const file = inside(claudeDir, "settings.json"),
    usual = 30;
  try {
    const { cleanupPeriodDays: days } = fieldsOf(JSON.parse(readFileSync(file, "utf8")));
    return { keepDays: typeof days === "number" ? days : usual, trouble: null };
  } catch (error) {
    return {
      keepDays: usual,
      trouble: isMissing(error) ? null : `${shorten(file)}: ${messageOf(error)}`,
    };
  }
}

// Whether a session can be resumed here. `until` is when Claude Code deletes its transcript, if that is soon.
export type Resumable =
  | { ok: true; until: Date | null }
  | { ok: false; why: "outside" | "elsewhere" | "deleted" };

// A card for a thread already under way: what a change says, and the session it comes from.
type NewCard = Start & {
  title: string;
  dir?: AbsolutePath | null;
  branch?: string | null;
  session: NewSession;
};

export type Store = ReturnType<typeof openStore>;
export function openStore({ dir, claudeDir, machine, owns }: Notebook) {
  mkdirSync(dir, { recursive: true });
  const { keepDays, trouble } = readKeepDays(claudeDir);
  const pathOf = (id: string): AbsolutePath => inside(dir, `${id}.md`);
  function change(id: string, edit: (text: string) => string): void {
    const path = pathOf(id),
      draft = join(dir, `.${id}.${process.pid}.tmp`),
      before = readFileSync(path, "utf8"),
      after = edit(before);
    if (after === before) return;
    writeFileSync(draft, after);
    renameSync(draft, path); // in one step: a reader never sees half a file
  }
  function create(title: string, status: Status, edit = (text: string): string => text): string {
    const base =
      plain(title)
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 50)
        .replace(/-$/, "") || "idea";
    const text = edit(
      `---\ntitle: ${JSON.stringify(title)}\nstatus: ${status}\ndate: ${today()}\n---\n`,
    );
    for (let n = 1; ; n++) {
      const id = n === 1 ? base : `${base}-${n}`;
      try {
        writeFileSync(pathOf(id), text, { flag: "wx" });
        return id;
      } catch (error) {
        if (codeOf(error) !== "EEXIST") throw error;
      } // taken: try the next
    }
  }
  function read(id: string): Card | null {
    try {
      return parse(readFileSync(pathOf(id), "utf8"), id);
    } catch (error) {
      if (isMissing(error)) return null;
      throw error;
    } // went away since the folder was listed
  }

  return {
    trouble,
    pathOf,
    // A card about a folder that belongs to another notebook isn't shown here.
    load: (): Card[] =>
      readdirSync(dir)
        .filter((name) => name.endsWith(".md") && !name.startsWith("."))
        .flatMap((name) => read(name.slice(0, -3)) ?? [])
        .filter((card) => !card.dir || owns(expand(card.dir))),
    setStatus: (id: string, status: Status): void =>
      change(id, (text) => setFront(text, "status", status)),
    // The branch the work is on, and the worktree that holds it.
    setWork: (id: string, work: Work): void =>
      change(id, (text) => withWork(text, work.dir, work.branch)),
    addSession: (id: string, session: NewSession): void =>
      change(id, (text) => withSession(text, session)),
    update: (id: string, what: Change): void => change(id, (text) => withChange(text, what)),
    addIdea: (title: string): string => create(title, "idea"),
    addCard: ({
      title,
      question = "",
      dir: folder = null,
      branch = null,
      session,
      ...what
    }: NewCard): string =>
      create(oneLine(title, 80) || "Session", "active", (text) => {
        const placed = withWork(text, folder, branch),
          started = oneLine(question, 400);
        return withSession(
          withChange(started ? setSection(placed, "question", [started]) : placed, what),
          session,
        );
      }),
    resumable: ({
      id,
      cwd,
      machine: ranOn,
    }: Pick<Session, "id" | "cwd" | "machine">): Resumable => {
      if (!cwd || !owns(cwd)) return { ok: false, why: "outside" };
      try {
        const end = new Date(statSync(transcriptOf(claudeDir, cwd, id)).mtimeMs + keepDays * DAY);
        return { ok: true, until: end.getTime() - Date.now() < 14 * DAY ? end : null };
      } catch (error) {
        if (!isOutOfReach(error)) throw error;
        return { ok: false, why: ranOn && ranOn !== machine ? "elsewhere" : "deleted" };
      }
    },
  };
}
