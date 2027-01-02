// Opening Claude Code in a Rex tab. What is meant for Claude is put in its prompt, never sent: pressing Enter there
// stays the person's call. From a phone, nobody is there to press it: the person reads it on the page, and sends it there.
import { randomUUID } from "node:crypto";
import { basename } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import type { Tone } from "./tui/theme.ts";
import { isBare } from "./card.ts";
import type { AbsolutePath, Card, Session } from "./card.ts";
import { today } from "./dates.ts";
import { messageOf } from "./errors.ts";
import { isFolder } from "./files.ts";
import type { Notebook } from "./notebook.ts";
import { openSessions } from "./open-sessions.ts";
import { expand, shorten } from "./paths.ts";
import {
  claudeArgs,
  inPane,
  isPaneClosed,
  isRexFound,
  isThere,
  newTab,
  paneOf,
  rex,
  runIn,
  showInApp,
  whereToOpen,
  tabArgs,
} from "./rex.ts";
import { originOf, stepAt, wayOf } from "./steps.ts";
import type { Stage } from "./steps.ts";
import { promptIn } from "./prompt.ts";
import type { Prepared, Reply } from "./snapshot.ts";
import type { Store } from "./store.ts";
import type { PanelStrings } from "./strings/index.ts";
import { spotOf, treeOf } from "./tree.ts";

// `bringForward` puts Rex in front, for who asks from another app. What went wrong, if something did.
type Place = {
  notebook: Notebook;
  store: Store;
  strings: PanelStrings;
  bringForward?: () => Promise<string | null>;
  opening?: Opening;
};

// The pane of a session, with what to say of it, or why there is none. `trouble` when the pane is there, but not
// in front of the person, or not on the card.
export type Shown =
  | { ok: true; pane: string; said: string; trouble: string | null }
  | { ok: false; why: string };

// A card can hold anything.
const onOneLine = (text: string): string => text.replace(/[\s\p{Cc}]+/gu, " ").trim();
// How Claude Code starts in a tab: with a session that is there, for this computer or for the app of Claude, or a new one,
// whose prompt is there to be sent, or is sent.
type How = { is: "resumed" | "resumed in app" } | { is: "filled" | "sent"; prompt: string };
const isForApp = ({ is }: How): boolean => is === "sent" || is === "resumed in app";
// Its name in the app of Claude is that of the card. The dashes end what Claude Code takes for options: what the person
// wrote could begin with one.
function argsOf(id: string, title: string, how: How): string[] {
  const inApp = `--remote-control=${onOneLine(title)}`;
  switch (how.is) {
    case "resumed":
      return ["--resume", id];
    case "resumed in app":
      return ["--resume", id, inApp];
    // Claude Code's help doesn't tell of --prefill: its links, claude-cli://, are what it is for.
    case "filled":
      return ["--session-id", id, `--prefill=${onOneLine(how.prompt)}`];
    case "sent":
      return ["--session-id", id, inApp, "--", how.prompt];
  }
}
// The tab just opened for a session, until Claude Code lists it as open. `isNew` when nothing was ever said in it.
// `isForApp` for one that a phone asked for, which waits for its id in the app of Claude too.
type Starting = { pane: string; isNew: boolean; isForApp: boolean };
// Who has its tabs made again, as with other settings, gives them this, or a tab on its way would be opened twice.
export type Opening = {
  starting: Map<string, Starting>; // by the id of the session
  asked: Map<string, Promise<Shown>>; // the new sessions on their way, by the id of the card
};
export const nothingOpening = (): Opening => ({ starting: new Map(), asked: new Map() });
const LOOK_AGAIN = 1000, // ms
  REMOTE = "/remote-control", // the person's own command to put a session in the app
  IN_APP = 10_000; // ms: beyond that, Remote Control isn't there, as when Claude Code isn't signed in
// The prompt has `text`, or else what picks the thread up. `there` is a session that was open: as long as it is, it is
// gone to instead.
type Start = { text?: string; there?: Session | null };

