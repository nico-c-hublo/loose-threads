// Answers what the Claude Code mod (hooks/) asks of the notebook, one request a run: JSON in, JSON out. The
// mod has no Node; going through here, it follows the same separation and card format as the panel.
import { readFileSync } from "node:fs";
import { isClosed } from "./card.ts";
import type { AbsolutePath, Card, NewSession, WrittenPath } from "./card.ts";
import { today } from "./dates.ts";
import { isMissing } from "./errors.ts";
import { createFiler } from "./filing.ts";
import { openNotebook } from "./notebook.ts";
import { expand, shorten } from "./paths.ts";
import { readRequest } from "./protocol.ts";
import type { Answer, CardForMod, Found, Past, Unfiled, Verdict } from "./protocol.ts";
import { openStore } from "./store.ts";
import type { Store, Written } from "./store.ts";
import { readTranscript } from "./transcripts.ts";
import type { Transcript } from "./transcripts.ts";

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
const thisSession = (title: string, cwd: AbsolutePath): NewSession => ({
  id: request.session,
  date: today(),
  machine: notebook.machine,
  title,
  cwd,
});

// A model is asked where a session goes after the first reply, and after the second one when it saw nothing to keep or
// wasn't sure: more has been said by then. One that it was sure of waits for the person when the notebook says so. An older session is for the person to put on a card.
const REPLIES = 2;
const at = expand(request.cwd);

function handle(store: Store): Found | (Found & Past) {
  const filer = createFiler(notebook, store),
    cards = store.load(),
    linked = cards.find((card) => card.sessions.some((session) => session.id === request.session));
  // After a /clear, the session goes on with the same thread, unless nothing is left to do about it.
  const carried = linked
      ? undefined
      : cards.find((card) => card.id === request.carried && !isClosed(card)),
    current = linked ?? carried;
  const shown = (card: Card): CardForMod => forMod(card, shorten(store.pathOf(card.id)));
  const found = (card: Card | undefined): Found => ({ card: card ? shown(card) : null });
  const changed = (id: string): Found => found(store.load().find((card) => card.id === id));
  const kept = (written: Written[]): Found => changed(written[0]?.id ?? "");
  function putOnCarried(): void {
    if (!carried) return;
    const { title, cwd } = readPast();
    store.join(carried.id, thisSession(title || carried.title, startedIn(cwd)));
  }
  const isToFile = (): boolean =>
    notebook.filing !== "off" && !current && !store.isLeftOut(request.session);
  const waitsSurely = (): boolean =>
    store.loadProposals(cards).some((one) => one.isSure && one.session.id === request.session);
  // undefined when no model is to say where the session goes. Its last reply may not be in the transcript yet.
  function unfiled(answer: string): Unfiled | undefined {
    if (!isToFile() || waitsSurely()) return undefined;
    const { prompts, replies, cwd } = readPast(),
      isThere = replies.at(-1) === answer.trim(),
      before = replies.slice(0, isThere ? -1 : undefined).slice(0, prompts.length - 1);
    if (!prompts.length || before.length >= REPLIES) return undefined;
    const folder = startedIn(cwd);
    return {
      model: notebook.filingModel,
      folder: shorten(folder),
      exchanges: [...before, answer].map((reply, n) => ({
        said: (n < before.length ? prompts[n] : prompts.slice(n).join("\n")) ?? "",
        answer: reply,
      })),
      ...filer.toldOf(folder),
    };
  }
  function file(verdict: Verdict | null): Found {
    if (!isToFile()) return found(current);
    if (!verdict) {
      store.withdraw(request.session);
      return found(undefined);
    }
    const { isSure, filing } = verdict,
      past = readPast(),
      session = thisSession(past.title || filing.title, startedIn(past.cwd)),
      said = [...past.prompts, past.replies.at(-1) ?? ""].join("\n");
    if (!isSure || notebook.filing === "ask") {
      store.propose({ ...filing, isSure, session });
      return found(undefined);
    }
    if (filing.card === null) return kept([filer.start(filing, session, { at, said })]);
    return kept(filer.join(cardNamed(filing.card), session, { at, said }));
  }
  function cardNamed(id: string): Card {
    const card = cards.find((one) => one.id === id);
    if (!card) throw new Error(`no such card: ${id}`);
    return card;
  }

  switch (request.do) {
    case "find":
      return { ...found(current), last: linked && readPast().replies.at(-1) };
    case "started":
      putOnCarried();
      return found(current);
    case "replied": {
      putOnCarried(); // it isn't there yet when the notebook failed as Claude started
      const { said, since } = request,
        work = current && filer.workFor(at, current, { said, since });
      if (work) store.setWork(current.id, work);
      return { ...found(current), unfiled: unfiled(said) };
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
      const cwd = startedIn(past.cwd);
      if ("card" in request) {
        const session = thisSession(past.title || "Session", cwd);
        return kept(filer.join(cardNamed(request.card), session, { at, said }));
      }
      const { title, what } = request,
        session = thisSession(past.title || title || "Session", cwd);
      return kept([filer.start({ ...what, title }, session, { at, said })]);
    }
    case "file":
      return file(request.verdict);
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
