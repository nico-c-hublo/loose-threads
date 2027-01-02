// What the machines of a notebook tell one another, apart from the cards: which sessions are open on each, and the last
// commit that it knows the repository to have. None of it is written down, and what a machine said is forgotten soon after
// it stops saying it: one that is asleep has nobody working on it.
import { fieldsOf, isText, listOf } from "./json.ts";
import { machineIn, oneLineOf } from "./settings.ts";
import { LONGEST, inAppOf } from "./snapshot.ts";
import type { News, OpenNow } from "./snapshot.ts";

// `name` is only told for one that is on no card: the card says what the others are about.
export type Running = {
  id: string;
  busy: boolean;
  asks: boolean;
  since: number | null; // ms
  inApp: string | null;
  name: string;
};
// `at` is that commit, null when it knows of none.
export type Word = { machine: string; at: string | null; open: Running[] };

const MOST = 200; // sessions of a machine
// One that has an older version says less.
function runningIn(json: unknown): Running[] {
  const { id, busy, asks, since, inApp, name } = fieldsOf(json);
  return isText(id) && /^[\w-]{1,64}$/.test(id) && typeof busy === "boolean"
    ? [
        {
          ...{ id, busy, asks: asks === true, inApp: inAppOf(inApp) },
          since: typeof since === "number" && since > 0 ? since : null,
          name: isText(name) ? oneLineOf(name, LONGEST) : "",
        },
      ]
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

// The sessions that are open here, in the folders of the notebook.
export function openHere(news: News): Running[] {
  if (!news.ok) return [];
  const { running, settings, sessions } = news.snapshot;
  return running.flatMap(({ id, name, on, is, since, inApp }) =>
    on === settings.machine && is !== "starting"
      ? [
          {
            ...{ id, busy: is === "busy", asks: is === "asks", since, inApp },
            name: sessions[id] ? "" : name,
          },
        ]
      : [],
  );
}
// The same, of another machine, as the pages are told.
export const openThere = ({ machine, open }: Word): OpenNow[] =>
  open.map(({ id, name, busy, asks, since, inApp }) => ({
    ...{ id, name, folder: null, on: machine, since, inApp },
    is: busy ? "busy" : asks ? "asks" : "rests",
  }));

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
