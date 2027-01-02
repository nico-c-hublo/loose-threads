// The server of the web interface, for all the notebooks that the person asked for: the name in the address says which
// one, and a page only ever reaches its own. It can open sessions and change what a notebook holds, so
// it answers this computer only, its own pages only, and takes nothing but the ids of a card, of a session and
// of a project, the names of steps and tasks that are on a card, the title of an idea, a note and the settings, each among a
// few but three: the names of the notebook and of the machine, and what starts Claude Code. That one can only be the name of
// a program. The other texts are only ever written, on cards and in the settings: never a command nor a path.
//
// A notebook can also have an address for a phone, outside this computer: src/phone.ts says who is let in there, and what
// little can be asked. When the notebook lets it start a session, there is one more text, for Claude: it is sent as it is,
// and never read as a command nor as an option. The other machines can reach it there too, for what src/relay.ts says.
import { createHash, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import type { IncomingMessage, Server as HttpServer, ServerResponse } from "node:http";
import { readFileSync } from "node:fs";
import { extname } from "node:path";
import { createTabs, nothingOpening } from "./claude.ts";
import type { Opening, Shown } from "./claude.ts";
import { canSketch, isClosed, isDecision, isPriority, isType, keyOf, tickableIn } from "./card.ts";
import type {
  AbsolutePath,
  Card,
  Decision,
  Destination,
  NoteDestination,
  Priority,
  Proposal,
  Session,
  TaskAt,
  TaskDestination,
  Tickable,
  Type,
} from "./card.ts";
import { isDay, today } from "./dates.ts";
import { codeOf, isMissing, messageOf } from "./errors.ts";
import { createFiler } from "./filing.ts";
import { fieldsOf, isText, listOf } from "./json.ts";
import { HEADERS } from "./headers.ts";
import { follow } from "./live.ts";
import type { Followed } from "./live.ts";
import { openHere, openOthers, wordIn } from "./machines.ts";
import type { Word } from "./machines.ts";
import { ICON, saveSettings, upToDate } from "./notebook.ts";
import type { Notebook } from "./notebook.ts";
import { MOST_TRIED, noteIn } from "./noted.ts";
import type { Noted } from "./noted.ts";
import { inside, shorten } from "./paths.ts";
import { STARTS, forPhone, isForPhone, isLetIn, phoneSecretOf } from "./phone.ts";
import { promptIn } from "./prompt.ts";
import { MACHINES, isMachine, joinRelay, relaySecretOf } from "./relay.ts";
import type { Link } from "./relay.ts";
import { bringForward } from "./rex.ts";
import { changesIn, oneLineOf } from "./settings.ts";
import type { Phone, Settings } from "./settings.ts";
import { hostOf, sameAddress } from "./served.ts";
import type { Served } from "./served.ts";
import { LONGEST, SHOWS, shownAs } from "./snapshot.ts";
import type { News, Reply } from "./snapshot.ts";
import { openSketcher } from "./sketching.ts";
import { openStore } from "./store.ts";
import type { Written } from "./store.ts";
import { stringsFor } from "./strings/index.ts";
import type { Strings } from "./strings/index.ts";
import { asideOf, stepOf, wayOf } from "./steps.ts";
import { hasRepository, keepSynced, lacks, sharedAt, syncNow, watchShared } from "./sync.ts";
import { allUnder, prioritiesOf, spotOf, treeOf } from "./tree.ts";

export const ADDRESS = "127.0.0.1";
const LARGEST = 16_384; // of a request: a note, or an id, a step and two tasks, whose names can be long, are less
const BEAT = 30_000; // ms: what goes between cuts a connection that says nothing for about two minutes
const UNDOABLE = 20; // changes that can still be taken back: the page offers it for a few seconds only
const SENT = 20; // the last sessions that were started from a phone, which may ask for the same one again
const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webmanifest": "application/manifest+json",
  ".woff2": "font/woff2",
};

export const addressOf = (host: string, port: number): string => `http://${host}:${port}`;

const answer = (response: ServerResponse, status: number, json?: unknown): void => {
  response.writeHead(status, { ...HEADERS, "content-type": "application/json" });
  response.end(json === undefined ? "" : JSON.stringify(json));
};

const leadTo = (response: ServerResponse, location: string): void => {
  response.writeHead(302, { ...HEADERS, location }).end();
};

// The first of these files that is there.
function sendFile(response: ServerResponse, ...files: AbsolutePath[]): void {
  const [file, ...others] = files;
  if (file === undefined) return answer(response, 404);
  let content: Buffer;
  try {
    content = readFileSync(file);
  } catch (error) {
    if (isMissing(error) || codeOf(error) === "EISDIR") return sendFile(response, ...others);
    throw error;
  }
  const type = TYPES[extname(file)] ?? "application/octet-stream";
  response.writeHead(200, { ...HEADERS, "content-type": type }).end(content);
}

// What a request brings, null when it is more than we take or isn't JSON.
async function bodyOf(request: IncomingMessage, largest = LARGEST): Promise<unknown> {
  let text = "";
  for await (const chunk of request.setEncoding("utf8")) {
    // a letter can be in two parts of a long note
    text += String(chunk);
    if (text.length > largest) return null;
  }
  try {
    return JSON.parse(text);
  } catch {
    return null; // not JSON
  }
}

// Where a card is to go: one of the two is given, not both.
function destinationIn({ parent, project }: Record<string, unknown>): Destination | null {
  if (isText(parent)) return project === undefined ? { parent } : null;
  return parent === undefined && (project === null || isText(project)) ? { project } : null;
}

// Where a task is to go: in a step or in none, or else on another card.
function taskDestinationIn({
  step,
  before,
  other,
}: Record<string, unknown>): TaskDestination | null {
  if (isText(other)) return step === undefined && before === undefined ? { card: other } : null;
  const isIn = step === null || isText(step),
    isBefore = before === null || isText(before);
  return other === undefined && isIn && isBefore ? { of: step, before } : null;
}

