// Talking to Rex, through its command line: opening a tab, finding the pane a program runs in, going to it.
import { spawn } from "node:child_process";
import type { AbsolutePath } from "./card.ts";
import { fieldsOf, isText, listOf } from "./json.ts";
import type { Notebook } from "./notebook.ts";
import { fit } from "./tui/text.ts";

type Ran = { ok: boolean; out: string; err: string };
export const rex = (args: string[], stdin = ""): Promise<Ran> =>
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
