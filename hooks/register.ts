// The mod: the /thread command, the update of the card after each reply, and the words that say which card
// the session is on.
import { atom, read, update } from "claude-code";
import type { Register } from "claude-code";
import { isSame } from "../src/card.ts";
import type { Claim } from "../src/card.ts";
import { messageOf } from "../src/errors.ts";
import { fieldsOf, isText } from "../src/json.ts";
import type { CardForMod, Past, RunningSession, Unfiled } from "../src/protocol.ts";
import { stringsFor } from "../src/strings/index.ts";
import type { Lang } from "../src/strings/index.ts";
import {
  cardAfterReply,
  cardAtStart,
  changeCard,
  claimOn,
  createCard,
  fileSession,
  findCard,
  joinCard,
  readConversation,
  syncAfter,
  syncCards,
  thisSession,
} from "./notebook.ts";
import type { $ } from "./notebook.ts";
import { askPerson } from "./ask.ts";
import { claimsIn } from "./claims.ts";
import { whereToFile } from "./filing.ts";
import { afterExchange, fromConversation } from "./summary.ts";
import type { Exchange, Opening } from "./summary.ts";
import { CARD_FILE, NOT_A_FILE, OURS, TOOLS, runTool } from "./tools.ts";

const onCard = atom({ plugin: "loose-threads", key: "onCard" } as const, null);

// What the developer said since the card was last updated, an interrupted turn's messages included.
let said: string[] = [];
// What Claude said last: "ok" means nothing without it. null until it is known, for a session that is resumed.
let last: string | null = null;
// An exchange that isn't on the card counts at the next reply. Its messages still answer what came before them.
function takeBack({ before, messages, answer }: Exchange): void {
  said = [...messages, ...said];
  if (last === answer) last = before;
}
// The card on show, by its id. After a /clear, the session that follows goes on with it: `carried`, until that session
// is put on the card.
let shown: string | null = null;
let carried: string | null = null;
// What this session asked last, as its card has it. It leaves the card with the session. undefined when it asked nothing
// since it was started or resumed.
let asked: string | undefined;
// Whether someone is at the prompt. What a program asks with `claude -p` isn't a thread.
let isAttended = false;
// When the last reply came: a branch made since then is this session's work.
let replied = 0;
// One update at a time, in the order of the turns: each starts from the card the last one wrote.
let updates: Promise<unknown> = Promise.resolve();

// Whether the notebook is kept the same on other machines, as it said last.
let isSynced = false;
// Apart from the updates, which don't wait for the network.
let exchanges: Promise<unknown> = Promise.resolve();
function syncSoon($: $, session: RunningSession): void {
  if (!isSynced) return;
  exchanges = exchanges
    .then(() => syncCards($, session))
    .then((found) => {
      if (!found.mismatched && found.trouble) $.ui.status(found.trouble);
    })
    .catch((error) => $.ui.status(failed(error)));
}

// The usual state is a few dim words; the status line, which Claude Code draws as a warning, is kept
// for a card that could not be updated.
async function show($: $, lang: Lang, card: CardForMod | null) {
  shown = card?.id ?? null;
  $.ui.status(undefined);
  await update($, onCard, () => (card ? stringsFor(lang).mod.onCard(card.title) : null));
}
// Before the notebook has answered, its language isn't known.
const failed = (error: unknown) => stringsFor("en").mod.failed(messageOf(error));

async function showCard($: $, session: RunningSession) {
  const found = await findCard($, session);
  if (!found.mismatched) last ??= found.last ?? null;
  isSynced = !found.mismatched && found.isSynced === true;
  await show($, found.lang, found.card);
  syncSoon($, session); // this machine may have been off for days
}
// Once Claude Code goes on: it doesn't wait for the notebook.
function showSoon($: $, session: RunningSession): void {
  $.clock.after(0, () => void showCard($, session).catch((error) => $.ui.status(failed(error))));
}

async function startOnCard($: $, session: RunningSession) {
  const { lang, card } = await cardAtStart($, session);
  carried = null; // the session is on that card now, or the card is closed
  await show($, lang, card);
}

// Puts a new session on the card that the model is sure of, and gives that card. What it isn't sure of waits on the page.
async function fileNew($: $, session: RunningSession, lang: Lang, unfiled: Unfiled) {
  try {
    const { card } = await fileSession($, session, await whereToFile($, unfiled));
    if (card) await show($, lang, card);
    return card;
  } catch (error) {
    $.ui.status(stringsFor(lang).mod.notFiled(messageOf(error)));
    return null;
  }
}

