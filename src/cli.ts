// The commands: what `loose-threads` reads and files from a terminal when it is given one, for Claude as for
// the person. `web` opens the web interface. Without a command, it opens the panel.
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { isDeepStrictEqual, parseArgs, styleText } from "node:util";
import { PRIORITIES, STANDINGS, TYPES, latestFirst, standingOf, standingsInOrder } from "./card.ts";
import type { Card, Project } from "./card.ts";
import { today } from "./dates.ts";
import { messageOf } from "./errors.ts";
import { openNotebook } from "./notebook.ts";
import type { Notebook } from "./notebook.ts";
import { inOrder } from "./order.ts";
import { shorten } from "./paths.ts";
import { namedIn } from "./named.ts";
import { search } from "./search.ts";
import { openStore } from "./store.ts";
import type { Store } from "./store.ts";
import { stringsFor } from "./strings/index.ts";
import type { CliStrings, PanelStrings } from "./strings/index.ts";
import { placeOf, prioritiesOf, spotOf, treeOf } from "./tree.ts";
import type { Spot, Tree, TreeNode } from "./tree.ts";
import { findTranscript } from "./transcripts.ts";
import { hasRepository, syncNow } from "./sync.ts";
import { SERVE, installWeb, runWeb, serveAll, serviceStrings, uninstallWeb } from "./web.ts";

const OPTIONS = {
  json: { type: "boolean" },
  under: { type: "string" },
  project: { type: "string" },
  help: { type: "boolean", short: "h" },
  install: { type: "boolean" },
  uninstall: { type: "boolean" },
} as const;
type Option = keyof typeof OPTIONS;
type Given = { json?: boolean; under?: string; project?: string };
const NONE = "none"; // no project, no need, no priority or no type

type Context = {
  notebook: Notebook;
  store: Store;
  cards: Card[]; // latest first
  trees: Tree[];
  words: CliStrings;
  standing: PanelStrings["standing"];
  noMatch: string;
  home: string;
};
// Each returns what it prints. null when what follows the command isn't what it takes.
type Command = {
  options: Option[];
  run: (context: Context, args: string[], given: Given) => string | null;
};

const dim = (text: string): string => styleText("dim", text);
const bold = (text: string): string => styleText("bold", text);

// What a name stands for: an id, or a part of an id or of a title that only one has.
function pick<Named extends { id: string; title: string }>(
  all: Named[],
  name: string,
  words: CliStrings,
  unknown = words.unknown(name),
): Named {
  const [found, ...others] = namedIn(all, basename(name, ".md"), ({ id, title }) => [id, title]);
  if (!found) throw new Error(unknown);
  if (others.length)
    throw new Error(
      words.several(
        name,
        [found, ...others].map(({ id }) => id),
      ),
    );
  return found;
}
const pickProject = ({ trees, words, home }: Context, name: string): Project =>
  pick(
    trees.flatMap(({ project }) => project ?? []),
    name,
    words,
    words.unknownProject(name, `${home}/projects/`),
  );

function lineOf(cards: Card[], card: Card): string {
  const place = placeOf(cards, card);
  return `${STANDINGS[standingOf(card)].sign} ${place ? `[${place}] ` : ""}${card.title}  ${dim(card.id)}`;
}
const briefOf = (cards: Card[], card: Card) => ({
  id: card.id,
  title: card.title,
  standing: standingOf(card),
  type: card.type,
  date: card.date,
  priority: placeOf(cards, card),
  needs: card.needs,
});
type BriefTree = ReturnType<typeof briefOf> & { under: BriefTree[] };

const pathTo = ({ project, above }: Spot, words: CliStrings): string =>
  [project?.title ?? words.noProject, ...above.map(({ title }) => title)].join(" › ");
const spotIn = (store: Store, id: string): Spot | null =>
  spotOf(treeOf(store.load(), store.loadProjects(), store.loadThreadOrder()), id);

