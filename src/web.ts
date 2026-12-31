// `loose-threads web`: starts the server of this notebook and opens its page in the browser. When it is running
// already, it only opens the page.
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import type { AbsolutePath } from "./card.ts";
import { codeOf, isMissing } from "./errors.ts";
import { fieldsOf } from "./json.ts";
import type { Notebook } from "./notebook.ts";
import { expand, inside, shorten } from "./paths.ts";
import { isRexFound } from "./rex.ts";
import { run } from "./run.ts";
import { addressOf, openServer } from "./server.ts";
import { addServed, hostOf, loadServed, sameAddress } from "./served.ts";
import type { Server } from "./server.ts";
import { stringsFor } from "./strings/index.ts";

const REPOSITORY = expand(join(import.meta.dirname, "..")),
  PAGE = inside(REPOSITORY, "web", "dist");
const PORTS = Array.from({ length: 10 }, (_, n) => 4390 + n); // the first that is free

const changedAt = (file: string): number => statSync(file).mtimeMs;
// When the page was built, null when it never was.
function builtAt(page: AbsolutePath): number | null {
  try {
    return changedAt(inside(page, "index.html"));
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }
}
// When what it is built from last changed.
const sourcesChangedAt = (): number =>
  Math.max(
    ...["src", "web"].flatMap((folder) =>
      readdirSync(inside(REPOSITORY, folder), { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile() && !entry.parentPath.startsWith(PAGE))
        .map((entry) => changedAt(join(entry.parentPath, entry.name))),
    ),
  );

// Whether the server at this address has this notebook.
async function isAt(address: string, { home }: Notebook): Promise<boolean> {
  try {
    const answer = await fetch(`${address}/api/notebook`, { signal: AbortSignal.timeout(1000) });
    return fieldsOf(await answer.json())["home"] === home;
  } catch {
    return false; // nobody there, or not one of ours
  }
}

async function firstFree(page: AbsolutePath): Promise<{ server: Server; port: number } | null> {
  for (const port of PORTS)
    try {
      return { server: await openServer({ served: loadServed, page, port }), port };
    } catch (error) {
      if (codeOf(error) !== "EADDRINUSE") throw error;
    } // taken: try the next
  return null;
}

// The server, null when it was there already.
export async function runWeb(notebook: Notebook, page = PAGE): Promise<Server | null> {
  const { web: strings, panel } = stringsFor(notebook.lang),
    built = builtAt(page);
  if (built === null) throw new Error(strings.notBuilt(shorten(REPOSITORY)));
  if (built < sourcesChangedAt()) console.error(strings.oldBuild(shorten(REPOSITORY)));

  const host = hostOf(notebook);
  if (sameAddress(notebook, loadServed())) throw new Error(strings.addressTaken(host));
  addServed(notebook);
  const there = await Promise.all(PORTS.map((port) => isAt(addressOf(host, port), notebook))),
    found = PORTS[there.indexOf(true)],
    started = found === undefined ? await firstFree(page) : null,
    port = found ?? started?.port;
  if (port === undefined) throw new Error(strings.noPort(PORTS[0] ?? 0, PORTS.at(-1) ?? 0));
  const server = started?.server ?? null,
    address = addressOf(host, port);
  console.log(server ? strings.started(address) : strings.already(address));
  if (server && !isRexFound()) console.error(panel.rexNotFound);
  const browser = await run("open", [address]);
  if (!browser.ok) console.error(strings.noBrowser(browser.err));
  return server;
}
