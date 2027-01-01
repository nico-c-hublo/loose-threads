// What the mod asks of the notebook and what it gets back: JSON both ways, one request for each run of
// src/bridge.ts. Both sides use this module, and the mod has no Node.
import { isStatus, isWritten, tickableIn } from "./card.ts";
import type {
  Card,
  Change,
  Claim,
  Closing,
  Destination,
  Filing,
  Project,
  Start,
  Step,
  Tasks,
  WrittenPath,
} from "./card.ts";
import { fieldsOf, isText, listOf, textsIn } from "./json.ts";
import { modelIn } from "./settings.ts";
import type { Model } from "./settings.ts";
import { langOf } from "./strings/index.ts";
import type { Lang } from "./strings/index.ts";

// The session that asks: `cwd` is where it stands now, `folder` where it started. `carried` is the card of the one
// that it took the place of, emptied by /clear, until this one is put there.
export type RunningSession = {
  session: string;
  folder: string;
  cwd: string;
  transcript: string;
  carried: string | null;
};

export type Wanted =
  | { do: "find" }
  | { do: "read"; title?: string | undefined } // the one that the person gave: which card has it?
  | { do: "started" } // Claude starts on a message
  | { do: "replied"; said: string; since: number } // `since`, in ms: when the reply before this one came
  | { do: "update"; card: string; what: Change }
  | { do: "claim"; card: string; claims: Claim[] } // what a model says of what is to do on it
  | ({ do: "keep"; card: string } & Asked) // on a card that exists
  | ({ do: "keep"; title: string; what: Start } & Asked) // on a new one
  | { do: "file"; verdict: Verdict | null } // where the model would put it, null for nowhere
  | { do: "sync"; after?: number | undefined } // the cards go to the other machines, and come from them, in so many ms
  | { do: "leave" }; // the same, without the session, which is ending
// What the session asked last, as the card it was on until now has it. Not given when that isn't known.
type Asked = { asked?: string | undefined };

// What Claude does on a card with a tool. `card` is the name that it gives, null for the card that the session is on.
export type ToolRequest = { card: string | null } & (
  | { do: "look" }
  | { do: "add"; tasks: string[]; step: string | null; facts: string[] } // the tasks go in that step, or in none
  | { do: "correct"; from: string; to: string }
  | { do: "prepare"; closing: Naming } // nothing changes: what is the person to agree to?
  | { do: "close"; closing: Closing } // they did
);
// What is to be closed, by the names that Claude gives.
export type Naming = Pick<Closing, "as" | "thread"> & { tasks: string[]; steps: string[] };
export type Request = RunningSession & (Wanted | ToolRequest);

export type CardForMod = Pick<
  Card,
  "id" | "title" | "status" | "question" | "where" | "asks" | "blocked" | "steps" | "todo"
> & { path: WrittenPath };

// Where a model would put a session. When it isn't sure, that waits for the person.
export type Verdict = { isSure: boolean; filing: Filing };
export type Candidate = Pick<Card, "id" | "title" | "question"> & { project: string | null };
export type Exchanged = { said: string; answer: string };
// What the model is told of a new session that is on no card: what was said in it so far, and where it could go.
export type Unfiled = {
  model: Model; // the one to ask
  folder: WrittenPath;
  exchanges: Exchanged[];
  projects: Pick<Project, "id" | "title" | "description">[];
  cards: Candidate[]; // latest first
};

// The card the session is on once the request is done.
// `last` is what Claude said last, and is only given to `find`. `unfiled` is only given to `replied`, for a session that
// a model is to file. `isSynced` says whether the notebook is to be kept the same on other machines, and `trouble`, only
// given to `sync`, why it isn't.
export type Found = {
  mismatched?: false;
  card: CardForMod | null;
  isSynced?: boolean;
  trouble?: string | undefined;
  last?: string | undefined;
  unfiled?: Unfiled | undefined;
};
// What `read` gets as well: what was said so far, the cards it could be about, latest first, and among all of them the
// one that has the title given.
export type Past = {
  title: string;
  prompts: string[];
  reply: string;
  cards: CardForMod[];
  named: CardForMod | null;
};
// A mismatched session is on neither notebook, whatever it asks.
export type Answer<T extends Found = Found> = { lang: Lang; today: string } & (
  | T
  | { mismatched: true; card: null }
);

