// The server of the web interface, for one notebook. It can open sessions and change what the notebook holds, so
// it answers this computer only, a page of its own only, and takes nothing but the ids of a card, of a session and
// of a project, the names of steps and tasks that are on a card, the settings, each among a few but the name of the
// machine, and the title of an idea. These two texts are only ever written, on cards and in the settings: never a command
// nor a path.
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import type { IncomingMessage, ServerResponse } from "node:http";
import { readFileSync } from "node:fs";
import { extname } from "node:path";
import { createTabs, nothingOpening } from "./claude.ts";
import type { Opening, Shown } from "./claude.ts";
import { isClosed, isDecision, isPriority, keyOf, tickableIn } from "./card.ts";
import type {
  AbsolutePath,
  Card,
  Decision,
  Destination,
  Priority,
  Proposal,
  TaskAt,
  TaskDestination,
  Tickable,
} from "./card.ts";
import { codeOf, isMissing, messageOf } from "./errors.ts";
import { createFiler } from "./filing.ts";
import { fieldsOf, isText } from "./json.ts";
import { follow } from "./live.ts";
import type { Followed } from "./live.ts";
import { ICON, saveSettings, upToDate } from "./notebook.ts";
import type { Notebook } from "./notebook.ts";
import { inside } from "./paths.ts";
import { bringForward } from "./rex.ts";
import { changesIn, oneLineOf } from "./settings.ts";
import type { Settings } from "./settings.ts";
import { LONGEST } from "./snapshot.ts";
import type { Reply } from "./snapshot.ts";
import { openStore } from "./store.ts";
import type { Written } from "./store.ts";
import { stringsFor } from "./strings/index.ts";
import { asideOf, stepOf, wayOf } from "./steps.ts";
import { allUnder, prioritiesOf } from "./tree.ts";

const ADDRESS = "127.0.0.1";
const LARGEST = 16_384; // of a request: an id, a step and two tasks, whose names can be long, are less
const UNDOABLE = 20; // changes that can still be taken back: the page offers it for a few seconds only
const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
};
// The page runs nothing but its own files, and no other page can show it to have it clicked unseen.
const HEADERS = {
  "content-security-policy":
    "default-src 'self'; style-src 'self' 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  "cross-origin-resource-policy": "same-origin",
  "referrer-policy": "no-referrer",
  "x-content-type-options": "nosniff",
  "cache-control": "no-cache",
};

export const addressOf = (port: number): string => `http://${ADDRESS}:${port}`;

