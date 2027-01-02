// What the notebook holds, told again each time it changes: its cards, its projects, and which sessions are
// open.
import { mkdirSync, watch } from "node:fs";
import type { FSWatcher } from "node:fs";
import { basename } from "node:path";
import { branchCheck } from "./branch.ts";
import { latestFirst } from "./card.ts";
import type { AbsolutePath, Card, Session } from "./card.ts";
import { openSessionsOf } from "./claude-files.ts";
import type { Tabs } from "./claude.ts";
import { dayOf, today } from "./dates.ts";
import { isMissing, messageOf } from "./errors.ts";
import { changedAt } from "./files.ts";
import { CONFIG, ICON } from "./notebook.ts";
import type { Notebook } from "./notebook.ts";
import { openThere } from "./machines.ts";
import type { Others } from "./machines.ts";
import { openSessions } from "./open-sessions.ts";
import type { OpenSession } from "./open-sessions.ts";
import { inside, shorten } from "./paths.ts";
import { ORDER } from "./projects.ts";
import { settingsOf } from "./settings.ts";
import type { Failing } from "./settings.ts";
import type { News, OpenNow, SessionState, Snapshot } from "./snapshot.ts";
import type { Store } from "./store.ts";
import { relayText, syncText } from "./strings/index.ts";
import type { PanelStrings } from "./strings/index.ts";
import { troubleOf } from "./sync.ts";

// `host` is the name in its address, null when it has none of its own.
export type Followed = {
  notebook: Notebook;
  host: string | null;
  store: Store;
  tabs: Tabs;
  strings: PanelStrings;
  others: Pick<Others, "find" | "words">;
  relayTrouble: Failing | null;
};

function stateOf(
  session: Session,
  { store, tabs, others }: Pick<Followed, "store" | "tabs"> & { others: Pick<Others, "find"> },
  open: OpenSession[],
): SessionState {
  const found = store.resumable(session),
    running = open.find(({ id }) => id === session.id);
  if (!found.ok && found.why === "outside") return { is: "lost", why: found.why };
  const isOnItsWay = running
    ? !running.inApp && tabs.isJoining(session.id)
    : tabs.isStarting(session.id);
  if (isOnItsWay) return { is: "starting" };
  if (running) return { is: "open", busy: running.busy, inApp: running.inApp };
  const there = others.find(session.id);
  if (there) return { is: "away", ...there };
  if (!found.ok) return { is: "lost", why: found.why };
  return { is: "closed", until: found.ok && found.until ? dayOf(found.until) : null };
}

// Those that are open, in the folders of the notebook: another one's are never shown. What a program asks of Claude isn't a
// session to go back to, unless it is on a card.
type Around = {
  cards: Card[];
  states: Snapshot["sessions"];
  machine: string;
  owns: Notebook["owns"];
};
function runningIn(open: OpenSession[], { cards, states, machine, owns }: Around): OpenNow[] {
  const here = open.flatMap(({ id, name, cwd, busy, asks, since, inApp, isAsked }): OpenNow[] => {
    const state = states[id]?.is,
      isOnCard = state === "open" || state === "starting";
    if (!isOnCard && !(cwd && owns(cwd) && isAsked && state === undefined)) return [];
    return [
      {
        ...{ id, name, folder: cwd && basename(cwd), on: machine, since, inApp },
        is: busy ? "busy" : asks ? "asks" : "rests",
      },
    ];
  });
  const starting = cards
    .flatMap(({ sessions }) => sessions)
    .filter(({ id }) => states[id]?.is === "starting" && !here.some((one) => one.id === id))
    .map(({ id, title, cwd }): OpenNow => ({
      ...{ id, name: title, folder: cwd && basename(cwd), on: machine },
      ...{ is: "starting", since: null, inApp: null },
    }));
  return [...here, ...starting];
}

