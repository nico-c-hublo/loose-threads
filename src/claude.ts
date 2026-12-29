// Opening Claude Code in a Rex tab. A reply or an idea is typed into Claude's prompt, never sent:
// pressing Enter there stays the person's call.
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
import { fit } from "./tui/text.ts";
import type { Tone } from "./tui/theme.ts";
import type { AbsolutePath, Card, Session } from "./card.ts";
import { today } from "./dates.ts";
import { messageOf } from "./errors.ts";
import type { Notebook } from "./notebook.ts";
import { expand } from "./paths.ts";
import type { Store } from "./store.ts";
import type { PanelStrings } from "./strings/index.ts";

type Ran = { ok: boolean; out: string; err: string };
const rex = (args: string[], stdin = ""): Promise<Ran> =>
  new Promise((resolve) => {
    const child = spawn("rex", args, { stdio: ["pipe", "pipe", "pipe"], timeout: 15000 });
    let out = "",
      err = "";
    child.stdout.on("data", (chunk: Buffer) => {
      out += chunk.toString();
    });
    child.stderr.on("data", (chunk: Buffer) => {
      err += chunk.toString();
    });
    child.stdin.on("error", () => {}); // rex stopped before reading it: "close" tells how it ended
    child.stdin.end(stdin);
    child.on("error", (error) => resolve({ ok: false, out, err: error.message }));
    child.on("close", (code) => resolve({ ok: code === 0, out, err: err.trim() }));
  });
const label = (title: string): string => fit(title.replace(/^[-\s]+/, "") || "Loose threads", 28);

// The arguments of the tab that runs `command`. --interactive: it reads the shell's startup files,
// so tools that set the environment per folder (mise, direnv) do their work there too. The Claude
// configuration is named only when it isn't the usual one: naming ~/.claude isn't the same as
// leaving it out, Claude Code would look for its login elsewhere.
export const tabArgs = (
  { claudeDir, claudeIsUsual }: Notebook,
  title: string,
  cwd: AbsolutePath,
  command: string[],
): string[] => [
  "window",
  "new",
  label(title),
  "--json",
  "--interactive",
  "-c",
  cwd,
  ...(claudeIsUsual ? [] : ["--env", `CLAUDE_CONFIG_DIR=${claudeDir}`]),
  "--",
  ...command,
];

type Surroundings = {
  notebook: Notebook;
  store: Store;
  strings: PanelStrings;
  say: (text: string, tone?: Tone) => void;
};
// What to open: the `session` that was chosen, if one was, and what to type into Claude's prompt.
type Wanted = { text?: string; session?: Session | null };

export function createLauncher({ notebook, store, strings, say }: Surroundings) {
  const open = new Map<string, string>(); // session id -> the block showing it, for the tabs opened from here
  const { REX_BLOCK, EDITOR } = process.env;

  // Resumes the thread's latest session that can be, or starts one from the card and links it to it.
  async function openClaude(card: Card, { text = "", session = null }: Wanted = {}): Promise<void> {
    if (!REX_BLOCK) return say(strings.noRex, "failed");
    if (session) {
      const found = store.resumable(session);
      if (!found.ok)
        return say(strings.notResumed(strings.why[found.why](session.machine)), "failed");
    }
    const resumed = session ?? card.sessions.find((past) => store.resumable(past).ok),
      shown = resumed && open.get(resumed.id);
    if (shown && !text && (await rex(["focus", shown])).ok)
      return say(strings.already(card.title), "ok");
    say(strings.opening);
    const folders = [card.dir && expand(card.dir), card.sessions[0]?.cwd];
    const cwd =
      resumed?.cwd ?? folders.find((folder) => folder && notebook.owns(folder)) ?? notebook.cwd;
    const id = resumed?.id ?? randomUUID();
    const prompt =
      text ||
      (resumed ? "" : card.status === "idea" ? card.title : strings.pickUp(store.pathOf(card.id)));
    const tab = await rex(
      tabArgs(notebook, card.title, cwd, ["claude", resumed ? "--resume" : "--session-id", id]),
    );
    const block = /block:[0-9a-f-]{36}/.exec(tab.out)?.[0];
    if (!tab.ok || !block) return say(tab.err || strings.noTab, "failed");
    open.set(id, block);
    // The tab is open whatever happens to the card: go on, and leave what went wrong on the screen.
    const unlinked = resumed ? null : link(card, id, cwd);
    if (unlinked) say(unlinked, "failed");
    const done = (said: string): void => say(unlinked ?? said, unlinked ? "failed" : "ok");
    if (!prompt) return done(strings.opened(card.title));
    for (let i = 0; i < 40; i++) {
      await wait(500);
      if (!/^❯/m.test((await rex(["capture", "-b", block, "--trim"])).out)) continue;
      await wait(700);
      const sent = await rex(["send", "-b", block], prompt);
      return sent.ok ? done(strings.typed) : say(sent.err, "failed");
    }
    say(strings.notReady, "failed");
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
    const tab = await rex(
      tabArgs(notebook, strings.card(card.title), notebook.dir, [
        ...(EDITOR || "vi").split(" "),
        path,
      ]),
    );
    say(tab.ok ? strings.edited : tab.err, tab.ok ? "ok" : "failed");
  }
  return { openClaude, openEditor };
}
