// Reading Claude Code's transcripts, for filling a notebook from past sessions. Only those that ran
// in a folder of this notebook are ever listed or opened.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import type { AbsolutePath } from "./card.ts";
import { folderFor, projectsOf } from "./claude-files.ts";
import { dayOf } from "./dates.ts";
import { isMissing } from "./errors.ts";
import { fieldsOf, isText, listOf } from "./json.ts";
import type { Notebook } from "./notebook.ts";
import { expand } from "./paths.ts";

// `prompts` is what the person said, `replies` Claude's last words each time.
export type Transcript = {
  id: string;
  cwd: AbsolutePath | null;
  date: string;
  title: string;
  prompts: string[];
  replies: string[];
};

function textOf(content: unknown): string {
  const texts = isText(content)
    ? [content]
    : listOf(content).flatMap((block) => {
        const { type, text } = fieldsOf(block);
        return type === "text" && isText(text) ? [text] : [];
      });
  return texts
    .join("\n")
    .replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, "")
    .trim();
}

export function readTranscript(file: string): Transcript {
  const folder = basename(dirname(file)),
    prompts: string[] = [],
    replies: string[] = [];
  let cwd: AbsolutePath | null = null,
    custom = "",
    auto = "",
    last = "",
    when = 0;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const said = line.includes('"type":"user"') || line.includes('"type":"assistant"');
    if (!said && !line.includes('-title"')) continue;
    let json: unknown;
    try {
      json = JSON.parse(line);
    } catch {
      continue;
    } // a line still being written
    const {
      type,
      customTitle,
      aiTitle,
      isSidechain,
      isMeta,
      message,
      cwd: ranIn,
      timestamp,
    } = fieldsOf(json);
    if (type === "custom-title" && isText(customTitle)) custom = customTitle;
    if (type === "ai-title" && isText(aiTitle)) auto = aiTitle;
    if (isSidechain || isMeta || !message) continue;
    // Claude Code finds a session by the folder it started in, the one its directory is named after.
    const at = isText(ranIn) && ranIn ? expand(ranIn) : null;
    if (at && (!cwd || (folderFor(cwd) !== folder && folderFor(at) === folder))) cwd = at;
    when = Math.max(when, (isText(timestamp) && Date.parse(timestamp)) || 0);
    const text = textOf(fieldsOf(message)["content"]);
    if (type === "assistant") {
      if (text) last = text;
    } else if (
      text &&
      !text.startsWith("<") &&
      !text.startsWith("[Request interrupted") &&
      !text.startsWith("This session is being continued")
    ) {
      if (last) replies.push(last);
      last = "";
      prompts.push(text);
    }
  }
  if (last) replies.push(last);
  return {
    id: basename(file, ".jsonl"),
    cwd,
    date: dayOf(new Date(when || statSync(file).mtimeMs)),
    title: custom || auto,
    prompts,
    replies,
  };
}

// Nothing in a folder that isn't there, or in a file that stands among the folders.
function namesIn(dir: string): string[] {
  try {
    return readdirSync(dir);
  } catch (error) {
    if (isMissing(error)) return [];
    throw error;
  }
}

// Those where something was said, latest first. With the start of an id, only those that have it are read.
export type Past = Transcript & { cwd: AbsolutePath };
export function listTranscripts({ claudeDir, owns }: Notebook, start = ""): Past[] {
  const root = projectsOf(claudeDir);
  return namesIn(root)
    .flatMap((folder) =>
      namesIn(join(root, folder))
        .filter((name) => name.startsWith(start) && name.endsWith(".jsonl"))
        .map((name) => readTranscript(join(root, folder, name))),
    )
    .flatMap(({ cwd, ...rest }) =>
      cwd && rest.prompts.length && owns(cwd) ? [{ cwd, ...rest }] : [],
    )
    .sort((a, b) => b.date.localeCompare(a.date));
}
// The one that has this id, or the first characters of it, 8 at least. null when there is none in this notebook.
export const findTranscript = (notebook: Notebook, id: string): Past | null =>
  (id.length >= 8 && listTranscripts(notebook, id)[0]) || null;
