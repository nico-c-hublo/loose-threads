// `loose-threads web`: opens the page of this notebook in the browser, and starts the server before that when it isn't
// running. It is the same one for all the notebooks.
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import type { AbsolutePath } from "./card.ts";
import { codeOf, isMissing } from "./errors.ts";
import { fieldsOf } from "./json.ts";
import { CONFIG } from "./notebook.ts";
import type { Notebook } from "./notebook.ts";
import { expand, inside, shorten } from "./paths.ts";
import { isRexFound } from "./rex.ts";
import { run } from "./run.ts";
import { addressOf, openServer } from "./server.ts";
import { addServed, hostOf, loadServed, openServed, sameAddress } from "./served.ts";
import type { Server } from "./server.ts";
import { stringsFor } from "./strings/index.ts";

const REPOSITORY = expand(join(import.meta.dirname, "..")),
  PAGE = inside(REPOSITORY, "web", "dist");
const PORT = 4390;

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

// Whether the server at this address has this notebook. null when nothing answers.
async function isAt(address: string, { home }: Notebook): Promise<boolean | null> {
  let answer: Response;
  try {
    answer = await fetch(`${address}/api/notebook`, { signal: AbortSignal.timeout(1000) });
  } catch {
    return null; // nobody there
  }
  try {
    return fieldsOf(await answer.json())["home"] === home;
  } catch {
    return false; // not one of ours
  }
}

// Has the server show this notebook, whichever it was started for. Its address, unless it can't have one.
function register(notebook: Notebook): string {
  const { web: strings } = stringsFor(notebook.lang),
    host = hostOf(notebook);
  if (sameAddress(notebook, loadServed())) throw new Error(strings.addressTaken(host));
  const { claudeDir } = notebook;
  if (openServed(notebook.root ?? notebook.cwd).claudeDir !== claudeDir)
    throw new Error(
      strings.needsClaudeDir(shorten(claudeDir), shorten(inside(notebook.home, CONFIG))),
    );
  addServed(notebook);
  return host;
}

// The server, null when it was there already: it is the same one for all the notebooks.
type How = { page?: AbsolutePath; port?: number };
export async function runWeb(
  notebook: Notebook,
  { page = PAGE, port = PORT }: How = {},
): Promise<Server | null> {
  const { web: strings, panel } = stringsFor(notebook.lang),
    built = builtAt(page);
  if (built === null) throw new Error(strings.notBuilt(shorten(REPOSITORY)));
  if (built < sourcesChangedAt()) console.error(strings.oldBuild(shorten(REPOSITORY)));

  const address = addressOf(register(notebook), port),
    isThere = await isAt(address, notebook);
  if (isThere === false) throw new Error(strings.portTaken(port));
  const server = isThere
    ? null
    : await openServer({ served: loadServed, page, port }).catch((error) => {
        throw codeOf(error) === "EADDRINUSE" ? new Error(strings.portTaken(port)) : error;
      });
  console.log(server ? strings.started(address) : strings.already(address));
  if (server && !isRexFound()) console.error(panel.rexNotFound);
  const browser = await run("open", [address]);
  if (!browser.ok) console.error(strings.noBrowser(browser.err));
  return server;
}
