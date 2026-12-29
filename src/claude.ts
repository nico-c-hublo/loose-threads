// Opening Claude Code in a Rex tab. A reply or an idea is typed into Claude's prompt, never sent:
// pressing Enter there stays the person's call.
import { randomUUID } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
import type { Tone } from "./tui/theme.ts";
import type { AbsolutePath, Card, Session } from "./card.ts";
import { today } from "./dates.ts";
import { messageOf } from "./errors.ts";
import { isFolder } from "./files.ts";
import type { Notebook } from "./notebook.ts";
import { openSessions } from "./open-sessions.ts";
import { expand, shorten } from "./paths.ts";
import { inPane, newTab, paneOf, rex, showInApp, tabArgs } from "./rex.ts";
import type { Store } from "./store.ts";
import type { PanelStrings } from "./strings/index.ts";
import { spotOf, treeOf } from "./tree.ts";

// `bringForward` puts Rex in front, for who asks from another app. What went wrong, if something did.
type Place = {
  notebook: Notebook;
  store: Store;
  strings: PanelStrings;
  bringForward?: () => Promise<string | null>;
};

// The pane of a session, with what to say of it, or why there is none. `trouble` when the pane is there, but not
// in front of the person.
export type Shown =
  | { ok: true; pane: string; said: string; trouble: string | null }
  | { ok: false; why: string };

// How long Claude Code may take to list a session as open, once its tab is.
const STARTING = 15_000;

export type Tabs = ReturnType<typeof createTabs>;
export function createTabs({
  notebook,
  store,
  strings,
  bringForward = () => Promise.resolve(null),
}: Place) {
  const starting = new Map<string, string>(); // session id -> the pane of the tab just opened for it

  async function openTab(title: string, cwd: AbsolutePath, id: string, how: string) {
    const tab = await newTab(tabArgs(notebook, title, cwd, ["claude", how, id]));
    if (!tab.ok) return { ...tab, why: tab.why || strings.noTab };
    starting.set(id, tab.pane);
    setTimeout(() => starting.delete(id), STARTING).unref();
    return tab;
  }

  // Where to run Claude for a card: where its session ran, or else the first of the card's folders and its
  // project's that is still there. In a folder that is gone, Rex would open the tab in the home folder, and
  // Claude ask to trust all of it. A session is found from any folder.
  function folderFor(card: Card, session: Session | null): AbsolutePath {
    const spot = spotOf(treeOf(store.load(), store.loadProjects()), card.id);
    const folders = [
      session?.cwd,
      card.dir && expand(card.dir),
      card.sessions[0]?.cwd,
      ...(spot?.project?.dirs ?? []).map((dir) => expand(dir)),
    ];
    const there = folders.find((dir) => dir && notebook.owns(dir) && isFolder(dir));
    return there || notebook.cwd;
  }

  // The one to show for a card: a session that is open, or else the latest that can be resumed.
  function mainSession(card: Card, open = openSessions(notebook.claudeDir)): Session | null {
    const ours = card.sessions.filter(({ cwd }) => cwd && notebook.owns(cwd));
    return (
      ours.find(({ id }) => open.some((one) => one.id === id)) ??
      ours.find((session) => store.resumable(session).ok) ??
      null
    );
  }

  // Goes to the pane where the session is open, or resumes it in a new tab.
  async function show(card: Card, session: Session): Promise<Shown> {
    const found = store.resumable(session);
    const refusal = (why: keyof PanelStrings["why"]): Shown => ({
      ok: false,
      why: strings.notResumed(strings.why[why](session.machine)),
    });
    if (!found.ok && found.why === "outside") return refusal(found.why);
    // Open, it can have no transcript yet: nothing was said in it.
    const open = openSessions(notebook.claudeDir).find(({ id }) => id === session.id),
      pane = open ? await paneOf(open.pid) : starting.get(session.id);
    if (open && !pane) return { ok: false, why: strings.notInRex };
    if (pane) {
      const { ok, err } = await rex(["focus", "-s", pane, pane]);
      if (ok) return inFront(pane, strings.already(card.title));
      if (open) return { ok, why: err };
    }
    if (!found.ok) return refusal(found.why);
    const cwd = folderFor(card, session),
      tab = await openTab(card.title, cwd, session.id, "--resume");
    if (!tab.ok) return tab;
    const said =
      cwd === session.cwd
        ? strings.opened(card.title)
        : strings.openedElsewhere(card.title, shorten(cwd));
    return inFront(tab.pane, said);
  }
  // Rex comes forward last, on the right tab: what went wrong before that is read where the person asked.
  async function inFront(pane: string, said: string): Promise<Shown> {
    const lost = await showInApp(pane),
      behind = lost === null ? await bringForward() : null;
    const why = lost !== null ? strings.notShown(lost) : behind && strings.behind(behind);
    return { ok: true, pane, said, trouble: why && `${said}. ${why}` };
  }

  return { folderFor, mainSession, show, openTab };
}

type Surroundings = Place & { say: (text: string, tone?: Tone) => void };
// What to open: the `session` that was chosen, if one was, and what to type into Claude's prompt.
type Wanted = { text?: string; session?: Session | null };

export function createLauncher({ notebook, store, strings, say }: Surroundings) {
  const tabs = createTabs({ notebook, store, strings });
  const { REX_BLOCK, EDITOR } = process.env;

  // Goes to one of the thread's sessions, or starts one from the card and links it to it.
  async function openClaude(card: Card, { text = "", session = null }: Wanted = {}): Promise<void> {
    if (!REX_BLOCK) return say(strings.noRex, "failed");
    say(strings.opening);
    const resumed = session ?? tabs.mainSession(card);
    if (!resumed) return startClaude(card, text);
    const shown = await tabs.show(card, resumed);
    if (!shown.ok) return say(shown.why, "failed");
    if (!text) return say(shown.trouble ?? shown.said, shown.trouble ? "failed" : "ok");
    const failed = (await type(shown.pane, text)) ?? shown.trouble;
    say(failed ?? strings.typed, failed ? "failed" : "ok");
  }

  async function startClaude(card: Card, text: string): Promise<void> {
    const cwd = tabs.folderFor(card, null),
      id = randomUUID();
    const prompt =
      text || (card.status === "idea" ? card.title : strings.pickUp(store.pathOf(card.id)));
    const tab = await tabs.openTab(card.title, cwd, id, "--session-id");
    if (!tab.ok) return say(tab.why, "failed");
    // The tab is open whatever happens to the card: go on, and leave what went wrong on the screen.
    const unlinked = link(card, id, cwd);
    if (unlinked) say(unlinked, "failed");
    const lost = await showInApp(tab.pane),
      failed = (await type(tab.pane, prompt)) ?? unlinked ?? (lost && strings.notShown(lost));
    say(failed ?? strings.typed, failed ? "failed" : "ok");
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

  // Puts the session just started on its card. What went wrong, if something did.
  function link(card: Card, id: string, cwd: AbsolutePath): string | null {
    try {
      if (card.status === "idea") store.setStatus(card.id, "active");
      store.addSession(card.id, {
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

  async function openEditor(card: Card): Promise<void> {
    const path = store.pathOf(card.id);
    if (!REX_BLOCK) return say(path);
    const tab = await newTab(
      tabArgs(notebook, strings.card(card.title), notebook.dir, [
        ...(EDITOR || "vi").split(" "),
        path,
      ]),
    );
    if (!tab.ok) return say(tab.why || strings.noTab, "failed");
    const lost = await showInApp(tab.pane);
    say(lost ? strings.notShown(lost) : strings.edited, lost ? "failed" : "ok");
  }
  return { openClaude, openEditor };
}
