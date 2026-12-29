// Talking to Rex, through its command line: opening a tab, finding the pane a program runs in, going to it.
import type { AbsolutePath } from "./card.ts";
import { fieldsOf, isText, listOf } from "./json.ts";
import type { Notebook } from "./notebook.ts";
import { run } from "./run.ts";
import type { Ran } from "./run.ts";
import { fit } from "./tui/text.ts";

export const rex = (args: string[], stdin = ""): Promise<Ran> => run("rex", args, stdin);

// Puts Rex in front of the other apps. To do before going to a pane: Rex comes back on the tab it last showed,
// even when another was asked for just before. What went wrong, if something did.
export async function bringForward(): Promise<string | null> {
  const { ok, err } = await run("open", ["-a", "Rex"]);
  return ok ? null : err;
}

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
  const { ok, out } = await rex(["block", "call", "-b", pane, "process"]);
  return ok ? fieldsOf(fieldsOf(JSON.parse(out))["foreground"])["pid"] : null;
}

// The pane that the process `pid` runs in, whichever session of Rex has it. null when it is in none: it was
// started in another terminal.
export async function paneOf(pid: number): Promise<string | null> {
  const sessions = idsOf(await listed(["ls"], "sessions"), "session_id");
  const lists = await Promise.all(
    sessions.map((session) => listed(["block", "ls", "-s", session], "blocks")),
  );
  const panes = idsOf(lists.flat(), "block_id"),
    running = await Promise.all(panes.map(processIn));
  return panes[running.indexOf(pid)] ?? null;
}
