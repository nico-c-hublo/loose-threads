// The tools that the mod gives Claude for the cards, so that it needs no script to change one. Reading, adding and
// correcting are free. Ticking, setting aside and finishing are asked of the person first, in the session.
import type { ToolSpec } from "claude-code";
import type { Tickable } from "../src/card.ts";
import { messageOf } from "../src/errors.ts";
import { fieldsOf, isText, textsIn } from "../src/json.ts";
import type { Naming, Prepared, RunningSession } from "../src/protocol.ts";
import { stringsFor } from "../src/strings/index.ts";
import type { Lang } from "../src/strings/index.ts";
import { LONGEST_QUESTION, askPerson } from "./ask.ts";
import { addToCard, closeOnCard, correctCard, prepareToClose, readCard } from "./notebook.ts";
import type { $ } from "./notebook.ts";

// As Claude Code names them for the model.
const PREFIX = "mcp__loose-threads__";
export const OURS = new RegExp(`^${PREFIX}`);
// The card that is a file already, in whichever notebook. A new one is written as any file.
export const CARD_FILE = /\/(?:\.loose-threads|\.config\/loose-threads)\/threads\/[^/]+\.md$/;
export const NOT_A_FILE =
  "A card of the Loose threads notebook isn't edited as a file. Use the tools of loose-threads, which ToolSearch loads: " +
  "add_to_card for a task or a fact, correct_card for a text, close_on_card to tick, set aside or finish.";

const text = (description: string) => ({ type: "string", description });
const texts = (description: string) => ({
  type: "array",
  items: { type: "string" },
  description,
});
const CARD = text(
  "Another card than the one that this session is on: the name of its file, or a part of its name or title that only one has.",
);
const input = (properties: Record<string, unknown>, required: string[] = []) => ({
  type: "object",
  additionalProperties: false,
  properties: { ...properties, card: CARD },
  required,
});

export const TOOLS: ToolSpec[] = [
  {
    name: "read_card",
    description:
      "Reads a card of the person's Loose threads notebook: the Markdown file that says where a thread stands, with its question, " +
      "its steps, its tasks and what is known. Without `card`, the one that this session is on. For what no tool of loose-threads " +
      "does, run the command `loose-threads` in Bash: `tree` and `search` find cards, `move` puts one under another or in a " +
      "project, `idea` notes a new one, and `--help` says the rest.",
    inputSchema: input({}),
    isReadOnly: true,
    searchHint:
      "loose threads notebook card thread steps tasks read find list tree move idea project",
    whenToUse: "Which card of Loose threads this session is on, and what it says.",
  },
  {
    name: "add_to_card",
    description:
      "Adds tasks to do, or facts, to a card of the Loose threads notebook, at once. What the card says already isn't added " +
      "again. After each reply, the notebook itself brings up to date where the thread stands, what you ask and what blocks: " +
      "leave those out.",
    inputSchema: input({
      tasks: texts("Each is one thing to do, in a few words, 200 characters at most."),
      step: text(
        "The step that the tasks go in: its name, or a part of it that only one has. Left out, they are in none.",
      ),
      facts: texts(
        "For “What we know”. Each is one thing found or decided, that can be understood alone weeks later, with its date if it " +
          "can change, 1000 characters at most. Never a secret.",
      ),
    }),
    searchHint: "loose threads notebook card add note task todo fact reminder",
    whenToUse:
      "To note a task or a fact on a card of Loose threads, rather than write in its file.",
  },
  {
    name: "correct_card",
    description:
      "Replaces a passage of a card of the Loose threads notebook, as an edit of its file would: a fact that is no longer true, " +
      "a task or a step to word better, the line that says when a step is done, a section. It can also add steps, or lines under " +
      "one. It can't tick, set aside, move or remove a step or a task, nor change the lines at the top or the sessions. Read " +
      "the card first.",
    inputSchema: input(
      {
        from: text("The passage as it is on the card, to the letter. It must be there only once."),
        to: text("What takes its place. Empty to remove it."),
      },
      ["from", "to"],
    ),
    searchHint: "loose threads notebook card correct edit replace rewrite text section",
    whenToUse:
      "To change a text of a card of Loose threads: Edit is refused there, and a script could break it.",
  },
  {
    name: "close_on_card",
    description:
      "Ticks tasks and steps of a card of the Loose threads notebook, sets them aside, or finishes the thread, all in one go. The " +
      "person sees the question in the session, and nothing changes unless they agree. Use it only when they want something " +
      "ticked, set aside or finished: what looks done after a reply is proposed to them on their page already. A step or a " +
      "thread with something left over can't be done: the answer names what is left, and each has to be done, set aside or " +
      "put elsewhere first. Never close something for the sake of what is above it.",
    inputSchema: input(
      {
        as: {
          type: "string",
          enum: ["done", "aside"],
          description: "`done` when all that it says is there, `aside` when it no longer matters.",
        },
        tasks: texts("Their names on the card, or a part of each that only one has."),
        steps: texts("Their names on the card, or a part of each that only one has."),
        thread: {
          type: "boolean",
          description:
            "The thread as well, once the tasks and steps named are closed. Set aside, it takes what is left in it along: name " +
            "none of it. Pausing a thread, or going on with it, is for the person, on their page.",
        },
        why: text(
          "What shows it, in a sentence for the person, in their language: what was checked, and what wasn't.",
        ),
      },
      ["as", "why"],
    ),
    searchHint: "loose threads notebook card tick check done finish close set aside",
    whenToUse:
      "To tick, set aside or finish on a card of Loose threads. The person is asked to agree.",
  },
];

