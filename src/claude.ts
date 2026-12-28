// Opening Claude Code in a Rex tab. A reply or an idea is typed into Claude's prompt, never sent:
// pressing Enter there stays the person's call.
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { fit } from "./tui/text.ts";
import { expand } from "./paths.ts";
import { today } from "./store.ts";
import { whyText } from "./strings.ts";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const rex = (args, stdin) => new Promise((resolve) => {
  const p = spawn("rex", args, { stdio: ["pipe", "pipe", "pipe"], timeout: 15000 });
  let out = "", err = "";
  p.stdout.on("data", (d) => { out += d; }); p.stderr.on("data", (d) => { err += d; });
  p.stdin.on("error", () => {}); // rex stopped before reading it: "close" tells how it ended
  p.stdin.end(stdin ?? "");
  p.on("error", (e) => resolve({ ok: false, out, err: e.message }));
  p.on("close", (code) => resolve({ ok: code === 0, out, err: err.trim() }));
});
const label = (title) => fit(title.replace(/^[-\s]+/, "") || "Loose threads", 28);

// The arguments of the tab that runs `command`. --interactive: it reads the shell's startup files,
// so tools that set the environment per folder (mise, direnv) do their work there too. The Claude
// configuration is named only when it isn't the usual one: naming ~/.claude isn't the same as
// leaving it out, Claude Code would look for its login elsewhere.
export const tabArgs = (instance, title, cwd, command) => ["window", "new", label(title), "--json", "--interactive", "-c", cwd,
  ...(instance.claudeIsUsual ? [] : ["--env", `CLAUDE_CONFIG_DIR=${instance.claudeDir}`]), "--", ...command];

export function createLauncher({ instance, store, S, say }) {
  const open = new Map(); // session id -> the block showing it, for the tabs opened from here

  // Resumes the thread's latest session that can be, or starts one from the card and links it to it.
  async function openClaude(thread, { text = "", session = null } = {}) {
    if (!process.env.REX_BLOCK) return say(S.noRex, "failed");
    if (session) { const r = store.resumable(session); if (!r.ok) return say(S.notResumed(whyText(S, r, session)), "failed"); }
    const s = session ?? thread.sessions.find((x) => store.resumable(x).ok);
    if (s && !text && open.has(s.id) && (await rex(["focus", open.get(s.id)])).ok) return say(S.already(thread.title), "ok");
    say(S.opening);
    const cwd = s?.cwd ?? [thread.dir && expand(thread.dir), thread.sessions[0]?.cwd].find((d) => d && instance.owns(d)) ?? instance.cwd;
    const id = s?.id ?? randomUUID(), prompt = text || (s ? "" : thread.status === "idea" ? thread.title : S.pickUp(store.pathOf(thread.id)));
    const r = await rex(tabArgs(instance, thread.title, cwd, ["claude", s ? "--resume" : "--session-id", id]));
    const block = /block:[0-9a-f-]{36}/.exec(r.out)?.[0];
    if (!r.ok || !block) return say(r.err || S.noTab, "failed");
    open.set(id, block);
    // The tab is open whatever happens to the card: go on, and leave what went wrong on the screen.
    let unlinked = null;
    const done = (text) => say(unlinked ?? text, unlinked ? "failed" : "ok");
    if (!s) {
      try {
        if (thread.status === "idea") store.setStatus(thread.id, "active");
        store.addSession(thread.id, { id, date: today(), machine: instance.machine, title: thread.title, cwd });
      } catch (e) { say(unlinked = S.notLinked(thread.title, e.message), "failed"); }
    }
    if (!prompt) return done(S.opened(thread.title));
    for (let i = 0; i < 40; i++) {
      await wait(500);
      if (!/^❯/m.test((await rex(["capture", "-b", block, "--trim"])).out)) continue;
      await wait(700);
      const sent = await rex(["send", "-b", block], prompt);
      return sent.ok ? done(S.typed) : say(sent.err, "failed");
    }
    say(S.notReady, "failed");
  }

  async function openEditor(thread) {
    const path = store.pathOf(thread.id);
    if (!process.env.REX_BLOCK) return say(path);
    const r = await rex(tabArgs(instance, S.card(thread.title), instance.dir, [...(process.env.EDITOR || "vi").split(" "), path]));
    say(r.ok ? S.edited : r.err, r.ok ? "ok" : "failed");
  }
  return { openClaude, openEditor };
}
