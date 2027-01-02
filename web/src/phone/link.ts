// What the phone knows of the notebook, with or without a network, and what it asks of it. There may be nobody at the other
// end: no network, or a program in front that wants to know who is there again. The notes that wait to be sent are kept
// and, once the page is installed, the last that was told.
import { useSyncExternalStore } from "react";
import { today } from "../../../src/dates.ts";
import { noteIn } from "../../../src/noted.ts";
import { SHOWS, isHeard, isPrepared, isReply, shownAs } from "../../../src/snapshot.ts";
import type { News, PhoneSnapshot, Prepared, Reply } from "../../../src/snapshot.ts";
import { answeredBy } from "./reach.ts";
import type { Reach } from "./reach.ts";
import {
  NO_DRAFT,
  asTried,
  readDraft,
  readPrompts,
  readRewritten,
  readUnsent,
  typeOf,
} from "./unsent.ts";
import type { Draft, Prompts, Unsent } from "./unsent.ts";

// `news` is the last that was told, null before the first.
type Link = {
  news: News<PhoneSnapshot> | null;
  reach: Reach;
  unsent: Unsent[];
  draft: Draft;
  prompts: Prompts;
};
const UNSENT = "loose-threads-phone-unsent",
  DRAFT = "loose-threads-phone-draft",
  PROMPTS = "loose-threads-phone-prompts",
  REWRITTEN = "loose-threads-phone-rewritten";
let link: Link = { news: null, reach: "online", unsent: [], draft: NO_DRAFT, prompts: {} };
const listeners = new Set<() => void>();
function change(next: Partial<Link>): void {
  link = { ...link, ...next };
  for (const listener of listeners) listener();
}
const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
export const useLink = (): Link => useSyncExternalStore(subscribe, () => link);
export const reachNow = (): Reach => link.reach;

// Written before it is shown: what the page says it keeps, it does.
function keepUnsent(unsent: Unsent[]): void {
  localStorage.setItem(UNSENT, JSON.stringify(unsent));
  change({ unsent });
}
export function keepDraft(draft: Draft): void {
  localStorage.setItem(DRAFT, JSON.stringify(draft));
  change({ draft });
}
function keepPrompts(prompts: Prompts): void {
  localStorage.setItem(PROMPTS, JSON.stringify(prompts));
  change({ prompts });
}
// null to go back to what the notebook proposes.
export function keepPrompt(card: string, text: string | null): void {
  const { [card]: last, ...others } = link.prompts;
  keepPrompts(text === null ? others : { ...others, [card]: { text, at: last?.at ?? null } });
}

// What a note is becoming, as long as the window where it is written again is open: the phone may close the page under it.
// `note` says which one it is. null once the window is closed.
export function keepRewritten(note: string, text: string | null): void {
  if (text === null) localStorage.removeItem(REWRITTEN);
  else localStorage.setItem(REWRITTEN, JSON.stringify({ note, text }));
}
export const rewrittenFor = (note: string): string | null =>
  readRewritten(localStorage.getItem(REWRITTEN), note);

// The news, where the browser keeps files: they are too large for the place where the notes are. In a tab, they would stay
// on a computer where the page was opened once, for the next one who sits there.
const NEWS = "loose-threads-phone-news",
  NEWS_AT = "/phone/news";
const isInstalled = (): boolean => matchMedia("(display-mode: standalone)").matches;
async function keepNews(text: string, etag: string): Promise<void> {
  if (!isInstalled()) return;
  try {
    const cache = await caches.open(NEWS);
    await cache.put(NEWS_AT, new Response(text, { headers: { etag } }));
  } catch {
    return; // no room, or a browser that keeps nothing: the page does without once it is opened again
  }
}
async function newsKept(): Promise<{ text: string; etag: string | null } | null> {
  if (!isInstalled()) return null;
  try {
    const kept = await (await caches.open(NEWS)).match(NEWS_AT);
    return kept ? { text: await kept.text(), etag: kept.headers.get("etag") } : null;
  } catch {
    return null; // the same browser
  }
}

let etag: string | null = null; // of the last that was told
// It is somebody else who is there: they aren't shown what the last one was. Notes that wait stay, as nobody else has them.
// What was written for Claude goes, as it was proposed from the cards, and so does a note of theirs that was being changed.
async function forgetNews(): Promise<void> {
  etag = null;
  keepPrompts({});
  localStorage.removeItem(REWRITTEN);
  change({ news: null });
  try {
    await caches.delete(NEWS);
  } catch {
    return; // a browser that keeps nothing
  }
}

