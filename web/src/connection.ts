// What the server says of the notebook, and what the page asks of it.
import { useSyncExternalStore } from "react";
import { LONGEST, SHOWS, isHeard, isNews, isReply, shownAs } from "../../src/snapshot.ts";
import type {
  Decision,
  Destination,
  Priority,
  TaskAt,
  TaskDestination,
  Tickable,
  Type,
} from "../../src/card.ts";
import type { Settings } from "../../src/settings.ts";
import type { News, Reply } from "../../src/snapshot.ts";

// `news` is the last that was told, null before the first. `unseen` is what was heard since the page went out of sight, which
// only the name of its tab says: were it to show at once, nobody would see what moves to say what has changed. `lost` when
// the server no longer answers.
type Connection = { news: News | null; unseen: News | null; lost: boolean };
let connection: Connection = { news: null, unseen: null, lost: false };
const listeners = new Set<() => void>();
function change(next: Connection): void {
  connection = next;
  for (const listener of listeners) listener();
}

let shown = ""; // the notebook that the page shows, for the server to refuse what is meant for another
// A notebook that has another name has another address: the page goes there, and shows what it showed.
function hear(next: Connection, news: News): void {
  const host = news.ok ? news.snapshot.host : null;
  if (news.ok) shown = shownAs(news.snapshot.home);
  if (host === null || host === location.hostname) change(next);
  else location.hostname = host;
}

// Browsers keep six connections at most to one address, and this one stays open: were each tab to hold one, the
// sixth could ask for nothing more and the seventh would never load. So a page listens only while it is in sight, and
// asks from time to time while it isn't.
const EVERY = 15_000; // ms. A browser may make it a minute for a page that has been out of sight for long
const AGAIN = 5_000; // ms, for a page in sight that was refused
export function connect(): void {
  let events: EventSource | null = null,
    asking: AbortController | null = null,
    again: ReturnType<typeof setTimeout> | undefined,
    server: string | null = null;
  // Another server may be a newer one, with a page of its own.
  function isAnother(id: string): boolean {
    const known = server;
    server = id;
    return known !== null && known !== id;
  }
  function listen(): void {
    const source = (events = new EventSource("/api/events")); // it tries again by itself when nothing answers
    events.addEventListener("message", ({ data, lastEventId }) => {
      if (isAnother(lastEventId)) return location.reload();
      const news: unknown = JSON.parse(String(data));
      if (isNews(news)) hear({ news, unseen: null, lost: false }, news);
    });
    events.addEventListener("error", () => {
      change({ ...connection, lost: true });
      // Once refused, it doesn't: the settings of a notebook that can't be read as the server starts may be mended later.
      if (source.readyState === EventSource.CLOSED) again = setTimeout(follow, AGAIN);
    });
  }
  function askAgain(): void {
    const { signal } = (asking = new AbortController());
    let known: string | null = null;
    async function look(): Promise<void> {
      try {
        const answer = await fetch("/api/news", {
          signal: AbortSignal.any([signal, AbortSignal.timeout(EVERY)]),
          ...(known !== null && { headers: { "if-none-match": known } }),
        });
        if (!answer.ok) return; // nothing new
        const heard: unknown = await answer.json();
        if (!isHeard(heard)) return;
        if (isAnother(heard.server)) return location.reload();
        known = answer.headers.get("etag");
        hear({ ...connection, unseen: heard.news }, heard.news);
      } catch {
        return; // no server for now, or the page is in sight again: it says so then
      }
    }
    const timer = setInterval(() => void look(), EVERY);
    signal.addEventListener("abort", () => clearInterval(timer));
    void look();
  }
  function follow(): void {
    clearTimeout(again);
    events?.close();
    events = null;
    asking?.abort();
    asking = null;
    if (document.visibilityState === "visible") listen();
    else askAgain();
  }
  document.addEventListener("visibilitychange", follow);
  follow();
}

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
export const useConnection = (): Connection => useSyncExternalStore(subscribe, () => connection);

// null when the server doesn't answer: it has stopped, or it is held and might never. Opening a tab takes a few seconds,
// and Rex has 15 for each thing that it is asked.
const LONGEST_WAIT = 60_000; // ms
async function ask(path: string, what: object): Promise<Reply | null> {
  try {
    const answer = await fetch(path, {
        method: "POST",
        headers: { [SHOWS]: shown },
        body: JSON.stringify(what),
        signal: AbortSignal.timeout(LONGEST_WAIT),
      }),
      reply: unknown = await answer.json();
    return isReply(reply) ? reply : null;
  } catch {
    return null; // no server, or too late
  }
}
// Goes to a session in Rex, or opens it there.
export const showSession = (card: string, session: string): Promise<Reply | null> =>
  ask("/api/show", { card, session });
