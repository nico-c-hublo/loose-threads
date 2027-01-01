// The notebook on a phone, outside this computer: it goes through a program that answers in https and asks who is there.
// That one alone may ask the server for it: it proves that it is the one by a secret that both have, and says who it let
// in. What is asked there is a part of what the page of this computer can ask: nothing that opens a session or an editor,
// nor that changes the settings. What it is told is a part too: see forPhone.
import type { IncomingHttpHeaders } from "node:http";
import type { AbsolutePath } from "./card.ts";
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

const ASKED = new Set([
  "GET /",
  "GET /phone",
  ...["note", "attach", "tick", "refuse", "aside", "status", "move", "undo"].map(
    (what) => `POST /api/${what}`,
  ),
]);
export const isForPhone = (method: string, path: string): boolean =>
  ASKED.has(`${method} ${path}`) || (method === "GET" && path.startsWith("/phone/"));

// A phone can be lost, and keeps what it is told. It shows no folder, no branch, nor what starts Claude: it isn't told any.
// Of the sessions, it only has to know which are open, here or on another machine.
export function forPhone(news: News): News<PhoneSnapshot> {
  if (!news.ok) return news;
  const { home, today, settings, projects, claims, order } = news.snapshot,
    isOpen = Object.entries(news.snapshot.sessions).filter(
      ([, { is }]) => is === "open" || is === "away",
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
    },
  };
}
