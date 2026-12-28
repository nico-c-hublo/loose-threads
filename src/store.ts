// The cards: one Markdown file per thread. A change reads the file again and touches only the lines
// concerned, so what was written by hand stays as it was.
import { readFileSync, readdirSync, writeFileSync, renameSync, statSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { isMissing, isOutOfReach } from "./files.ts";
import { expand, shorten } from "./instance.ts";

export const STATUSES = ["idea", "active", "paused", "done"];
const UUID = /\b[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\b/;
export const today = () => new Date().toLocaleDateString("sv"); // local date, YYYY-MM-DD
// Lower case without accents, one output character per input character, so positions still match.
export const plain = (s) => [...s].map((c) => c.normalize("NFD")[0].toLowerCase()).join("");

const FRONT = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;
const HEADINGS = { question: "Question", where: "Where I was", asks: "Claude asks", todo: "To do", blocked: "Blocked by",
  known: "What we know", links: "Links", sessions: "Sessions" }; // in the order they are written
const ORDER = Object.keys(HEADINGS);
const SECTIONS = Object.fromEntries(ORDER.filter((k) => k !== "links").map((k) => [plain(HEADINGS[k]), k])); // links are shown as notes
const rank = (title) => ORDER.findIndex((k) => plain(HEADINGS[k]) === plain(title));

// `at` is the line of the heading, -1 for what comes before the first one.
function splitSections(body) {
  const out = [{ title: "", at: -1, lines: [] }];
  let fenced = false;
  for (const [at, line] of body.split(/\r?\n/).entries()) {
    if (/^\s*(```|~~~)/.test(line)) fenced = !fenced;
    const m = !fenced && /^## +(.+?)\s*$/.exec(line);
    if (m) out.push({ title: m[1], at, lines: [] }); else out.at(-1).lines.push(line);
  }
  return out;
}
const paragraph = (lines) => lines.map((l) => l.trim()).filter(Boolean).join(" ");
// A list's items, each with the lines it starts and ends on.
function itemsAt(lines) {
  const out = [];
  for (const [i, l] of lines.entries()) {
    const m = /^\s*[-*] +(.*)$/.exec(l), text = (m ? m[1] : l).trim();
    if (m || (text && !out.length)) out.push({ text, first: i, last: i });
    else if (text) Object.assign(out.at(-1), { text: `${out.at(-1).text} ${text}`, last: i });
  }
  return out;
}
const items = (lines) => itemsAt(lines).map((i) => i.text);
const isDone = (item) => /^\[x\]/i.test(item), task = (item) => item.replace(/^\[[ x]\]\s*/i, "");
// "2026-12-26 · Mac · Title · `uuid` · ~/projects/thing"
function session(item) {
  const id = UUID.exec(item)?.[0], parts = item.split(" · ").map((p) => p.trim());
  if (!id) return null;
  const isPath = (p) => /^[~/]/.test(p);
  return { id, date: parts[0], machine: parts[1] ?? "", title: parts.slice(2).filter((p) => !p.includes(id) && !isPath(p)).join(" · ") || "Session",
    cwd: isPath(parts.at(-1)) ? expand(parts.at(-1)) : null };
}

export function parse(text, id) {
  const front = {}, m = FRONT.exec(text);
  for (const line of m?.[1].split(/\r?\n/) ?? []) {
    const kv = /^([\w-]+):\s*(.*?)\s*$/.exec(line);
    if (!kv) continue;
    let v = kv[2];
    if (v.startsWith('"')) { try { v = JSON.parse(v); } catch { /* not JSON: kept as written */ } }
    front[kv[1]] = v;
  }
  const t = { id, title: front.title || id, status: STATUSES.includes(front.status) ? front.status : "active",
    date: /^\d{4}-\d\d-\d\d$/.test(front.date) ? front.date : today(), dir: front.dir || "",
    branch: front.branch || "",
    where: "", asks: "", blocked: "", question: "", todo: [], done: [], known: [], sessions: [], notes: [] };
  for (const s of splitSections(m ? text.slice(m[0].length) : text)) {
    const key = SECTIONS[plain(s.title)];
    if (key === "todo") for (const i of items(s.lines)) (isDone(i) ? t.done : t.todo).push(task(i));
    else if (key === "known") t.known = items(s.lines);
    else if (key === "sessions") t.sessions = items(s.lines).map(session).filter(Boolean);
    else if (key) t[key] = paragraph(s.lines);
    else if (s.lines.some((l) => l.trim())) t.notes.push({ title: s.title || "Notes", lines: s.lines });
  }
  return t;
}

function setFront(text, key, value) {
  const m = FRONT.exec(text), line = `${key}: ${value}`;
  if (!m) return `---\n${line}\n---\n\n${text}`;
  const re = new RegExp(`^${key}:.*$`, "m"), inner = re.test(m[1]) ? m[1].replace(re, () => line) : `${m[1]}\n${line}`;
  const at = m[0].indexOf(m[1]);
  return text.slice(0, at) + inner + text.slice(at + m[1].length);
}

const eolOf = (text) => (text.includes("\r\n") ? "\r\n" : "\n");
// One line that can't be read as a heading, a list or a fence, whoever wrote it.
const oneLine = (s, max) => { const x = String(s ?? "").replace(/\s+/g, " ").trim().replace(/^(?:[#>*+-]+ +|`{3,}|~{3,})+/, ""); return x.length > max ? `${x.slice(0, max - 1).trimEnd()}…` : x; };

// Replaces what a section says; nothing to say removes it, and a new one goes where it usually stands.
function setSection(text, key, body) {
  const lines = text.split(/\r?\n/), all = splitSections(text), old = all.find((s) => SECTIONS[plain(s.title)] === key);
  if (old) lines.splice(old.at, old.lines.length + 1, ...(body.length ? [lines[old.at], "", ...body, ""] : []));
  else if (body.length) {
    const next = all.find((s) => s.at >= 0 && rank(s.title) > ORDER.indexOf(key));
    while (!next && lines.at(-1) === "") lines.pop();
    const at = next?.at ?? lines.length;
    lines.splice(at, 0, ...(at && lines[at - 1].trim() ? [""] : []), `## ${HEADINGS[key]}`, "", ...body, "");
  }
  return lines.join(eolOf(text));
}

// Ticks the tasks named in `done` and adds those of `more` that aren't listed yet.
function setTasks(text, done, more) {
  const section = splitSections(text).find((s) => SECTIONS[plain(s.title)] === "todo"), listed = section ? itemsAt(section.lines) : [];
  const known = new Set(listed.map((i) => plain(task(i.text)))), ticked = new Set(done.map(plain)), added = [];
  for (const t of more) if (!known.has(plain(t))) { known.add(plain(t)); added.push(`- [ ] ${t}`); }
  if (!listed.length) return added.length ? setSection(text, "todo", added) : text;
  const lines = text.split(/\r?\n/), base = section.at + 1;
  for (const i of listed) if (!isDone(i.text) && ticked.has(plain(task(i.text)))) lines[base + i.first] = lines[base + i.first].replace(/^(\s*[-*] +)?(\[ \]\s*)?/, (_, dash) => `${dash ?? "- "}[x] `);
  lines.splice(base + listed.at(-1).last + 1, 0, ...added);
  return lines.join(eolOf(text));
}

// What a session changed on its card. A field left out stays as it is.
function withUpdate(text, { where, asks, blocked, done = [], add = [] }) {
  const now = parse(text, ""), said = { where: oneLine(where, 600), asks: oneLine(asks, 400), blocked: oneLine(blocked, 300) };
  let out = setFront(text, "date", today());
  if (said.where && said.where !== now.where) out = setSection(out, "where", [said.where]);
  if (asks !== undefined && said.asks !== now.asks) out = setSection(out, "asks", said.asks ? [said.asks] : []);
  if (blocked !== undefined && said.blocked !== now.blocked) out = setSection(out, "blocked", said.blocked ? [said.blocked] : []);
  return setTasks(out, done, add.map((t) => oneLine(t, 200)).filter(Boolean));
}

function withWork(text, dir, branch) {
  const y = dir ? setFront(text, "dir", shorten(dir)) : text;
  return branch ? setFront(y, "branch", branch) : y;
}

function withSession(text, s) {
  const line = `- ${s.date} · ${s.machine} · ${oneLine(s.title, 120).replaceAll(" · ", " - ")} · \`${s.id}\` · ${shorten(s.cwd)}`;
  const y = setFront(text, "date", s.date), at = /^## +Sessions[ \t]*(?:\r?\n)+/im.exec(y);
  return at ? y.slice(0, at.index + at[0].length) + line + "\n" + y.slice(at.index + at[0].length) : setSection(y, "sessions", [line]);
}

// How many days Claude Code keeps a transcript. Settings that can't be read only cost the date a session
// goes away: the cards are shown all the same, and `trouble` says why.
function readKeepDays(claudeDir) {
  const file = join(claudeDir, "settings.json");
  try { return { keepDays: JSON.parse(readFileSync(file, "utf8")).cleanupPeriodDays ?? 30, trouble: null }; }
  catch (e) { return { keepDays: 30, trouble: isMissing(e) ? null : `${shorten(file)}: ${e.message}` }; }
}

export function openStore(instance) {
  const { dir, claudeDir, machine, owns } = instance;
  mkdirSync(dir, { recursive: true });
  const pathOf = (id) => join(dir, `${id}.md`);
  function change(id, edit) {
    const path = pathOf(id), tmp = join(dir, `.${id}.${process.pid}.tmp`), before = readFileSync(path, "utf8"), after = edit(before);
    if (after === before) return;
    writeFileSync(tmp, after);
    renameSync(tmp, path); // in one step: a reader never sees half a file
  }
  function create(title, status, edit = (x) => x) {
    const base = plain(title).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50).replace(/-$/, "") || "idea";
    const text = edit(`---\ntitle: ${JSON.stringify(title)}\nstatus: ${status}\ndate: ${today()}\n---\n`);
    for (let n = 1; ; n++) {
      const id = n === 1 ? base : `${base}-${n}`;
      try { writeFileSync(pathOf(id), text, { flag: "wx" }); return id; } catch (e) { if (e.code !== "EEXIST") throw e; }
    }
  }
  const { keepDays, trouble } = readKeepDays(claudeDir);
  // null for a card that went away since the folder was listed.
  function read(file) {
    const path = join(dir, file);
    try { return { ...parse(readFileSync(path, "utf8"), file.slice(0, -3)), path }; } catch (e) { if (isMissing(e)) return null; throw e; }
  }

  return {
    trouble,
    // A card about a folder that belongs to another notebook isn't shown here.
    load: () => readdirSync(dir).filter((f) => f.endsWith(".md") && !f.startsWith("."))
      .map(read).filter((t) => t && (!t.dir || owns(expand(t.dir)))),
    setStatus: (id, status) => change(id, (x) => setFront(x, "status", status)),
    addSession: (id, s) => change(id, (x) => withSession(x, s)),
    addIdea: (title) => create(title, "idea"),
    update: (id, what) => change(id, (x) => withUpdate(x, what)),
    // The branch the work is on, and the worktree that holds it.
    setWork: (id, { dir, branch }) => change(id, (x) => withWork(x, dir, branch)),
    // A card for a thread already under way: `what` as for update, and the session it comes from.
    addThread: ({ title, question, dir, branch, session: s, ...what }) => create(oneLine(title, 80) || "Session", "active", (x) => {
      const y = withWork(x, dir, branch), asked = oneLine(question, 400);
      return withSession(withUpdate(asked ? setSection(y, "question", [asked]) : y, what), s);
    }),
    // Can this session be resumed here? { ok, why: "outside" | "elsewhere" | "gone" }, with `until`
    // when Claude Code will soon delete its transcript.
    resumable(s) {
      if (!s.cwd || !owns(s.cwd)) return { ok: false, why: "outside" };
      try {
        const file = join(claudeDir, "projects", s.cwd.replace(/[^a-zA-Z0-9]/g, "-"), `${s.id}.jsonl`);
        const end = new Date(statSync(file).mtimeMs + keepDays * 864e5);
        return { ok: true, until: end - Date.now() < 14 * 864e5 ? end : null };
      } catch (e) {
        if (!isOutOfReach(e)) throw e;
        return { ok: false, why: s.machine && s.machine !== machine ? "elsewhere" : "gone" };
      }
    },
  };
}