// `now` is what the pages are told, and `news` the same before it is written out.
type Live = { now: () => string; news: () => News; refresh: () => void; stop: () => void };
// `current` gives the notebook with its settings as they are now, and what goes with them.
export function follow(current: () => Followed, tell: (news: string) => void): Live {
  let { strings } = current(); // the last that could be read
  const { notebook } = current(),
    drifted = branchCheck(notebook.owns);

  function look(): Snapshot {
    const followed = current(),
      { store, tabs, others } = followed;
    strings = followed.strings;
    const cards = store.load().toSorted(latestFirst),
      sessions = cards.flatMap((card) => card.sessions),
      proposals = store.loadProposals(cards),
      { claims, tally } = store.loadClaims(cards),
      open = openSessions(notebook.claudeDir);
    const drifts = cards.map((card) => [card.id, drifted(card)] as const),
      states = Object.fromEntries(
        sessions.map((one) => [one.id, stateOf(one, { store, tabs, others }, open)]),
      ),
      { machine } = followed.notebook;
    return {
      home: shorten(notebook.home),
      host: followed.host,
      icon: changedAt(inside(notebook.home, ICON)),
      claudeDir: shorten(notebook.claudeDir),
      settings: settingsOf(followed.notebook),
      isSetUp: followed.notebook.isSetUp,
      today: today(),
      cards,
      projects: store.loadProjects(),
      proposals,
      claims,
      tally,
      sketches: store.loadSketches(cards),
      order: store.loadOrder(),
      threadOrder: store.loadThreadOrder(),
      sessions: states,
      running: [
        ...runningIn(open, { cards, states, machine, owns: notebook.owns }),
        ...others.words().flatMap(openThere),
      ],
      folders: Object.fromEntries(
        [...sessions, ...proposals.map(({ session }) => session)].flatMap(({ id, cwd }) =>
          cwd ? [[id, shorten(cwd)]] : [],
        ),
      ),
      main: Object.fromEntries(
        cards.flatMap((card) => {
          const session = tabs.mainSession(card, open);
          return session ? [[card.id, session.id]] : [];
        }),
      ),
      drifts: Object.fromEntries(drifts.filter(([, drift]) => drift)),
      trouble:
        [
          store.trouble && strings.settings(store.trouble),
          syncText(strings, troubleOf(followed.notebook), shorten(notebook.home)),
          relayText(strings, followed.relayTrouble),
        ]
          .filter(Boolean)
          .join(" ") || null,
    };
  }
  function news(): News {
    try {
      return { ok: true, snapshot: look() };
    } catch (error) {
      return { ok: false, why: strings.failed(messageOf(error)) };
    }
  }

  let last = news(),
    told = JSON.stringify(last),
    soon: NodeJS.Timeout | undefined;
  // Claude Code writes its notes far more often than something shown here changes.
  function refresh(): void {
    const next = news(),
      text = JSON.stringify(next);
    if (text === told) return;
    last = next;
    told = text;
    tell(text);
  }
  function watched(dir: AbsolutePath, ending: string): FSWatcher[] {
    try {
      const watcher = watch(dir, (_, file) => {
        if (file && !file.endsWith(ending)) return;
        clearTimeout(soon);
        soon = setTimeout(refresh, 120);
      });
      return [watcher.on("error", refresh)];
    } catch (error) {
      if (isMissing(error)) return []; // Claude Code has kept no session here yet
      throw error;
    }
  }
  for (const dir of [
    ...[notebook.projectsDir, notebook.proposalsDir],
    ...[notebook.claimsDir, notebook.sketchesDir],
  ])
    mkdirSync(dir, { recursive: true });
  const watchers = [
    ...watched(notebook.dir, ".md"),
    ...watched(notebook.projectsDir, ".md"),
    ...watched(notebook.proposalsDir, ".md"),
    ...watched(notebook.claimsDir, ".json"),
    ...watched(notebook.sketchesDir, ".json"),
    ...watched(notebook.home, ORDER), // that of the threads too, whose name ends the same
    ...watched(notebook.home, CONFIG),
    ...watched(notebook.home, ICON),
    ...watched(openSessionsOf(notebook.claudeDir), ".json"),
  ];
  // They take a few milliseconds to start, and say nothing of what changes meanwhile.
  soon = setTimeout(refresh, 120);
  // A process that ends without a word, a branch that changes and a new day touch none of those files.
  const again = setInterval(refresh, 30_000);

  return {
    now: () => told,
    news: () => last,
    refresh,
    stop: () => {
      clearInterval(again);
      clearTimeout(soon);
      for (const watcher of watchers) watcher.close();
    },
  };
}
