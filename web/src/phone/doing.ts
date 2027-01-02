// What the person does with a thread from the phone. Nothing but a note can wait for the network: the card may have changed
// by then.
import type {
  Card,
  Decision,
  Destination,
  KeptClaim,
  Priority,
  Tickable,
  Type,
} from "../../../src/card.ts";
import { countLeft, leftIn } from "../../../src/steps.ts";
import type { Noted } from "../../../src/noted.ts";
import type { Way } from "../../../src/steps.ts";
import type { Prepared } from "../../../src/snapshot.ts";
import type { Strings } from "../../../src/strings/index.ts";
import { unmarked } from "../blocks.ts";
import type { Link } from "../links.ts";
import { act, changeUnsent, note, prepare, putBackUnsent, reachNow, sendPrompt } from "./link.ts";
import { goTo } from "./going.ts";
import { say } from "./toast.ts";
import type { Sign } from "./toast.ts";
import type { Draft, Unsent } from "./unsent.ts";

export function doingIn({ phone, panel, web }: Strings) {
  // Whether somebody answers. If not, it says so.
  function isReached(): boolean {
    const reach = reachNow();
    if (reach === "online") return true;
    say({ sign: reach, text: reach === "offline" ? phone.offline : phone.expired });
    return false;
  }
  // `done` is what is said once it is, null when it shows by itself. Without a text, it is what the server says.
  type Done = { sign: Sign; text: string | null };
  async function ask(path: string, what: object, done: Done | null): Promise<boolean> {
    if (!isReached()) return false;
    const reply = await act(path, what);
    if (!reply) isReached();
    else if (!reply.ok) say({ sign: "bad", text: reply.said });
    else {
      const { undo } = reply;
      say(
        done && {
          ...{ sign: done.sign, text: done.text ?? reply.said },
          ...(undo !== undefined && { undo: () => takeBack(undo) }),
        },
      );
    }
    return reply?.ok === true;
  }
  const takeBack = (change: string): void => void ask("undo", { change }, null);

  const tick = (card: Card, what: Tickable, done: boolean): Promise<boolean> =>
    ask("tick", { card: card.id, ...what, done }, null).then((isDone) => {
      if (isDone && done)
        say({
          sign: "done",
          text: phone.ticked,
          undo: () => void ask("tick", { card: card.id, ...what, done: false }, null),
        });
      return isDone;
    });
  const noAnswer = (): string => (reachNow() === "expired" ? phone.expired : phone.notSent);
  const unreached = (): string => (reachNow() === "expired" ? phone.expired : phone.offline);
  return {
    isReached,
    tick,
    // What goes wrong is said in the window that asked, which is over the rest.
    async prepare(card: string): Promise<Prepared> {
      return (await prepare(card)) ?? { ok: false, said: unreached() };
    },
    // What went wrong, for that window to say: null once it has gone.
    async send(card: string, prompt: string): Promise<string | null> {
      const reply = await sendPrompt(card, prompt);
      if (!reply?.ok) return reply?.said ?? noAnswer();
      say({ sign: "done", text: reply.said });
      return null;
    },
    // It shows by itself, once the session is in the app or on its way there.
    resume: (card: Card, session: string): Promise<boolean> =>
      ask("resume", { card: card.id, session }, null),
    // Claude puts a card in order, or does it otherwise. What it is at shows on the card, when it is the one in sight.
    sketch: (card: Card, wish: string, isInSight: boolean): Promise<boolean> =>
      ask(
        "sketch",
        { card: card.id, wish },
        isInSight ? null : { sign: "sketch", text: web.sketching },
      ),
    keepSketch: (card: Card, at: string, dropped: number[]): Promise<boolean> =>
      ask("sketch/keep", { card: card.id, at, dropped }, { sign: "done", text: null }),
    leaveSketch: (card: Card): Promise<boolean> =>
      ask("sketch/leave", { card: card.id }, { sign: "done", text: null }),
    accept: (card: Card, { what, is }: KeptClaim): void =>
      void (is === "done"
        ? tick(card, what, true)
        : ask("aside", { card: card.id, ...what }, { sign: "done", text: panel.standing.aside })),
    refuse: (card: Card, { what }: KeptClaim): void =>
      void ask("refuse", { card: card.id, ...what }, null),
    // Nothing is done with something left over: what to make of it takes a larger screen.
    decide(card: Card, status: Decision, way: Way | null): void {
      const left = leftIn(card, way);
      if (status === "done" && left.length)
        return say({ sign: "bad", text: web.stillLeft(panel.left(...countLeft(left))) });
      const sign = status === "paused" ? "paused" : "done";
      void ask("status", { card: card.id, status }, { sign, text: panel.standing[status] });
    },
    setType: (card: Card, type: Type | null): void =>
      void ask(
        "type",
        { card: card.id, type },
        { sign: type ?? "exploration", text: web.types[type ?? "exploration"] },
      ),
    // Which thread loses the place is only known there.
    prioritize: (card: Card, place: Priority | null): void =>
      void ask("priority", { card: card.id, place }, { sign: "priority", text: null }),
    move: (card: Card, to: Destination, name: string): void =>
      void ask(
        "move",
        { card: card.id, ...to },
        { sign: "parent" in to ? "card" : "folder", text: name },
      ),
    // Among the threads that are beside it there, before the one named, or last with null.
    place: (card: Card, to: Destination, before: string | null): Promise<boolean> =>
      ask("move", { card: card.id, ...to, before }, { sign: "moved", text: null }),
    // What it is to another thread. `way` is its own: nothing is done with something left over.
    link(card: Card, other: Card, link: Link, way: Way | null): void {
      const name = unmarked(other.title),
        done = { sign: "moved", text: null } as const,
        left = leftIn(card, way);
      if (link === "part") void ask("move", { card: card.id, parent: other.id }, done);
      else if (link === "note") this.attach(card, other.id, name);
      else if (link !== "same") void ask("link", { card: card.id, to: other.id, as: link }, done);
      else if (left.length)
        say({ sign: "bad", text: web.stillLeft(panel.left(...countLeft(left))) });
      else
        void ask(
          "status",
          { card: card.id, status: "done", doneIn: other.id },
          { sign: "done", text: null },
        );
    },
    // It leaves its own card: the page goes to the other one.
    attach(card: Card, to: string, name: string): void {
      void ask("attach", { card: card.id, to }, { sign: "card", text: name }).then(
        (isDone) => isDone && goTo({ at: "card", card: to }, true),
      );
    },
    // A note that is written again, or taken away with null. Both give what went wrong, as above.
    async changeNote(card: string, was: Noted, text: string | null): Promise<string | null> {
      const reply = await act("rewrite", { card, was, text });
      if (!reply?.ok) return reply?.said ?? unreached();
      const { undo } = reply;
      say({
        sign: "done",
        text: text === null ? phone.removed : phone.changed,
        ...(undo !== undefined && { undo: () => takeBack(undo) }),
      });
      return null;
    },
    async changeUnsent(was: Unsent, text: string | null): Promise<string | null> {
      if (!(await changeUnsent(was.at, text))) return phone.hasGone;
      const goBack = async (): Promise<void> => {
        if (text === null) await putBackUnsent(was);
        else if (!(await changeUnsent(was.at, was.text))) say({ sign: "bad", text: phone.hasGone });
      };
      say({
        sign: "done",
        text: text === null ? phone.removed : phone.changed,
        undo: () => void goBack(),
      });
      return null;
    },
    async note(draft: Draft): Promise<void> {
      const { isSent, said, takeBack: undo } = await note(draft),
        isSketched = draft.isSketched && draft.kind !== "note";
      say({
        sign: !isSent ? "unsent" : isSketched ? "sketch" : "done",
        text: said || (!isSent ? phone.unsent : isSketched ? phone.notedToSketch : phone.noted),
        undo: () =>
          void undo().then((reply) => {
            if (!reply) isReached();
            else say(reply.ok ? null : { sign: "bad", text: reply.said });
          }),
      });
    },
  };
}
export type Doing = ReturnType<typeof doingIn>;
