// Answers what the Claude Code mod (hooks/) asks of the notebook, one request a run: JSON in, JSON out. The
// mod has no Node; going through here, it follows the same separation and card format as the panel.
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { isClosed, latestFirst } from "./card.ts";
import type { AbsolutePath, Card, NewSession, WrittenPath } from "./card.ts";
import { today } from "./dates.ts";
import { isMissing } from "./errors.ts";
import { createFiler } from "./filing.ts";
import { openNotebook } from "./notebook.ts";
import { expand, shorten } from "./paths.ts";
import { plainLine } from "./plain.ts";
import { readRequest } from "./protocol.ts";
import type { Answer, CardForMod, ToolAnswer, Found, Past, Unfiled, Verdict } from "./protocol.ts";
import { syncText, stringsFor } from "./strings/index.ts";
import { syncNow, troubleOf } from "./sync.ts";
import { openStore } from "./store.ts";
import type { Store, Written } from "./store.ts";
import { useTool } from "./tools.ts";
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

function handle(store: Store): Found | (Found & Past) | ToolAnswer {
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
  // The person's own words for a card. Of several with that title, one that isn't closed comes first.
  function titled(title: string): Card | undefined {
    const wanted = plainLine(title),
      same = cards.filter((card) => plainLine(card.title) === wanted).toSorted(latestFirst);
    return same.find((card) => !isClosed(card)) ?? same[0];
  }
  function cardNamed(id: string): Card {
    const card = cards.find((one) => one.id === id);
    if (!card) throw new Error(`no such card: ${id}`);
    return card;
  }

  switch (request.do) {
    case "leave":
      return found(current);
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
      // The person put the session on another card while Haiku was writing this.
      if (linked?.id !== request.card) return found(linked);
      store.update(request.card, request.what);
      return changed(request.card);
    case "claim":
      if (linked?.id !== request.card) return found(linked);
      store.claim(request.card, request.session, request.claims);
      return changed(request.card);
    case "read": {
      const { title, prompts, replies } = readPast(),
        recent = cards.toSorted((a, b) => b.date.localeCompare(a.date)).slice(0, 60),
        named = request.title ? titled(request.title) : undefined;
      return {
        ...found(current),
        title,
        prompts,
        reply: replies.at(-1) ?? "",
        cards: recent.map(shown),
        named: named ? shown(named) : null,
      };
    }
    case "keep": {
      if (linked && "card" in request && linked.id === request.card) return found(linked);
      const past = readPast(),
        said = [...past.prompts.slice(-3), past.replies.at(-1) ?? ""].join("\n");
      const cwd = startedIn(past.cwd);
      // Claude Code may have given it no title: it then keeps the one that it had on the card it leaves.
      const before = linked?.sessions.find(({ id }) => id === request.session)?.title,
        called = (title: string): NewSession =>
          thisSession(past.title || title || before || "Session", cwd);
      const written =
        "card" in request
          ? filer.join(cardNamed(request.card), called(""), { at, said })
          : [
              filer.start({ ...request.what, title: request.title }, called(request.title), {
                at,
                said,
              }),
            ];
      // Last: when the other card can't be written, the session is still on this one.
      if (linked) store.takeOff(linked, request.session, request.asked);
      return kept(written);
    }
    case "file":
      return file(request.verdict);
    case "sync": {
      const { panel } = stringsFor(notebook.lang),
        trouble = syncText(panel, troubleOf(notebook), shorten(notebook.home));
      return { ...found(current), trouble: trouble ?? undefined };
    }
    case "look":
    case "add":
    case "correct":
    case "prepare":
    case "close":
      return useTool(store, cards, { current, request });
  }
}

const isOurs = notebook.keeps(expand(request.transcript)),
  isSynced = notebook.sync === "on";
// Before the cards are read. What goes wrong is kept beside the notebook, and said once it is worth it.
if (request.do === "sync" && isOurs && isSynced) {
  await wait(request.after ?? 0);
  await syncNow(notebook).catch(() => {});
}
// Claude Code gives the end of a session a second and a half, and an exchange can take longer: another process does it,
// once the mod has written its last update.
const LAST_UPDATE = 2000; // ms
if (request.do === "leave" && isOurs && isSynced) {
  const own = fileURLToPath(import.meta.url),
    alone = spawn(process.execPath, [own], { detached: true, stdio: ["pipe", "ignore", "ignore"] });
  alone.stdin.end(JSON.stringify({ ...request, do: "sync", after: LAST_UPDATE }));
  alone.unref();
}

const weekday = new Date().toLocaleDateString("en-GB", { weekday: "long" });
const answer: Answer | (Pick<Answer, "lang" | "today"> & ToolAnswer) = {
  lang: notebook.lang,
  today: `${weekday} ${today()}`,
  ...(isOurs ? { isSynced, ...handle(openStore(notebook)) } : { card: null, mismatched: true }),
};
process.stdout.write(JSON.stringify(answer));
