// The relay is the machine that is always on: the others tell it which sessions are open on them, and it tells each what
// the others said. They reach it at the address that it has for a phone, each by a connection that it opens itself, so none
// of them has to be reached. Nobody signs in there: a machine proves that it is one of them by a secret that they all have.
// It opens nothing else: no card goes that way, and nothing can be started or changed by it.
import type { IncomingHttpHeaders } from "node:http";
import { setTimeout as wait } from "node:timers/promises";
import type { AbsolutePath } from "./card.ts";
import { codeOf, messageOf } from "./errors.ts";
import { listOf } from "./json.ts";
import { wordIn } from "./machines.ts";
import type { Word } from "./machines.ts";
import { shorten } from "./paths.ts";
import { isSame, readSecret, secretOf, secretPath } from "./secrets.ts";
import type { Failing } from "./settings.ts";

export const MACHINES = "/machines"; // the only path that is for them
const FILE = "relay-secret";
export const relaySecretPath = (env = process.env): AbsolutePath => secretPath(FILE, env);
// The relay makes it, and the person gives it to the other machines.
export const relaySecretOf = (env = process.env): string => secretOf(FILE, env);
export const isMachine = ({ authorization }: IncomingHttpHeaders, secret: string): boolean =>
  authorization !== undefined && isSame(authorization, `Bearer ${secret}`);

// What it says each time: one list of words on one line.
async function* saidIn(body: ReadableStream<Uint8Array>): AsyncGenerator<Word[]> {
  const decoder = new TextDecoder(); // a letter can be in two parts
  let text = "";
  for await (const chunk of body) {
    const events = (text + decoder.decode(chunk, { stream: true })).split("\n\n");
    text = events.pop() ?? "";
    for (const event of events)
      yield listOf(JSON.parse(event.replace(/^data: /, ""))).flatMap((one) => wordIn(one) ?? []);
  }
}

// What went wrong on the way is in the cause, which may only have a code.
function whyOf(error: unknown): string {
  const cause: unknown = error instanceof Error ? error.cause : undefined,
    why = cause === undefined ? null : messageOf(cause) || codeOf(cause);
  return why ?? messageOf(error);
}

const LONGEST_WAIT = 15_000, // ms, for an answer
  SILENCE = 75_000, // ms: it says something every 30 seconds, were it the same thing
  AGAIN = 45_000, // ms: what we said is forgotten after two minutes
  SOONEST = 2_000, // ms, before it tries again, then twice that each time
  LATEST = 30_000,
  QUIET = 10 * 60_000; // ms: a computer that wakes up, or is on a train, has no network for a while
export type Link = {
  tell: () => void; // what we have to say has changed
  isUp: () => boolean;
  trouble: () => Failing | null;
  stop: () => void;
};
type Joined = { relay: string; word: () => Word; hear: (words: Word[]) => void };
// Stays on with the relay until it is told to stop.
export function joinRelay({ relay, word, hear }: Joined): Link {
  const over = new AbortController(),
    { href: url } = new URL(MACHINES, relay);
  let isUp = false,
    hasWorked = false,
    failing: Failing | null = null;

  const pause = (ms: number): Promise<void> =>
    wait(ms, undefined, { signal: over.signal }).catch(() => {}); // told to stop
  // Fails with why it isn't the relay that answers, or why it refuses.
  async function ask(signal: AbortSignal, said?: Word): Promise<Response> {
    const secret = readSecret(FILE);
    if (secret === null)
      throw new Error(`${shorten(relaySecretPath())} isn't there: copy it from the relay`);
    // Said here: the error of who sends it would show it.
    if (!/^[\w-]+$/.test(secret))
      throw new Error(`${shorten(relaySecretPath())} isn't a secret: copy it again from the relay`);
    const answer = await fetch(url, {
      redirect: "manual", // the secret is for the relay alone
      headers: { authorization: `Bearer ${secret}` },
      signal: AbortSignal.any([over.signal, signal]),
      ...(said && { method: "POST", body: JSON.stringify(said) }),
    });
    if (answer.ok) return answer;
    await answer.body?.cancel();
    const isLed = answer.status === 401 || (answer.status >= 300 && answer.status < 400);
    throw new Error(`${url}: ${answer.status}${isLed ? ", it asks to sign in" : ""}`);
  }

  // One at a time, and what is new meanwhile goes in the next: were they to cross, an older one could stay the last.
  let isTelling = false,
    hasNews = false;
  async function tell(): Promise<void> {
    hasNews = true;
    if (isTelling || !isUp) return; // it is told as soon as the connection is there
    isTelling = true;
    while (hasNews && isUp && !over.signal.aborted) {
      hasNews = false;
      try {
        await (await ask(AbortSignal.timeout(LONGEST_WAIT), word())).body?.cancel();
      } catch {
        hasNews = true; // if it lasts, the connection that listens says so too
        await pause(SOONEST);
      }
    }
    isTelling = false;
  }

  async function listen(): Promise<void> {
    const silent = new AbortController();
    const giveUp = (): void => silent.abort(new Error(`${url} says nothing`));
    let silence = setTimeout(giveUp, LONGEST_WAIT);
    try {
      const { body } = await ask(silent.signal);
      // Something else may answer, or hold what the relay says: it is there once it has spoken, which it does at once.
      for await (const words of body ? saidIn(body) : []) {
        if (!words.length) continue;
        if (!isUp) {
          [isUp, hasWorked, failing] = [true, true, null];
          void tell();
        }
        clearTimeout(silence);
        silence = setTimeout(giveUp, SILENCE);
        hear(words);
      }
      if (!isUp) throw new Error(`${url}: it isn't the relay that answers`);
    } finally {
      clearTimeout(silence);
      isUp = false;
    }
  }
  async function stayOn(): Promise<void> {
    let next = SOONEST;
    while (!over.signal.aborted) {
      const from = Date.now();
      try {
        await listen();
      } catch (error) {
        failing = { since: failing?.since ?? new Date(), why: whyOf(error) };
      }
      next = Date.now() - from > LATEST ? SOONEST : Math.min(next * 2, LATEST);
      await pause(next);
    }
  }
  const telling = setInterval(() => void tell(), AGAIN);
  void stayOn();
  return {
    tell: () => void tell(),
    isUp: () => isUp,
    trouble: () =>
      failing && (!hasWorked || Date.now() - failing.since.getTime() > QUIET) ? failing : null,
    stop() {
      clearInterval(telling);
      over.abort();
    },
  };
}