// The same for a note, which can also go on a card.
function noteDestinationIn({ card, ...where }: Record<string, unknown>): NoteDestination | null {
  if (card === undefined) return destinationIn(where);
  const isAlone = where["project"] === undefined && where["parent"] === undefined;
  return isText(card) && isAlone ? { card } : null;
}

// A note as the page had it, to the letter.
function notedFrom(json: unknown): Noted | null {
  const { date, text } = fieldsOf(json);
  return isText(date) && (date === "" || isDay(date)) && isText(text) ? { date, text } : null;
}

// Something went wrong that has no answer of its own.
function fail(response: ServerResponse, error: unknown, { panel }: Strings): void {
  if (response.headersSent) response.end();
  else answer(response, 500, { ok: false, said: panel.failed(messageOf(error)) });
}

const nameIn = (what: Tickable): string => ("step" in what ? what.step : what.task);
const replyOf = (shown: Shown): Reply =>
  shown.ok
    ? { ok: shown.trouble === null, said: shown.trouble ?? shown.said }
    : { ok: false, said: shown.why };

// The same id each time for the same text, in the form that Claude Code takes: a UUID made from a name (RFC 9562, version 5).
function idFrom(text: string): string {
  const bytes = createHash("sha1").update(text).digest().subarray(0, 16);
  bytes.writeUInt8((bytes.readUInt8(6) & 0x0f) | 0x50, 6);
  bytes.writeUInt8((bytes.readUInt8(8) & 0x3f) | 0x80, 8);
  return bytes.toString("hex").replace(/^(.{8})(.{4})(.{4})(.{4})/, "$1-$2-$3-$4-");
}

// What answers for one notebook, to a page of this computer or to a phone, which goes by what its settings say now.
type From = "here" | Phone;
type Serving = {
  handle: (request: IncomingMessage, response: ServerResponse, from: From) => Promise<void>;
  handleMachine: (request: IncomingMessage, response: ServerResponse) => Promise<void>;
  isTold: () => boolean; // whether another machine says when it has sent something to the repository
  close: () => void;
};
// `served` tells which notebooks there are now: the person can add one, or take one away, at any time.
export type ServerOptions = {
  served: () => Served[];
  page: AbsolutePath;
  port: number;
  beat?: number;
};
export type Server = { close: () => void };

// What depends on the settings: the words, and what writes the name of the machine.
function furnish(notebook: Notebook, opening: Opening) {
  const strings = stringsFor(notebook.lang),
    store = openStore(notebook),
    tabs = createTabs({ notebook, store, strings: strings.panel, bringForward, opening });
  return { notebook, strings, store, filer: createFiler(notebook, store), tabs };
}

// Whether the machines of a notebook tell one another what is open on them.
const isRelayed = ({ relay, phone }: Notebook): boolean =>
  relay !== null || phone?.machines === true;
// What goes to the other machines through the repository.
function sharedIn(news: News): string | null {
  if (!news.ok) return null;
  const { cards, projects, proposals, claims, sketches, order, threadOrder } = news.snapshot;
  return JSON.stringify([cards, projects, proposals, claims, sketches, order, threadOrder]);
}
const SOON = 1_500; // ms: what the person does next goes along