const COMMANDS: Record<string, Command> = {
  tree: {
    options: ["json"],
    run(context, args, { json }) {
      const { cards, trees, words, standing, home } = context;
      const [name, ...others] = args;
      if (others.length) return null;
      const only = name === undefined ? null : pickProject(context, name).id,
        shown = only === null ? trees : trees.filter(({ project }) => project?.id === only);
      if (json) {
        const brief = ({ card, under }: TreeNode): BriefTree => ({
          ...briefOf(cards, card),
          under: under.map(brief),
        });
        return JSON.stringify(
          shown.map(({ project, roots }) => ({ project, roots: roots.map(brief) })),
        );
      }
      const linesOf = ({ card, under }: TreeNode, depth: number): string[] => [
        "  ".repeat(depth) + lineOf(cards, card),
        ...under.flatMap((node) => linesOf(node, depth + 1)),
      ];
      const signs = standingsInOrder.map((name) => `${STANDINGS[name].sign} ${standing[name]}`);
      return [
        dim(words.notebook(home)),
        dim([...signs, words.places].join("   ")),
        ...shown.flatMap(({ project, roots }) => [
          "",
          bold(project?.title ?? words.noProject) +
            (project && project.id !== project.title ? `  ${dim(project.id)}` : ""),
          ...roots.flatMap((node) => linesOf(node, 1)),
        ]),
      ].join("\n");
    },
  },
  search: {
    options: ["json"],
    run({ cards, noMatch }, args, { json }) {
      if (!args.join("").trim()) return null;
      const found = search(cards, args.join(" "));
      if (json)
        return JSON.stringify(
          found.map(({ card, excerpt }) => ({ ...briefOf(cards, card), excerpt })),
        );
      return (
        found
          .map(
            ({ card, excerpt }) => lineOf(cards, card) + (excerpt ? `\n    ${dim(excerpt)}` : ""),
          )
          .join("\n") || noMatch
      );
    },
  },
  show: {
    options: ["json"],
    run({ store, cards, trees, words }, args, { json }) {
      const [name, ...others] = args;
      if (name === undefined || others.length) return null;
      const card = pick(cards, name, words),
        path = shorten(store.pathOf(card.id)),
        spot = spotOf(trees, card.id) ?? { project: null, above: [], under: [], beside: [] },
        needs = cards.filter(({ id }) => card.needs.includes(id)),
        neededBy = cards.filter((other) => other.needs.includes(card.id)),
        doneIn = cards.filter(({ id }) => id === card.doneIn),
        doneHere = cards.filter((other) => other.doneIn === card.id);
      if (json) {
        const brief = (list: Card[]) => list.map((one) => briefOf(cards, one));
        return JSON.stringify({
          path,
          project: spot.project,
          above: brief(spot.above),
          under: brief(spot.under),
          needs: brief(needs),
          neededBy: brief(neededBy),
          doneIn: brief(doneIn),
          doneHere: brief(doneHere),
          card,
        });
      }
      const list = (title: string, those: Card[]): string[] =>
        those.length ? [bold(title), ...those.map((one) => `  ${lineOf(cards, one)}`)] : [];
      return [
        path,
        pathTo(spot, words),
        ...list(words.under, spot.under),
        ...list(words.needs, needs),
        ...list(words.neededBy, neededBy),
        ...list(words.doneIn, doneIn),
        ...list(words.doneHere, doneHere),
        "",
        readFileSync(store.pathOf(card.id), "utf8").trimEnd(),
      ].join("\n");
    },
  },
  idea: {
    options: [],
    run({ store, words }, args) {
      const title = args.join(" ").replace(/\s+/g, " ").trim();
      if (!title) return null;
      const id = store.addIdea(title);
      return words.noted(title, shorten(store.pathOf(id)));
    },
  },
  session: {
    options: [],
    run({ notebook, store, cards, words }, args) {
      const [name, wanted, ...others] = args;
      if (name === undefined || wanted === undefined || others.length) return null;
      const card = pick(cards, name, words),
        past = findTranscript(notebook, wanted);
      if (!past) throw new Error(words.noSession(wanted));
      const { id, date, cwd } = past,
        holder = cards.find(({ sessions }) => sessions.some((session) => session.id === id));
      if (holder) throw new Error(words.onCard(past.title || id, holder.title));
      const title = past.title || card.title;
      store.join(card.id, { id, date, machine: notebook.machine, title, cwd });
      return words.joined(title, date, card.title);
    },
  },
  move: {
    options: ["under", "project"],
    run(context, args, { under, project }) {
      const { store, cards, words } = context;
      const [name, ...others] = args;
      if (name === undefined || others.length || (under === undefined) === (project === undefined))
        return null;
      const { id, title } = pick(cards, name, words);
      // Where it goes, it is a new one.
      store.arrange(id, null);
      if (under !== undefined) store.move(id, { parent: pick(cards, under, words).id });
      else if (project !== undefined)
        store.move(id, {
          project: project === NONE ? null : pickProject(context, project).id,
        });
      const spot = spotIn(store, id);
      return words.moved(title, spot ? pathTo(spot, words) : "");
    },
  },
  needs: {
    options: [],
    run({ store, cards, words }, args) {
      const [name, ...names] = args;
      if (name === undefined || !names.length) return null; // saying nothing isn't asking to empty it
      const { id, title } = pick(cards, name, words),
        needs = names[0] === NONE && names.length === 1 ? [] : names;
      const picked = needs.map((need) => pick(cards, need, words));
      store.setNeeds(
        id,
        picked.map((card) => card.id),
      );
      return words.waitsFor(
        title,
        picked.map((card) => card.title),
      );
    },
  },
  priority: {
    options: [],
    run({ store, cards, words }, args) {
      const [name, wanted, ...others] = args,
        place = PRIORITIES.find((one) => String(one) === wanted) ?? null;
      if (name === undefined || others.length || (place === null && wanted !== NONE)) return null;
      const card = pick(cards, name, words),
        before = place === null ? null : prioritiesOf(cards)[place - 1];
      store.setPriority(card.id, place);
      return words.placed(card.title, place, before && before !== card ? before.title : null);
    },
  },
  type: {
    options: [],
    run({ store, cards, words }, args) {
      const [name, wanted, ...others] = args,
        type = TYPES.find((one) => one === wanted) ?? null;
      if (name === undefined || others.length || (type === null && wanted !== NONE)) return null;
      const { id, title } = pick(cards, name, words);
      store.setType(id, type);
      return words.typed(title, type);
    },
  },
};

