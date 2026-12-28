// Reading Claude Code's transcripts, for filling a notebook from past sessions. Only those that ran
// in a folder of this notebook are ever listed or opened.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import { folderFor, projectsOf } from "./claude-files.ts";
import { isMissing } from "./errors.ts";

const textOf = (c) => (typeof c === "string" ? c : (c ?? []).filter((x) => x?.type === "text").map((x) => x.text).join("\n"))
  .replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, "").trim();

// { id, cwd, date, title, prompts, replies }: what the person asked, and Claude's last words each time.
export function readTranscript(file) {
  const folder = basename(join(file, "..")), s = { id: basename(file, ".jsonl"), cwd: null, title: "", prompts: [], replies: [] };
  let custom = "", auto = "", last = "", when = 0;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const said = line.includes('"type":"user"') || line.includes('"type":"assistant"');
    if (!said && !line.includes('-title"')) continue;
    let j;
    try { j = JSON.parse(line); } catch { continue; } // a line still being written
    if (j.type === "custom-title") custom = j.customTitle ?? custom;
    if (j.type === "ai-title") auto = j.aiTitle ?? auto;
    if (j.isSidechain || j.isMeta || !j.message) continue;
    // Claude Code finds a session by the folder it started in, the one its directory is named after.
    if (j.cwd && (!s.cwd || (folderFor(s.cwd) !== folder && folderFor(j.cwd) === folder))) s.cwd = j.cwd;
    when = Math.max(when, Date.parse(j.timestamp) || 0);
    const text = textOf(j.message.content);
    if (j.type === "assistant") { if (text) last = text; }
    else if (text && !text.startsWith("<") && !text.startsWith("[Request interrupted") && !text.startsWith("This session is being continued")) {
      if (last) s.replies.push(last);
      last = ""; s.prompts.push(text);
    }
  }
  if (last) s.replies.push(last);
  return { ...s, title: custom || auto, date: new Date(when || statSync(file).mtimeMs).toLocaleDateString("sv") };
}

// Nothing in a folder that isn't there, or in a file that stands among the folders.
const listed = (dir) => { try { return readdirSync(dir); } catch (e) { if (isMissing(e)) return []; throw e; } };

export function listTranscripts(instance) {
  const root = projectsOf(instance.claudeDir), out = [];
  for (const d of listed(root)) {
    for (const f of listed(join(root, d)).filter((f) => f.endsWith(".jsonl"))) {
      const s = readTranscript(join(root, d, f));
      if (s.cwd && s.prompts.length && instance.owns(s.cwd)) out.push(s);
    }
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}