type Serves = Required<Omit<ServerOptions, "port">>;
function serve(opened: Notebook, { served, page, beat }: Serves): Serving {
  const opening = nothingOpening(),
    others = openOthers(() => notebook.machine);
  let link: Link | null = null; // with the relay, for a machine that has one
  let { notebook, strings, store, filer, tabs } = furnish(opened, opening);
  // The page changes the settings, and so may the person, in the file.
  function current(): Followed {
    const now = upToDate(notebook);
    if (now !== notebook) ({ notebook, strings, store, filer, tabs } = furnish(now, opening));
    // The page goes there, unless it would find another notebook.
    const host = sameAddress(notebook, served()) ? null : hostOf(notebook);
    const relayTrouble = link?.trouble() ?? null;
    return { notebook, host, store, tabs, strings: strings.panel, others, relayTrouble };
  }
  // What Claude puts in order, whatever the settings become meanwhile.
  const sketcher = openSketcher(
    () => ({ notebook, store, folderOf: tabs.folderOf }),
    () => live.refresh(),
  );
  const started = randomUUID(), // a page that comes back to another server than its own loads again
    pages = new Set<ServerResponse>(),
    phones = new Set<ServerResponse>(),
    machines = new Set<ServerResponse>(),
    showing = new Map<string, Promise<Reply>>(), // by the id of the session
    resuming = new Map<string, Promise<Reply>>(); // the same, from a phone
  let changes = 0, // how many times something new was told
    couldStart = opened.phone?.sessions === true; // what the phones were told of it
  const etagNow = (): string => `"${started} ${changes}"`;
  const tellPhones = (): void => {
    for (const open of phones) open.write(`data: ${etagNow()}\n\n`);
  };
  const live = follow(current, (news) => {
    changes += 1;
    for (const open of pages) open.write(`data: ${news}\n\n`);
    tellPhones();
    if (!isRelayed(notebook)) return;
    tellMachines();
    const now = sharedIn(live.news());
    if (now !== null && now !== shared) syncSoon();
    shared = now ?? shared;
  });
  let shared = sharedIn(live.news());
  sketcher.goOn();

  const ourWord = (): Word => ({
    machine: notebook.machine,
    at: sharedAt(notebook.home),
    open: openHere(live.news()),
  });
  // The relay hands on what each of the others said, and a machine only says what is its own.
  const allWords = (): string => JSON.stringify([ourWord(), ...others.words()]);
  let lastTold = "";
  function tellMachines(): void {
    const words = link ? JSON.stringify(ourWord()) : allWords();
    if (words === lastTold) return;
    lastTold = words;
    link?.tell();
    for (const open of machines) open.write(`data: ${words}\n\n`);
  }
  // Another machine has just said this.
  function hear(words: Word[]): void {
    if (link) others.hearAll(words);
    else words.forEach(others.hear);
    live.refresh();
    if (!link) tellMachines();
    if (notebook.sync === "on") void catchUp(words).catch(() => {}); // git isn't there: what synchronizes says so
  }
  async function catchUp(words: Word[]): Promise<void> {
    for (const { at } of words)
      if (at !== null && (await lacks(notebook.home, at))) return syncSoon();
  }
  // The cards have changed, here or there.
  let toSync: NodeJS.Timeout | undefined;
  function syncSoon(): void {
    clearTimeout(toSync);
    if (notebook.sync === "on" && !isOver) toSync = setTimeout(() => void syncHere(), SOON);
  }
  async function syncHere(): Promise<void> {
    await syncNow(notebook).catch(() => {}); // it is kept, for the pages to say
    if (isOver) return;
    live.refresh();
    tellMachines();
  }
  let isOver = false,
    unwatch = (): void => {};
  function watchAnew(): void {
    unwatch();
    unwatch = watchShared(opened.home, tellMachines);
  }
  if (isRelayed(opened)) watchAnew();
  if (opened.relay !== null) link = joinRelay({ relay: opened.relay, word: ourWord, hear });

  const beating = setInterval(() => {
    tellPhones();
    if (!isRelayed(opened)) return;
    watchAnew();
    tellMachines();
    for (const open of machines) open.write(`data: ${allWords()}\n\n`);
  }, beat);
  function keepOpen(response: ServerResponse, among: Set<ServerResponse>, first: string): void {
    response.writeHead(200, { ...HEADERS, "content-type": "text/event-stream" });
    response.write(`${first}\n\n`);
    among.add(response);
    response.on("close", () => among.delete(response));
  }

  // Does something with a session that a page names, on the card that it names.
  type Act = (card: Card, session: Session) => Promise<Reply>;
  async function withSession(cardId: unknown, sessionId: unknown, act: Act): Promise<Reply> {
    const card = store.load().find(({ id }) => id === cardId),
      session = card?.sessions.find(({ id }) => id === sessionId);
    return card && session ? act(card, session) : { ok: false, said: strings.web.notThere };
  }
  // Asked again before it is done, it is still the same.
  function once(among: Map<string, Promise<Reply>>, id: string, act: () => Promise<Reply>) {
    const asked = among.get(id) ?? act().finally(() => among.delete(id));
    among.set(id, asked);
    return asked;
  }
  const showOnce = (cardId: unknown, sessionId: unknown): Promise<Reply> =>
    once(showing, String(sessionId), () =>
      withSession(cardId, sessionId, async (card, session) =>
        replyOf(await tabs.show(card, session)),
      ).catch((error) => ({ ok: false, said: strings.panel.failed(messageOf(error)) })),
    );
  const resumeOnce = (cardId: string, sessionId: string): Promise<Reply> =>
    once(resuming, sessionId, () =>
      withSession(cardId, sessionId, tabs.resume).catch((error) => {
        console.error(messageOf(error)); // it can name a folder, which a phone isn't told
        return { ok: false, said: strings.panel.notStarted(notebook.machine) };
      }),
    );

  // Opens a tab for a card: a session that starts from it, or the person's editor. What the session has in its prompt,
  // and where the card is, are for us to say: the page only names the card, and the session that it saw open there.
  async function start(cardId: string, sessionId: unknown): Promise<Reply> {
    const card = store.load().find(({ id }) => id === cardId),
      there = card?.sessions.find(({ id }) => id === sessionId) ?? null;
    return card
      ? replyOf(await tabs.start(card, { there }))
      : { ok: false, said: strings.web.noCard };
  }
  async function edit(cardId: string): Promise<Reply> {
    const card = store.load().find(({ id }) => id === cardId);
    return card ? replyOf(await tabs.edit(card)) : { ok: false, said: strings.web.noCard };
  }

  // Starts a session from a phone, with what the person sent. The answer may be lost on the way: asked again for the same,
  // which `at` tells from another, it is still the same session.
  // Its id comes from what was asked, and its card keeps it: that holds when the server was started again meanwhile.
  async function send(cardId: string, prompt: string, id: string): Promise<Reply> {
    const card = store.load().find((one) => one.id === cardId);
    return card ? tabs.send(card, prompt, id) : { ok: false, said: strings.web.noCard };
  }
  const sent = new Map<string, Promise<Reply>>(); // by that id, for two that come together
  function sendOnce(cardId: string, prompt: string, at: number): Promise<Reply> {
    const id = idFrom(JSON.stringify([notebook.home, cardId, at, prompt])),
      already = sent.get(id);
    if (already) return already;
    const asked = send(cardId, prompt, id)
      .catch((error) => {
        console.error(messageOf(error)); // it can name a folder, which a phone isn't told
        return { ok: false, said: strings.panel.notStarted(notebook.machine) };
      })
      .then((reply) => {
        if (!reply.ok) sent.delete(id); // nothing has started: it can be tried again
        return reply;
      });
    const [oldest] = sent.keys();
    if (sent.size >= SENT && oldest !== undefined) sent.delete(oldest);
    sent.set(id, asked);
    return asked;
  }

  // A project goes before another, or last.
  function place(project: string, before: string | null): Reply {
    try {
      store.placeProject(project, before);
      return { ok: true, said: "" };
    } catch (error) {
      return { ok: false, said: strings.web.notPlaced(messageOf(error)) };
    }
  }

  // How to take back what was changed, by an id of its own, the oldest first.
  const undoable = new Map<string, () => void>();
  function keep(takeBack: () => void): string {
    const id = randomUUID(),
      [oldest] = undoable.keys();
    if (undoable.size >= UNDOABLE && oldest !== undefined) undoable.delete(oldest);
    undoable.set(id, takeBack);
    return id;
  }
  function undo(id: string): Reply {
    const takeBack = undoable.get(id);
    if (!takeBack) return { ok: false, said: strings.web.tooLate };
    try {
      takeBack();
      undoable.delete(id);
      return { ok: true, said: strings.web.undone };
    } catch (error) {
      return { ok: false, said: strings.web.notUndone(messageOf(error)) };
    }
  }

  // What the page changes on a card, only on one of the notebook: what is ticked, and the lines at its top, which can
  // be taken back.
  // `putBack` takes back what isn't on a card, when it was there too: it fails when it can't, and nothing is taken back then.
  type Done = { said: string; written?: Written[]; putBack?: () => void };
  function change(id: string, act: (card: Card, cards: Card[]) => Done): Reply {
    try {
      const cards = store.load(),
        card = cards.find((one) => one.id === id);
      if (!card) return { ok: false, said: strings.web.noCard };
      const { said, written, putBack } = act(card, cards);
      if (!written) return { ok: true, said };
      const takeBack = (): void => {
        putBack?.();
        store.undo(written);
      };
      return { ok: true, said, undo: keep(takeBack) };
    } catch (error) {
      return { ok: false, said: strings.web.notChanged(messageOf(error)) };
    }
  }
  const tick = (id: string, what: Tickable, done: boolean): Reply =>
    change(id, () => {
      store.tick(id, what, done);
      const isHidden = "task" in what && done; // it is no longer in sight
      return { said: isHidden ? strings.web.ticked(what.task) : "" };
    });
  // The person says that a step or a task isn't as a model said: it is still to do, or still matters.
  function refuse(id: string, what: Tickable): Reply {
    try {
      const takeBack = store.refuse(id, what);
      return {
        ok: true,
        said: strings.web.isRefused(nameIn(what)),
        undo: keep(takeBack),
      };
    } catch (error) {
      return { ok: false, said: strings.web.notChanged(messageOf(error)) };
    }
  }
  // What was put before another in the same step says it by itself.
  const moveTask = (id: string, what: TaskAt, to: TaskDestination): Reply =>
    change(id, ({ steps }, cards) => {
      const written = store.moveTask(id, what, to);
      if ("card" in to) {
        const title = cards.find((card) => card.id === to.card)?.title ?? to.card;
        return { written, said: strings.web.taskGiven(what.task, title) };
      }
      const step = steps.find((one) => keyOf(one) === to.of)?.name || to.of;
      return { written, said: to.of === what.of ? "" : strings.web.taskMoved(what.task, step) };
    });
  const makeThread = (id: string, name: string, isApart: boolean): Reply =>
    change(id, ({ steps }) => {
      const written = store.makeThread(id, name, isApart),
        tasks = steps.find((step) => step.name === name && !step.done)?.tasks.todo ?? [];
      return { written, said: strings.web.stepIsThread(name, tasks.length, isApart) };
    });
  // A step goes by the thread that it became, which goes on.
  const setAside = (id: string, what: Tickable): Reply =>
    change(id, (card, cards) => {
      const written = store.setAside(id, what);
      if ("task" in what) return { written, said: strings.web.isAside(what.task, 0) };
      const step = stepOf(wayOf(card, cards), what.step),
        name = step?.name ?? what.step;
      return {
        written,
        said: step?.card
          ? strings.web.isApart(name)
          : strings.web.isAside(name, step?.tasks.todo.length ?? 0),
      };
    });
  const putBack = (id: string, what: Tickable): Reply =>
    change(id, (card, cards) => {
      const written = store.putBack(id, what),
        step = "step" in what && asideOf(card, cards).find((one) => keyOf(one) === what.step);
      return { written, said: strings.web.isBack(step ? step.name : nameIn(what)) };
    });
  // How many threads go on under one that no longer does.
  const leftUnder = (cards: Card[], id: string): number =>
    allUnder(cards, id).filter((card) => !isClosed(card)).length;
  const setStatus = (id: string, status: Decision): Reply =>
    change(id, ({ title, status: before }, cards) => {
      const written = status === "active" ? store.goOn(id) : store.setStatus(id, status),
        left = leftUnder(cards, id);
      return { written, said: strings.web.now[status](title, left, before === "idea") };
    });
  const finishIn = (id: string, other: string): Reply =>
    change(id, ({ title }, cards) => {
      const written = store.finishIn(id, other),
        name = cards.find((card) => card.id === other)?.title ?? other;
      return { written, said: strings.web.nowDoneIn(title, name, leftUnder(cards, id)) };
    });

  // The title of the thread or of the project where one goes, null for no project.
  function nameOf(to: Destination): string | null {
    if ("parent" in to)
      return store.load().find((card) => card.id === to.parent)?.title ?? to.parent;
    return store.loadProjects().find((one) => one.id === to.project)?.title ?? to.project;
  }
  // Among those that are there, `before` is the one that it goes before, null for the last place, and undefined to be a new one.
  const move = (id: string, to: Destination, before?: string | null): Reply =>
    change(id, ({ title }, cards) => {
      const spot = spotOf(treeOf(cards, store.loadProjects()), id),
        parent = spot?.above.at(-1)?.id;
      const isThere =
        "parent" in to
          ? parent === to.parent
          : parent === undefined && (spot?.project?.id ?? null) === to.project;
      // Nothing is written on the card of one that only changes place.
      const written = isThere ? [] : store.move(id, to),
        putBack = store.arrange(id, before === undefined ? null : { before }),
        name = nameOf(to);
      if (isThere) return { written, putBack, said: strings.web.reordered(title) };
      const said =
        "parent" in to
          ? strings.web.movedUnder(title, name ?? to.parent)
          : strings.web.movedToRoot(title, name);
      return { written, putBack, said };
    });
  // It goes beside the other one, which it waits for, or which waits for it.
  const linkTo = (id: string, other: string, as: "after" | "before"): Reply =>
    change(id, ({ title }, cards) => {
      const written = store.link(id, other, as),
        putBack = store.arrange(id, as === "after" ? { after: other } : { before: other }),
        name = cards.find((card) => card.id === other)?.title ?? other;
      return { written, putBack, said: strings.web.linked[as](title, name) };
    });
  function noteIdea(title: string, to: Destination, type: Type | null): Reply {
    try {
      const made = store.noteIdea(title, to, type),
        said = strings.web.noted("parent" in to, nameOf(to));
      return { ok: true, said, undo: keep(() => store.undo(made)) };
    } catch (error) {
      return { ok: false, said: strings.web.notNoted(messageOf(error)) };
    }
  }

  // What the person noted, maybe hours ago, without a network. Where it was to go may be gone since: it is then an idea in no
  // project, for them to put elsewhere, rather than lost. Claude puts an idea in order if they want it to.
  type Noting = { to: NoteDestination; date: unknown; tried: string[] } & Record<
    "type",
    Type | null
  >;
  function note(text: string, { to, date, tried, type }: Noting, isSketched: boolean): Reply {
    try {
      const day = isText(date) && isDay(date) && date < today() ? date : today(),
        cards = store.load();
      const isThere =
        "card" in to || "parent" in to
          ? cards.some(({ id }) => id === ("card" in to ? to.card : to.parent))
          : to.project === null ||
            treeOf(cards, store.loadProjects()).some(({ project }) => project?.id === to.project);
      const where = isThere ? to : { project: null },
        written = store.note({ date: day, text }, where, { tried, type }),
        idea = "card" in where ? undefined : written[0]?.id;
      if (isSketched && idea !== undefined) sketcher.ask(idea, "");
      const takeBack = (): void => {
        store.undo(written);
        if (idea !== undefined) sketcher.leave(idea);
      };
      return {
        ok: true,
        said: isThere ? "" : strings.web.notedApart,
        ...(written.length > 0 && { undo: keep(takeBack) }),
      };
    } catch (error) {
      return { ok: false, said: strings.web.notNoted(messageOf(error)) };
    }
  }
  function changeNote(id: string, was: Noted, now: string | null): Reply {
    try {
      if (!store.load().some((card) => card.id === id))
        return { ok: false, said: strings.web.noCard };
      const written = store.changeNote(id, was, now);
      if (!written) return { ok: false, said: strings.web.noteChanged };
      return {
        ...{ ok: true, said: "" },
        ...(written.length > 0 && { undo: keep(() => store.undo(written)) }),
      };
    } catch (error) {
      return { ok: false, said: strings.web.notChanged(messageOf(error)) };
    }
  }
  // Claude puts a card in order, in the background. What it proposes changes nothing on the card until the person agrees.
  const sketch = (id: string, wish: string): Reply =>
    change(id, (card) => {
      if (!canSketch(card)) throw new Error(strings.web.hasPlan);
      sketcher.ask(id, wish);
      return { said: "" }; // the card says so
    });
  // `at` says which one the person has read. `dropped` are the steps that they don't want or, for an epic, the threads.
  const keepSketch = (id: string, at: string, dropped: unknown[]): Reply =>
    change(id, ({ title }) => {
      const kept = store.sketches.load().get(id);
      if (kept?.is !== "ready" || kept.at !== at) throw new Error(strings.web.otherSketch);
      const isKept = (_: unknown, n: number): boolean => !dropped.includes(n),
        { steps, threads } = kept.sketch,
        wanted = { steps: steps.filter(isKept), threads: threads.filter(isKept) };
      const written = store.putSketch(id, { ...kept.sketch, ...wanted }),
        restore = sketcher.leave(id);
      return {
        said: strings.web.sketchKept(title, wanted.threads.length),
        written: [],
        putBack() {
          store.undo(written);
          restore();
        },
      };
    });
  const leaveSketch = (id: string): Reply =>
    change(id, ({ title }) => ({
      ...{ said: strings.web.sketchLeft(title), written: [] },
      putBack: sketcher.leave(id),
    }));
  const attach = (id: string, other: string): Reply =>
    change(id, ({ title }, cards) => ({
      written: store.attach(id, other),
      said: strings.web.attached(title, cards.find((card) => card.id === other)?.title ?? other),
    }));

  // What the person says of a session that a model wasn't sure of. The page only names it: what is written is what was
  // proposed.
  function settle(
    id: string,
    act: (proposal: Proposal) => { said: string; takeBack: () => void },
  ): Reply {
    try {
      const proposal = store.loadProposals().find(({ session }) => session.id === id);
      if (!proposal) return { ok: false, said: strings.web.noProposal };
      const { said, takeBack } = act(proposal);
      return { ok: true, said, undo: keep(takeBack) };
    } catch (error) {
      return { ok: false, said: strings.web.notFiled(messageOf(error)) };
    }
  }
  // On the card given, or on a new one.
  function file(id: string, cardId: string | null): Reply {
    const card = store.load().find((one) => one.id === cardId);
    if (cardId !== null && !card) return { ok: false, said: strings.web.noCard };
    return settle(id, ({ session, title, question, to }) => {
      const written = card
        ? filer.join(card, session)
        : [filer.start({ title, question, to }, session)];
      return {
        said: card ? strings.web.joined(card.title) : strings.web.isThread(title),
        takeBack: () => store.undo(written),
      };
    });
  }
  const leaveOut = (id: string): Reply =>
    settle(id, ({ title }) => {
      store.leaveOut(id, true);
      return { said: strings.web.leftOut(title), takeBack: () => store.leaveOut(id, false) };
    });

  const setPriority = (id: string, place: Priority | null): Reply =>
    change(id, (card, cards) => {
      const had = place === null ? null : prioritiesOf(cards)[place - 1],
        before = had && had.id !== id ? had.title : null;
      return {
        written: store.setPriority(id, place),
        said: strings.cli.placed(card.title, place, before),
      };
    });

  // It shows by itself: the pages are told before this one has its answer.
  function changeSettings(changes: Partial<Settings>): Reply {
    try {
      const next = { ...notebook, ...changes };
      if (changes.name !== undefined && sameAddress(next, served()))
        return { ok: false, said: strings.web.addressTaken(hostOf(next)) };
      if (changes.sync === "on" && !hasRepository(notebook))
        return { ok: false, said: strings.panel.withoutRepository(shorten(notebook.home)) };
      saveSettings(notebook, changes);
      live.refresh();
      // At once the first time, for what is wrong with the repository to show now. It is in what the page is told.
      if (changes.sync === "on")
        void syncNow(next)
          .catch(() => {})
          .finally(live.refresh);
      return { ok: true, said: "" };
    } catch (error) {
      return { ok: false, said: strings.web.notSaved(messageOf(error)) };
    }
  }

  const setType = (id: string, type: Type | null): Reply =>
    change(id, ({ title }) => ({
      written: store.setType(id, type),
      said: strings.cli.typed(title, type),
    }));

  // The pages are told before the one that asked has its answer: a phone asks what there is right after.
  function told(reply: Reply): Reply {
    if (reply.ok) live.refresh();
    return reply;
  }

  async function handle(
    request: IncomingMessage,
    response: ServerResponse,
    from: From,
  ): Promise<void> {
    const { method = "GET" } = request,
      { pathname } = new URL(request.url ?? "/", addressOf(ADDRESS, 0)),
      asset = /^\/assets\/([\w-][\w.-]*)$/.exec(pathname)?.[1],
      ofPhone = /^\/phone\/((?:assets\/)?[\w-][\w.-]*)?$/.exec(pathname);
    const isPhone = from !== "here",
      starts = isPhone && from.sessions,
      isOffered = isPhone
        ? isForPhone(method, pathname, from)
        : !STARTS.has(`${method} ${pathname}`);
    // Nothing else tells the phones that they can start sessions from now on, or no longer.
    if (isPhone && starts !== couldStart) {
      couldStart = starts;
      changes += 1;
    }
    if (!isOffered) return answer(response, 404);
    if (request.method !== "GET" && request.headers[SHOWS] !== shownAs(shorten(notebook.home)))
      return answer(response, 409, { ok: false, said: strings.web.notThisOne });
    switch (`${method} ${pathname}`) {
      case "GET /":
        if (isPhone) return leadTo(response, "/phone/");
        return sendFile(response, inside(page, "index.html"));
      // The second is for a page that the phone keeps: going there has the program in front ask who is there again.
      case "GET /phone":
      case "GET /phone/sign-in":
        return leadTo(response, "/phone/");
      case `GET /${ICON}`:
        return sendFile(response, inside(notebook.home, ICON), inside(page, ICON));
      case "GET /api/notebook":
        return answer(response, 200, { home: notebook.home });
      case "GET /api/events":
        return keepOpen(response, pages, `id: ${started}\ndata: ${live.now()}`);
      // The page of the phone is only told that there is something new, and asks for it below: the program in front then sees
      // who asks, each time. It is told again when nothing is new, to know that the connection still holds.
      case "GET /phone/events":
        return keepOpen(response, phones, `data: ${etagNow()}`);
      // For a page that is out of sight, which holds no connection: it asks from time to time, and says what it has already.
      // The page of the phone asks the same, and is told less.
      case "GET /api/news":
      case "GET /phone/news": {
        const etag = etagNow(),
          isKnown = request.headers["if-none-match"]?.replace(/^W\//, "") === etag; // what compresses it says so
        response.writeHead(isKnown ? 304 : 200, {
          ...HEADERS,
          etag,
          "content-type": "application/json",
        });
        if (isKnown) return void response.end();
        const news =
          pathname === "/api/news" ? live.now() : JSON.stringify(forPhone(live.news(), starts));
        response.end(`{"server":"${started}","news":${news}}`);
        return;
      }
      case "POST /api/show": {
        const { card, session } = fieldsOf(await bodyOf(request));
        return answer(response, 200, await showOnce(card, session));
      }
      case "POST /api/start":
      case "POST /api/edit": {
        const { card, session } = fieldsOf(await bodyOf(request));
        if (!isText(card)) return answer(response, 400);
        const isEdit = pathname === "/api/edit";
        return answer(response, 200, await (isEdit ? edit(card) : start(card, session)));
      }
      case "POST /api/prepare": {
        const { card: id } = fieldsOf(await bodyOf(request)),
          card = store.load().find((one) => one.id === id);
        if (!card) return answer(response, 200, { ok: false, said: strings.web.noCard });
        return answer(response, 200, tabs.prepare(card));
      }
      case "POST /api/send": {
        const { card, prompt: typed, at } = fieldsOf(await bodyOf(request)),
          prompt = isText(typed) ? promptIn(typed) : "";
        if (!isText(card) || !prompt || typeof at !== "number") return answer(response, 400);
        return answer(response, 200, told(await sendOnce(card, prompt, at)));
      }
      case "POST /api/resume": {
        const { card, session } = fieldsOf(await bodyOf(request));
        if (!isText(card) || !isText(session)) return answer(response, 400);
        return answer(response, 200, told(await resumeOnce(card, session)));
      }
      case "POST /api/order": {
        const { project, before } = fieldsOf(await bodyOf(request));
        if (!isText(project) || !(before === null || isText(before))) return answer(response, 400);
        return answer(response, 200, place(project, before));
      }
      case "POST /api/tick": {
        const { card, done, ...named } = fieldsOf(await bodyOf(request)),
          what = tickableIn(named);
        if (!isText(card) || !what || typeof done !== "boolean") return answer(response, 400);
        return answer(response, 200, told(tick(card, what, done)));
      }
      case "POST /api/refuse": {
        const { card, ...named } = fieldsOf(await bodyOf(request)),
          what = tickableIn(named);
        if (!isText(card) || !what) return answer(response, 400);
        return answer(response, 200, told(refuse(card, what)));
      }
      case "POST /api/aside": {
        const { card, ...named } = fieldsOf(await bodyOf(request)),
          what = tickableIn(named);
        if (!isText(card) || !what) return answer(response, 400);
        return answer(response, 200, told(setAside(card, what)));
      }
      case "POST /api/back": {
        const { card, ...named } = fieldsOf(await bodyOf(request)),
          what = tickableIn(named);
        if (!isText(card) || !what) return answer(response, 400);
        return answer(response, 200, putBack(card, what));
      }
      case "POST /api/task": {
        const { card, task, of, ...where } = fieldsOf(await bodyOf(request)),
          to = taskDestinationIn(where);
        if (!isText(card) || !isText(task) || !to) return answer(response, 400);
        return answer(response, 200, moveTask(card, { task, of: isText(of) ? of : null }, to));
      }
      case "POST /api/thread": {
        const { card, step, apart = false } = fieldsOf(await bodyOf(request));
        if (!isText(card) || !isText(step) || typeof apart !== "boolean")
          return answer(response, 400);
        return answer(response, 200, makeThread(card, step, apart));
      }
      case "POST /api/status": {
        const { card, status, doneIn } = fieldsOf(await bodyOf(request));
        if (!isText(card) || !isDecision(status)) return answer(response, 400);
        if (doneIn === undefined) return answer(response, 200, told(setStatus(card, status)));
        if (!isText(doneIn) || status !== "done") return answer(response, 400);
        return answer(response, 200, told(finishIn(card, doneIn)));
      }
      case "POST /api/move": {
        const { card, before, ...where } = fieldsOf(await bodyOf(request)),
          to = destinationIn(where);
        if (!isText(card) || !to) return answer(response, 400);
        if (!(before === undefined || before === null || isText(before)))
          return answer(response, 400);
        return answer(response, 200, told(move(card, to, before)));
      }
      case "POST /api/link": {
        const { card, to, as } = fieldsOf(await bodyOf(request));
        if (!isText(card) || !isText(to) || (as !== "after" && as !== "before"))
          return answer(response, 400);
        return answer(response, 200, told(linkTo(card, to, as)));
      }
      case "POST /api/note": {
        // the note, and what it said each time that it was sent before without an answer
        const body = await bodyOf(request, (1 + MOST_TRIED) * LARGEST),
          { text: typed, date, tried, type = null, sketch: isWanted, ...where } = fieldsOf(body),
          text = isText(typed) && typed.length <= LARGEST ? noteIn(typed) : "",
          before = listOf(tried).filter(isText).slice(0, MOST_TRIED),
          to = noteDestinationIn(where);
        if (!text || !to || !(type === null || isType(type))) return answer(response, 400);
        const isSketched = isWanted === true && (!isPhone || starts);
        return answer(
          response,
          200,
          told(note(text, { to, date, tried: before, type }, isSketched)),
        );
      }
      case "POST /api/sketch": {
        const { card, wish } = fieldsOf(await bodyOf(request));
        if (!isText(card)) return answer(response, 400);
        return answer(response, 200, told(sketch(card, isText(wish) ? noteIn(wish) : "")));
      }
      case "POST /api/sketch/keep": {
        const { card, at, dropped } = fieldsOf(await bodyOf(request));
        if (!isText(card) || !isText(at)) return answer(response, 400);
        return answer(response, 200, told(keepSketch(card, at, listOf(dropped))));
      }
      case "POST /api/sketch/leave": {
        const { card } = fieldsOf(await bodyOf(request));
        return isText(card)
          ? answer(response, 200, told(leaveSketch(card)))
          : answer(response, 400);
      }
      case "POST /api/rewrite": {
        // the note is there twice: as it was, and as it is to be
        const { card, was: seen, text } = fieldsOf(await bodyOf(request, 2 * LARGEST)),
          was = notedFrom(seen),
          now = isText(text) ? noteIn(text) : null;
        if (!isText(card) || !was || !(text === null || now)) return answer(response, 400);
        return answer(response, 200, told(changeNote(card, was, now)));
      }
      case "POST /api/attach": {
        const { card, to } = fieldsOf(await bodyOf(request));
        if (!isText(card) || !isText(to)) return answer(response, 400);
        return answer(response, 200, told(attach(card, to)));
      }
      case "POST /api/idea": {
        const { title: typed, type = null, ...where } = fieldsOf(await bodyOf(request)),
          title = isText(typed) ? oneLineOf(typed, LONGEST) : "",
          to = destinationIn(where);
        if (!title || !to || !(type === null || isType(type))) return answer(response, 400);
        return answer(response, 200, noteIdea(title, to, type));
      }
      case "POST /api/file": {
        const { session, card } = fieldsOf(await bodyOf(request));
        if (!isText(session) || !(card === null || isText(card))) return answer(response, 400);
        return answer(response, 200, file(session, card));
      }
      case "POST /api/leave": {
        const { session } = fieldsOf(await bodyOf(request));
        return isText(session) ? answer(response, 200, leaveOut(session)) : answer(response, 400);
      }
      case "POST /api/priority": {
        const { card, place: to } = fieldsOf(await bodyOf(request));
        if (!isText(card) || !(to === null || isPriority(to))) return answer(response, 400);
        return answer(response, 200, told(setPriority(card, to)));
      }
      case "POST /api/type": {
        const { card, type } = fieldsOf(await bodyOf(request));
        if (!isText(card) || !(type === null || isType(type))) return answer(response, 400);
        return answer(response, 200, told(setType(card, type)));
      }
      case "POST /api/settings": {
        const changes = changesIn(await bodyOf(request));
        return changes ? answer(response, 200, changeSettings(changes)) : answer(response, 400);
      }
      case "POST /api/undo": {
        const { change: id } = fieldsOf(await bodyOf(request));
        return isText(id) ? answer(response, 200, told(undo(id))) : answer(response, 400);
      }
    }
    if (method === "GET" && asset) return sendFile(response, inside(page, "assets", asset));
    if (method === "GET" && ofPhone)
      return sendFile(response, inside(page, "phone", ofPhone[1] ?? "index.html"));
    answer(response, 404);
  }

  return {
    handle: (request, response, from) =>
      handle(request, response, from).catch((error) => fail(response, error, strings)),
    async handleMachine(request, response) {
      if (request.method === "GET") return keepOpen(response, machines, `data: ${allWords()}`);
      const word = request.method === "POST" ? wordIn(await bodyOf(request)) : null;
      if (!word) return answer(response, 400);
      hear([word]);
      answer(response, 200);
    },
    isTold: () => link?.isUp() ?? machines.size > 0,
    close() {
      isOver = true;
      clearInterval(beating);
      clearTimeout(toSync);
      unwatch();
      sketcher.stop();
      link?.stop();
      live.stop();
    },
  };
}

const listening = (server: HttpServer, port: number, host: string): Promise<void> =>
  new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, resolve);
  });

