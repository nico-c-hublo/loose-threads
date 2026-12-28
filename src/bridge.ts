// What the Claude Code mod (hooks/) asks of the notebook, one request a run: JSON in, JSON out. The mod
// has no Node; going through here, it follows the same separation and card format as the panel.
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { isMissing } from "./errors.ts";
import { openInstance } from "./instance.ts";
import { shorten } from "./paths.ts";
import { openStore, today } from "./store.ts";
import { readTranscript } from "./transcripts.ts";
import { workOf } from "./worktree.ts";

const ask = JSON.parse(readFileSync(0, "utf8"));
const instance = openInstance(ask.folder), { lang } = instance;
const weekday = new Date().toLocaleDateString("en-GB", { weekday: "long" });
const answer = (x) => process.stdout.write(JSON.stringify({ lang, today: `${weekday} ${today()}`, ...x }));

function handle(store) {
  const cards = store.load(), of = (id) => store.load().find((t) => t.id === id);
  const shown = (t) => t && { id: t.id, title: t.title, status: t.status, path: shorten(store.pathOf(t.id)), question: t.question,
    where: t.where, asks: t.asks, blocked: t.blocked, todo: t.todo };
  const linked = cards.find((t) => t.sessions.some((s) => s.id === ask.session));

  // What the session worked on: `cwd` is where it stands now, `folder` where it started.
  const work = (card, more) => workOf(ask.cwd, { dir: card?.dir, owns: instance.owns, ...more });

  if (ask.do === "find") return { card: shown(linked) ?? null };
  if (ask.do === "replied") {
    const made = linked && work(linked, { said: ask.said, since: ask.since });
    if (made) store.setWork(linked.id, made);
    return { card: shown(linked) ?? null };
  }
  if (ask.do === "update") { store.update(ask.card, ask.what); return { card: shown(of(ask.card)) }; }

  // Claude Code finds a session by the folder it started in, which its transcript knows best.
  const past = (() => {
    try { return readTranscript(ask.transcript); }
    catch (e) { if (isMissing(e)) return { title: "", prompts: [], replies: [], cwd: null }; throw e; } // nothing said yet
  })();
  if (ask.do === "read") {
    const recent = [...cards].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 60);
    return { card: shown(linked) ?? null, title: past.title, prompts: past.prompts, reply: past.replies.at(-1) ?? "", cards: recent.map(shown) };
  }
  if (ask.do === "keep") {
    if (linked) return { card: shown(linked) };
    const cwd = past.cwd && instance.owns(past.cwd) ? past.cwd : ask.folder;
    const said = [...past.prompts.slice(-3), past.replies.at(-1) ?? ""].join("\n");
    const session = { id: ask.session, date: today(), machine: instance.machine, title: past.title || ask.title || "Session", cwd };
    if (ask.card) {
      const card = of(ask.card), found = card.branch ? null : work(card, { said });
      store.addSession(ask.card, session);
      if (found) store.setWork(ask.card, found);
      if (card.status === "idea") store.setStatus(ask.card, "active");
      return { card: shown(of(ask.card)) };
    }
    const dir = [homedir(), instance.root].includes(cwd) ? "" : cwd; // a folder that holds everything says nothing of a thread
    return { card: shown(of(store.addThread({ ...ask.what, title: ask.title, ...(work(null, { said }) ?? { dir }), session }))) };
  }
  throw new Error(`unknown request: ${ask.do}`);
}

if (instance.keeps(ask.transcript)) answer(handle(openStore(instance)));
else answer({ card: null, outside: true });