// What a tool gets back. `on` is the card that it was used on.
export type Touched = { id: string; title: string; path: WrittenPath };
export type Looked = { on: Touched; text: string };
export type Added = { on: Touched; already: string[] }; // what the card said before
// `left` counts what is set aside with the rest, unsaid.
export type Prepared = {
  on: Touched;
  closing: Closing;
  left: { steps: number; tasks: number };
};
export type ToolAnswer = { on: Touched } | Looked | Added | Prepared;

// The two sides are installed together: one that doesn't get what it needs is a mistake, or a session that
// still runs the mod of before an update.
const missing = (name: string): Error =>
  new Error(`the mod and the notebook don't agree: no ${name}`);
function textIn(json: unknown, name: string): string {
  const text = fieldsOf(json)[name];
  if (!isText(text)) throw missing(name);
  return text;
}
const given = (json: unknown): string | undefined => (isText(json) ? json : undefined);

function changeIn(json: unknown): Change {
  const { where, asks, blocked, plan, add } = fieldsOf(json);
  return {
    where: given(where),
    asks: given(asks),
    blocked: given(blocked),
    plan: textsIn(plan),
    add: textsIn(add),
  };
}
function claimIn(json: unknown): Claim {
  const { what: named, is, isSure } = fieldsOf(json),
    what = tickableIn(named);
  if (!what) throw missing("what");
  return {
    what,
    is: is === "aside" ? is : "done",
    quote: textIn(json, "quote"),
    isSure: isSure === true,
    missing: textIn(json, "missing"),
  };
}

const named = (json: unknown): string | null => (isText(json) && json ? json : null);
function destinationIn(json: unknown): Destination {
  const { parent, project } = fieldsOf(json);
  return named(parent) === null ? { project: named(project) } : { parent: textIn(json, "parent") };
}
function verdictIn(json: unknown): Verdict | null {
  if (json === null) return null;
  const { isSure, filing } = fieldsOf(json),
    { card, to } = fieldsOf(filing);
  return {
    isSure: isSure === true,
    filing: {
      card: named(card),
      title: textIn(filing, "title"),
      question: textIn(filing, "question"),
      to: destinationIn(to),
    },
  };
}

function closingIn(json: unknown): Closing {
  const { as, what, thread } = fieldsOf(json);
  return {
    as: as === "aside" ? as : "done",
    what: listOf(what).map((one) => {
      const named = tickableIn(one);
      if (!named) throw missing("what");
      return named;
    }),
    thread: thread === true,
  };
}
function namingIn(json: unknown): Naming {
  const { as, tasks, steps, thread } = fieldsOf(json);
  return {
    as: as === "aside" ? as : "done",
    tasks: textsIn(tasks),
    steps: textsIn(steps),
    thread: thread === true,
  };
}
function toolRequestIn(json: unknown): ToolRequest | null {
  const { do: wanted, card: name, tasks, step, facts, closing } = fieldsOf(json),
    card = named(name);
  switch (wanted) {
    case "look":
      return { do: wanted, card };
    case "add":
      return {
        ...{ do: wanted, card, step: named(step) },
        ...{ tasks: textsIn(tasks), facts: textsIn(facts) },
      };
    case "correct":
      return { do: wanted, card, from: textIn(json, "from"), to: textIn(json, "to") };
    case "prepare":
      return { do: wanted, card, closing: namingIn(closing) };
    case "close":
      return { do: wanted, card, closing: closingIn(closing) };
    default:
      return null;
  }
}

export function readRequest(json: unknown): Request {
  const {
    do: wanted,
    after,
    asked,
    card,
    carried,
    claims,
    since,
    title,
    what,
    verdict,
  } = fieldsOf(json);
  const session = {
    session: textIn(json, "session"),
    folder: textIn(json, "folder"),
    cwd: textIn(json, "cwd"),
    transcript: textIn(json, "transcript"),
    carried: isText(carried) ? carried : null,
  };
  switch (wanted) {
    case "find":
    case "started":
    case "leave":
      return { ...session, do: wanted };
    case "sync":
      return { ...session, do: wanted, after: typeof after === "number" ? after : undefined };
    case "read":
      return { ...session, do: wanted, title: given(title) };
    case "replied":
      if (typeof since !== "number") throw missing("since");
      return { ...session, do: wanted, said: textIn(json, "said"), since };
    case "update":
      return { ...session, do: wanted, card: textIn(json, "card"), what: changeIn(what) };
    case "claim":
      return {
        ...session,
        do: wanted,
        card: textIn(json, "card"),
        claims: listOf(claims).map(claimIn),
      };
    case "keep":
      if (isText(card)) return { ...session, do: wanted, card, asked: given(asked) };
      return {
        ...session,
        do: wanted,
        title: textIn(json, "title"),
        what: { ...changeIn(what), question: given(fieldsOf(what)["question"]) },
        asked: given(asked),
      };
    case "file":
      if (verdict === undefined) throw missing("verdict");
      return { ...session, do: wanted, verdict: verdictIn(verdict) };
    default: {
      const used = toolRequestIn(json);
      if (!used) throw new Error(`unknown request: ${JSON.stringify(wanted)}`);
      return { ...session, ...used };
    }
  }
}

