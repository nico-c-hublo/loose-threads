// The server of the web interface, for one notebook. It can open sessions and change what the notebook holds, so
// it answers this computer only, a page of its own only, and takes nothing but the ids of a card, of a session and
// of a project: never a command nor a path.
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import type { IncomingMessage, ServerResponse } from "node:http";
import { readFileSync } from "node:fs";
import { extname } from "node:path";
import { createTabs } from "./claude.ts";
import type { Shown } from "./claude.ts";
import type { AbsolutePath, Card, Tickable } from "./card.ts";
import { codeOf, isMissing, messageOf } from "./errors.ts";
import { fieldsOf, isText } from "./json.ts";
import { follow } from "./live.ts";
import type { Notebook } from "./notebook.ts";
import { inside } from "./paths.ts";
import { bringForward } from "./rex.ts";
import type { Reply } from "./snapshot.ts";
import { openStore } from "./store.ts";
import { stringsFor } from "./strings/index.ts";

const ADDRESS = "127.0.0.1";
const LARGEST = 4096; // of a request, in bytes: two ids are far less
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

const replyOf = (shown: Shown): Reply =>
  shown.ok
    ? { ok: shown.trouble === null, said: shown.trouble ?? shown.said }
    : { ok: false, said: shown.why };

type Served = { notebook: Notebook; page: AbsolutePath; port: number };
export type Server = { address: string; close: () => void };

// Rejects when the port is taken, with the code EADDRINUSE.
export async function openServer({ notebook, page, port }: Served): Promise<Server> {
  const strings = stringsFor(notebook.lang),
    store = openStore(notebook),
    tabs = createTabs({ notebook, store, strings: strings.panel, bringForward });
  const started = randomUUID(), // a page that comes back to another server than its own loads again
    pages = new Set<ServerResponse>(),
    showing = new Map<string, Promise<Reply>>(); // by the id of the session
  const live = follow({ notebook, store, tabs, strings: strings.panel }, (news) => {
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
  // and where the card is, are for us to say: the page only names the card.
  async function open(cardId: unknown, how: "start" | "edit"): Promise<Reply> {
    const card = store.load().find(({ id }) => id === cardId);
    return card ? replyOf(await tabs[how](card)) : { ok: false, said: strings.web.noCard };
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

  // What the page changes on a card: what is ticked, and whether the thread is done. Only on one of the notebook.
  function change(id: string, act: (card: Card) => string): Reply {
    try {
      const card = store.load().find((one) => one.id === id);
      return card ? { ok: true, said: act(card) } : { ok: false, said: strings.web.noCard };
    } catch (error) {
      return { ok: false, said: strings.web.notChanged(messageOf(error)) };
    }
  }
  const tick = (id: string, what: Tickable, done: boolean): Reply =>
    change(id, () => {
      store.tick(id, what, done);
      return "reminder" in what && done ? strings.web.ticked(what.reminder) : ""; // it is no longer in sight
    });
  const setDone = (id: string, done: boolean): Reply =>
    change(id, ({ title }) => {
      store.setStatus(id, done ? "done" : "active");
      return done ? strings.web.ended(title) : strings.web.goesOn(title);
    });

  function sendFile(response: ServerResponse, ...path: string[]): void {
    const file = inside(page, ...path);
    let content: Buffer;
    try {
      content = readFileSync(file);
    } catch (error) {
      if (isMissing(error) || codeOf(error) === "EISDIR") return answer(response, 404);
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
        return sendFile(response, "index.html");
      case "GET /api/notebook":
        return answer(response, 200, { home: notebook.home });
      case "GET /api/events":
        response.writeHead(200, { ...HEADERS, "content-type": "text/event-stream" });
        response.write(`id: ${started}\ndata: ${live.now()}\n\n`);
        pages.add(response);
        response.on("close", () => pages.delete(response));
        return;
      case "POST /api/show": {
        const { card, session } = fieldsOf(await bodyOf(request));
        return answer(response, 200, await showOnce(card, session));
      }
      case "POST /api/start":
      case "POST /api/edit": {
        const { card } = fieldsOf(await bodyOf(request));
        if (!isText(card)) return answer(response, 400);
        return answer(response, 200, await open(card, pathname === "/api/edit" ? "edit" : "start"));
      }
      case "POST /api/order": {
        const { project, before } = fieldsOf(await bodyOf(request));
        if (!isText(project) || !(before === null || isText(before))) return answer(response, 400);
        return answer(response, 200, place(project, before));
      }
      case "POST /api/tick": {
        const { card, step, reminder, done } = fieldsOf(await bodyOf(request)),
          what = isText(step) ? { step } : isText(reminder) ? { reminder } : null;
        if (!isText(card) || !what || typeof done !== "boolean") return answer(response, 400);
        return answer(response, 200, tick(card, what, done));
      }
      case "POST /api/done": {
        const { card, done } = fieldsOf(await bodyOf(request));
        if (!isText(card) || typeof done !== "boolean") return answer(response, 400);
        return answer(response, 200, setDone(card, done));
      }
    }
    if (request.method === "GET" && asset) return sendFile(response, "assets", asset);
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
