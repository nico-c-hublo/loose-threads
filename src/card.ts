// What a card and a project hold, and where a thread stands. The mod uses this module too, and has no Node.

import { daysBetween } from "./dates.ts";
import { fieldsOf, isText } from "./json.ts";

// A path as written on a card (`~/app`), and as the system takes it (`/Users/me/app`): two types, so that
// neither passes for the other. src/paths.ts goes from one to the other.
declare const form: unique symbol;
export type WrittenPath = string & { readonly [form]: "written" };
export type AbsolutePath = string & { readonly [form]: "absolute" };
export const isWritten = (path: unknown): path is WrittenPath =>
  typeof path === "string" && path !== "";

export type Status = "idea" | "active" | "paused" | "done" | "aside";
// In the order the panel lists them. `tone` is a color of its theme, `next` what the `s` key changes it to: it sets no
// thread aside, which is only done from the page.
export const STATUSES = {
  active: { sign: "▶", tone: "accent", next: "paused" },
  idea: { sign: "✦", tone: "violet", next: "active" },
  paused: { sign: "‖", tone: "muted", next: "done" },
  done: { sign: "✓", tone: "ok", next: "active" },
  aside: { sign: "–", tone: "muted", next: "active" },
} as const satisfies Record<Status, { sign: string; tone: string; next: Status }>;
export const isStatus = (text: unknown): text is Status =>
  typeof text === "string" && Object.hasOwn(STATUSES, text);

// Nothing is left to do about such a thread: it is done, or the person gave up on it.
export const isClosed = ({ status }: Pick<Card, "status">): boolean =>
  status === "done" || status === "aside";

// Whether Claude can put a card in order: nobody has planned the thread, and it goes on.
export const canSketch = (card: Pick<Card, "status" | "steps">): boolean =>
  !isClosed(card) && !card.steps.length;

// What the person can make of a thread: it is an idea only until then.
export type Decision = Exclude<Status, "idea">;
export const isDecision = (text: unknown): text is Decision => isStatus(text) && text !== "idea";

// Waiting isn't a status, but such threads are listed apart, and first.
export const STANDINGS = { waiting: { sign: "●", tone: "pending" }, ...STATUSES } as const;
export type Standing = keyof typeof STANDINGS;
const isStanding = (text: string): text is Standing => Object.hasOwn(STANDINGS, text);
export const standingsInOrder: Standing[] = Object.keys(STANDINGS).filter(isStanding);
export const standingOf = ({ status, asks }: Pick<Card, "status" | "asks">): Standing =>
  status === "active" && asks ? "waiting" : status;

// An active thread with nothing new for a week. What it asks is no longer pressing.
const AWAKE = 7; // days
export const isDormant = (
  { status, date }: Pick<Card, "status" | "date">,
  today: string,
): boolean => status === "active" && daysBetween(date, today) > AWAKE;

// What a thread is for: something to make, whose outcome is known, something that doesn't work as it should, or a broad
// question that those under it answer. Without a type, it is something to find out.
export const TYPES = ["build", "bug", "epic"] as const;
export type Type = (typeof TYPES)[number];
export const isType = (value: unknown): value is Type => TYPES.some((one) => one === value);
// As a card says it. A build was written `task` at first, and there are cards that still are.
export const typeNamed = (text: string | undefined): Type | null =>
  text === "task" ? "build" : (TYPES.find((one) => one === text) ?? null);

// The three places for the threads that the person puts first.
export const PRIORITIES = [1, 2, 3] as const;
export type Priority = (typeof PRIORITIES)[number];
export const isPriority = (place: unknown): place is Priority =>
  PRIORITIES.some((one) => one === place);
// Where a card is put in the tree: under another, or at the root of a project, or of none.
export type Destination = { parent: string } | { project: string | null };
// Where what the person notes goes: on a card, or in a project as an idea.
export type NoteDestination = { card: string } | Destination;

export type Session = {
  id: string;
  date: string; // as written: by hand, it can be anything
  machine: string;
  title: string;
  cwd: AbsolutePath | null;
};
// A session that goes on a card, unlike one read from it, always has its folder.
export type NewSession = Session & { cwd: AbsolutePath };

// What there is to do, in the person's order. `aside` has the tasks that no longer matter.
export type Tasks = { todo: string[]; done: string[]; aside: string[] };

// A part of the plan of a thread. `detail` is what is written under it beside its tasks, and `thread` the id of the card
// that it became, which may be gone.
export type Step = {
  name: string;
  detail: string;
  tasks: Tasks;
  done: boolean;
  thread: string | null;
};
// What a step goes by on its card: its name can be left out when it became a thread.
export const keyOf = ({ name, thread }: Pick<Step, "name" | "thread">): string => thread ?? name;

export type Note = { title: string; lines: string[] };

