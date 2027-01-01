// What the person chooses for a notebook, in its config.json: its name, its language, the name of the machine, what
// starts Claude Code, who puts a new session on a card, and with which model, who ticks a task that looks done, and whether
// the notebook is kept the same on other machines. This module has no Node: the page offers the same choices.
import { fieldsOf, isText } from "./json.ts";
import { slugOf } from "./plain.ts";
import { isLang, langOf } from "./strings/index.ts";
import type { Lang } from "./strings/index.ts";

// Who puts a new session on a card: the person alone, the person from what a model proposes, or a model by itself.
export const WHO_FILES = ["off", "ask", "auto"] as const;
export type WhoFiles = (typeof WHO_FILES)[number];
const whoFiles = (json: unknown): WhoFiles | undefined => WHO_FILES.find((one) => one === json);

// Those that filed the same sessions, to compare them. Claude Code knows each by this short name, as the latest one.
export const MODELS = ["opus", "sonnet", "haiku"] as const;
export type Model = (typeof MODELS)[number];
export const MODEL_NAMES: Record<Model, string> = {
  opus: "Opus",
  sonnet: "Sonnet",
  haiku: "Haiku",
};
export const modelIn = (json: unknown): Model | undefined => MODELS.find((one) => one === json);

// Who ticks a task that looks done: the person alone, or a model too when it is sure. A step is always theirs.
export const WHO_TICKS = ["ask", "auto"] as const;
export type WhoTicks = (typeof WHO_TICKS)[number];
const whoTicks = (json: unknown): WhoTicks | undefined => WHO_TICKS.find((one) => one === json);
// The model that says what looks done. It isn't for the person to choose: what they say of its claims measures this one.
export const CLAIMING: Model = "opus";

// Whether the cards go to the git repository of the notebook, and come from it.
export const SYNCS = ["off", "on"] as const;
export type Sync = (typeof SYNCS)[number];
// Why it isn't the same there, and since when.
export type Failing = { since: Date; why: string };
export type SyncTrouble = { is: "without repository" } | ({ is: "failing" } & Failing);
const syncIn = (json: unknown): Sync | undefined => SYNCS.find((one) => one === json);

export type Settings = {
  name: string | null; // what tells it from the other notebooks
  lang: Lang;
  machine: string;
  claudeCommand: string | null; // what starts Claude Code in a tab, when it isn't `claude`
  filing: WhoFiles;
  filingModel: Model;
  ticking: WhoTicks;
  sync: Sync;
};
export const settingsOf = (settings: Settings): Settings => {
  const { name, lang, machine, claudeCommand, filing, filingModel, ticking, sync } = settings;
  return { name, lang, machine, claudeCommand, filing, filingModel, ticking, sync };
};

// A setting that is left out or empty has its default. One that isn't text is a mistake to report: with the
// wrong `claudeConfigDir`, the notebook would show another's sessions.
export type Config = Omit<Settings, "machine"> & {
  claudeConfigDir: string | null;
  machine: string | null;
  phone: Phone | null;
  relay: string | null;
};
// These are only written by hand: the page neither shows nor changes them.
export const BY_HAND = ["claudeConfigDir", "phone", "relay"];

// An address outside this computer, null for what can't be one: what goes there is for nobody to read on the way.
function originIn(address: unknown): string | null {
  const url = isText(address) && URL.canParse(address) ? new URL(address) : null,
    isHere = url?.hostname === "localhost" || url?.hostname.endsWith(".localhost") === true, // to try it
    isSafe = url?.protocol === "https:" || (isHere && url?.protocol === "http:");
  return url && isSafe && url.pathname === "/" && !url.search && !url.hash && !url.username
    ? url.origin
    : null;
}