const LONGEST_WAIT = 15_000; // ms
type Asked = { method?: "POST"; headers: Record<string, string>; body?: string };
async function answerTo(path: string, how: Asked): Promise<Response | null> {
  try {
    const answer = await fetch(path, {
      ...how,
      headers: { accept: "application/json", ...how.headers },
      redirect: "manual",
      signal: AbortSignal.timeout(LONGEST_WAIT),
    });
    const by = answeredBy(answer);
    if (by === "refused") await forgetNews();
    change({ reach: by === "refused" ? "offline" : by });
    return by === "online" ? answer : null;
  } catch {
    change({ reach: "offline" }); // no network, or too late
    return null;
  }
}

let server: string | null = null,
  onAnother = (): void => {};
// Whether it is something that the server tells.
function hear(text: string): boolean {
  const heard: unknown = JSON.parse(text);
  if (!isHeard<PhoneSnapshot>(heard)) return false;
  // Another server may be a newer one, with a page of its own.
  if (server !== null && server !== heard.server) onAnother();
  server = heard.server;
  change({ news: heard.news });
  return true;
}
async function askNews(): Promise<void> {
  const answer = await answerTo(NEWS_AT, { headers: etag ? { "if-none-match": etag } : {} });
  if (answer?.status !== 200) return; // nothing new, or nobody
  const text = await answer.text();
  if (!hear(text)) return;
  etag = answer.headers.get("etag");
  if (etag) await keepNews(text, etag);
}
// One at a time: one that is under way may have been answered before what the person has just done.
let looking = Promise.resolve();
const look = (): Promise<void> =>
  (looking = looking.then(askNews).catch(() => change({ reach: "offline" }))); // the network left halfway

const answerOf = async (path: string, what: object): Promise<unknown> => {
  const { news } = link,
    answer = await answerTo(`/api/${path}`, {
      method: "POST",
      headers: news?.ok ? { [SHOWS]: shownAs(news.snapshot.home) } : {},
      body: JSON.stringify(what),
    });
  return answer?.json().catch(() => null); // it has nothing to say of a request that it can't read
};
const ask = async (path: string, what: object): Promise<Reply | null> => {
  const reply = await answerOf(path, what);
  return isReply(reply) ? reply : null;
};
export async function prepare(card: string): Promise<Prepared | null> {
  const prepared = await answerOf("prepare", { card });
  return isPrepared(prepared) ? prepared : null;
}
// Sends Claude what the person wrote. Without an answer, it may have arrived: the same text, sent again soon, has the same
// `at`, by which the server knows that it is the same, even if the window was closed or the page loaded again meanwhile.
const SOON = 10 * 60_000; // ms
export async function sendPrompt(card: string, prompt: string): Promise<Reply | null> {
  const last = link.prompts[card]?.at ?? 0,
    at = Date.now() - last < SOON ? last : Date.now();
  keepPrompts({ ...link.prompts, [card]: { text: prompt, at } });
  const reply = await act("send", { card, prompt, at });
  // What was written since, in a window opened again, is for another session.
  if (reply?.ok && link.prompts[card]?.text === prompt) keepPrompt(card, null);
  return reply;
}
// What the person changes is asked, then looked at: null when nobody answered, and nothing has changed then.
export async function act(path: string, what: object): Promise<Reply | null> {
  const reply = await ask(path, what);
  if (reply) await look();
  return reply;
}

// The notes go in the order in which they were written. One that is refused stays, and the next ones go on.
const changes = new Map<number, string | undefined>(); // what takes back each note that has gone, since the page opened
let held: number | null = null; // the one that the person is changing: it waits for them
async function sendAll(): Promise<Reply[]> {
  const replies: Reply[] = [];
  for (const note of link.unsent) {
    if (note.at === held) continue;
    const { text, date, to, at, type, isSketched: sketch } = note,
      tried = note.tried.filter((one) => one !== text);
    keepUnsent(link.unsent.map((one) => (one.at === at ? asTried(one) : one))); // the page may be closed before the answer
    const reply = await ask("note", { text, date, tried, type, sketch, ...to });
    if (reply) replies.push(reply);
    if (reply?.ok) {
      changes.set(at, reply.undo);
      keepUnsent(link.unsent.filter((one) => one.at !== at));
    } else if (link.reach !== "online") break;
  }
  if (replies.some(({ ok }) => ok)) await look();
  return replies;
}
// One thing at a time with them: a note that is on its way can't be changed here.
let last: Promise<unknown> = Promise.resolve();
function inTurn<T>(act: () => T | Promise<T>): Promise<T> {
  const done = last.then(act);
  last = done.catch(() => {}); // who asked for it hears of that
  return done;
}
const send = (): Promise<Reply[]> => inTurn(sendAll);

