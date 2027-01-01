// What the server tells the web interface: the whole notebook, again each time something changes in it. This
// module has no Node: the interface uses it too.
import type { Card, Checked, KeptClaim, Project, Proposal, WrittenPath } from "./card.ts";
import { fieldsOf, isText } from "./json.ts";
import type { Settings } from "./settings.ts";
import type { Lang } from "./strings/index.ts";

// Where a session is. `until` is the day its transcript is deleted, if that is soon.
export type SessionState =
  | { is: "open"; busy: boolean }
  | { is: "away"; on: string; busy: boolean } // open on another machine, which is named
  | { is: "closed"; until: string | null }
  | { is: "lost"; why: "outside" | "elsewhere" | "deleted" };

// How often the model that says what looks done was right and wrong about a task when it was sure, by what the person
// said, and how many times it was right since it was last wrong.
export type Tally = { right: number; wrong: number; inARow: number };

export type Snapshot = {
  home: WrittenPath; // the folder of the notebook
  host: string | null; // the name in its address, null when another notebook has it
  icon: number | null; // when its own last changed, null when it has none
  claudeDir: WrittenPath; // the configuration of Claude Code that it reads
  settings: Settings;
  isSetUp: boolean; // false until the person has chosen them
  today: string;
  cards: Card[]; // latest first
  projects: Project[];
  proposals: Proposal[]; // the sessions that wait for the person to say where they go, latest first
  claims: Record<string, KeptClaim[]>; // what looks done, by the id of the card, for those that have some
  tally: Tally;
  order: string[]; // the projects that the person put in place, by their ids
  sessions: Record<string, SessionState>; // by the id of the session
  folders: Record<string, WrittenPath>; // where each session ran, those of the proposals too
  main: Record<string, string>; // the session to go to, by the id of the card
  drifts: Record<string, Checked>; // by the id of the card, for those that have something to say
  trouble: string | null;
};
// What the page of a phone is told: what it shows, and nothing of the computer. src/phone.ts says what that leaves out of
// the cards.
type Told = "home" | "today" | "cards" | "projects" | "claims" | "order" | "sessions";
export type PhoneSnapshot = Pick<Snapshot, Told> & { lang: Lang };
export type News<Shown = Snapshot> = { ok: true; snapshot: Shown } | { ok: false; why: string };
// What a page that asks from time to time is told, with which server it comes from.
export type Heard<Shown = Snapshot> = { server: string; news: News<Shown> };
// Whether Claude is working on a thread, in one of its sessions.
export const isBusy = (card: Card, sessions: Snapshot["sessions"]): boolean =>
  card.sessions.some(({ id }) => {
    const state = sessions[id];
    return (state?.is === "open" || state?.is === "away") && state.busy;
  });
// What became of a request: to go to a session, or to change something. `said` is empty when it shows by itself, and
// `undo` names what was changed, for the page to ask that it be taken back.
export type Reply = { ok: boolean; said: string; undo?: string };

// With what the page asks for, the notebook that it shows: its address can have become another's since.
export const SHOWS = "x-notebook";
export const shownAs = (home: WrittenPath): string => encodeURIComponent(home); // a header has no accents

export const LONGEST = 200; // letters in the title of an idea that is noted from the page

// Both ends come from this repository: seeing which case it is tells the rest.
export const isNews = (json: unknown): json is News => typeof fieldsOf(json)["ok"] === "boolean";
export const isHeard = <Shown = Snapshot>(json: unknown): json is Heard<Shown> =>
  isText(fieldsOf(json)["server"]) && isNews(fieldsOf(json)["news"]);
export const isReply = (json: unknown): json is Reply =>
  typeof fieldsOf(json)["said"] === "string" && typeof fieldsOf(json)["ok"] === "boolean";
