// What the machines of a notebook tell one another, apart from the cards: which sessions are open on each, and the last
// commit that it knows the repository to have. None of it is written down, and what a machine said is forgotten soon after
// it stops saying it: one that is asleep has nobody working on it.
import { fieldsOf, isText, listOf } from "./json.ts";
import { machineIn } from "./settings.ts";
import { inAppOf } from "./snapshot.ts";
import type { News } from "./snapshot.ts";

export type Running = { id: string; busy: boolean; inApp: string | null };
// `at` is that commit, null when it knows of none.
export type Word = { machine: string; at: string | null; open: Running[] };

const MOST = 200; // sessions of a machine
function runningIn(json: unknown): Running[] {
  const { id, busy, inApp } = fieldsOf(json);
  return isText(id) && /^[\w-]{1,64}$/.test(id) && typeof busy === "boolean"
    ? [{ id, busy, inApp: inAppOf(inApp) }]
    : [];
}
// null when it isn't one. The commit is given to git.
export function wordIn(json: unknown): Word | null {
  const { machine, at, open } = fieldsOf(json),
    name = isText(machine) ? machineIn(machine) : "",
    isCommit = isText(at) && /^[0-9a-f]{40,64}$/.test(at);
  if (!name || !(at === null || isCommit)) return null;
  return {
    machine: name,
    at: isCommit ? at : null,
    open: listOf(open).slice(0, MOST).flatMap(runningIn),
  };
}

// The sessions that are open here, of those that are on a card: the others are nobody else's business.
export const openHere = (news: News): Running[] =>
  news.ok
    ? Object.entries(news.snapshot.sessions).flatMap(([id, state]) =>
        state.is === "open" ? [{ id, busy: state.busy, inApp: state.inApp }] : [],
      )
    : [];

const KEPT = 2 * 60_000, // ms
  MANY = 16; // machines
export type Others = {
  hear: (word: Word) => void; // from the machine itself
  hearAll: (all: Word[]) => void; // from the relay: a machine that it no longer names is no longer there
  words: () => Word[];
  find: (id: string) => { on: string; busy: boolean; inApp: string | null } | null;
};
// `ours` is the name of this machine: what it said itself can come back to it.
export function openOthers(ours: () => string, now: () => number = Date.now): Others {
  const heard = new Map<string, { word: Word; until: number }>();
  const words = (): Word[] =>
    [...heard.values()].flatMap(({ word, until }) => (until > now() ? [word] : []));
  function hear(word: Word): void {
    if (word.machine === ours()) return;
    heard.delete(word.machine); // for the latest to be the last
    heard.set(word.machine, { word, until: now() + KEPT });
    const [oldest] = heard.keys();
    if (heard.size > MANY && oldest !== undefined) heard.delete(oldest);
  }
  return {
    words,
    hear,
    hearAll(all) {
      heard.clear();
      all.forEach(hear);
    },
    find(id) {
      for (const { machine, open } of words()) {
        const found = open.find((one) => one.id === id);
        if (found) return { on: machine, busy: found.busy, inApp: found.inApp };
      }
      return null;
    },
  };
}