export type Tabs = ReturnType<typeof createTabs>;
export function createTabs({
  notebook,
  store,
  strings,
  bringForward = () => Promise.resolve(null),
  opening: { starting, asked } = nothingOpening(),
}: Place) {
  // More than one when the session was resumed just after its tab was closed: Rex lets the first one go on for a while.
  const processesOf = (id: string): number[] =>
    openSessions(notebook.claudeDir).flatMap((one) => (one.id === id ? [one.pid] : []));

  const isInApp = (id: string): boolean =>
    openSessions(notebook.claudeDir).some((one) => one.id === id && one.inApp !== null);
  // Claude Code lists a session a moment before the app of Claude has it: until then, a phone can't go to it.
  const isJoining = (id: string): boolean => starting.get(id)?.isForApp === true;
  // `isOver` when there is nothing left to wait for.
  async function untilInApp(id: string, isOver = (): boolean => false): Promise<boolean> {
    const limit = Date.now() + IN_APP;
    while (!isInApp(id) && !isOver() && Date.now() < limit)
      await wait(LOOK_AGAIN, undefined, { ref: false });
    return isInApp(id);
  }

  // Claude Code first asks whether the person trusts the folder, and they may take a while to answer. Until they
  // have, only the tab says that the session is there. `before` are the processes that it had already.
  async function untilListed(id: string, pane: string, before: number[]): Promise<void> {
    const isListed = () => processesOf(id).some((pid) => !before.includes(pid));
    while (!isListed() && (await isThere(pane))) await wait(LOOK_AGAIN, undefined, { ref: false });
    await untilInApp(id, () => !isJoining(id));
    starting.delete(id);
  }
  // Without a pane of its own to open it from, a tab goes beside another session of this notebook.
  async function openIn(title: string, cwd: AbsolutePath, command: string[]) {
    const beside = await whereToOpen(() => openSessions(notebook.claudeDir).map(({ pid }) => pid));
    return newTab(tabArgs(notebook, title, cwd, command, beside));
  }
  async function openTab(title: string, cwd: AbsolutePath, id: string, how: How) {
    const before = processesOf(id),
      tab = await openIn(title, cwd, claudeArgs(notebook, argsOf(id, title, how)));
    if (!tab.ok) return { ...tab, why: tab.why || strings.noTab };
    starting.set(id, { pane: tab.pane, isNew: how.is === "filled", isForApp: isForApp(how) });
    untilListed(id, tab.pane, before).catch(() => starting.delete(id)); // who reads the notebook is told why
    return tab;
  }

  // The folders of a thread: where its session ran, then those of the card and of its project.
  function foldersOf(card: Card, session: Session | null): AbsolutePath[] {
    const spot = spotOf(treeOf(store.load(), store.loadProjects()), card.id);
    return [
      session?.cwd,
      card.dir && expand(card.dir),
      card.sessions[0]?.cwd,
      ...(spot?.project?.dirs ?? []).map((dir) => expand(dir)),
    ].filter((dir) => typeof dir === "string");
  }
  const isHere = (dir: AbsolutePath): boolean => notebook.owns(dir) && isFolder(dir);
  // Where to run Claude for a card: in the first of them that is still there. In a folder that is gone, Rex would open
  // the tab in the home folder, and Claude ask to trust all of it. A session is found from any folder.
  const folderFor = (card: Card, session: Session | null): AbsolutePath =>
    foldersOf(card, session).find(isHere) ?? notebook.cwd;
  // The same for who is on a phone, and can't see where Claude works: not in another folder than one of the thread's. This
  // machine may have none of them, as its cards come from others too.
  type Placed = { ok: true; cwd: AbsolutePath } | { ok: false; why: string };
  function placeFor(card: Card, session: Session | null = null): Placed {
    const folders = foldersOf(card, session),
      [first] = folders,
      cwd = first === undefined ? notebook.cwd : folders.find(isHere);
    return cwd === undefined
      ? { ok: false, why: strings.noFolder(basename(first ?? ""), notebook.machine) }
      : { ok: true, cwd };
  }

  const isStarting = (id: string): boolean => starting.has(id);
  // The one to show for a card: a session that is open, or else the latest that can be resumed.
  function mainSession(card: Card, open = openSessions(notebook.claudeDir)): Session | null {
    const ours = card.sessions.filter(({ cwd }) => cwd && notebook.owns(cwd));
    return (
      ours.find(({ id }) => isStarting(id) || open.some((one) => one.id === id)) ??
      ours.find((session) => store.resumable(session).ok) ??
      null
    );
  }

  // Without its command, nothing can be asked of Rex, and what the system says of that helps nobody.
  const noRex = (): Shown | null => (isRexFound() ? null : { ok: false, why: strings.rexNotFound });
  const refusal = (session: Session, why: keyof PanelStrings["why"]): Shown => ({
    ok: false,
    why: strings.notResumed(strings.why[why](session.machine)),
  });
  // The pane where a session is open. null when it is in none, as when its tab has just been closed.
  type Found = { ok: true; pane: string | null } | { ok: false; why: string };
  async function paneWith(session: Session): Promise<Found> {
    const pids = processesOf(session.id),
      pane = (await Promise.all(pids.map(paneOf))).find((one) => one !== null);
    if (!pane && (await Promise.all(pids.map(isPaneClosed))).includes(false))
      return { ok: false, why: strings.notInRex };
    return { ok: true, pane: pane ?? null };
  }
  // Goes to that pane. null when there is none.
  async function goTo(card: Card, session: Session): Promise<Shown | null> {
    const found = store.resumable(session);
    if (!found.ok && found.why === "outside") return refusal(session, found.why);
    const there = await paneWith(session);
    if (!there.ok) return there;
    const { pane: open } = there,
      pane = open ?? starting.get(session.id)?.pane;
    if (!pane) return null;
    const { ok, err } = await rex(["focus", "-s", pane, pane]);
    if (ok) return inFront(pane, strings.already(card.title));
    return open ? { ok, why: err } : null;
  }
  // Goes to the session where it is open, or resumes it in a new tab.
  async function show(card: Card, session: Session): Promise<Shown> {
    const there = noRex() ?? (await goTo(card, session));
    if (there) return there;
    // It has no transcript as long as nothing was said in it. When its tab was closed before that, there is nothing to
    // resume, and the card starts another one like it.
    const found = store.resumable(session);
    if (!found.ok && processesOf(session.id).length) return start(card);
    if (!found.ok) return refusal(session, found.why);
    const cwd = folderFor(card, session),
      tab = await openTab(card.title, cwd, session.id, { is: "resumed" });
    if (!tab.ok) return tab;
    const said =
      cwd === session.cwd
        ? strings.opened(card.title)
        : strings.openedElsewhere(card.title, shorten(cwd));
    return inFront(tab.pane, said);
  }
  // Rex comes forward last, on the right tab: what went wrong before that is read where the person asked.
  async function inFront(pane: string, said: string) {
    const lost = await showInApp(pane),
      behind = lost === null ? await bringForward() : null;
    const why = lost !== null ? strings.notShown(lost) : behind && strings.behind(behind);
    return { ok: true as const, pane, said, trouble: why && `${said}. ${why}` };
  }

  // What is written under a step, such as when it is done, with what there is to do in it.
  const under = ({ detail, tasks: { todo } }: Stage): string =>
    todo.length ? `${detail} ${strings.tasksOf(todo)}` : detail;
  // What picks a thread up: the step that it is at, with what is under it. One that became a thread has a card of its own
  // to start from, but what is under it stays on the card of the plan.
  function promptFor(card: Card, pathOf: (id: string) => string = store.pathOf): string {
    const cards = store.load(),
      step = stepAt(wayOf(card, cards)),
      path = pathOf(card.id);
    if (step && !step.card) return `${strings.goOn(path, step.name)} ${under(step)}`;
    const origin = originOf(card, cards);
    if (origin) {
      const { step: from, card: plan } = origin;
      return `${strings.pickUp(path)} ${strings.stepOf(pathOf(plan.id), from.name)} ${under(from)}`;
    }
    return card.status === "idea" && isBare(card) ? card.title : strings.pickUp(path);
  }

  // Puts the session just started on its card. What went wrong, if something did.
  function link(card: Card, id: string, cwd: AbsolutePath): string | null {
    try {
      store.join(card.id, {
        id,
        date: today(),
        machine: notebook.machine,
        title: card.title,
        cwd,
      });
      return null;
    } catch (error) {
      return strings.notLinked(card.title, messageOf(error));
    }
  }
  async function startNow(shownCard: Card, { text = "", there = null }: Start): Promise<Shown> {
    const none = noRex();
    if (none) return none;
    // The one on show may not have the session that was just started from it.
    const card = store.load().find(({ id }) => id === shownCard.id) ?? shownCard;
    const unsaid = card.sessions.find(({ id }) => starting.get(id)?.isNew),
      still = unsaid && (await goTo(card, unsaid));
    if (still?.ok) return still; // or else its tab has just been closed
    const already = there && (await goTo(card, there));
    if (already) return already;
    const cwd = folderFor(card, null),
      id = randomUUID();
    const prompt = text || promptFor(card),
      tab = await openTab(card.title, cwd, id, { is: "filled", prompt });
    if (!tab.ok) return tab;
    // The tab is open whatever happens to the card.
    const unlinked = link(card, id, cwd),
      shown = await inFront(tab.pane, strings.opened(card.title));
    return { ...shown, said: strings.typed, trouble: unlinked ?? shown.trouble };
  }
  // Starts a session from a card, and links it to it. Asked again before Claude is there, it is still the same tab.
  function start(card: Card, how: Start = {}): Promise<Shown> {
    const started = asked.get(card.id) ?? startNow(card, how).finally(() => asked.delete(card.id));
    asked.set(card.id, started);
    return started;
  }

  // What a session would start with from a phone, for the person to read and change, and where Claude would work.
  function prepare(card: Card): Prepared {
    const place = placeFor(card);
    if (!place.ok) return { ok: false, said: place.why };
    // One that is too long is cut here, where the person sees it: the card, which it names first, has the rest.
    const prompt = promptIn(onOneLine(promptFor(card, (id) => shorten(store.pathOf(id)))));
    return { ok: true, prompt, folder: basename(place.cwd) };
  }
  // Starts a session from a card with what the person sent from their phone. They go on with it in the app of Claude:
  // nothing comes to the front here, where nobody may be. `id` is that of the session: asked again for one that is there
  // already, it starts no other. What went wrong goes to the log: it can name a folder, which a phone isn't told.
  async function send(card: Card, prompt: string, id: string): Promise<Reply> {
    const said = strings.sent(notebook.machine),
      isListed = (): boolean => processesOf(id).length > 0;
    if (card.sessions.some((one) => one.id === id)) return { ok: true, said };
    const none = noRex(),
      place = placeFor(card);
    if (none && !none.ok) return { ok: false, said: none.why };
    if (!place.ok) return { ok: false, said: place.why };
    const tab = isListed()
      ? null
      : await openTab(card.title, place.cwd, id, { is: "sent", prompt });
    // Rex may have opened the tab and been too long to say so.
    if (tab && !tab.ok && !isListed()) {
      console.error(tab.why);
      return { ok: false, said: strings.notStarted(notebook.machine) };
    }
    const unlinked = link(card, id, place.cwd);
    if (unlinked) console.error(unlinked);
    return { ok: true, said: unlinked ? strings.notOnCard(notebook.machine) : said };
  }

  // Puts a session that is open back in the app of Claude, which loses it now and then, as when this computer restarts. With
  // Remote Control there already, the same command would open a menu.
  async function rejoin(id: string, pane: string): Promise<Reply> {
    if (isInApp(id)) return { ok: true, said: "" };
    const isAtRest = openSessions(notebook.claudeDir).some((one) => one.id === id && one.atRest);
    if (!isAtRest) return { ok: false, said: strings.notAtRest };
    const ran = await runIn(pane, REMOTE);
    if (ran === "taken") return { ok: false, said: strings.promptTaken };
    return ran === "done" && (await untilInApp(id))
      ? { ok: true, said: "" }
      : { ok: false, said: strings.notInApp(notebook.machine) };
  }
  // Has a past session go on in the app of Claude, for who is on a phone. Claude is sent nothing: they write to it there.
  async function resume(card: Card, session: Session): Promise<Reply> {
    const none = noRex();
    if (none && !none.ok) return { ok: false, said: none.why };
    if (isStarting(session.id)) return { ok: true, said: "" };
    const found = store.resumable(session),
      isOutside = !found.ok && found.why === "outside",
      there = isOutside ? null : await paneWith(session);
    if (there && !there.ok) return { ok: false, said: there.why };
    if (there?.pane) return rejoin(session.id, there.pane);
    if (!found.ok)
      return { ok: false, said: strings.notResumed(strings.why[found.why](session.machine)) };
    const place = placeFor(card, session);
    if (!place.ok) return { ok: false, said: place.why };
    const tab = await openTab(card.title, place.cwd, session.id, { is: "resumed in app" });
    if (tab.ok) return { ok: true, said: "" };
    console.error(tab.why);
    return { ok: false, said: strings.notStarted(notebook.machine) };
  }

  async function edit(card: Card): Promise<Shown> {
    const none = noRex();
    if (none) return none;
    const title = strings.card(card.title),
      editor = (process.env["EDITOR"] || "vi").split(" ");
    const tab = await openIn(title, notebook.dir, [...editor, store.pathOf(card.id)]);
    if (!tab.ok) return { ...tab, why: tab.why || strings.noTab };
    return { ...(await inFront(tab.pane, strings.opened(title))), said: strings.edited };
  }

  // Where its work is, for who only reads there. null when nothing of it is on this machine.
  const folderOf = (card: Card): AbsolutePath | null => foldersOf(card, null).find(isHere) ?? null;

  return { folderOf, mainSession, isStarting, isJoining, show, start, prepare, send, resume, edit };
}

