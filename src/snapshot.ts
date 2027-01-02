// What the server tells the web interface: the whole notebook, again each time something changes in it. This
// module has no Node: the interface uses it too.
import type {
  Card,
  Checked,
  KeptClaim,
  KeptSketch,
  Project,
  Proposal,
  WrittenPath,
} from "./card.ts";
import { fieldsOf, isText } from "./json.ts";
import type { Settings } from "./settings.ts";
import type { Lang } from "./strings/index.ts";

// Where a session is. `until` is the day its transcript is deleted, if that is soon.
export type SessionState =
  | { is: "starting" } // its tab is open, and Claude Code doesn't list it yet
  | { is: "open"; busy: boolean; inApp: string | null }
  | { is: "away"; on: string; busy: boolean; inApp: string | null } // open on another machine, which is named
  | { is: "closed"; until: string | null }
  | { is: "lost"; why: "outside" | "elsewhere" | "deleted" };

// A session that is open now, on this machine or on another one, whether it is on a card or not. `since` is when it began what
// it does, in ms, and null when nobody knows.
export type OpenNow = {
  id: string;
  name: string; // empty when Claude Code has given it none
  folder: string | null; // the name of the one that it works in
  on: string;
  is: "busy" | "asks" | "rests" | "starting";
  since: number | null;
  inApp: string | null;
};

// The id that an open session has in the app of Claude, for who is elsewhere to go on with it: null without Remote Control.
// It comes from Claude Code, or from another machine, and ends up in a link.
export const inAppOf = (json: unknown): string | null =>
  isText(json) && /^session_\w{1,64}$/.test(json) ? json : null;
export const addressInApp = (inApp: string): string => `https://claude.ai/code/${inApp}`;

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
  sketches: Record<string, KeptSketch>; // what Claude would write on a card, by its id, for those that have one
  order: string[]; // the projects that the person put in place, by their ids
  threadOrder: string[]; // the threads that the person put in place among those that are beside them, by their ids
  sessions: Record<string, SessionState>; // by the id of the session, for those of the cards
  running: OpenNow[]; // those that are open
  folders: Record<string, WrittenPath>; // where each session ran, those of the proposals too
  main: Record<string, string>; // the session to go to, by the id of the card
  drifts: Record<string, Checked>; // by the id of the card, for those that have something to say
  trouble: string | null;
};
// What the page of a phone is told: what it shows, and nothing of the computer. src/phone.ts says what that leaves out of
// the cards. `startsOn` is the machine where it can start a session, null when it can't. `main` is only there when it can.
// What a phone kept from before has neither `main`, `running`, `threadOrder` nor `sketches`.
type Told = "home" | "today" | "cards" | "projects" | "claims" | "order" | "sessions";
export type PhoneSnapshot = Pick<Snapshot, Told> &
  Partial<Pick<Snapshot, "main" | "running" | "threadOrder" | "sketches">> & {
    lang: Lang;
    startsOn: string | null;
  };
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
// What a session would start with from a card, and the name of the folder that it would work in, or why it can't.
export type Prepared = { ok: true; prompt: string; folder: string } | { ok: false; said: string };

// With what the page asks for, the notebook that it shows: its address can have become another's since.
export const SHOWS = "x-notebook";
export const shownAs = (home: WrittenPath): string => encodeURIComponent(home); // a header has no accents

export const LONGEST = 200; // letters in the title of an idea that is noted from the page

// Both ends come from this repository: seeing which case it is tells the rest.
export const isNews = (json: unknown): json is News => typeof fieldsOf(json)["ok"] === "boolean";
export const isHeard = <Shown = Snapshot>(json: unknown): json is Heard<Shown> =>
  isText(fieldsOf(json)["server"]) && isNews(fieldsOf(json)["news"]);
export function isPrepared(json: unknown): json is Prepared {
  const { ok, said, prompt, folder } = fieldsOf(json);
  return ok === true ? isText(prompt) && isText(folder) : ok === false && isText(said);
}
export const isReply = (json: unknown): json is Reply =>
  typeof fieldsOf(json)["said"] === "string" && typeof fieldsOf(json)["ok"] === "boolean";