// What is to do on a card that was brought up to date after an exchange, and the tasks of it that may no longer matter.
type Updated = { lang: Lang; card: CardForMod; aside: Claim[]; exchange: Exchange };
// Says on the page what the exchange shows done. The card is up to date without it: when it fails, the exchange isn't
// taken back.
async function claimDone(
  $: $,
  session: RunningSession,
  { lang, card, aside, exchange }: Updated,
): Promise<void> {
  try {
    const done = await claimsIn($, card, exchange),
      others = aside.filter(({ what }) => !done.some((one) => isSame(one.what, what)));
    if (done.length || others.length) await claimOn($, session, card.id, [...done, ...others]);
  } catch (error) {
    $.ui.status(stringsFor(lang).mod.notRead(card.title));
    $.ui.log(`what is done on "${card.id}" not said: ${messageOf(error)}`, { to: "debug" });
  }
}

// Gives the card as it is then, null when the session is on none, or when it could not be updated.
async function updateCard(
  $: $,
  session: RunningSession,
  exchange: Exchange,
  since: number,
): Promise<Updated | null> {
  const found = await cardAfterReply($, session, exchange.answer, since);
  const { lang, today } = found;
  carried = null;
  isSynced = !found.mismatched && found.isSynced === true;
  await show($, lang, found.card);
  const unfiled = found.mismatched || !isAttended ? undefined : found.unfiled;
  const card = found.card ?? (unfiled ? await fileNew($, session, lang, unfiled) : null);
  if (!card) return null;
  try {
    const { what, aside } = await afterExchange($, today, card, exchange),
      { card: now } = await changeCard($, session, card.id, what);
    if (now?.id === card.id && what.asks !== undefined) asked = now.asks;
    await show($, lang, now); // the person may have put the session on another card meanwhile
    return now?.id === card.id ? { lang, card: now, aside, exchange } : null;
  } catch (error) {
    takeBack(exchange);
    $.ui.status(stringsFor(lang).mod.late(card.title));
    $.ui.log(`card "${card.id}" not updated: ${messageOf(error)}`, { to: "debug" });
    return null;
  }
}

// The card that the session goes on: one that exists, or a new one with that title.
type Choice = { join: CardForMod } | { create: string };

// Which thread the session is part of, when the person gave no title. null when it is on none.
async function choose(
  $: $,
  lang: Lang,
  past: Past,
  opening: Opening | null,
): Promise<Choice | null> {
  const strings = stringsFor(lang).mod;
  const suggested =
    opening?.title ||
    past.title ||
    past.prompts[0]?.trim().split(/\s+/).slice(0, 6).join(" ") ||
    "";
  const fresh = strings.fresh(suggested);
  const same = opening?.same;
  const options = [...(same ? [strings.join(same.title)] : []), fresh, strings.notNow];
  const answer = await askPerson($, strings.which, { header: strings.header, options });
  if (answer === null || answer === strings.notNow || !answer.trim()) return null;
  if (same && answer === strings.join(same.title)) return { join: same };
  return { create: answer === fresh ? suggested : answer.trim() };
}

async function keepSession($: $, title: string): Promise<string> {
  const session = await thisSession($, carried);
  const conversation = await readConversation($, session, title);
  const strings = stringsFor(conversation.lang).mod;
  if (conversation.mismatched) return strings.mismatched;
  const { lang, today, card, ...past } = conversation;
  // Only a title takes a session off its card.
  if (card && (!title || past.named?.id === card.id))
    return `${strings.kept(card.title, card.path)} ${strings.elsewhere}`;
  if (!past.prompts.length && !title) return strings.nothing;

  const opening =
    past.prompts.length && !past.named
      ? await fromConversation($, today, past, title).catch(() => null)
      : null; // without Haiku, the card is only less filled
  const given: Choice = past.named ? { join: past.named } : { create: title },
    choice = title ? given : await choose($, lang, past, opening);
  if (!choice) return strings.notKept;
  const joins = "join" in choice;
  const kept = joins
    ? await joinCard($, session, choice.join.id, asked)
    : await createCard($, session, choice.create, opening?.what ?? {}, asked);
  if (!kept.card) return strings.notKept;
  carried = null;
  asked = joins ? undefined : kept.card.asks;
  await show($, lang, kept.card);
  if (joins && past.reply) {
    const exchange = { before: "", messages: past.prompts.slice(-3), answer: past.reply },
      updated = await updateCard($, session, exchange, await $.clock.now());
    // The command doesn't wait for it.
    if (updated)
      $.clock.after(0, () => {
        updates = updates.then(() => claimDone($, session, updated));
      });
  }
  const { title: name, path } = kept.card,
    put = joins ? strings.kept(name, path) : strings.created(name, path);
  return card ? `${put} ${strings.left(card.title)}` : put;
}