type Surroundings = Place & { say: (text: string, tone?: Tone) => void };
// What to open: the `session` that was chosen, if one was, and what to type into Claude's prompt.
type Wanted = { text?: string; session?: Session | null };

export function createLauncher({ notebook, store, strings, say }: Surroundings) {
  const tabs = createTabs({ notebook, store, strings });
  const { REX_BLOCK } = process.env;

  // Goes to one of the thread's sessions, or starts one from the card.
  async function openClaude(card: Card, { text = "", session = null }: Wanted = {}): Promise<void> {
    if (!REX_BLOCK) return say(strings.noRex, "failed");
    say(strings.opening);
    const there = session ?? tabs.mainSession(card),
      shown = await (there ? tabs.show(card, there) : tabs.start(card, { text }));
    if (!shown.ok) return say(shown.why, "failed");
    // One that has just started has the text already.
    const isTyped = there !== null && text !== "",
      failed = (isTyped ? await type(shown.pane, text) : null) ?? shown.trouble;
    say(failed ?? (isTyped ? strings.typed : shown.said), failed ? "failed" : "ok");
  }

  // Types into Claude's prompt, once it is there. What went wrong, if something did.
  async function type(pane: string, text: string): Promise<string | null> {
    for (let i = 0; i < 40; i++) {
      await wait(500);
      if (!/^❯/m.test((await rex(["capture", ...inPane(pane), "--trim"])).out)) continue;
      await wait(700);
      const sent = await rex(["send", ...inPane(pane)], text);
      return sent.ok ? null : sent.err;
    }
    return strings.notReady;
  }

  async function openEditor(card: Card): Promise<void> {
    if (!REX_BLOCK) return say(store.pathOf(card.id));
    const shown = await tabs.edit(card);
    if (!shown.ok) return say(shown.why, "failed");
    say(shown.trouble ?? shown.said, shown.trouble ? "failed" : "ok");
  }
  return { openClaude, openEditor };
}
