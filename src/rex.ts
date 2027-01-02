// Talking to Rex, through its command line: opening a tab, finding the pane a program runs in, going to it.
import { accessSync, constants } from "node:fs";
import { delimiter, join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { stripVTControlCharacters } from "node:util";
import type { AbsolutePath } from "./card.ts";
import { messageOf } from "./errors.ts";
import { fieldsOf, isText, listOf } from "./json.ts";
import type { Notebook } from "./notebook.ts";
import { run } from "./run.ts";
import type { Ran } from "./run.ts";
import { fit } from "./tui/text.ts";

export const rex = (args: string[], stdin = ""): Promise<Ran> => run("rex", args, { stdin });

// Whether its command is found from here. Rex puts it in the PATH of its own tabs: a server that was started in another
// terminal has none, even if Rex is there.
export function isRexFound(): boolean {
  const dirs = (process.env["PATH"] ?? "").split(delimiter);
  return dirs.some((dir) => {
    try {
      accessSync(join(dir, "rex"), constants.X_OK);
      return true;
    } catch {
      return false; // not in this one
    }
  });
}

// Rex looks for a pane in the session that the command comes from. Named as the session too, a pane stands for the
// one that it is in.
export const inPane = (pane: string): string[] => ["-s", pane, "-b", pane];

// Puts Rex in front of the other apps. What went wrong, if something did.
export async function bringForward(): Promise<string | null> {
  const { ok, err } = await run("open", ["-a", "Rex"]);
  return ok ? null : err;
}

const label = (title: string): string => fit(title.replace(/^[-\s]+/, "") || "Loose threads", 28);

// What starts Claude Code with these arguments. A command that the person chose may be a function or an alias of
// theirs, which only their interactive shell knows: Rex runs programs alone. Without `set +m`, Ctrl-Z would stop Claude
// and leave the shell with nothing more to do: it would end, and Claude with it. A command that isn't found (127) waits
// for Enter, or its tab would close before anyone reads why.
export const claudeArgs = (
  { claudeCommand }: Pick<Notebook, "claudeCommand">,
  args: string[],
  shell = process.env["SHELL"] || "/bin/sh",
): string[] =>
  claudeCommand === null
    ? ["claude", ...args]
    : [
        ...[shell, "-ic", `set +m; ${claudeCommand} "$@"; [ $? -ne 127 ] || read -r REPLY`],
        ...[claudeCommand, ...args],
      ];

// The arguments of the tab that runs `command`. --interactive: it reads the shell's startup files,
// so tools that set the environment per folder (mise, direnv) do their work there too. The Claude
// configuration is named only when it isn't the usual one: naming ~/.claude isn't the same as
// leaving it out, Claude Code would look for its login elsewhere.
// `where` is the session of Rex that it goes in, or a pane of it: null when Rex knows by itself, and "new" when there is none.
export const tabArgs = (
  { claudeDir, claudeIsUsual }: Notebook,
  title: string,
  cwd: AbsolutePath,
  command: string[],
  where: string | null = null,
): string[] => [
  ...(where === "new"
    ? ["new", label(title), "--window", label(title)]
    : ["window", "new", ...(where === null ? [] : ["-s", where]), label(title)]),
  "--json",
  "--interactive",
  "-c",
  cwd,
  ...(claudeIsUsual ? [] : ["--env", `CLAUDE_CONFIG_DIR=${claudeDir}`]),
  "--",
  ...command,
];

// What a listing of Rex's holds. A Rex that doesn't answer is an error: nothing can be said of its panes.
async function listed(args: string[], name: string): Promise<Record<string, unknown>[]> {
  const { ok, out, err } = await rex([...args, "--json"]);
  if (!ok) throw new Error(err || `rex ${args.join(" ")}`);
  return listOf(fieldsOf(JSON.parse(out))[name]).map(fieldsOf);
}
const idsOf = (list: Record<string, unknown>[], name: string): string[] =>
  list.flatMap((one) => one[name]).filter(isText);

// The process in front in a pane, null when there is none, or when the pane has just closed.
async function processIn(pane: string): Promise<unknown> {
  const { ok, out } = await rex(["block", "call", ...inPane(pane), "process"]);
  return ok ? fieldsOf(fieldsOf(JSON.parse(out))["foreground"])["pid"] : null;
}

// Whether a pane is still open.
export const isThere = async (pane: string): Promise<boolean> =>
  (await rex(["block", "call", ...inPane(pane), "process"])).ok;

// Whether the pane that a process was started in is closed. Rex lets what ran in a closed tab go on for a minute, in
// case the person wants the tab back, and lists its pane nowhere. Only the process still tells which one it was.
export async function isPaneClosed(pid: number): Promise<boolean> {
  const { ok, out } = await run("ps", ["eww", "-o", "command=", "-p", String(pid)]);
  if (!ok) return true; // it has just ended
  const pane = out.match(/(?<= REX_BLOCK=)\S+/g)?.at(-1); // what the command itself says comes before
  return pane !== undefined && !(await isThere(pane));
}

// The process that leads the group of `pid`: itself, or the shell or the script that started it.
async function leaderOf(pid: number): Promise<number> {
  const { ok, out } = await run("ps", ["-o", "pgid=", "-p", String(pid)]);
  return ok ? Number(out) : pid; // it has just ended
}

const sessionIds = async (): Promise<string[]> =>
  idsOf(await listed(["ls"], "sessions"), "session_id");

// The pane that the process `pid` runs in, whichever session of Rex has it. null when it is in none: it was
// started in another terminal. Of a group of processes, Rex names the leader as the one in front.
export async function paneOf(pid: number): Promise<string | null> {
  const sessions = await sessionIds();
  const lists = await Promise.all(
    sessions.map((session) => listed(["block", "ls", "-s", session], "blocks")),
  );
  const panes = idsOf(lists.flat(), "block_id"),
    [leader, ...running] = await Promise.all([leaderOf(pid), ...panes.map(processIn)]);
  return panes[running.findIndex((one) => one === pid || one === leader)] ?? null;
}

// Beside which pane, or in which session, a new tab goes. null when Rex knows by itself: in the session of the pane that
// this runs in. A service runs in none: Rex then refuses to choose between several sessions, and doesn't tell which one
// its app shows. So the tab goes beside the first of these processes that is in a pane, or else in the first session.
// "new" when Rex has no session, as on a computer that has just started and that nobody is in front of.
export async function whereToOpen(
  pids: () => number[],
  { REX_BLOCK, REX_SESSION } = process.env,
): Promise<string | null> {
  if (REX_BLOCK || REX_SESSION) return null;
  const [first, ...others] = await sessionIds();
  if (first === undefined) return "new";
  if (!others.length) return null; // nothing to choose
  for (const pid of pids()) {
    const pane = await paneOf(pid);
    if (pane !== null) return pane;
  }
  return first;
}

// What is written at the prompt of Claude Code in a pane, null when there is none in sight. It is the last line with its sign:
// those above are what was sent. In an empty one, Claude Code may propose something, in dim letters.
const DIM = "\u001b[2m";
async function promptAt(pane: string): Promise<string | null> {
  const { ok, out } = await rex(["capture", ...inPane(pane), "--trim", "--format=vt"]);
  if (!ok) return null;
  const line = out.split("\n").findLast((one) => stripVTControlCharacters(one).startsWith("❯"));
  if (line === undefined) return null;
  const [first = "", ...dim] = line.split(DIM),
    written = [first, ...dim.map((part) => part.replace(/^[^\u001b]*/, ""))].join("");
  return stripVTControlCharacters(written).slice(1).trim();
}
// Has Claude Code run one of its commands in a pane, as if the person typed it. Enter would also accept what Claude may be
// asking, or send what the person has begun to write: it is only pressed on the command alone. `taken` when something else
// is written there, and `lost` when the command never showed.
const LOOKS = 10; // times, for what is typed to show
export async function runIn(pane: string, command: string): Promise<"done" | "taken" | "lost"> {
  if ((await promptAt(pane)) !== "") return "taken";
  if (!(await rex(["send", ...inPane(pane)], command)).ok) return "lost";
  for (let i = 0; i < LOOKS; i++) {
    await wait(200);
    if ((await promptAt(pane)) !== command) continue;
    return (await rex(["send-key", ...inPane(pane), "enter"])).ok ? "done" : "lost";
  }
  return "lost";
}

// Opens a tab, and gives its pane. The app goes on showing what it showed.
export async function newTab(
  args: string[],
): Promise<{ ok: true; pane: string } | { ok: false; why: string }> {
  const { ok, out, err } = await rex(args),
    pane = /block:[0-9a-f-]{36}/.exec(out)?.[0];
  return ok && pane ? { ok, pane } : { ok: false, why: err };
}

// The app on this computer: a phone or another Mac may be connected too.
async function appHere(): Promise<string | undefined> {
  const clients = await listed(["client", "ls"], "clients");
  const app = clients.find(
    ({ info, principal }) =>
      fieldsOf(info)["kind"] === "app" && fieldsOf(principal)["transport"] === "unix",
  );
  return isText(app?.["client_id"]) ? app["client_id"] : undefined;
}

// Has the app show the pane that is in front in its session. `rex focus` only puts it there: each app has a tab
// of its own on show, which changes when the app is asked itself. What went wrong, if something did.
export async function showInApp(pane: string): Promise<string | null> {
  try {
    const app = await appHere(),
      { ok, out, err } = await rex(["session", "inspect", pane, "--json"]);
    if (!ok) return err;
    const { session_id: session, active_window_id: tab } = fieldsOf(JSON.parse(out));
    const asked = await rex([
      ...(app ? ["-C", app] : []),
      ...["do", "session.select", `session_id=${String(session)}`, `window_id=${String(tab)}`],
    ]);
    return asked.ok ? null : asked.err;
  } catch (error) {
    return messageOf(error);
  }
}