// For a hook that fails: Claude Code goes on as if it weren't there.
const goOn = <E, R>(_: unknown, event: E, next: (event: E) => R): R => next(event);

export const register: Register = (on) => {
  on("session.start", async ($, event, next) => {
    isAttended = event.isInteractive;
    await $.command.register({
      name: "thread",
      description: "Put this session on a card of your Loose threads notebook",
      argumentHint: "[title]",
    });
    for (const tool of TOOLS) await $.tool.register(tool);
    const session = await thisSession($, carried);
    replied = await $.clock.now();
    showSoon($, session);
    return next(event);
  }).catch(goOn);

  // A /clear or a /resume, once the process goes on as the other session: no session.start says so.
  on("session.load", async ($, event, next) => {
    const result = await next(event);
    showSoon($, await thisSession($, carried));
    return result;
  }).catch(goOn);

  on("command.run", { command: "thread" }, async ($, event) => {
    try {
      return { text: await keepSession($, event.args.trim()) };
    } catch (error) {
      return { text: failed(error) };
    }
  });

  on("tool.run", { tool: OURS }, async ($, event) => {
    try {
      return await runTool($, await thisSession($, carried), { ...event, isAttended });
    } catch (error) {
      return { deny: messageOf(error) };
    }
  });
  // They write on a card and nowhere else, and the one that closes something asks by itself: a second question would say
  // nothing more. What the person has denied stays so.
  on("tool.check", { tool: OURS }, async (_, event, next) => {
    const verdict = await next(event);
    return verdict.decision === "deny" ? verdict : { decision: "allow" };
  }).catch(goOn);
  // A forgetful edit would tick, or lose, what the notebook refuses to. A script still can.
  on("tool.check", { tool: "Edit", input: { file_path: CARD_FILE } }, () => ({
    decision: "deny",
    reason: NOT_A_FILE,
  })).catch(goOn);
  on("tool.check", { tool: "Write", input: { file_path: CARD_FILE } }, async ($, event, next) => {
    const { file_path: path } = fieldsOf(event.input);
    return isText(path) && (await $.fs.exists(path))
      ? { decision: "deny", reason: NOT_A_FILE }
      : next(event);
  }).catch(goOn);

  on("ui.render", { component: "PromptHint" }, async ($, event, next) => {
    const shown = await read($, onCard);
    return next(
      shown
        ? {
            ...event,
            props: { ...event.props, tail: [event.props.tail, shown].filter(Boolean).join(" · ") },
          }
        : event,
    );
  }).catch(goOn);

  on("prompt.submit", (_, event, next) => {
    if (!event.isMeta) said.push(event.text);
    return next(event);
  }).catch(goOn);

  // The first message after a /clear. The reply can take long, and until the session is on the card, the notebook
  // takes it for closed. When this fails, the reply tries again.
  on("turn.start", async ($, event, next) => {
    if (!event.agentId && carried) {
      const session = await thisSession($, carried);
      $.clock.after(0, () => {
        updates = updates
          .then(() => startOnCard($, session))
          .catch((error) => $.ui.status(failed(error)));
      });
    }
    return next(event);
  }).catch(goOn);

  // Off the turn's path, so the prompt comes back at once.
  on("turn.complete", async ($, event, next) => {
    const result = await next(event);
    if (event.agentId || event.reason !== "answer" || !event.answer.trim()) return result;
    const exchange = { before: last ?? "", messages: said, answer: event.answer };
    said = [];
    last = event.answer;
    const session = await thisSession($, carried);
    const since = replied;
    replied = await $.clock.now();
    $.clock.after(0, () => {
      updates = updates
        .then(() => updateCard($, session, exchange, since))
        .catch((error) => {
          takeBack(exchange);
          $.ui.status(failed(error));
          return null;
        })
        .then((updated) => updated && claimDone($, session, updated))
        .then(() => syncSoon($, session));
    });
    return result;
  }).catch(goOn);

  // Someone who leaves right after a reply gives the last update what little time an exit allows.
  on("session.end", async ($, event, next) => {
    const isOver = event.reason !== "clear" && event.reason !== "resume";
    // Both at once, as there is little time. What goes wrong has nobody to read it: the next session says it.
    const leaving =
      isSynced && isOver ? syncAfter($, await thisSession($, carried)).catch(() => {}) : null;
    await Promise.race([updates, $.clock.sleep(1000)]);
    await leaving;
    // Another conversation may follow. It is about the same thread after a /clear only.
    said = [];
    last = null;
    asked = undefined;
    if (event.reason !== "clear") shown = null;
    carried = shown;
    return next(event);
  }).catch(goOn);
};
