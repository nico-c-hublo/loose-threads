#!/usr/bin/env node
// Lists the Claude Code sessions of this folder's notebook, to write cards from them.
//   loose-threads-sessions                 one line per session, latest first
//   loose-threads-sessions ID [ID...]      what was asked in those, and Claude's last replies
import "./check-node.js";
import { openInstance, shorten } from "../src/instance.js";
import { openStore } from "../src/store.js";
import { listTranscripts } from "../src/transcripts.js";

const cut = (s, n) => { const x = s.replace(/\s+/g, " "); return x.length > n ? `${x.slice(0, n)}…` : x; };
const instance = openInstance(), all = listTranscripts(instance), ids = process.argv.slice(2);
const linked = new Set(openStore(instance).load().flatMap((t) => t.sessions.map((s) => s.id)));
console.log(`Notebook: ${shorten(instance.home)}   machine: ${instance.machine}   today: ${new Date().toLocaleDateString("sv")}\n`);
if (!ids.length) for (const s of all) {
  console.log(`${s.date} · ${s.id} · ${shorten(s.cwd)} · prompts: ${s.prompts.length}${linked.has(s.id) ? " · ON A CARD" : ""}\n    ${s.title || "(untitled)"} — ${cut(s.prompts[0], 160)}`);
}
for (const id of ids) {
  const s = all.find((x) => x.id === id || (id.length >= 8 && x.id.startsWith(id)));
  if (!s) { console.log(`${id}: no such session in this notebook\n`); continue; }
  console.log(`######## ${s.title || "(untitled)"}\n${s.date} · ${s.id} · ${shorten(s.cwd)}`);
  const shown = s.prompts.length > 14 ? [...s.prompts.slice(0, 4), `(${s.prompts.length - 14} more)`, ...s.prompts.slice(-10)] : s.prompts;
  for (const p of shown) console.log(`ASKED> ${cut(p, 400)}`);
  for (const r of s.replies.slice(-2)) console.log(`CLAUDE> ${r.length > 3000 ? `${r.slice(0, 1200)}\n[…]\n${r.slice(-1800)}` : r}`);
  console.log("");
}