type Said = { result: string } | { deny: string };
const given = (json: unknown): string | null => (isText(json) && json.trim() ? json : null);
const textIn = (json: unknown): string => (isText(json) ? json : "");

// What the person reads before they agree.
function questionOf(lang: Lang, { on, closing, left }: Prepared, why: string): string {
  const { agree } = stringsFor(lang).mod,
    { as, what, thread } = closing,
    nameOf = (one: Tickable): string =>
      "step" in one ? agree.step(one.step) : agree.task(one.task, one.of);
  return [
    why,
    what.map((one) => `- ${nameOf(one)}`).join("\n"),
    left.steps || left.tasks ? agree.left(left.steps, left.tasks) : "",
    agree.question(on.title, as, what.length, thread),
  ]
    .filter(Boolean)
    .join("\n\n");
}

export async function runTool(
  $: $,
  session: RunningSession,
  { tool, isAttended, ...event }: { tool: string; isAttended: boolean; [field: string]: unknown },
): Promise<Said> {
  const { card: name, tasks, step, facts, from, to, as, steps, thread, why } = fieldsOf(event),
    card = given(name);
  const wordsFor = (lang: Lang) => stringsFor(lang).mod;
  // What stays on a card must not hold a key that was pasted in the conversation.
  const clean = (one: string): Promise<string> => $.session.redact(one);
  const cleaned = (all: unknown): Promise<string[]> => Promise.all(textsIn(all).map(clean));

  switch (tool.replace(OURS, "")) {
    case "read_card": {
      const { lang, done } = await readCard($, session, card);
      return done
        ? { result: `${done.on.path}\n\n${done.text}` }
        : { deny: wordsFor(lang).mismatched };
    }
    case "add_to_card": {
      const what = {
          tasks: await cleaned(tasks),
          step: given(step),
          facts: await cleaned(facts),
        },
        { lang, done } = await addToCard($, session, card, what),
        words = wordsFor(lang);
      if (!done) return { deny: words.mismatched };
      const { on, already } = done,
        isAll = already.length === what.tasks.length + what.facts.length;
      return {
        result: [
          isAll ? "" : words.added(on.title),
          already.length ? words.already(on.title, already) : "",
        ]
          .filter(Boolean)
          .join(" "),
      };
    }
    case "correct_card": {
      const what = { from: textIn(from), to: await clean(textIn(to)) },
        { lang, done } = await correctCard($, session, card, what),
        words = wordsFor(lang);
      return done ? { result: words.corrected(done.on.title) } : { deny: words.mismatched };
    }
    case "close_on_card": {
      const naming: Naming = {
          as: as === "aside" ? as : "done",
          tasks: textsIn(tasks),
          steps: textsIn(steps),
          thread: thread === true,
        },
        { lang, done } = await prepareToClose($, session, card, naming),
        words = wordsFor(lang),
        { agree } = words;
      if (!done) return { deny: words.mismatched };
      if (!isAttended) return { deny: agree.nobody };
      const { on, closing } = done;
      const question = questionOf(lang, done, textIn(why).trim());
      if (question.length > LONGEST_QUESTION)
        return { deny: agree.tooLong(question.length, LONGEST_QUESTION) };
      let answer: string | null;
      try {
        const { header, yes, no } = agree;
        answer = await askPerson($, question, { header, options: [yes, no] });
      } catch (error) {
        return { deny: agree.notAsked(on.title, messageOf(error)) };
      }
      if (answer === null || answer === agree.no) return { result: agree.refused(on.title) };
      if (answer !== agree.yes) return { result: agree.instead(answer) };
      await closeOnCard($, session, on.id, closing);
      return { result: agree.agreed(on.title) };
    }
    default:
      return { deny: `no such tool: ${tool}` };
  }
}