// What a request brings, null when it is more than we take or isn't JSON.
async function bodyOf(request: IncomingMessage): Promise<unknown> {
  let text = "";
  for await (const chunk of request) {
    text += String(chunk);
    if (text.length > LARGEST) return null;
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

const nameIn = (what: Tickable): string => ("step" in what ? what.step : what.task);
const replyOf = (shown: Shown): Reply =>
  shown.ok
    ? { ok: shown.trouble === null, said: shown.trouble ?? shown.said }
    : { ok: false, said: shown.why };

type Served = { notebook: Notebook; page: AbsolutePath; port: number };
export type Server = { address: string; close: () => void };

// What depends on the settings: the words, and what writes the name of the machine.
function furnish(notebook: Notebook, opening: Opening) {
  const strings = stringsFor(notebook.lang),
    store = openStore(notebook),
    tabs = createTabs({ notebook, store, strings: strings.panel, bringForward, opening });
  return { notebook, strings, store, filer: createFiler(notebook, store), tabs };
}

// Rejects when the port is taken, with the code EADDRINUSE.
export async function openServer({ notebook: opened, page, port }: Served): Promise<Server> {
  const opening = nothingOpening();
  let { notebook, strings, store, filer, tabs } = furnish(opened, opening);
  // The page changes the settings, and so may the person, in the file.
  function current(): Followed {
    const now = upToDate(notebook);
    if (now !== notebook) ({ notebook, strings, store, filer, tabs } = furnish(now, opening));
    return { notebook, store, tabs, strings: strings.panel };
  }
  const started = randomUUID(), // a page that comes back to another server than its own loads again
    pages = new Set<ServerResponse>(),
    showing = new Map<string, Promise<Reply>>(); // by the id of the session
  let changes = 0; // how many times something new was told
  const live = follow(current, (news) => {
    changes += 1;
    for (const open of pages) open.write(`data: ${news}\n\n`);
  });

  const answer = (response: ServerResponse, status: number, json?: unknown): void => {
    response.writeHead(status, { ...HEADERS, "content-type": "application/json" });
    response.end(json === undefined ? "" : JSON.stringify(json));
  };
  // Another site can have its own name lead to this address: only ours will do. And a request that asks for
  // something to be done has to come from our page.
  function isOurs({ headers, method }: IncomingMessage): boolean {
    const { host } = headers;
    return (
      (host === `${ADDRESS}:${port}` || host === `localhost:${port}`) &&
      (method === "GET" || headers.origin === `http://${host}`)
    );
  }

  async function show(cardId: unknown, sessionId: unknown): Promise<Reply> {
    const card = store.load().find(({ id }) => id === cardId),
      session = card?.sessions.find(({ id }) => id === sessionId);
    if (!card || !session) return { ok: false, said: strings.web.notThere };
    return replyOf(await tabs.show(card, session));
  }
  // Asked again before the tab is open, it is still the same tab.
  function showOnce(cardId: unknown, sessionId: unknown): Promise<Reply> {
    const id = String(sessionId),
      asked =
        showing.get(id) ??
        show(cardId, sessionId)
          .catch((error) => ({ ok: false, said: strings.panel.failed(messageOf(error)) }))
          .finally(() => showing.delete(id));
    showing.set(id, asked);
    return asked;
  }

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
  type Done = { said: string; written?: Written[] };
  function change(id: string, act: (card: Card, cards: Card[]) => Done): Reply {
    try {
      const cards = store.load(),
        card = cards.find((one) => one.id === id);
      if (!card) return { ok: false, said: strings.web.noCard };
      const { said, written } = act(card, cards);
      return { ok: true, said, ...(written && { undo: keep(() => store.undo(written)) }) };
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
  const move = (id: string, to: Destination): Reply =>
    change(id, ({ title }) => {
      const written = store.move(id, to),
        name = nameOf(to);
      const said =
        "parent" in to
          ? strings.web.movedUnder(title, name ?? to.parent)
          : strings.web.movedToRoot(title, name);
      return { written, said };
    });
  function noteIdea(title: string, to: Destination): Reply {
    try {
      const made = store.noteIdea(title, to),
        said = strings.web.noted("parent" in to, nameOf(to));
      return { ok: true, said, undo: keep(() => store.undo(made)) };
    } catch (error) {
      return { ok: false, said: strings.web.notNoted(messageOf(error)) };
    }
  }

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
      saveSettings(notebook, changes);
      live.refresh();
      return { ok: true, said: "" };
    } catch (error) {
      return { ok: false, said: strings.web.notSaved(messageOf(error)) };
    }
  }

  const setEpic = (id: string, epic: boolean): Reply =>
    change(id, ({ title }) => {
      const type = epic ? "epic" : null;
      return { written: store.setType(id, type), said: strings.cli.typed(title, type) };
    });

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

  async function handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
    if (!isOurs(request)) return answer(response, 403);
    const { pathname } = new URL(request.url ?? "/", addressOf(port)),
      asset = /^\/assets\/([\w-][\w.-]*)$/.exec(pathname)?.[1];
    switch (`${request.method} ${pathname}`) {
      case "GET /":
        return sendFile(response, inside(page, "index.html"));
      case `GET /${ICON}`:
        return sendFile(response, inside(notebook.home, ICON), inside(page, ICON));
      case "GET /api/notebook":
        return answer(response, 200, { home: notebook.home });
      case "GET /api/events":
        response.writeHead(200, { ...HEADERS, "content-type": "text/event-stream" });
        response.write(`id: ${started}\ndata: ${live.now()}\n\n`);
        pages.add(response);
        response.on("close", () => pages.delete(response));
        return;
      // For a page that is out of sight, which holds no connection: it asks from time to time, and says what it has already.
      case "GET /api/news": {
        const etag = `"${started} ${changes}"`,
          isKnown = request.headers["if-none-match"] === etag;
        response.writeHead(isKnown ? 304 : 200, {
          ...HEADERS,
          etag,
          "content-type": "application/json",
        });
        response.end(isKnown ? "" : `{"server":"${started}","news":${live.now()}}`);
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
      case "POST /api/order": {
        const { project, before } = fieldsOf(await bodyOf(request));
        if (!isText(project) || !(before === null || isText(before))) return answer(response, 400);
        return answer(response, 200, place(project, before));
      }
      case "POST /api/tick": {
        const { card, done, ...named } = fieldsOf(await bodyOf(request)),
          what = tickableIn(named);
        if (!isText(card) || !what || typeof done !== "boolean") return answer(response, 400);
        return answer(response, 200, tick(card, what, done));
      }
      case "POST /api/refuse": {
        const { card, ...named } = fieldsOf(await bodyOf(request)),
          what = tickableIn(named);
        if (!isText(card) || !what) return answer(response, 400);
        return answer(response, 200, refuse(card, what));
      }
      case "POST /api/aside": {
        const { card, ...named } = fieldsOf(await bodyOf(request)),
          what = tickableIn(named);
        if (!isText(card) || !what) return answer(response, 400);
        return answer(response, 200, setAside(card, what));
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
        if (doneIn === undefined) return answer(response, 200, setStatus(card, status));
        if (!isText(doneIn) || status !== "done") return answer(response, 400);
        return answer(response, 200, finishIn(card, doneIn));
      }
      case "POST /api/move": {
        const { card, ...where } = fieldsOf(await bodyOf(request)),
          to = destinationIn(where);
        if (!isText(card) || !to) return answer(response, 400);
        return answer(response, 200, move(card, to));
      }
      case "POST /api/idea": {
        const { title: typed, ...where } = fieldsOf(await bodyOf(request)),
          title = isText(typed) ? oneLineOf(typed, LONGEST) : "",
          to = destinationIn(where);
        if (!title || !to) return answer(response, 400);
        return answer(response, 200, noteIdea(title, to));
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
        return answer(response, 200, setPriority(card, to));
      }
      case "POST /api/epic": {
        const { card, epic } = fieldsOf(await bodyOf(request));
        if (!isText(card) || typeof epic !== "boolean") return answer(response, 400);
        return answer(response, 200, setEpic(card, epic));
      }
      case "POST /api/settings": {
        const changes = changesIn(await bodyOf(request));
        return changes ? answer(response, 200, changeSettings(changes)) : answer(response, 400);
      }
      case "POST /api/undo": {
        const { change: id } = fieldsOf(await bodyOf(request));
        return isText(id) ? answer(response, 200, undo(id)) : answer(response, 400);
      }
    }
    if (request.method === "GET" && asset) return sendFile(response, inside(page, "assets", asset));
    answer(response, 404);
  }

  const server = createServer((request, response) => {
    handle(request, response).catch((error) => {
      if (response.headersSent) response.end();
      else answer(response, 500, { ok: false, said: strings.panel.failed(messageOf(error)) });
    });
  });
  const close = (): void => {
    live.stop();
    server.close();
    server.closeAllConnections();
  };
  return new Promise((resolve, reject) => {
    server.once("error", (error) => {
      live.stop();
      reject(error);
    });
    server.listen(port, ADDRESS, () => resolve({ address: addressOf(port), close }));
  });
}
