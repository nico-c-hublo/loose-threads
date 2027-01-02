// The notebook on a phone, outside this computer: it goes through a program that answers in https and asks who is there.
// That one alone may ask the server for it: it proves that it is the one by a secret that both have, and says who it let
// in. What is asked there is a part of what the page of this computer can ask: nothing that opens an editor, nor that changes
// the settings. It can start a session from a card, or resume one, only if the notebook says so: whoever holds the phone can
// then have Claude work on this computer. What it is told is a part too: see forPhone.
import type { IncomingHttpHeaders } from "node:http";
import type { AbsolutePath, KeptSketch } from "./card.ts";
import { isSame, secretOf, secretPath } from "./secrets.ts";
import type { Phone } from "./settings.ts";
import type { News, PhoneSnapshot } from "./snapshot.ts";

export const SECRET = "x-loose-threads-secret"; // the headers that the program adds to what it lets in
export const USER = "remote-user";
const FILE = "phone-secret";

export const phoneSecretPath = (env = process.env): AbsolutePath => secretPath(FILE, env);
export const phoneSecretOf = (env = process.env): string => secretOf(FILE, env);

export const isLetIn = (headers: IncomingHttpHeaders, secret: string, { user }: Phone): boolean => {
  const { [SECRET]: given, [USER]: who } = headers;
  return typeof given === "string" && isSame(given, secret) && who === user;
};

const SKETCH = "POST /api/sketch"; // it has Claude work too
const ASKED = new Set([
  "GET /",
  "GET /phone",
  ...["note", "rewrite", "attach", "tick", "refuse", "aside"].map((what) => `POST /api/${what}`),
  ...["status", "type", "priority", "move", "link", "undo"].map((what) => `POST /api/${what}`),
  ...["keep", "leave"].map((what) => `${SKETCH}/${what}`),
]);
// These are for a phone alone: on this computer, what is for Claude is sent from its own tab.
export const STARTS: ReadonlySet<string> = new Set(
  ["prepare", "send", "resume"].map((what) => `POST /api/${what}`),
);
export const isForPhone = (
  method: string,
  path: string,
  { sessions }: Pick<Phone, "sessions">,
): boolean =>
  ASKED.has(`${method} ${path}`) ||
  (sessions && (STARTS.has(`${method} ${path}`) || `${method} ${path}` === SKETCH)) ||
  (method === "GET" && path.startsWith("/phone/"));

// What went wrong can name a folder.
const without = (kept: KeptSketch): KeptSketch =>
  kept.is === "ready" ? kept : { ...kept, last: null, ...(kept.is === "failed" && { why: "" }) };
// A phone can be lost, and keeps what it is told. It shows no folder, no branch, nor what starts Claude: it isn't told any.
// Of the sessions, it only has to know which are open, here or on another machine, and which one it can resume, if it can.
// `starts` when it can start one here.
export function forPhone(news: News, starts: boolean): News<PhoneSnapshot> {
  if (!news.ok) return news;
  const { home, today, settings, projects, claims, order, main, running } = news.snapshot,
    { threadOrder, sketches } = news.snapshot,
    isOpen = Object.entries(news.snapshot.sessions).filter(
      ([, { is }]) => is === "open" || is === "away" || is === "starting",
    );
  const cards = news.snapshot.cards.map((card) => ({
    ...card,
    ...{ dir: null, branch: null },
    sessions: card.sessions.map((session) => ({ ...session, cwd: null })),
  }));
  return {
    ok: true,
    snapshot: {
      ...{ home, today, lang: settings.lang, cards, claims, order },
      projects: projects.map((project) => ({ ...project, dirs: [] })),
      sessions: Object.fromEntries(isOpen),
      running,
      threadOrder,
      sketches: Object.fromEntries(
        Object.entries(sketches).map(([id, kept]) => [id, without(kept)]),
      ),
      startsOn: starts ? settings.machine : null,
      ...(starts && { main }),
    },
  };
}