// Rejects when the port is taken, with the code EADDRINUSE.
export async function openServer(options: ServerOptions): Promise<Server> {
  const { served, page, port, beat = BEAT } = options;
  const open = new Map<AbsolutePath, Serving>(), // by the folder of the notebook, from the first time that it is asked for
    ledTo = new Map<string, AbsolutePath>(); // the notebook that each name led to
  function servingOf(found: Served): Serving | null {
    const serving =
      open.get(found.home) ?? (found.ok ? serve(found.notebook, { served, page, beat }) : null);
    if (serving) open.set(found.home, serving);
    return serving;
  }
  // Another site can have its own name lead to this computer: only that of a notebook will do. A notebook that has just
  // changed its name keeps the one before, for the pages that are open there, unless another takes it. So does one whose
  // settings can't be read: its page says why.
  // When two have the same name, it goes on leading where it did.
  function servingAt(host: string): Serving | null {
    const all = served(),
      isLast = ({ home }: Served): boolean => home === ledTo.get(host),
      named = all.filter((one) => one.ok && hostOf(one.notebook) === host),
      found = named.find(isLast) ?? named[0] ?? all.find(isLast);
    const serving = found ? servingOf(found) : null;
    if (found && serving) ledTo.set(host, found.home);
    return serving;
  }
  async function handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const { host = "", origin } = request.headers,
      [name = "", ...rest] = host.split(":"),
      serving = rest.join(":") === String(port) ? servingAt(name) : null;
    // What asks for something to be done has to come from the page of that same notebook.
    const isOurs = request.method === "GET" || origin === `http://${host}`;
    if (!serving || !isOurs) return answer(response, 403);
    return serving.handle(request, response, "here");
  }
  // From a phone, a notebook is only at the address that its settings say, and none has that of another.
  const phones = served().flatMap((one) =>
      one.ok && one.notebook.phone ? [one.notebook.phone] : [],
    ),
    secret = phones.length ? phoneSecretOf() : "",
    relaySecret = phones.some(({ machines }) => machines) ? relaySecretOf() : null;
  async function handlePhone(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const { host, origin } = request.headers;
    for (const one of served()) {
      const phone = one.ok ? one.notebook.phone : null;
      if (!phone || new URL(phone.origin).host !== host) continue;
      // No browser asks for that, and nobody signs in there: the program in front lets it through as it comes.
      if (request.url === MACHINES) {
        if (!phone.machines || relaySecret === null || !isMachine(request.headers, relaySecret))
          break;
        return servingOf(one)?.handleMachine(request, response);
      }
      const isOurs = request.method === "GET" || origin === phone.origin;
      if (!isOurs || !isLetIn(request.headers, secret, phone)) break;
      return servingOf(one)?.handle(request, response, phone);
    }
    // Settings that can't be read, as while they are being written, don't say who it is for: on a 403, a phone forgets
    // what it has.
    answer(response, served().every(({ ok }) => ok) ? 403 : 503);
  }

  const serverFor = (handler: typeof handle): HttpServer =>
    createServer((request, response) => {
      handler(request, response).catch((error) => fail(response, error, stringsFor("en"))); // no notebook to have a language
    });
  const server = serverFor(handle),
    doors = new Map(phones.map((phone) => [`${phone.host}:${phone.port}`, phone]));
  const all = [server, ...[...doors].map(() => serverFor(handlePhone))];
  let stopSync = (): void => {};
  const close = (): void => {
    stopSync();
    for (const serving of open.values()) serving.close();
    for (const one of all) {
      one.close();
      one.closeAllConnections();
    }
  };
  await listening(server, port, ADDRESS);
  try {
    await Promise.all(
      [...doors].map(async ([name, door], n) => {
        const other = all[n + 1];
        // The caller knows what to say of its own port, and nothing of this one.
        if (other)
          await listening(other, door.port, door.host).catch((error) => {
            throw new Error(`${name}: ${messageOf(error)}`, { cause: error });
          });
      }),
    );
    // What is open here is told to the other machines whether or not a page is open. So is the rest kept the same there.
    for (const one of served()) if (one.ok && isRelayed(one.notebook)) servingOf(one);
  } catch (error) {
    close();
    throw error;
  }
  stopSync = keepSynced(served, { isTold: (home) => open.get(home)?.isTold() ?? false });
  return { close };
}