function tasksIn(json: unknown): Tasks {
  const { todo, done, aside } = fieldsOf(json);
  return {
    todo: textsIn(todo),
    done: textsIn(done),
    aside: textsIn(aside),
  };
}
function stepIn(json: unknown): Step {
  const { tasks, done, thread } = fieldsOf(json);
  return {
    name: textIn(json, "name"),
    detail: textIn(json, "detail"),
    tasks: tasksIn(tasks),
    done: done === true,
    thread: isText(thread) ? thread : null,
  };
}
function cardIn(json: unknown): CardForMod {
  const { status, path, steps, todo } = fieldsOf(json);
  if (!isStatus(status)) throw missing("status");
  if (!isWritten(path)) throw missing("path");
  return {
    id: textIn(json, "id"),
    title: textIn(json, "title"),
    status,
    path,
    question: textIn(json, "question"),
    where: textIn(json, "where"),
    asks: textIn(json, "asks"),
    blocked: textIn(json, "blocked"),
    steps: listOf(steps).map(stepIn),
    todo: textsIn(todo),
  };
}

function unfiledIn(json: unknown): Unfiled {
  const { model: asked, folder, exchanges, projects, cards } = fieldsOf(json),
    model = modelIn(asked);
  if (!model) throw missing("model");
  if (!isWritten(folder)) throw missing("folder");
  return {
    model,
    folder,
    exchanges: listOf(exchanges).map((one) => ({
      said: textIn(one, "said"),
      answer: textIn(one, "answer"),
    })),
    projects: listOf(projects).map((one) => ({
      id: textIn(one, "id"),
      title: textIn(one, "title"),
      description: textIn(one, "description"),
    })),
    cards: listOf(cards).map((one) => ({
      id: textIn(one, "id"),
      title: textIn(one, "title"),
      question: textIn(one, "question"),
      project: named(fieldsOf(one)["project"]),
    })),
  };
}

export function readAnswer(json: unknown): Answer {
  const { lang, card, last, mismatched, unfiled, isSynced, trouble } = fieldsOf(json),
    context = { lang: langOf(lang), today: textIn(json, "today") };
  return mismatched === true
    ? { ...context, mismatched, card: null }
    : {
        ...context,
        card: card ? cardIn(card) : null,
        last: given(last),
        unfiled: unfiled ? unfiledIn(unfiled) : undefined,
        isSynced: isSynced === true,
        trouble: given(trouble),
      };
}

export function readPast(json: unknown): Answer<Found & Past> {
  const answer = readAnswer(json),
    { prompts, cards, named } = fieldsOf(json);
  if (answer.mismatched) return answer;
  return {
    ...answer,
    title: textIn(json, "title"),
    prompts: textsIn(prompts),
    reply: textIn(json, "reply"),
    cards: listOf(cards).map(cardIn),
    named: named ? cardIn(named) : null,
  };
}

// What a tool gets back, null for a mismatched session: it has no card.
type Told<What> = { lang: Lang; done: What | null };
function told<What>(json: unknown, read: (on: Touched) => What): Told<What> {
  const { lang, mismatched, on } = fieldsOf(json);
  if (mismatched === true) return { lang: langOf(lang), done: null };
  const { path } = fieldsOf(on);
  if (!isWritten(path)) throw missing("path");
  return {
    lang: langOf(lang),
    done: read({ id: textIn(on, "id"), title: textIn(on, "title"), path }),
  };
}
export const readTouched = (json: unknown) => told(json, (on) => ({ on }));
export const readLooked = (json: unknown) =>
  told(json, (on): Looked => ({ on, text: textIn(json, "text") }));
export const readAdded = (json: unknown) =>
  told(json, (on): Added => ({ on, already: textsIn(fieldsOf(json)["already"]) }));
export const readPrepared = (json: unknown) =>
  told(json, (on): Prepared => {
    const { closing, left } = fieldsOf(json),
      { steps, tasks } = fieldsOf(left);
    if (typeof steps !== "number" || typeof tasks !== "number") throw missing("left");
    return { on, closing: closingIn(closing), left: { steps, tasks } };
  });