// A section that isn't on the card is empty.
export type Card = {
  id: string; // the name of its file, without .md
  title: string;
  status: Status;
  type: Type | null; // null for an exploration
  date: string; // YYYY-MM-DD
  dir: WrittenPath | null;
  branch: string | null;
  project: string | null; // the id of a project, for a card that is under no other
  parent: string | null; // the id of the card it is under, which may be gone
  needs: string[]; // the ids of the cards that must be done first, which may be gone too
  doneIn: string | null; // the id of the card in which a done one was done, if not on its own; it may be gone
  priority: Priority | null;
  question: string;
  where: string;
  asks: string;
  blocked: string;
  steps: Step[];
  stepsAside: Step[]; // those that no longer matter, which are in no plan any more
  known: string[];
  sessions: Session[]; // latest first
  notes: Note[]; // the sections that aren't any of the above
} & Tasks; // those that are in none of its steps

// There is nothing to read on a card but its title.
export const isBare = (card: Card): boolean =>
  !card.question &&
  !card.where &&
  !card.asks &&
  !card.blocked &&
  [
    ...[card.steps, card.stepsAside, card.todo, card.done, card.aside],
    ...[card.known, card.sessions, card.notes],
  ].every((all) => !all.length);

// When a card's folder is no longer on the card's branch. `now` is the branch it is on, "" when on none, and
// `at` the worktree that holds the card's, if this notebook owns one.
export type Drift = { gone: true } | { now: string; at: WrittenPath | null };
// `unknown` says why git couldn't tell. null when there is nothing to say.
export type Checked = Drift | { unknown: string } | null;

export const latestFirst = (a: Card, b: Card): number =>
  b.date.localeCompare(a.date) || a.title.localeCompare(b.title);

export type Project = {
  id: string; // the name of its file, without .md
  title: string;
  dirs: WrittenPath[]; // its folders, without the worktrees: git knows those
  description: string;
};

// A task by its name, as it is written on the card. `of` is what its step goes by, null when it is in none.
export type TaskAt = { task: string; of: string | null };
// Where one goes: in a step or in none, before another one that is to do or else after them, or on another card.
export type TaskDestination = { of: string | null; before: string | null } | { card: string };
// What can be ticked on a card.
export type Tickable = { step: string } | TaskAt;

// What the person agrees to close on a card: steps and tasks, all done or all set aside, and the thread with them or not.
export type Closing = { as: "done" | "aside"; what: Tickable[]; thread: boolean };

// As the page, the mod or a file names it.
export function tickableIn(json: unknown): Tickable | null {
  const { step, task, of } = fieldsOf(json);
  if (isText(step)) return { step };
  return isText(task) ? { task, of: isText(of) ? of : null } : null;
}
export const isSame = (one: Tickable, other: Tickable): boolean =>
  "step" in one
    ? "step" in other && one.step === other.step
    : "task" in other && one.task === other.task && one.of === other.of;

// What a model says of a step or of a task that is to do: that it looks done, or that it may no longer matter. Only the
// person knows.
export type Claim = {
  what: Tickable;
  is: "done" | "aside";
  quote: string; // the words of the reply that show it, "" without any
  isSure: boolean; // it says so, it quotes the reply to the letter, and a second reading finds nothing missing
  missing: string; // what that second reading doesn't find, "" for nothing
};
// `ruling` is what the person said of it, null until they do: that it is right, or wrong. "alone" is for a task that was
// ticked without them.
export type Ruling = { is: "right" | "wrong" | "alone"; at: string };
export type KeptClaim = Claim & { date: string; session: string; ruling: Ruling | null };

// What Claude would write on the card of a thread that was only noted: what started it, "" when the card says it, its steps
// and its tasks or, for an epic, the threads that would go under it. `type` is what it takes the thread for, null when that
// is said already.
export type SketchedStep = { name: string; detail: string; tasks: string[] };
export type Sketch = {
  question: string;
  type: Type | null;
  steps: SketchedStep[];
  todo: string[];
  threads: { title: string; question: string }[];
};
// What became of it, once it was asked for on the machine `on`. `at` is when, which tells it from the next one, and `wish`
// what the person wanted to be otherwise than in the `last` one.
export type KeptSketch = { at: string; on: string; wish: string } & (
  | { is: "asked"; last: Sketch | null }
  | { is: "failed"; why: string; last: Sketch | null }
  | { is: "ready"; sketch: Sketch }
);

// What a session changes on its card. What isn't given stays as it is, and what is given empty goes. It ticks nothing:
// that is for the person.
export type Change = {
  where?: string | undefined;
  asks?: string | undefined;
  blocked?: string | undefined;
  plan?: string[]; // new steps, in their order
  add?: string[]; // new tasks
};
// What a new card starts with: `question` is what started the thread.
export type Start = Change & { question?: string | undefined };

// Where a session that is on no card goes: on the card named, or on a new one when it is null. The rest says what a new
// one would be, whatever the card: the person may prefer it.
export type Filing = { card: string | null; title: string; question: string; to: Destination };
// What waits for the person: a model wasn't sure of it, or their notebook lets it put nothing on a card by itself.
export type Proposal = Filing & { isSure: boolean; session: NewSession };
