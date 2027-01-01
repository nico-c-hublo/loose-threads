// What has the system start the server of the web interface when the person logs in, without a terminal: launchd on macOS,
// systemd on Linux. Each reads a file that says how, and has a command to be told of it.
import { mkdirSync, realpathSync, rmSync } from "node:fs";
import { delimiter, join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import type { AbsolutePath } from "./card.ts";
import { isOutOfReach } from "./errors.ts";
import { isFile, replaceFile } from "./files.ts";
import { expand, inside, shorten } from "./paths.ts";
import { run } from "./run.ts";

export type Service = {
  log: () => string; // where what goes wrong is, as the person can look at it
  isInstalled: () => boolean;
  start: (command: string[]) => Promise<void>; // now, and each time that the person logs in
  stop: () => Promise<void>;
  remove: () => Promise<void>;
  endsWithSession: () => Promise<boolean>; // whether it stops once the person has logged out everywhere
};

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

// A service has almost nothing of what a terminal has. The page needs what finds `rex`, `git` and the editor.
const NEEDED = ["PATH", "SHELL", "EDITOR", "XDG_CONFIG_HOME"];
function neededIn(env: NodeJS.ProcessEnv): [name: string, value: string][] {
  const { PATH = "" } = env,
    given: NodeJS.ProcessEnv = {
      ...env,
      PATH: [...new Set(PATH.split(delimiter))].join(delimiter),
    };
  return NEEDED.flatMap((name): [string, string][] => {
    const value = given[name];
    return value ? [[name, value]] : [];
  });
}

const LABEL = "loose-threads.web",
  PLIST = `${LABEL}.plist`;
const logPath = (): AbsolutePath => expand("~/Library/Logs/loose-threads.log"),
  agents = (): AbsolutePath => expand("~/Library/LaunchAgents"),
  domain = (): string => `gui/${process.getuid?.() ?? ""}`;
const escaped = (text: string): string =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const string = (text: string): string => `<string>${escaped(text)}</string>`;
const dict = (values: Record<string, string>): string =>
  `<dict>${Object.entries(values)
    .map(([key, value]) => `<key>${escaped(key)}</key>${value}`)
    .join("\n")}</dict>`;

export const plistOf = (
  command: string[],
  env = process.env,
): string => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
${dict({
  Label: string(LABEL),
  ProgramArguments: `<array>${command.map(string).join("")}</array>`,
  EnvironmentVariables: dict(
    Object.fromEntries(neededIn(env).map(([name, value]) => [name, string(value)])),
  ),
  StandardOutPath: string(logPath()),
  StandardErrorPath: string(logPath()),
  RunAtLoad: "<true/>",
  KeepAlive: "<true/>", // started again whenever it ends, after ten seconds if it had just started
})}
</plist>
`;

const isLoaded = async (): Promise<boolean> =>
  (await run("launchctl", ["print", `${domain()}/${LABEL}`])).ok;
// launchctl comes back before the service has ended.
async function bootOut(): Promise<void> {
  if (!(await isLoaded())) return;
  const { err } = await run("launchctl", ["bootout", `${domain()}/${LABEL}`]);
  for (let i = 0; await isLoaded(); i++) {
    if (i === 50) throw new Error(`launchctl: ${err || "bootout: timed out"}`);
    await wait(100);
  }
}
export const launchd: Service = {
  log: () => shorten(logPath()),
  isInstalled: () => isFile(inside(agents(), PLIST)),
  async start(command) {
    for (const dir of [agents(), inside(logPath(), "..")]) mkdirSync(dir, { recursive: true });
    replaceFile(agents(), PLIST, plistOf(command));
    const { ok, err } = await run("launchctl", ["bootstrap", domain(), inside(agents(), PLIST)]);
    if (!ok) throw new Error(`launchctl: ${err}`);
  },
  stop: bootOut,
  async remove() {
    await bootOut();
    rmSync(inside(agents(), PLIST), { force: true });
  },
  endsWithSession: async () => false, // nobody logs out of a Mac and expects it to go on
};

const UNIT = "loose-threads.service";
const units = (env = process.env): AbsolutePath =>
  inside(expand(env["XDG_CONFIG_HOME"] || "~/.config"), "systemd", "user");
// Between quotes, where `%` starts a name of systemd's own, and `$` that of a variable in a command.
const quoted = (text: string): string =>
  `"${text.replaceAll("\\", "\\\\").replaceAll('"', '\\"').replaceAll("%", "%%")}"`;
// `$$$$` is two of them: JavaScript has a use for it too.
export const unitOf = (command: string[], env = process.env): string => `[Unit]
Description=Loose threads: the notebooks in the browser

[Service]
ExecStart=${command.map((part) => quoted(part).replaceAll("$", "$$$$")).join(" ")}
${neededIn(env)
  .map(([name, value]) => `Environment=${quoted(`${name}=${value}`)}`)
  .join("\n")}
Restart=always
RestartSec=10

[Install]
WantedBy=default.target
`;
async function systemctl(...args: string[]): Promise<void> {
  const { ok, err } = await run("systemctl", ["--user", ...args], { timeout: 60_000 }); // it has to end first
  if (!ok) throw new Error(`systemctl: ${err}`);
}
const isUnit = (): boolean => isFile(inside(units(), UNIT));
export const systemd: Service = {
  log: () => `journalctl --user -u ${UNIT}`,
  isInstalled: isUnit,
  async start(command) {
    mkdirSync(units(), { recursive: true });
    replaceFile(units(), UNIT, unitOf(command));
    await systemctl("daemon-reload");
    await systemctl("enable", "--now", UNIT);
  },
  async stop() {
    if (isUnit()) await systemctl("stop", UNIT);
  },
  async remove() {
    if (!isUnit()) return;
    await systemctl("disable", "--now", UNIT);
    rmSync(inside(units(), UNIT));
    await systemctl("daemon-reload");
  },
  async endsWithSession() {
    const { ok, out } = await run("loginctl", [
      "show-user",
      String(process.getuid?.() ?? ""),
      "-P",
      "Linger",
    ]);
    return ok && out.trim() === "no";
  },
};
export const serviceHere = (): Service => (process.platform === "darwin" ? launchd : systemd);
