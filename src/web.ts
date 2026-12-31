// `loose-threads web`: starts the server of this notebook and opens its page in the browser. When it is running
// already, it only opens the page.
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import type { AbsolutePath } from "./card.ts";
import { codeOf, isMissing } from "./errors.ts";
import { fieldsOf, isText } from "./json.ts";
import type { Notebook } from "./notebook.ts";
import { expand, inside, shorten } from "./paths.ts";
import { isRexFound } from "./rex.ts";
import { run } from "./run.ts";
import { addressOf, openServer } from "./server.ts";
import type { Server } from "./server.ts";
import { stringsFor } from "./strings/index.ts";

const REPOSITORY = expand(join(import.meta.dirname, "..")),
  PAGE = inside(REPOSITORY, "web", "dist");
const PORTS = Array.from({ length: 10 }, (_, n) => 4390 + n); // one for each notebook that is open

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

// The notebook whose server has this port, null when it is free or something else's.
async function homeAt(port: number): Promise<string | null> {
  try {
    const answer = await fetch(`${addressOf(port)}/api/notebook`, {
        signal: AbortSignal.timeout(1000),
      }),
      { home } = fieldsOf(await answer.json());
    return isText(home) ? home : null;
  } catch {
    return null; // nobody there, or not one of ours
  }
}

async function firstFree(notebook: Notebook, page: AbsolutePath): Promise<Server | null> {
  for (const port of PORTS)
    try {
      return await openServer({ notebook, page, port });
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

  const homes = await Promise.all(PORTS.map(homeAt)),
    port = PORTS[homes.indexOf(notebook.home)];
  const server = port === undefined ? await firstFree(notebook, page) : null;
  if (port === undefined && !server)
    throw new Error(strings.noPort(PORTS[0] ?? 0, PORTS.at(-1) ?? 0));
  const address = server?.address ?? addressOf(port ?? 0);
  console.log(server ? strings.started(address) : strings.already(address));
  if (server && !isRexFound()) console.error(panel.rexNotFound);
  const browser = await run("open", [address]);
  if (!browser.ok) console.error(strings.noBrowser(browser.err));
  return server;
}
