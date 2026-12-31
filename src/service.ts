// The service of macOS that starts the server of the web interface when the person logs in, without a terminal: a file
// that launchd reads, and what launchctl is told.
import { mkdirSync, realpathSync, rmSync } from "node:fs";
import { delimiter, join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import type { AbsolutePath } from "./card.ts";
import { isOutOfReach } from "./errors.ts";
import { isFile, replaceFile } from "./files.ts";
import { expand, inside } from "./paths.ts";
import { run } from "./run.ts";

const LABEL = "loose-threads.web",
  FILE = `${LABEL}.plist`;
// What the service would have said in a terminal.
export const logPath = (): AbsolutePath => expand("~/Library/Logs/loose-threads.log");
const agents = (): AbsolutePath => expand("~/Library/LaunchAgents");
const domain = (): string => `gui/${process.getuid?.() ?? ""}`;

// The path that this Node goes by in the PATH. Its real one can have a version in it, and be gone after an update.
export function nodePath(node = process.execPath, path = process.env["PATH"] ?? ""): string {
  const isIt = (file: string): boolean => {
    try {
      return realpathSync(file) === realpathSync(node);
    } catch (error) {
      if (isOutOfReach(error)) return false; // not in this folder
      throw error;
    }
  };
  return (
    path
      .split(delimiter)
      .map((dir) => join(dir, "node"))
      .find((file) => file !== node && isIt(file)) ?? node
  );
}

const escaped = (text: string): string =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const string = (text: string): string => `<string>${escaped(text)}</string>`;
const dict = (values: Record<string, string>): string =>
  `<dict>${Object.entries(values)
    .map(([key, value]) => `<key>${escaped(key)}</key>${value}`)
    .join("\n")}</dict>`;

// launchd gives a service almost nothing of what a terminal has. The page needs what finds `rex`, `git` and the editor.
const NEEDED = ["PATH", "SHELL", "EDITOR", "XDG_CONFIG_HOME"];
export function plistOf(command: string[], env = process.env): string {
  const { PATH = "" } = env,
    given: NodeJS.ProcessEnv = {
      ...env,
      PATH: [...new Set(PATH.split(delimiter))].join(delimiter),
    };
  const kept = NEEDED.flatMap((name) => {
    const value = given[name];
    return value ? [[name, string(value)] as const] : [];
  });
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
${dict({
  Label: string(LABEL),
  ProgramArguments: `<array>${command.map(string).join("")}</array>`,
  EnvironmentVariables: dict(Object.fromEntries(kept)),
  StandardOutPath: string(logPath()),
  StandardErrorPath: string(logPath()),
  RunAtLoad: "<true/>",
  KeepAlive: "<true/>", // started again whenever it ends, after ten seconds if it had just started
})}
</plist>
`;
}

export const isInstalled = (): boolean => isFile(inside(agents(), FILE));

const isLoaded = async (): Promise<boolean> =>
  (await run("launchctl", ["print", `${domain()}/${LABEL}`])).ok;
// launchctl comes back before the service has ended.
export async function stopService(): Promise<void> {
  if (!(await isLoaded())) return;
  const { err } = await run("launchctl", ["bootout", `${domain()}/${LABEL}`]);
  for (let i = 0; await isLoaded(); i++) {
    if (i === 50) throw new Error(`launchctl: ${err || "bootout: timed out"}`);
    await wait(100);
  }
}
// Starts it now, and each time that the person logs in.
export async function startService(command: string[]): Promise<void> {
  for (const dir of [agents(), inside(logPath(), "..")]) mkdirSync(dir, { recursive: true });
  replaceFile(agents(), FILE, plistOf(command));
  const { ok, err } = await run("launchctl", ["bootstrap", domain(), inside(agents(), FILE)]);
  if (!ok) throw new Error(`launchctl: ${err}`);
}
export async function removeService(): Promise<void> {
  await stopService();
  rmSync(inside(agents(), FILE), { force: true });
}