export async function runCli(args: string[]): Promise<void> {
  // For the service alone. It is in no folder: whatever is wrong with the notebook there is none of its business.
  if (isDeepStrictEqual(args, SERVE)) {
    // Several days of them are in one file.
    const { error } = console;
    console.error = (...said: unknown[]) => error(new Date().toISOString(), ...said);
    await serveAll().catch((why) => {
      console.error(serviceStrings().panel.failed(messageOf(why)));
      process.exit(1);
    });
    return process.exit(); // whatever a notebook was still waiting for
  }
  const notebook = openNotebook(),
    strings = stringsFor(notebook.lang),
    home = shorten(notebook.home);
  const refuse = (why: string): void => {
    console.error(why);
    process.exitCode = 1;
  };
  try {
    const { values, positionals } = parseArgs({ args, options: OPTIONS, allowPositionals: true }),
      { help, ...given } = values,
      [name = "", ...rest] = positionals;
    if (help || name === "help") return console.log(strings.cli.usage(home));
    if (name === "web" && !rest.length) {
      const [option, ...others] = Object.keys(given);
      if (others.length) return refuse(strings.cli.usage(home));
      if (option === "install") return await installWeb(notebook);
      if (option === "uninstall") return await uninstallWeb(notebook);
      if (option === undefined) {
        await runWeb(notebook);
        return;
      }
    }
    if (name === "sync" && !rest.length && !Object.keys(given).length) {
      if (!hasRepository(notebook)) return refuse(strings.panel.withoutRepository(home));
      await syncNow(notebook);
      return console.log(strings.cli.synced);
    }
    const command = Object.hasOwn(COMMANDS, name) ? COMMANDS[name] : undefined;
    const usage = strings.cli.usage(home),
      extra = Object.keys(given).some((option) => !command?.options.some((one) => one === option));
    if (!command || extra) return refuse(usage);
    const store = openStore(notebook),
      cards = store.load().toSorted(latestFirst);
    const context = {
      notebook,
      store,
      cards,
      trees: inOrder(
        treeOf(cards, store.loadProjects(), store.loadThreadOrder()),
        store.loadOrder(),
        today(),
      ),
      words: strings.cli,
      standing: strings.panel.standing,
      noMatch: strings.panel.noMatch,
      home,
    };
    const said = command.run(context, rest, given);
    if (said === null) return refuse(usage);
    console.log(said);
  } catch (error) {
    refuse(strings.panel.failed(messageOf(error)));
  }
}
