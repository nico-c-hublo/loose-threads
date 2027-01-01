// The notebook, through src/bridge.ts: a hooks module has no Node, and the panel's own code decides
// which notebook a session belongs to and how a card is written.
import type { EngineInterface } from "claude-code";
import type { Change, Claim, Closing, Start } from "../src/card.ts";
import {
  readAdded,
  readAnswer,
  readLooked,
  readPast,
  readPrepared,
  readTouched,
} from "../src/protocol.ts";
import type { ToolRequest, Naming, RunningSession, Verdict, Wanted } from "../src/protocol.ts";

export type $ = EngineInterface;

// Read inside the hook: after a /clear, the same process goes on as another session.
export async function thisSession($: $, carried: string | null): Promise<RunningSession> {
  return {
    session: await $.session.id(),
    folder: await $.session.root(),
    cwd: await $.session.cwd(),
    transcript: (await $.session.info()).transcriptPath,
    carried,
  };
}

// The bridge runs on the session's Node, which a project can set to an older one than package.json asks for.
const OLDEST_NODE = 26;
async function nodeTooOld($: $): Promise<string> {
  const { stdout } = await $.process.run(["node", "--version"], {
    cwd: $.plugin.root,
    timeoutMs: 5_000,
  });
  const version = stdout.trim().replace(/^v/, "");
  return Number.parseInt(version) < OLDEST_NODE
    ? `. Node ${version} is too old: it needs ${OLDEST_NODE} or later`
    : "";
}

async function request(
  $: $,
  session: RunningSession,
  wanted: Wanted | ToolRequest,
  timeoutMs = 10_000,
): Promise<unknown> {
  const run = await $.process.run(["node", `${$.plugin.root}/src/bridge.ts`], {
    cwd: $.plugin.root,
    stdin: JSON.stringify({ ...session, ...wanted }),
    timeoutMs,
  });
  if (run.exitCode !== 0) {
    const reason = run.stderr.match(/^\w*Error: .*/m)?.[0] ?? "the notebook did not answer";
    throw new Error(reason + (await nodeTooOld($)));
  }
  return JSON.parse(run.stdout);
}

export async function findCard($: $, session: RunningSession) {
  return readAnswer(await request($, session, { do: "find" }));
}
// The card, once a session that goes on with it after a /clear is there.
export async function cardAtStart($: $, session: RunningSession) {
  return readAnswer(await request($, session, { do: "started" }));
}
// The card, once the branch that the work got since the time `since` is noted on it.
export async function cardAfterReply($: $, session: RunningSession, said: string, since: number) {
  return readAnswer(await request($, session, { do: "replied", said, since }));
}
export async function readConversation($: $, session: RunningSession, title: string) {
  return readPast(await request($, session, { do: "read", title }));
}
export async function changeCard($: $, session: RunningSession, card: string, what: Change) {
  return readAnswer(await request($, session, { do: "update", card, what }));
}
// What a model says of the steps and tasks of the card, for the person to say.
export async function claimOn($: $, session: RunningSession, card: string, claims: Claim[]) {
  return readAnswer(await request($, session, { do: "claim", card, claims }));
}
// The card on which the session is then, if the model was sure of it.
export async function fileSession($: $, session: RunningSession, verdict: Verdict | null) {
  return readAnswer(await request($, session, { do: "file", verdict }));
}
// Exchanges the cards with the other machines. It goes over the network, and waits for another session to be done with it.
export async function syncCards($: $, session: RunningSession) {
  return readAnswer(await request($, session, { do: "sync" }, 120_000));
}
// The same, by a process that goes on once the session is over.
export async function syncAfter($: $, session: RunningSession): Promise<void> {
  await request($, session, { do: "leave" });
}
// These two take the session off the card it was on, with what it asked there: `asked`, if that is known.
export async function joinCard($: $, session: RunningSession, card: string, asked?: string) {
  return readAnswer(await request($, session, { do: "keep", card, asked }));
}
export async function createCard(
  $: $,
  session: RunningSession,
  title: string,
  what: Start,
  asked?: string,
) {
  return readAnswer(await request($, session, { do: "keep", title, what, asked }));
}

// What Claude does with a tool. `card` is the name that it gives, null for the card that the session is on.
type Name = string | null;
export async function readCard($: $, session: RunningSession, card: Name) {
  return readLooked(await request($, session, { do: "look", card }));
}
type Addition = { tasks: string[]; step: string | null; facts: string[] };
export async function addToCard($: $, session: RunningSession, card: Name, what: Addition) {
  return readAdded(await request($, session, { do: "add", card, ...what }));
}
type Correction = { from: string; to: string };
export async function correctCard($: $, session: RunningSession, card: Name, what: Correction) {
  return readTouched(await request($, session, { do: "correct", card, ...what }));
}
// Nothing changes yet: this says what the person is to agree to, or fails when it can't be.
export async function prepareToClose($: $, session: RunningSession, card: Name, closing: Naming) {
  return readPrepared(await request($, session, { do: "prepare", card, closing }));
}
// They agreed.
export async function closeOnCard($: $, session: RunningSession, card: string, closing: Closing) {
  return readTouched(await request($, session, { do: "close", card, closing }));
}
