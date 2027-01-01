// The notebook on a phone, outside this computer: it goes through a program that answers in https and asks who is there.
// That one alone may ask the server for it: it proves that it is the one by a secret that both have, and says who it let
// in. What is asked there is a part of what the page of this computer can ask: nothing that opens a session or an editor,
// nor that changes the settings. What it is told is a part too: see forPhone.
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import type { IncomingHttpHeaders } from "node:http";
import { isMissing } from "./errors.ts";
import { replaceFile } from "./files.ts";
import { usualHome } from "./notebook.ts";
import type { AbsolutePath } from "./card.ts";
import { inside } from "./paths.ts";
import type { Phone } from "./settings.ts";
import type { News, PhoneSnapshot } from "./snapshot.ts";

export const SECRET = "x-loose-threads-secret"; // the headers that the program adds to what it lets in
export const USER = "remote-user";
const FILE = "phone-secret";

export const secretPath = (env = process.env): AbsolutePath => inside(usualHome(env), FILE);
// It is made the first time, for the person to give it to that program. Nobody else on this computer can read it.
export function secretOf(env = process.env): string {
  try {
    const secret = readFileSync(secretPath(env), "utf8").trim();
    if (secret) return secret;
  } catch (error) {
    if (!isMissing(error)) throw error;
  }
  const dir = usualHome(env),
    made = randomBytes(32).toString("base64url");
  mkdirSync(dir, { recursive: true });
  replaceFile(dir, FILE, `${made}\n`, 0o600);
  return made;
}

// In a time that says nothing of how much of it is right.
const isSame = (one: string, other: string): boolean => {
  const printOf = (text: string): Buffer => createHash("sha256").update(text).digest();
  return timingSafeEqual(printOf(one), printOf(other));
};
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
// Of the sessions, it only has to know which are open.
export function forPhone(news: News): News<PhoneSnapshot> {
  if (!news.ok) return news;
  const { home, today, settings, projects, claims, order } = news.snapshot,
    isOpen = Object.entries(news.snapshot.sessions).filter(([, { is }]) => is === "open");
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