// Keeps a note from leaving while it is being changed. Gives what lets it go.
export function hold(at: number): () => void {
  held = at;
  return () => {
    held = null;
  };
}
// Changes a note that waits, or takes it away with null. false when it has gone meanwhile.
export const changeUnsent = (at: number, text: string | null): Promise<boolean> =>
  inTurn(() => {
    if (!link.unsent.some((one) => one.at === at)) return false;
    keepUnsent(
      text === null
        ? link.unsent.filter((one) => one.at !== at)
        : link.unsent.map((one) => (one.at === at ? { ...one, text: noteIn(text) } : one)),
    );
    return true;
  });
// One that was taken away waits again, in its place.
export const putBackUnsent = (note: Unsent): Promise<void> =>
  inTurn(() => keepUnsent([...link.unsent, note].toSorted((a, b) => a.at - b.at)));

// Writes a note, and sends it if it can go. `takeBack` undoes it, wherever it is by then.
type Noted = { isSent: boolean; said: string; takeBack: () => Promise<Reply | null> };
export async function note({ kind, text, to, isSketched }: Draft): Promise<Noted> {
  const at = Date.now(),
    what = { type: typeOf(kind), isSketched: isSketched && kind !== "note" };
  keepUnsent([...link.unsent, { at, date: today(), text: noteIn(text), to, ...what, tried: [] }]);
  keepDraft({ ...NO_DRAFT, isSketched }); // who did without once does the next time
  const replies = await send();
  return {
    isSent: changes.has(at),
    said: replies.at(-1)?.said ?? "",
    async takeBack() {
      if (await changeUnsent(at, null)) return { ok: true, said: "" };
      const undo = changes.get(at);
      return undo === undefined ? null : act("undo", { change: undo });
    },
  };
}

// While the page is in sight, the server says when there is something new. It does so again from time to time even when there
// isn't: a connection that was cut on the way says nothing of it.
const SILENCE = 75_000; // ms
let events: EventSource | null = null,
  heardAt = 0;
// It tries again by itself once cut, and not once refused.
const isFollowing = (): boolean =>
  events !== null && events.readyState !== EventSource.CLOSED && Date.now() - heardAt < SILENCE;
const isTold = (): boolean => isFollowing() && events?.readyState === EventSource.OPEN;
function unfollow(): void {
  events?.close();
  events = null;
}
function follow(): void {
  unfollow();
  heardAt = Date.now();
  events = new EventSource("/phone/events");
  events.addEventListener("message", ({ data }) => {
    heardAt = Date.now();
    const isKnown = data === etag?.replace(/^W\//, ""); // what compresses the news says so in theirs
    if (!isKnown || link.reach !== "online") void look();
  });
}

// Looks when nothing tells it of what is new, and sends what waits once there is somebody. `onSent` says how many have gone
// that had waited, `onNewer` that the server has changed, and maybe the page with it.
const EVERY = 10_000; // ms
type Heeded = { onSent: (count: number) => void; onNewer: () => void };
export async function connect({ onSent, onNewer }: Heeded): Promise<void> {
  onAnother = onNewer;
  change({
    unsent: readUnsent(localStorage.getItem(UNSENT)),
    draft: readDraft(localStorage.getItem(DRAFT)),
    prompts: readPrompts(localStorage.getItem(PROMPTS)),
    ...(navigator.onLine ? {} : { reach: "offline" }),
  });
  const isInSight = (): boolean => document.visibilityState === "visible";
  async function goOn(): Promise<void> {
    if (!isInSight()) return unfollow();
    if (!isTold() || link.reach !== "online") await look();
    if (link.reach === "online" && !isFollowing() && isInSight()) follow();
    if (link.reach !== "online" || !link.unsent.length) return;
    const count = (await send()).filter(({ ok }) => ok).length;
    if (count) onSent(count);
  }
  const kept = await newsKept();
  if (kept && hear(kept.text)) ({ etag } = kept);
  for (const back of ["online", "pageshow"]) addEventListener(back, () => void goOn());
  document.addEventListener("visibilitychange", () => void goOn());
  addEventListener("offline", () => change({ reach: "offline" }));
  setInterval(() => void goOn(), EVERY);
  await goOn();
}
