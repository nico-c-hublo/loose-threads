// The cards: one Markdown file per thread. A change reads the file again and touches only the lines
// concerned, so what was written by hand stays as it was.
import { readFileSync, readdirSync, writeFileSync, renameSync, statSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { expand, shorten } from "./instance.js";

export const STATUSES = ["idea", "active", "paused", "done"];
const UUID = /\b[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\b/;
export const today = () => new Date().toLocaleDateString("sv"); // local date, YYYY-MM-DD
// Lower case without accents, one output character per input character, so positions still match.
export const plain = (s) => [...s].map((c) => c.normalize("NFD")[0].toLowerCase()).join("");

const FRONT = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;
const SECTIONS = { question: "question", "where i was": "where", "claude asks": "asks", "to do": "todo", "blocked by": "blocked",
  "what we know": "known", sessions: "sessions" };

function splitSections(body) {
  const out = [{ title: "", lines: [] }];
  let fenced = false;
  for (const line of body.split(/\r?\n/)) {
    if (/^\s*(```|~~~)/.test(line)) fenced = !fenced;
    const m = !fenced && /^## +(.+?)\s*$/.exec(line);
    if (m) out.push({ title: m[1], lines: [] }); else out.at(-1).lines.push(line);
  }
  return out;
}
const paragraph = (lines) => lines.map((l) => l.trim()).filter(Boolean).join(" ");
function items(lines) {
  const out = [];
  for (const l of lines) {
    const m = /^\s*[-*] +(.*)$/.exec(l);
    if (m) out.push(m[1].trim()); else if (l.trim()) out.length ? (out[out.length - 1] += ` ${l.trim()}`) : out.push(l.trim());
  }
  return out;
}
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
    if (v.startsWith('"')) { try { v = JSON.parse(v); } catch { /* kept as written */ } }
    front[kv[1]] = v;
  }
  const t = { id, title: front.title || id, status: STATUSES.includes(front.status) ? front.status : "active",
    date: /^\d{4}-\d\d-\d\d$/.test(front.date) ? front.date : today(), dir: front.dir || "",
    where: "", asks: "", blocked: "", question: "", todo: [], done: [], known: [], sessions: [], notes: [] };
  for (const s of splitSections(m ? text.slice(m[0].length) : text)) {
    const key = SECTIONS[plain(s.title)];
    if (key === "todo") for (const i of items(s.lines)) (/^\[x\]/i.test(i) ? t.done : t.todo).push(i.replace(/^\[[ x]\]\s*/i, ""));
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

export function openStore(instance) {
  const { dir, claudeDir, machine, owns } = instance;
  mkdirSync(dir, { recursive: true });
  const pathOf = (id) => join(dir, `${id}.md`);
  function change(id, edit) {
    const path = pathOf(id), tmp = join(dir, `.${id}.${process.pid}.tmp`);
    writeFileSync(tmp, edit(readFileSync(path, "utf8")));
    renameSync(tmp, path); // in one step: a reader never sees half a file
  }
  const keepDays = (() => { try { return JSON.parse(readFileSync(join(claudeDir, "settings.json"), "utf8")).cleanupPeriodDays ?? 30; } catch { return 30; } })();

  return {
    // A card about a folder that belongs to another notebook isn't shown here.
    load: () => readdirSync(dir).filter((f) => f.endsWith(".md") && !f.startsWith("."))
      .map((f) => ({ ...parse(readFileSync(join(dir, f), "utf8"), f.slice(0, -3)), path: join(dir, f) }))
      .filter((t) => !t.dir || owns(expand(t.dir))),
    setStatus: (id, status) => change(id, (x) => setFront(x, "status", status)),
    addSession(id, s) {
      const line = `- ${s.date} · ${s.machine} · ${s.title} · \`${s.id}\` · ${shorten(s.cwd)}`;
      change(id, (x) => {
        const y = setFront(x, "date", s.date), at = /^## +Sessions[ \t]*(?:\r?\n)+/im.exec(y);
        return at ? y.slice(0, at.index + at[0].length) + line + "\n" + y.slice(at.index + at[0].length)
          : `${y.trimEnd()}\n\n## Sessions\n\n${line}\n`;
      });
    },
    addIdea(title) {
      const base = plain(title).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50).replace(/-$/, "") || "idea";
      for (let n = 1; ; n++) {
        const id = n === 1 ? base : `${base}-${n}`;
        try {
          writeFileSync(pathOf(id), `---\ntitle: ${JSON.stringify(title)}\nstatus: idea\ndate: ${today()}\n---\n`, { flag: "wx" });
          return id;
        } catch (e) { if (e.code !== "EEXIST") throw e; }
      }
    },
    // Can this session be resumed here? { ok, why: "outside" | "elsewhere" | "gone" }, with `until`
    // when Claude Code will soon delete its transcript.
    resumable(s) {
      if (!s.cwd || !owns(s.cwd)) return { ok: false, why: "outside" };
      try {
        const file = join(claudeDir, "projects", s.cwd.replace(/[^a-zA-Z0-9]/g, "-"), `${s.id}.jsonl`);
        const end = new Date(statSync(file).mtimeMs + keepDays * 864e5);
        return { ok: true, until: end - Date.now() < 14 * 864e5 ? end : null };
      } catch { return { ok: false, why: s.machine && s.machine !== machine ? "elsewhere" : "gone" }; }
    },
  };
}
