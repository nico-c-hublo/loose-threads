// `loose-threads web`: opens the page of this notebook in the browser, and starts the server before that when it isn't
// running. It is the same one for all the notebooks.
import { readdirSync, statSync, watch } from "node:fs";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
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
import type { Server, ServerOptions } from "./server.ts";
import {
  isInstalled,
  logPath,
  nodePath,
  removeService,
  startService,
  stopService,
} from "./service.ts";
import { stringsFor } from "./strings/index.ts";
import type { Strings, WebStrings } from "./strings/index.ts";

const REPOSITORY = expand(join(import.meta.dirname, "..")),
  PAGE = inside(REPOSITORY, "web", "dist"),
  COMMAND = inside(REPOSITORY, "bin", "loose-threads.js");
export const SERVE = ["web", "--serve"]; // what the service asks of the command
const PORT = 4390;
const QUIET = 500; // ms without a change, for a build to be over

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

// What answers at the address of a notebook: a server that has it, something else, or nothing.
type Answering = "ours" | "other" | "nothing";
async function whatIsAt(address: string, { home }: Notebook): Promise<Answering> {
  let answer: Response;
  try {
    answer = await fetch(`${address}/api/notebook`, { signal: AbortSignal.timeout(1000) });
  } catch {
    return "nothing"; // nobody there
  }
  try {
    return fieldsOf(await answer.json())["home"] === home ? "ours" : "other";
  } catch {
    return "other"; // it doesn't speak as ours does
  }
}

// Has the server show this notebook, whichever it was started for. Gives the name in its address, unless it can't have one.
function makeServed(notebook: Notebook): string {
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

function checkBuild(page: AbsolutePath, strings: WebStrings): void {
  const built = builtAt(page);
  if (built === null) throw new Error(strings.notBuilt(shorten(REPOSITORY)));
  if (built < sourcesChangedAt()) console.error(strings.oldBuild(shorten(REPOSITORY)));
}
async function openPage(address: string, strings: WebStrings): Promise<void> {
  const browser = await run("open", [address]);
  if (!browser.ok) console.error(strings.noBrowser(browser.err));
}

// The server, null when it was there already: it is the same one for all the notebooks.
type PageAndPort = Partial<Pick<ServerOptions, "page" | "port">>;
export async function runWeb(
  notebook: Notebook,
  { page = PAGE, port = PORT }: PageAndPort = {},
): Promise<Server | null> {
  const { web: strings, panel } = stringsFor(notebook.lang);
  checkBuild(page, strings);
  const address = addressOf(makeServed(notebook), port),
    there = await whatIsAt(address, notebook);
  if (there === "other") throw new Error(strings.portTaken(port));
  // It isn't installed again unasked: this terminal may lack what the one that it comes from had, as the editor.
  if (there === "nothing" && isInstalled()) throw new Error(strings.silent(shorten(logPath())));
  const server =
    there === "ours"
      ? null
      : await openServer({ served: loadServed, page, port }).catch((error) => {
          throw codeOf(error) === "EADDRINUSE" ? new Error(strings.portTaken(port)) : error;
        });
  console.log(server ? strings.started(address) : strings.already(address));
  if (server && !isRexFound()) console.error(panel.rexNotFound);
  await openPage(address, strings);
  return server;
}

// Has macOS keep the server running, without a terminal, for this notebook and those that were served already.
export async function installWeb(
  notebook: Notebook,
  { page = PAGE, port = PORT }: PageAndPort = {},
): Promise<void> {
  const { web: strings, panel } = stringsFor(notebook.lang);
  if (!isRexFound()) throw new Error(panel.rexNotFound); // the service has the PATH of this terminal
  checkBuild(page, strings);
  const address = addressOf(makeServed(notebook), port);
  await stopService();
  if ((await whatIsAt(address, notebook)) !== "nothing") throw new Error(strings.portTaken(port));
  await startService([nodePath(), COMMAND, ...SERVE]);
  for (let i = 0; (await whatIsAt(address, notebook)) !== "ours"; i++) {
    if (i === 50) throw new Error(strings.notStarted(shorten(logPath())));
    await wait(200);
  }
  console.log(strings.installed(address, shorten(logPath())));
  await openPage(address, strings);
}
export async function uninstallWeb({ lang }: Notebook): Promise<void> {
  await removeService();
  console.log(stringsFor(lang).web.uninstalled);
}

// Resolves once the page is another than the one that is there now. While it is being built, there is none.
async function rebuilt(page: AbsolutePath): Promise<void> {
  const before = builtAt(page);
  const isNew = (): boolean => ![before, null].includes(builtAt(page));
  // The folder above: the one of the page may be made again.
  const watcher = watch(inside(page, ".."), { recursive: true });
  await new Promise<void>((resolve, reject) => {
    let soon: NodeJS.Timeout | undefined;
    watcher.on("change", () => {
      clearTimeout(soon);
      soon = setTimeout(() => isNew() && resolve(), QUIET);
    });
    watcher.on("error", reject);
  }).finally(() => watcher.close());
}

// It speaks for no notebook: it has the language of the first that can be read.
export function serviceStrings(): Strings {
  try {
    return stringsFor(loadServed().find((one) => one.ok)?.notebook.lang ?? "en");
  } catch {
    return stringsFor("en"); // the list can't be read: that is what there is to say
  }
}
// What the service runs, until the page is built again: macOS then starts it on the code of now. It has no folder, so no
// notebook of its own, and nobody to open a page for.
export async function serveAll({ page = PAGE, port = PORT }: PageAndPort = {}): Promise<void> {
  const all = loadServed(),
    { panel, web: strings } = serviceStrings();
  checkBuild(page, strings);
  for (const [i, one] of all.entries()) {
    if (!one.ok) console.error(panel.failed(one.why));
    else if (sameAddress(one.notebook, all.slice(0, i)))
      console.error(
        `${shorten(inside(one.home, CONFIG))}: ${strings.addressTaken(hostOf(one.notebook))}`,
      );
  }
  const server = await openServer({ served: loadServed, page, port });
  await rebuilt(page).finally(server.close);
}