// Where the notebook is for a phone, outside this computer: `origin` is its address there, `user` the only one who may open
// it, and `host` and `port` where the server waits for the program that answers at that address. With `machines`, this one
// is the relay of the others, which reach it there. With `sessions`, they can start one here from that address, and send
// Claude what it starts with.
export type Phone = {
  origin: string;
  user: string;
  host: string;
  port: number;
  machines: boolean;
  sessions: boolean;
};
const LISTEN = "127.0.0.1:4391"; // for a program that runs here
function phoneIn(json: unknown): Phone | null {
  if (json === undefined || json === null) return null;
  const { address, user, listen = LISTEN, machines = false, sessions = false } = fieldsOf(json),
    origin = originIn(address);
  if (origin === null)
    throw new Error('"phone" needs an "address" such as "https://threads.example.com"');
  if (!isText(user) || !user)
    throw new Error(
      '"phone" needs the "user" who may open it, as the program in front of it names them',
    );
  const [, host, port] = (isText(listen) && /^\[?([^\s[\]]+)\]?:(\d{1,5})$/.exec(listen)) || [];
  if (!host || !(Number(port) > 0 && Number(port) < 65_536))
    throw new Error(`the "listen" of "phone" must be such as "${LISTEN}"`);
  if (typeof machines !== "boolean") throw new Error('"machines" of "phone" must be true or false');
  if (typeof sessions !== "boolean") throw new Error('"sessions" of "phone" must be true or false');
  return { origin, user, host, port: Number(port), machines, sessions };
}
// Where the relay of the notebook is, null when this machine tells the others nothing, or is the relay.
function relayIn(json: unknown, phone: Phone | null): string | null {
  if (json === undefined || json === null) return null;
  const origin = originIn(json);
  if (origin === null)
    throw new Error('"relay" must be an address such as "https://threads.example.com"');
  if (phone?.machines) throw new Error('with "machines", this one is the relay: it has no "relay"');
  return origin;
}
export function configIn(json: unknown): Config {
  const fields = fieldsOf(json);
  const text = (name: string): string | null => {
    const value = fields[name] || null;
    if (value !== null && !isText(value)) throw new Error(`"${name}" must be a text`);
    return value;
  };
  const filing = whoFiles(text("filing") ?? "off");
  if (!filing) throw new Error('"filing" must be "auto", "ask" or "off"');
  const filingModel = modelIn(text("filingModel") ?? "opus");
  if (!filingModel) throw new Error('"filingModel" must be "opus", "sonnet" or "haiku"');
  const ticking = whoTicks(text("ticking") ?? "ask");
  if (!ticking) throw new Error('"ticking" must be "ask" or "auto"');
  const sync = syncIn(text("sync") ?? "off");
  if (!sync) throw new Error('"sync" must be "on" or "off"');
  const name = nameIn(text("name") ?? "");
  if (name === undefined) throw new Error('"name" must have a letter or a digit');
  const phone = phoneIn(fields["phone"]);
  return {
    name,
    filing,
    filingModel,
    ticking,
    sync,
    claudeConfigDir: text("claudeConfigDir"),
    claudeCommand: text("claudeCommand"),
    lang: langOf(fields["lang"]),
    machine: text("machine"),
    phone,
    relay: relayIn(fields["relay"], phone),
  };
}

// One line, without control characters nor those that turn the text around.
export const oneLineOf = (text: string, longest: number): string =>
  Array.from(
    text
      .replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu, " ")
      .replace(/\s+/g, " ")
      .trim(),
  )
    .slice(0, longest)
    .join("")
    .trimEnd();

export const LONGEST_MACHINE = 40; // letters
// It stands between two dots, on the line of a session.
export const machineIn = (text: string): string =>
  oneLineOf(text.replaceAll("·", "-"), LONGEST_MACHINE);

export const LONGEST_NAME = 40; // letters
// null when there is none, undefined for one that would come to nothing in an address.
export function nameIn(text: string): string | null | undefined {
  const name = oneLineOf(text, LONGEST_NAME);
  if (!name) return null;
  return slugOf(name) ? name : undefined;
}

export const LONGEST_COMMAND = 40; // letters
// The page takes the name of a program, a function or an alias. A whole line for the shell to read is for the file: the
// server would run what any program on this computer asks. null is for `claude`, undefined for what can't be taken.
export function commandIn(text: string): string | null | undefined {
  const name = text.trim();
  if (!name) return null;
  return name.length <= LONGEST_COMMAND && /^\w[\w.-]*$/.test(name) ? name : undefined;
}

// What the page asks to change, null when one of them can't be, or when there is none.
export function changesIn(json: unknown): Partial<Settings> | null {
  const { name, lang, machine, claudeCommand, filing, filingModel, ticking, sync } = fieldsOf(json),
    changes: Partial<Settings> = {};
  if (name !== undefined) {
    const named = name === null ? null : isText(name) ? nameIn(name) : undefined;
    if (named === undefined) return null;
    changes.name = named;
  }
  if (lang !== undefined) {
    if (!isLang(lang)) return null;
    changes.lang = lang;
  }
  if (machine !== undefined) {
    const named = isText(machine) ? machineIn(machine) : "";
    if (!named) return null;
    changes.machine = named;
  }
  if (claudeCommand !== undefined) {
    const command =
      claudeCommand === null ? null : isText(claudeCommand) && commandIn(claudeCommand);
    if (command === false || command === undefined) return null;
    changes.claudeCommand = command;
  }
  if (filing !== undefined) {
    const who = whoFiles(filing);
    if (!who) return null;
    changes.filing = who;
  }
  if (filingModel !== undefined) {
    const model = modelIn(filingModel);
    if (!model) return null;
    changes.filingModel = model;
  }
  if (ticking !== undefined) {
    const who = whoTicks(ticking);
    if (!who) return null;
    changes.ticking = who;
  }
  if (sync !== undefined) {
    const chosen = syncIn(sync);
    if (!chosen) return null;
    changes.sync = chosen;
  }
  return Object.keys(changes).length ? changes : null;
}

// The text of config.json with other settings, null when there is no file yet. What else it says stays, in its order.
// A setting that has none any more is left out.
export function withSettings(text: string | null, changes: Partial<Settings>): string {
  const indent = /^[ \t]+(?=")/m.exec(text ?? "")?.[0] ?? "  ";
  const written = Object.fromEntries(
    Object.entries(changes).map(([name, value]) => [name, value ?? undefined]), // JSON leaves out undefined
  );
  return `${JSON.stringify({ ...fieldsOf(JSON.parse(text ?? "{}")), ...written }, null, indent)}\n`;
}