// Starts a session from a card, or goes to the one given if it is still open.
export const startSession = (card: string, session: string | null): Promise<Reply | null> =>
  ask("/api/start", { card, session });
// Opens a card in the person's editor.
export const editCard = (card: string): Promise<Reply | null> => ask("/api/edit", { card });
// Puts a project before another, or last.
export const placeProject = (project: string, before: string | null): Promise<Reply | null> =>
  ask("/api/order", { project, before });
// Ticks a step or a task of a card, or no longer.
export const tick = (card: string, what: Tickable, done: boolean): Promise<Reply | null> =>
  ask("/api/tick", { card, ...what, done });
// Says that a step or a task isn't done, or still matters, whatever a model says.
export const refuse = (card: string, what: Tickable): Promise<Reply | null> =>
  ask("/api/refuse", { card, ...what });
// Puts a task before another, in a step or in none, or on the card of another thread.
export const putTask = (card: string, what: TaskAt, to: TaskDestination): Promise<Reply | null> => {
  const where = "card" in to ? { other: to.card } : { step: to.of, before: to.before };
  return ask("/api/task", { card, ...what, ...where });
};
// Makes a step a thread, with its tasks. With `apart`, its plan no longer waits for it.
export const makeThread = (card: string, step: string, apart: boolean): Promise<Reply | null> =>
  ask("/api/thread", { card, step, apart });
// Says that a step or a task no longer matters.
export const setAside = (card: string, what: Tickable): Promise<Reply | null> =>
  ask("/api/aside", { card, ...what });
// Says that one that was set aside matters after all.
export const putBack = (card: string, what: Tickable): Promise<Reply | null> =>
  ask("/api/back", { card, ...what });
// Says that a thread is done, paused or in progress.
export const setStatus = (card: string, status: Decision): Promise<Reply | null> =>
  ask("/api/status", { card, status });
// Says that a thread is done, and that the work was done in another.
export const finishIn = (card: string, doneIn: string): Promise<Reply | null> =>
  ask("/api/status", { card, status: "done", doneIn });
// Puts a thread, with those under it, under another or at the root of a project.
// Without `before`, it is a new one where it goes. With null, it is the last.
export const moveThread = (
  card: string,
  to: Destination,
  before?: string | null,
): Promise<Reply | null> => ask("/api/move", { card, ...to, before });
// An idea that is only a note goes on the card of another thread, and its own leaves.
export const attachNote = (card: string, to: string): Promise<Reply | null> =>
  ask("/api/attach", { card, to });
export const linkThread = (
  card: string,
  to: string,
  as: "after" | "before",
): Promise<Reply | null> => ask("/api/link", { card, to, as });
// Makes a thread an epic, or no longer one.
export const setType = (card: string, type: Type | null): Promise<Reply | null> =>
  ask("/api/type", { card, type });
export const noteIdea = (
  title: string,
  to: Destination,
  type: Type | null = null,
): Promise<Reply | null> => ask("/api/idea", { title: title.slice(0, LONGEST), type, ...to });
// Puts a session that waits for the person on a card, or on a new one of its own.
export const fileSession = (session: string, card: string | null): Promise<Reply | null> =>
  ask("/api/file", { session, card });
// Has Claude put a card in order, or do it otherwise, as `wish` says.
export const askSketch = (card: string, wish: string): Promise<Reply | null> =>
  ask("/api/sketch", { card, wish });
// Writes what it proposed on the card, but for the steps or the threads that the person left out. `at` says which proposal.
export const keepSketch = (card: string, at: string, dropped: number[]): Promise<Reply | null> =>
  ask("/api/sketch/keep", { card, at, dropped });
export const leaveSketch = (card: string): Promise<Reply | null> =>
  ask("/api/sketch/leave", { card });
// Leaves it on none, for good.
export const leaveOut = (session: string): Promise<Reply | null> => ask("/api/leave", { session });
// Puts a thread in one of the three places, or in none.
export const setPriority = (card: string, place: Priority | null): Promise<Reply | null> =>
  ask("/api/priority", { card, place });
// Changes some of the settings of the notebook.
export const saveSettings = (changes: Partial<Settings>): Promise<Reply | null> =>
  ask("/api/settings", changes);
// Takes back what was changed, by the id that came with the reply.
export const undo = (change: string): Promise<Reply | null> => ask("/api/undo", { change });
