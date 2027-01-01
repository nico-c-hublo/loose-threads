// `loose-threads web`: opens the page of this notebook in the browser, and starts the server before that when it isn't
// running. It is the same one for all the notebooks.
import { readdirSync, statSync, watch } from "node:fs";
import { get } from "node:http";
import type { IncomingMessage } from "node:http";
import { join } from "node:path";
import { json } from "node:stream/consumers";
import { setTimeout as wait } from "node:timers/promises";
import type { AbsolutePath } from "./card.ts";
import { codeOf, isMissing } from "./errors.ts";
import { fieldsOf } from "./json.ts";
import { CONFIG } from "./notebook.ts";
import type { Notebook } from "./notebook.ts";
import { expand, inside, shorten } from "./paths.ts";
import { isRexFound } from "./rex.ts";
import { run } from "./run.ts";
import { ADDRESS, addressOf, openServer } from "./server.ts";
import { addServed, hostOf, loadServed, openServed, sameAddress } from "./served.ts";
import type { Server, ServerOptions } from "./server.ts";
import { nodePath, serviceHere } from "./service.ts";
import type { Service } from "./service.ts";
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

// Browsers know that a name in .localhost is this computer, but not every system does: the server is reached by its number,
// and told the name, which `fetch` would replace.
const askWhose = (host: string, port: number): Promise<IncomingMessage> =>
  new Promise((resolve, reject) => {
    const headers = { host: `${host}:${port}` },
      signal = AbortSignal.timeout(1000);
    get({ host: ADDRESS, port, path: "/api/notebook", headers, signal, agent: false }, resolve).on(
      "error",
      reject,
    );
  });
// What answers at the address of a notebook: a server that has it, something else, or nothing.
type Answering = "ours" | "other" | "nothing";
async function whatIsAt(host: string, port: number, { home }: Notebook): Promise<Answering> {
  let answer: IncomingMessage;
  try {
    answer = await askWhose(host, port);
  } catch {
    return "nothing"; // nobody there
  }
  try {
    return fieldsOf(await json(answer))["home"] === home ? "ours" : "other";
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
  const { DISPLAY, WAYLAND_DISPLAY } = process.env,
    isMac = process.platform === "darwin";
  if (!isMac && !DISPLAY && !WAYLAND_DISPLAY) return; // no screen to open it on, as on a server
  const browser = await run(isMac ? "open" : "xdg-open", [address]);
  if (!browser.ok) console.error(strings.noBrowser(browser.err));
}

// The server, null when it was there already: it is the same one for all the notebooks.
type PageAndPort = Partial<Pick<ServerOptions, "page" | "port">>;
type Installed = PageAndPort & { service?: Service };
export async function runWeb(
  notebook: Notebook,
  { page = PAGE, port = PORT, service = serviceHere() }: Installed = {},
): Promise<Server | null> {
  const { web: strings, panel } = stringsFor(notebook.lang);
  checkBuild(page, strings);
  const host = makeServed(notebook),
    address = addressOf(host, port),
    there = await whatIsAt(host, port, notebook);
  if (there === "other") throw new Error(strings.portTaken(port));
  // It isn't installed again unasked: this terminal may lack what the one that it comes from had, as the editor.
  if (there === "nothing" && service.isInstalled()) throw new Error(strings.silent(service.log()));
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

// Has the system keep the server running, without a terminal, for this notebook and those that were served already.
export async function installWeb(
  notebook: Notebook,
  { page = PAGE, port = PORT, service = serviceHere() }: Installed = {},
): Promise<void> {
  const { web: strings, panel } = stringsFor(notebook.lang);
  if (!isRexFound()) throw new Error(panel.rexNotFound); // the service has the PATH of this terminal
  checkBuild(page, strings);
  const host = makeServed(notebook),
    address = addressOf(host, port);
  await service.stop();
  if ((await whatIsAt(host, port, notebook)) !== "nothing")
    throw new Error(strings.portTaken(port));
  await service.start([nodePath(), COMMAND, ...SERVE]);
  for (let i = 0; (await whatIsAt(host, port, notebook)) !== "ours"; i++) {
    if (i === 50) throw new Error(strings.notStarted(service.log()));
    await wait(200);
  }
  console.log(strings.installed(address, service.log()));
  if (await service.endsWithSession()) console.error(strings.endsWithSession);
  await openPage(address, strings);
}
export async function uninstallWeb({ lang }: Notebook, service = serviceHere()): Promise<void> {
  await service.remove();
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
// What the service runs, until the page is built again: the system then starts it on the code of now. It has no folder, so no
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
