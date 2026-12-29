// Lists the Claude Code sessions of this folder's notebook, to write cards from them.
//   loose-threads-sessions                 one line per session, latest first
//   loose-threads-sessions ID [ID...]      what was asked in those, and Claude's last replies
import { today } from "./dates.ts";
import { openNotebook } from "./notebook.ts";
import { shorten } from "./paths.ts";
import { openStore } from "./store.ts";
import { listTranscripts } from "./transcripts.ts";

function cut(text: string, max: number): string {
  const line = text.replace(/\s+/g, " ");
  return line.length > max ? `${line.slice(0, max)}…` : line;
}

const notebook = openNotebook(),
  all = listTranscripts(notebook),
  ids = process.argv.slice(2);
const linked = new Set(
  openStore(notebook)
    .load()
    .flatMap((card) => card.sessions.map((session) => session.id)),
);
console.log(
  `Notebook: ${shorten(notebook.home)}   machine: ${notebook.machine}   today: ${today()}\n`,
);
if (!ids.length)
  for (const { id, date, cwd, title, prompts } of all) {
    console.log(
      `${date} · ${id} · ${shorten(cwd)} · prompts: ${prompts.length}${linked.has(id) ? " · ON A CARD" : ""}\n    ${title || "(untitled)"} — ${cut(prompts[0] ?? "", 160)}`,
    );
  }
for (const wanted of ids) {
  const found = all.find(
    ({ id }) => id === wanted || (wanted.length >= 8 && id.startsWith(wanted)),
  );
  if (!found) {
    console.log(`${wanted}: no such session in this notebook\n`);
    continue;
  }
  const { id, date, cwd, title, prompts, replies } = found;
  console.log(`######## ${title || "(untitled)"}\n${date} · ${id} · ${shorten(cwd)}`);
  const shown =
    prompts.length > 14
      ? [...prompts.slice(0, 4), `(${prompts.length - 14} more)`, ...prompts.slice(-10)]
      : prompts;
  for (const prompt of shown) console.log(`ASKED> ${cut(prompt, 400)}`);
  for (const reply of replies.slice(-2))
    console.log(
      `CLAUDE> ${reply.length > 3000 ? `${reply.slice(0, 1200)}\n[…]\n${reply.slice(-1800)}` : reply}`,
    );
  console.log("");
}
