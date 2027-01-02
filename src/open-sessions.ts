// The sessions that are open now. Claude Code keeps a file for each of its processes in sessions/, under its
// configuration. It doesn't document it: if that stops, no session is known to be open, and nothing else changes.
import { readFileSync, readdirSync } from "node:fs";
import type { AbsolutePath } from "./card.ts";
import { openSessionsOf } from "./claude-files.ts";
import { codeOf, isMissing } from "./errors.ts";
import { fieldsOf, isText } from "./json.ts";
import { inside } from "./paths.ts";
import { inAppOf } from "./snapshot.ts";

// `busy` while Claude is working on a reply, `atRest` once it has nothing to do nor to ask, and `inApp` its id in the app
// of Claude.
export type OpenSession = {
  id: string;
  pid: number;
  busy: boolean;
  atRest: boolean;
  inApp: string | null;
};

export function isAlive(pid: number): boolean {
  try {
    return process.kill(pid, 0); // sends nothing: only asks
  } catch (error) {
    return codeOf(error) === "EPERM"; // someone else's, but there
  }
}
function sessionIn(file: AbsolutePath): OpenSession | null {
  let text: string;
  try {
    text = readFileSync(file, "utf8");
  } catch (error) {
    if (isMissing(error)) return null; // closed since the folder was listed
    throw error;
  }
  try {
    const { sessionId, pid, status, bridgeSessionId } = fieldsOf(JSON.parse(text));
    return isText(sessionId) && typeof pid === "number" && isAlive(pid)
      ? {
          ...{ id: sessionId, pid, busy: status === "busy", atRest: status === "idle" },
          inApp: inAppOf(bridgeSessionId),
        }
      : null;
  } catch {
    return null; // still being written
  }
}

export function openSessions(claudeDir: AbsolutePath): OpenSession[] {
  const dir = openSessionsOf(claudeDir);
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch (error) {
    if (isMissing(error)) return []; // no session was ever open with this configuration
    throw error;
  }
  return names
    .filter((name) => /^\d+\.json$/.test(name))
    .flatMap((name) => sessionIn(inside(dir, name)) ?? []);
}
