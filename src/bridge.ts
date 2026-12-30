// Answers what the Claude Code mod (hooks/) asks of the notebook, one request a run: JSON in, JSON out. The
// mod has no Node; going through here, it follows the same separation and card format as the panel.
import { readFileSync } from "node:fs";
import { isClosed } from "./card.ts";
import type { AbsolutePath, Card, WrittenPath } from "./card.ts";
import { today } from "./dates.ts";
import { isMissing } from "./errors.ts";
import { openNotebook } from "./notebook.ts";
import { expand, shorten } from "./paths.ts";
import { readRequest } from "./protocol.ts";
import type { Answer, CardForMod, Found, Past } from "./protocol.ts";
import { openStore } from "./store.ts";
import type { Store } from "./store.ts";
import { readTranscript } from "./transcripts.ts";
import type { Transcript } from "./transcripts.ts";
import { workOf } from "./worktree.ts";
import type { Work } from "./worktree.ts";

const request = readRequest(JSON.parse(readFileSync(0, "utf8")));
const folder = expand(request.folder),
  notebook = openNotebook(folder);

const forMod = (
  { id, title, status, question, where, asks, blocked, steps, todo }: Card,
  path: WrittenPath,
): CardForMod => ({ id, title, status, path, question, where, asks, blocked, steps, todo });

function readPast(): Pick<Transcript, "cwd" | "title" | "prompts" | "replies"> {
  try {
    return readTranscript(request.transcript);
  } catch (error) {
    if (isMissing(error)) return { cwd: null, title: "", prompts: [], replies: [] };
    throw error;
  } // nothing said yet
}

// Claude Code finds a session by the folder it started in, which its transcript knows best.
const startedIn = (cwd: AbsolutePath | null): AbsolutePath =>
  cwd && notebook.owns(cwd) ? cwd : folder;
const thisSession = (title: string, cwd: AbsolutePath) => ({
  id: request.session,
  date: today(),
  machine: notebook.machine,
  title,
  cwd,
});

// The branch that the session works on, for the card it is on or is about to be.
const workFor = (card: Card | null, hints: { said: string; since?: number }): Work | null =>
  workOf(expand(request.cwd), { dir: card?.dir ?? null, owns: notebook.owns, ...hints });

function handle(store: Store): Found | (Found & Past) {
  const cards = store.load(),
    linked = cards.find((card) => card.sessions.some((session) => session.id === request.session));
  // After a /clear, the session goes on with the same thread, unless nothing is left to do about it.
  const carried = linked
      ? undefined
      : cards.find((card) => card.id === request.carried && !isClosed(card)),
    current = linked ?? carried;
  const shown = (card: Card): CardForMod => forMod(card, shorten(store.pathOf(card.id)));
  const found = (card: Card | undefined): Found => ({ card: card ? shown(card) : null });
  const changed = (id: string): Found => found(store.load().find((card) => card.id === id));
  function putOnCarried(): void {
    if (!carried) return;
    const { title, cwd } = readPast();
    store.addSession(carried.id, thisSession(title || carried.title, startedIn(cwd)));
  }

  switch (request.do) {
    case "find":
      return { ...found(current), last: linked && readPast().replies.at(-1) };
    case "started":
      putOnCarried();
      return found(current);
    case "replied": {
      putOnCarried(); // it isn't there yet when the notebook failed as Claude started
      const work = current && workFor(current, { said: request.said, since: request.since });
      if (work) store.setWork(current.id, work);
      return found(current);
    }
    case "update":
      store.update(request.card, request.what);
      return changed(request.card);
    case "read": {
      const { title, prompts, replies } = readPast(),
        recent = cards.toSorted((a, b) => b.date.localeCompare(a.date)).slice(0, 60);
      return {
        ...found(current),
        title,
        prompts,
        reply: replies.at(-1) ?? "",
        cards: recent.map(shown),
      };
    }
    case "keep": {
      if (linked) return found(linked);
      const past = readPast(),
        said = [...past.prompts.slice(-3), past.replies.at(-1) ?? ""].join("\n");
      const cwd = startedIn(past.cwd),
        session = thisSession(past.title || "Session", cwd);
      if ("card" in request) {
        const card = cards.find(({ id }) => id === request.card);
        if (!card) throw new Error(`no such card: ${request.card}`);
        const work = card.branch ? null : workFor(card, { said });
        store.addSession(card.id, session);
        if (work) store.setWork(card.id, work);
        if (card.status === "idea") store.setStatus(card.id, "active");
        return changed(card.id);
      }
      const { title, what } = request,
        holdsAll = cwd === expand("~") || cwd === notebook.root; // such a folder says nothing of a thread
      const work = workFor(null, { said }) ?? { dir: holdsAll ? null : cwd, branch: null };
      return changed(
        store.addCard({
          ...what,
          ...work,
          title,
          session: { ...session, title: past.title || title || "Session" },
        }),
      );
    }
  }
}

const weekday = new Date().toLocaleDateString("en-GB", { weekday: "long" });
const answer: Answer = {
  lang: notebook.lang,
  today: `${weekday} ${today()}`,
  ...(notebook.keeps(expand(request.transcript))
    ? handle(openStore(notebook))
    : { card: null, mismatched: true }),
};
process.stdout.write(JSON.stringify(answer));
