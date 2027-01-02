import { expect, mock, test } from "claude-code/testing";
import type { Engine } from "claude-code/testing";
import type { On } from "claude-code";
import { isWritten } from "../src/card.ts";
import type { WrittenPath } from "../src/card.ts";
import { readRequest } from "../src/protocol.ts";
import type {
  Answer,
  CardForMod,
  Past,
  Prepared,
  Request,
  ToolAnswer,
  Unfiled,
} from "../src/protocol.ts";

// The mod against a notebook, a Haiku and an Opus of the test's own: what it asks of each, and what it shows.
// How a card is really written is tested with the notebook, in test/.

const written = (path: string): WrittenPath => {
  if (!isWritten(path)) throw new Error("an empty path");
  return path;
};
const NONE = { todo: [], done: [], aside: [] };
const CARD: CardForMod = {
  id: "cad",
  title: "CAD",
  status: "active",
  path: written("~/.config/loose-threads/threads/cad.md"),
  question: "Can Claude do CAD?",
  where: "It can.",
  asks: "Which printer?",
  blocked: "",
  steps: [
    { name: "Choose a printer", detail: "", tasks: NONE, done: true, thread: null },
    {
      name: "Draw a part",
      detail: "Done when it opens in the slicer.",
      tasks: { ...NONE, todo: ["Try a part"], done: ["Measure"] },
      done: false,
      thread: null,
    },
    {
      name: "Sort the parts",
      detail: "",
      tasks: { ...NONE, todo: ["Buy a box"] },
      done: false,
      thread: "parts",
    },
    { name: "Print one", detail: "", tasks: NONE, done: false, thread: null },
  ],
  todo: ["Try a part", "Buy filament", "Ask Paul"],
};
const PAST: Past = {
  title: "",
  prompts: ["Can Claude do CAD?"],
  reply: "It can.",
  cards: [],
  named: null,
};
const SAID = {
  where: "A part is drawn.",
  asks: "",
  blocked: "=",
  begun: [],
  aside: [3, 9],
  add: ["Clean the plate", "Too many"],
};
const OPENING = {
  title: "CAD with Claude",
  question: "Can it?",
  where: "It can.",
  asks: "",
  blocked: "",
  add: [],
  same: 0,
};

const UNFILED: Unfiled = {
  model: "opus",
  folder: written("~/app"),
  exchanges: [{ said: "Why is CI slow? The key is sk-secret", answer: "The cache is cold." }],
  projects: [
    { id: "shop", title: "The shop", description: "Sells things." },
    { id: "app", title: "App", description: "Builds things." },
  ],
  cards: [
    { id: "costs", title: "CI costs", question: "What does CI cost?", project: "App" },
    { id: "cad", title: "CAD", question: "Can Claude do CAD?", project: null },
  ],
};
const FILED = {
  ...{ keep: true, project: 2, card: 0, parent: 0, sure: true },
  ...{ title: "Slow CI", question: "Why is it slow?" },
};

// What the notebook, Haiku and the person answer, and what each was asked or shown.
type World = {
  session: string; // the id of the conversation that Claude Code is on
  card: CardForMod | null;
  past: Past;
  mismatched: boolean;
  failure: string | null; // what the notebook says when it fails
  node: string;
  last: string | undefined; // what Claude had said before the session was resumed
  haiku: object | null; // null when it is out of reach
  opus: object | null; // where it files a session
  claimed: object | null; // what it says looks done, null when it is out of reach
  refuted: object; // what its second reading says of each
  isSynced: boolean; // whether the notebook is kept the same on other machines
  trouble: string | undefined; // why it isn't
  unfiled: Unfiled | undefined; // what the notebook tells of a session that is to be filed
  choice: string; // what the person picks when asked
  unasked: string; // why the question has no answer, when it has none
  requests: Request[];
  prompts: string[];
  readings: string[]; // the prompts of what looks done, then of each second reading
  models: string[];
  status: (string | undefined)[];
  tail: string | undefined;
  options: string[][]; // what the person could pick, each time
  asked: string[]; // the questions they were asked
  prepared: Omit<Prepared, "on">; // what the notebook says is to be closed
  already: string[]; // what it says the card had
  tools: string[]; // those that Claude is given
  told: Record<string, string>; // what each says of itself
  files: string[]; // those that exist
};

function setUp(on: On, given: Partial<World> = {}): World {
  const world: World = {
    session: "s1",
    card: CARD,
    past: PAST,
    mismatched: false,
    failure: null,
    node: "v26.10.0",
    last: undefined,
    haiku: SAID,
    opus: FILED,
    claimed: { done: [] },
    refuted: { missing: "", finished: true },
    isSynced: false,
    trouble: undefined,
    unfiled: undefined,
    choice: "",
    unasked: "",
    requests: [],
    prompts: [],
    readings: [],
    models: [],
    status: [],
    tail: undefined,
    options: [],
    asked: [],
    prepared: {
      closing: { as: "done", what: [{ task: "Try a part", of: "Draw a part" }], thread: false },
      left: { steps: 0, tasks: 0 },
    },
    already: [],
    tools: [],
    told: {},
    files: [],
    ...given,
  };
  const ran = (stdout: string, failure: string | null = null) => ({
    value: {
      exitCode: failure === null ? 0 : 1,
      stdout,
      stderr: failure ?? "",
      isStdoutTruncated: false,
      isStderrTruncated: false,
    },
  });
  function answerTo(request: Request): Answer | (Pick<Answer, "lang" | "today"> & ToolAnswer) {
    const context = { lang: "en", today: "Monday 2026-12-28", isSynced: world.isSynced } as const;
    if (world.mismatched) return { ...context, mismatched: true, card: null };
    const on = { id: CARD.id, title: CARD.title, path: CARD.path };
    if (request.do === "look") return { ...context, on, text: "## Question\n" };
    if (request.do === "add") return { ...context, on, already: world.already };
    if (request.do === "prepare") return { ...context, on, ...world.prepared };
    if (request.do === "correct" || request.do === "close") return { ...context, on };
    if (request.do === "sync") return { ...context, card: world.card, trouble: world.trouble };
    if (request.do === "find") return { ...context, card: world.card, last: world.last };
    if (request.do === "replied" && !world.card)
      return { ...context, card: null, unfiled: world.unfiled };
    return { ...context, card: world.card, ...(request.do === "read" ? world.past : {}) };
  }
  on("process.run", (_, event) => {
    if (event.argv.includes("--version")) return ran(`${world.node}\n`);
    const request = readRequest(JSON.parse(event.init?.stdin ?? ""));
    world.requests.push(request);
    if (request.do === "keep")
      world.card =
        "card" in request
          ? { ...CARD, id: request.card }
          : { ...CARD, id: "new", title: request.title };
    if (request.do === "file" && request.verdict?.isSure) {
      const { card, title } = request.verdict.filing;
      world.card = card === null ? { ...CARD, id: "new", title } : { ...CARD, id: card };
    }
    return world.failure === null ? ran(JSON.stringify(answerTo(request))) : ran("", world.failure);
  });
  on("model.complete", (_, event) => {
    const isClaim = event.system?.includes("say which open items") ?? false,
      isRefuted = event.system?.includes("Look for what is missing") ?? false;
    if (isClaim || isRefuted) world.readings.push(event.prompt);
    else {
      world.prompts.push(event.prompt);
      world.models.push(event.model);
    }
    const said = isClaim
      ? world.claimed
      : isRefuted
        ? world.refuted
        : event.model === "haiku"
          ? world.haiku
          : world.opus;
    const usage = {
      input_tokens: 1,
      output_tokens: 1,
      cache_creation_input_tokens: 0,
      cache_read_input_tokens: 0,
    };
    return {
      value: said
        ? { isAnswered: true, text: JSON.stringify(said), usage }
        : { isAnswered: false, reason: "aborted", usage },
    };
  });
  on("session.redact", (_, event) => ({ value: event.text.replaceAll("sk-secret", "[REDACTED]") }));
  on("session.id", () => ({ value: world.session }));
  on("session.root", () => ({ value: "/work" }));
  on("session.cwd", () => ({ value: "/work/tree" }));
  on("session.info", () => ({
    value: { transcriptPath: "/home/u/.claude/projects/-work/s1.jsonl" },
  }));
  on("ui.status", (_, event) => (world.status.push(event.text), { value: undefined }));
  on("ui.render", { component: "PromptHint" }, ($, event) => {
    world.tail = event.props.tail;
    const { Text } = $.ui.resolve(event);
    return <Text>{event.props.hint}</Text>;
  });
  on("ui.log", () => ({ value: undefined }));
  on("tool.call", { tool: "AskUserQuestion" }, (_, event) => {
    const [question] = event.questions;
    world.options.push(question!.options.map((option) => option.label));
    world.asked.push(question!.question);
    if (world.unasked) return { deny: world.unasked };
    return {
      result: { questions: event.questions, answers: { [question!.question]: world.choice } },
    };
  });
  on("command.register", (_, event) => ({ value: { command: event.name } }));
  on("tool.register", (_, event) => {
    world.tools.push(event.name);
    world.told[event.name] = event.description;
    return { value: { tool: `mcp__loose-threads__${event.name}` } };
  });
  on("fs.exists", (_, event) => ({ value: world.files.includes(event.path) }));
  on("session.start", (_, event) => ({ cwd: event.cwd }));
  on("session.end", (_, event) => ({ sessionId: event.sessionId }));
  on("session.load", (_, event) => {
    world.session = event.id ?? `${world.session}+`;
    return { skip: "simulated" }; // only Claude Code itself can answer with the new id
  });
  on("prompt.submit", (_, event) => ({ text: event.text }));
  on("turn.start", (_, event) => ({ turnId: event.turnId }));
  on("turn.complete", (_, event) => ({ text: event.answer }));
  return world;
}

const typed = (text: string) => ({ wait: false, origin: { kind: "composer" }, text }) as const;
const ended = (answer: string, more = {}) =>
  ({ answer, reason: "answer", durationMs: 1, isAborted: false, turnId: "t", ...more }) as const;
const thread = (args = "") =>
  ({
    command: "thread",
    args,
    origin: { kind: "composer" },
    presentation: { isFullscreen: false, columns: 80 },
  }) as const;
const HINT = {
  plugin: "loose-threads",
  component: "PromptHint",
  requestId: "hint",
  surface: "terminal",
  props: { isDraft: false, isWorking: false, hint: "? for shortcuts" },
} as const;
// What Claude Code does at a /clear, and at a /resume that names another session: one conversation ends, and the
// process goes on as another.
async function swap($: Engine, world: World, resumed?: string) {
  await $.session.end({
    reason: resumed ? "resume" : "clear",
    sessionId: world.session,
    resume: { id: world.session },
  });
  await $.session.load(resumed ? { id: resumed } : { messages: [] });
}
const last = (world: World, wanted: Request["do"]) =>
  world.requests.findLast((request) => request.do === wanted);

test("a reply updates the card the session is on", async ($, on) => {
  const world = setUp(on),
    clock = mock.clock(on);
  await $.prompt.submit(typed("Draw a part. The key is sk-secret"));
  await $.turn.complete(ended("Drawn in part.scad."));
  await clock.settle();
  expect(last(world, "update")).toEqual({
    do: "update",
    session: "s1",
    folder: "/work",
    cwd: "/work/tree",
    transcript: "/home/u/.claude/projects/-work/s1.jsonl",
    carried: null,
    card: "cad",
    what: {
      where: "A part is drawn.",
      asks: "",
      plan: [],
      add: ["Clean the plate"],
    },
  });
  // That a task may no longer matter is for the person to say.
  expect(last(world, "claim")).toMatchObject({
    card: "cad",
    claims: [{ what: { task: "Ask Paul", of: null }, is: "aside", quote: "", isSure: false }],
  });
  expect(world.prompts[0]).toContain("Today: Monday 2026-12-28");
  expect(world.prompts[0]).toContain("The key is [REDACTED]");
  expect(world.prompts[0]).toContain(
    '[1] Try a part\n[2] Buy filament\n[3] Ask Paul\n[4] Try a part (in the step "Draw a part")\n[5] Buy a box (in the step "Sort the parts")\n',
  );
  // Haiku is told what is left, not to note it again. It has nothing to pick there.
  expect(world.prompts[0]).toContain(
    "- Draw a part (Done when it opens in the slicer.)\n- Sort the parts\n- Print one\nSteps just decided on:\n(none)\n",
  );
  expect(world.status.at(-1)).toBeUndefined();
  await (await $.ui.mount(HINT)).unmount();
  expect(world.tail).toBe("Thread: CAD");
});

test("a question that is settled leaves the card, even when Haiku writes the quotes of an empty text", async ($, on) => {
  const world = setUp(on, { haiku: { ...SAID, asks: '""', blocked: "« »" } }),
    clock = mock.clock(on);
  await $.prompt.submit(typed("The small one"));
  await $.turn.complete(ended("Printed on the small one."));
  await clock.settle();
  expect(last(world, "update")).toMatchObject({ what: { asks: "", blocked: "" } });
});

test("what a reply shows done is told with its words, once a second reading found nothing missing", async ($, on) => {
  const world = setUp(on, {
      haiku: { ...SAID, aside: [3, 1] },
      claimed: {
        done: [
          { n: 1, quote: "It opens in the slicer.", sure: true },
          { n: 3, quote: "the part was *tried*", sure: true },
          { n: 6, quote: "I have tested it all.", sure: true }, // not in the reply
          { n: 7, quote: "It opens in the slicer.", sure: false },
          { n: 12, quote: "Drawn", sure: true },
        ],
      },
    }),
    clock = mock.clock(on);
  await $.prompt.submit(typed("Draw it. The key is sk-secret"));
  await $.turn.complete(ended("Drawn: it opens in  the slicer. The part was tried."));
  await clock.settle();
  const [claimed, ...refuted] = world.readings;
  // Neither what is done, nor a step whose thread says when it is.
  expect(claimed).toContain(
    '[1] Draw a part (Done when it opens in the slicer.) — still to do in it: Try a part\n[2] Print one\n[3] Try a part\n[4] Buy filament\n[5] Ask Paul\n[6] Try a part (in the step "Draw a part")\n[7] Buy a box (in the step "Sort the parts")\n',
  );
  expect(claimed).toContain("The key is [REDACTED]");
  expect(refuted).toHaveLength(4);
  expect(refuted[0]).toContain("The item: Draw a part (Done when it opens in the slicer.)");
  const seen = { is: "done", missing: "" };
  expect(last(world, "claim")).toMatchObject({
    session: "s1",
    card: "cad",
    claims: [
      { ...seen, what: { step: "Draw a part" }, quote: "It opens in the slicer.", isSure: true },
      { ...seen, what: { task: "Try a part", of: null }, isSure: true },
      { ...seen, what: { task: "Try a part", of: "Draw a part" }, quote: "", isSure: false },
      { ...seen, what: { task: "Buy a box", of: "parts" }, isSure: false },
      { what: { task: "Ask Paul", of: null }, is: "aside" }, // the other is said to be done
    ],
  });
  expect(world.status.at(-1)).toBeUndefined();
});

test("what the second reading finds missing is told, and makes it less sure", async ($, on) => {
  const world = setUp(on, {
      haiku: { ...SAID, aside: [] },
      claimed: { done: [{ n: 2, quote: "Printed.", sure: true }] },
      refuted: { missing: "whether it holds", finished: false },
    }),
    clock = mock.clock(on);
  await $.turn.complete(ended("Printed."));
  await clock.settle();
  expect(last(world, "claim")).toMatchObject({
    claims: [{ what: { step: "Print one" }, isSure: false, missing: "whether it holds" }],
  });
});

test("nothing is told when nothing looks done, nor asked when nothing is to do", async ($, on) => {
  const world = setUp(on, { haiku: { ...SAID, aside: [] } }),
    clock = mock.clock(on);
  await $.turn.complete(ended("I looked around."));
  await clock.settle();
  expect(world.readings).toHaveLength(1);
  expect(last(world, "claim")).toBeUndefined();
  world.card = { ...CARD, steps: [], todo: [] };
  await $.turn.complete(ended("Nothing more."));
  await clock.settle();
  expect(world.readings).toHaveLength(1);
});

test("when what looks done can't be found, the card stays up to date and the session says so", async ($, on) => {
  const world = setUp(on, { claimed: null }),
    clock = mock.clock(on);
  await $.prompt.submit(typed("Draw a part"));
  await $.turn.complete(ended("Drawn."));
  await clock.settle();
  expect(last(world, "update")).toBeDefined();
  expect(world.status.at(-1)).toContain("what this reply finished on the card “CAD”");
  world.claimed = { done: [] };
  await $.prompt.submit(typed("Print it"));
  await $.turn.complete(ended("Printed."));
  await clock.settle();
  expect(world.prompts.at(-1)).not.toContain("Draw a part\n---"); // the exchange before is on the card
  expect(world.status.at(-1)).toBeUndefined();
});

test("a session on no card costs no model call", async ($, on) => {
  const world = setUp(on, { card: null }),
    clock = mock.clock(on);
  await $.prompt.submit(typed("Hello"));
  await $.turn.complete(ended("Hi."));
  await clock.settle();
  expect(world.requests.map((request) => request.do)).toEqual(["replied"]);
  expect(world.prompts).toEqual([]);
  await (await $.ui.mount(HINT)).unmount();
  expect(world.tail).toBeUndefined();
});

// A session where someone is at the prompt, or one that a program started, and a first reply.
async function firstReply($: Engine, isInteractive = true) {
  await $.session.start({
    cwd: "/work",
    surface: isInteractive ? "terminal" : null,
    isInteractive,
  });
  await $.prompt.submit(typed("Why is CI slow?"));
  await $.turn.complete(ended("The cache is cold."));
}

test("a new session goes on the card that Opus is sure of, which is then kept up to date", async ($, on) => {
  const world = setUp(on, { card: null, unfiled: UNFILED, opus: { ...FILED, card: 1 } }),
    clock = mock.clock(on);
  await firstReply($);
  await clock.settle();
  expect(last(world, "file")).toMatchObject({
    session: "s1",
    verdict: {
      isSure: true,
      filing: {
        card: "costs",
        title: "Slow CI",
        question: "Why is it slow?",
        to: { project: "app" },
      },
    },
  });
  expect(last(world, "update")).toMatchObject({ card: "costs" });
  const [asked] = world.prompts;
  expect(asked).toContain("Folder: ~/app");
  expect(asked).toContain("1. The shop — Sells things.\n2. App — Builds things.");
  expect(asked).toContain("1. [App] CI costs — What does CI cost?\n2. [no project] CAD — ");
  expect(asked).toContain("first message:\nWhy is CI slow? The key is [REDACTED]");
  expect(asked).not.toContain("second message");
  await (await $.ui.mount(HINT)).unmount();
  expect(world.tail).toBe("Thread: CAD");
});

test("a new card goes under the one that Opus names, and what it isn't sure of is on none", async ($, on) => {
  const world = setUp(on, {
      card: null,
      unfiled: UNFILED,
      opus: { ...FILED, parent: 1, sure: false },
    }),
    clock = mock.clock(on);
  await firstReply($);
  await clock.settle();
  expect(last(world, "file")).toMatchObject({
    verdict: { isSure: false, filing: { card: null, to: { parent: "costs" } } },
  });
  expect(last(world, "update")).toBeUndefined();
  await (await $.ui.mount(HINT)).unmount();
  expect(world.tail).toBeUndefined();
});

test("Opus says that there is nothing to keep, or doubts it: that is for the person to say", async ($, on) => {
  const world = setUp(on, {
      card: null,
      unfiled: UNFILED,
      opus: { ...FILED, keep: false },
    }),
    clock = mock.clock(on);
  await firstReply($);
  await clock.settle();
  expect(last(world, "file")).toMatchObject({ verdict: null });
  world.opus = { ...FILED, keep: false, sure: false };
  world.unfiled = {
    ...UNFILED,
    exchanges: [...UNFILED.exchanges, { said: "And now?", answer: "Warm." }],
  };
  await $.turn.complete(ended("Warm."));
  await clock.settle();
  expect(last(world, "file")).toMatchObject({ verdict: { isSure: false } });
  expect(world.prompts.at(-1)).toContain("second message:\nAnd now?");
});

test("the model that the notebook names is the one that files, and Haiku still keeps the card", async ($, on) => {
  const world = setUp(on, {
      card: null,
      unfiled: { ...UNFILED, model: "sonnet" },
      opus: { ...FILED, card: 1 },
    }),
    clock = mock.clock(on);
  await firstReply($);
  await clock.settle();
  expect(world.models).toEqual(["sonnet", "haiku"]);
  world.card = null;
  world.opus = null;
  await firstReply($);
  await clock.settle();
  expect(world.status.at(-1)).toContain("could not be put on a card: Sonnet: aborted");
});

test("what a program asks isn't filed", async ($, on) => {
  const world = setUp(on, { card: null, unfiled: UNFILED }),
    clock = mock.clock(on);
  await firstReply($, false);
  await clock.settle();
  expect(world.prompts).toEqual([]);
});

test("a session that could not be filed says so", async ($, on) => {
  const world = setUp(on, { card: null, unfiled: UNFILED, opus: null }),
    clock = mock.clock(on);
  await firstReply($);
  await clock.settle();
  expect(world.status.at(-1)).toContain("could not be put on a card: Opus: aborted");
  expect(last(world, "file")).toBeUndefined();
});

const PROPOSED = "Here is how:\n1. Draw it\n2. Print it\n3. Paint it\nShall I start?";
const planned = (world: World) => {
  const update = last(world, "update");
  return update?.do === "update" ? update.what.plan : null;
};

test("a plan that the person approves is noted, and what Claude proposes next isn't shown to it", async ($, on) => {
  const world = setUp(on, {
      card: { ...CARD, steps: [] },
      haiku: { ...SAID, begun: [1], plan: ["Draw it", "Print it", "Paint it"] },
    }),
    clock = mock.clock(on);
  await $.prompt.submit(typed("How would you do it?"));
  await $.turn.complete(ended(PROPOSED));
  await clock.settle();
  expect(world.prompts).toHaveLength(1); // the answer to a question without a plan costs one call
  expect(planned(world)).toEqual([]);
  await $.prompt.submit(typed("ok for all"));
  await $.turn.complete(ended("Drawn. I could also:\n1. Sell it\n2. Lend it\nShall I?"));
  await clock.settle();
  const [, asked, updated] = world.prompts;
  expect(asked).toContain("3. Paint it");
  expect(asked).toContain("ok for all");
  expect(asked).not.toContain("Sell it");
  expect(updated).toContain("[1] Draw it\n[2] Print it\n[3] Paint it\nOpen tasks:");
  expect(planned(world)).toEqual(["Draw it", "Print it", "Paint it"]);
});

test("a plan of which one step is left isn't noted, unless the card has steps", async ($, on) => {
  const world = setUp(on, {
      card: { ...CARD, steps: [] },
      haiku: { ...SAID, begun: [1], plan: ["Draw it", "Print it"] },
    }),
    clock = mock.clock(on);
  await $.turn.complete(ended(PROPOSED));
  await $.prompt.submit(typed("go"));
  await $.turn.complete(ended("Drawn."));
  await clock.settle();
  expect(planned(world)).toEqual([]);
  world.card = CARD;
  world.haiku = { ...SAID, plan: ["Paint it"] };
  await $.prompt.submit(typed("Add a step: paint it"));
  await $.turn.complete(ended("Noted."));
  await clock.settle();
  expect(planned(world)).toEqual(["Paint it"]);
});

test("a plan approved after the session is resumed, or before an update that failed, is known", async ($, on) => {
  const world = setUp(on, { last: PROPOSED, haiku: null }),
    clock = mock.clock(on);
  await $.session.start({ cwd: "/work", surface: "terminal", isInteractive: true });
  await clock.settle();
  await $.prompt.submit(typed("ok"));
  await $.turn.complete(ended("Drawn.\n1. Sell it\n2. Lend it"));
  await clock.settle();
  expect(world.prompts.at(-1)).toContain("3. Paint it");
  world.haiku = SAID;
  await $.prompt.submit(typed("thanks"));
  await $.turn.complete(ended("You're welcome."));
  await clock.settle();
  const asked = world.prompts.at(-2);
  expect(asked).toContain("3. Paint it");
  expect(asked).toContain("ok\n---\nthanks");
  expect(asked).not.toContain("Sell it");
});

test("an interrupted turn and a subagent change nothing; what was said then counts at the next reply", async ($, on) => {
  const world = setUp(on),
    clock = mock.clock(on);
  await $.prompt.submit(typed("First question"));
  await $.turn.complete(ended("Half", { reason: "aborted", isAborted: true }));
  await $.turn.complete(ended("A report", { agentId: "a1" }));
  await clock.settle();
  expect(world.requests).toEqual([]);
  await $.prompt.submit(typed("Second question"));
  await $.turn.complete(ended("Both answered."));
  await clock.settle();
  expect(world.prompts[0]).toContain("First question\n---\nSecond question");
});

test("a card that could not be updated says so, and is caught up at the next reply", async ($, on) => {
  const world = setUp(on, { haiku: null }),
    clock = mock.clock(on);
  await $.prompt.submit(typed("Lost question"));
  await $.turn.complete(ended("Done."));
  await clock.settle();
  expect(last(world, "update")).toBeUndefined();
  expect(world.status.at(-1)).toContain("“CAD” could not be updated");
  world.haiku = SAID;
  await $.turn.complete(ended("More."));
  await clock.settle();
  expect(world.prompts.at(-1)).toContain("Lost question");
  expect(last(world, "update")).toBeDefined();
  expect(world.status.at(-1)).toBeUndefined();
});

test("what was said before a request that failed counts at the next reply", async ($, on) => {
  const world = setUp(on, { failure: "Error: git worktree: ETIMEDOUT" }),
    clock = mock.clock(on);
  await $.prompt.submit(typed("Lost question"));
  await $.turn.complete(ended("Done."));
  await clock.settle();
  expect(world.status.at(-1)).toBe("Loose threads: Error: git worktree: ETIMEDOUT");
  world.failure = null;
  await $.turn.complete(ended("More."));
  await clock.settle();
  expect(world.prompts.at(-1)).toContain("Lost question");
});

test("each reply is told apart from the one before, for the branches made in between", async ($, on) => {
  const world = setUp(on),
    clock = mock.clock(on, { now: 1_000 });
  await $.session.start({ cwd: "/work", surface: "terminal", isInteractive: true });
  await clock.advance(5_000);
  await $.turn.complete(ended("On `fix/part`."));
  await clock.advance(5_000);
  await $.turn.complete(ended("Done."));
  await clock.settle();
  expect(world.requests.filter((request) => request.do === "replied")).toMatchObject([
    { said: "On `fix/part`.", since: 1_000, cwd: "/work/tree" },
    { said: "Done.", since: 6_000 },
  ]);
});

const START = { cwd: "/work", surface: "terminal", isInteractive: true } as const;
const asked = (world: World) =>
  world.requests.map((request) => [request.do, request.session, request.carried]);

test("a session emptied by /clear goes on with the card, without a model call", async ($, on) => {
  const world = setUp(on),
    clock = mock.clock(on);
  await $.session.start(START);
  await clock.settle();
  await swap($, world);
  await swap($, world); // twice, with nothing said in between
  await clock.settle();
  await (await $.ui.mount(HINT)).unmount();
  expect(world.tail).toBe("Thread: CAD");
  expect(world.prompts).toEqual([]);
  await $.turn.start({ text: "Look around", turnId: "a", agentId: "a1" });
  await clock.settle();
  expect(world.requests).toHaveLength(3); // an agent's turn isn't the person's message
  await $.prompt.submit(typed("Now paint it"));
  await $.turn.start({ text: "Now paint it", turnId: "t" });
  await clock.settle();
  expect(world.prompts).toEqual([]);
  await $.turn.complete(ended("Painted."));
  await clock.settle();
  await $.turn.start({ text: "Is it dry?", turnId: "t2" });
  await clock.settle();
  expect(asked(world)).toEqual([
    ["find", "s1", null],
    ["find", "s1+", "cad"],
    ["find", "s1++", "cad"],
    ["started", "s1++", "cad"], // before the reply, which can take long
    ["replied", "s1++", null],
    ["update", "s1++", null],
    ["claim", "s1++", null],
  ]);
});

test("a session emptied by /clear is put on the card by the reply when the notebook failed before", async ($, on) => {
  const world = setUp(on),
    clock = mock.clock(on);
  await $.session.start(START);
  await clock.settle();
  await swap($, world);
  await clock.settle();
  world.failure = "Error: ETIMEDOUT";
  await $.turn.start({ text: "Paint it", turnId: "t" });
  await clock.settle();
  expect(world.status.at(-1)).toBe("Loose threads: Error: ETIMEDOUT");
  world.failure = null;
  await $.turn.complete(ended("Painted."));
  await clock.settle();
  expect(last(world, "replied")).toMatchObject({ session: "s1+", carried: "cad" });
});

test("a session resumed in place of another has its own card, or none", async ($, on) => {
  const world = setUp(on),
    clock = mock.clock(on);
  await $.session.start(START);
  await clock.settle();
  world.card = null;
  await swap($, world, "s9");
  await clock.settle();
  await (await $.ui.mount(HINT)).unmount();
  expect(world.tail).toBeUndefined();
  await swap($, world);
  await clock.settle();
  expect(asked(world).slice(1)).toEqual([
    ["find", "s9", null],
    ["find", "s9+", null],
  ]);
});

test("/thread with a title puts a session emptied by /clear on another card", async ($, on) => {
  const world = setUp(on, { past: { ...PAST, prompts: [], reply: "" } }),
    clock = mock.clock(on);
  await $.session.start(START);
  await clock.settle();
  await swap($, world);
  await clock.settle();
  expect((await $.command.run(thread())).text).toContain("“CAD”");
  expect(last(world, "keep")).toBeUndefined();
  await $.command.run(thread("Painting"));
  expect(last(world, "keep")).toMatchObject({ session: "s1+", title: "Painting" });
  await $.turn.start({ text: "Paint it", turnId: "t" });
  await $.turn.complete(ended("Painted."));
  await clock.settle();
  expect(last(world, "started")).toBeUndefined();
  expect(last(world, "replied")).toMatchObject({ carried: null });
});

test("/thread with a title takes the session off its card at any time, with what it asked there", async ($, on) => {
  const world = setUp(on),
    clock = mock.clock(on);
  await $.session.start(START);
  await $.turn.complete(ended("Which printer?"));
  await clock.settle();
  world.haiku = OPENING;
  const { text } = await $.command.run(thread("Painting"));
  expect(world.options).toEqual([]);
  expect(world.prompts.at(-1)).toContain("The developer has named the thread: Painting");
  expect(last(world, "keep")).toMatchObject({
    title: "Painting",
    what: { question: "Can it?" },
    asked: CARD.asks,
  });
  expect(text).toContain("on a new card, “Painting”");
  expect(text).toContain("no longer on “CAD”");
  await (await $.ui.mount(HINT)).unmount();
  expect(world.tail).toBe("Thread: Painting");
});

test("/thread with the title of a card puts the session there, and tells what it asked only when it knows", async ($, on) => {
  const other = { ...CARD, id: "other", title: "Other" };
  const world = setUp(on, { past: { ...PAST, named: other } });
  mock.clock(on);
  const { text } = await $.command.run(thread("other"));
  expect(last(world, "keep")).toMatchObject({ card: "other", asked: undefined });
  expect(world.readings).toEqual([]); // the command doesn't wait for it
  expect(last(world, "update")).toMatchObject({ card: "other" });
  expect(world.prompts).toHaveLength(1); // the card is there: only its update is asked for
  expect(text).not.toContain("new card");
  expect(text).toContain("no longer on “CAD”");
});

test("/thread leaves a session on its card without another title, and says how to change", async ($, on) => {
  const world = setUp(on, { past: { ...PAST, named: CARD } });
  for (const title of ["", "cad"]) {
    const { text } = await $.command.run(thread(title));
    expect(text).toContain("“CAD”");
    expect(text).toContain("/thread <title>");
  }
  expect(last(world, "keep")).toBeUndefined();
  expect(world.prompts).toEqual([]);
});

test("/thread proposes a card from the conversation, and writes it once chosen", async ($, on) => {
  const world = setUp(on, { card: null, haiku: OPENING, choice: "New: CAD with Claude" });
  const { text } = await $.command.run(thread());
  expect(world.options).toEqual([["New: CAD with Claude", "Not now"]]);
  expect(last(world, "keep")).toMatchObject({
    title: "CAD with Claude",
    what: { question: "Can it?", where: "It can.", asks: "", add: [] },
  });
  expect(text).toContain("“CAD with Claude”");
  await (await $.ui.mount(HINT)).unmount();
  expect(world.tail).toBe("Thread: CAD with Claude");
});

test("/thread proposes the card that is already about this, and joins it", async ($, on) => {
  const other = { ...CARD, id: "other", title: "Other" };
  const world = setUp(on, {
    card: null,
    haiku: { ...OPENING, same: 2 },
    choice: "Add to: CAD",
    past: { ...PAST, cards: [other, CARD] },
  });
  mock.clock(on);
  await $.command.run(thread());
  expect(world.options).toEqual([["Add to: CAD", "New: CAD with Claude", "Not now"]]);
  expect(last(world, "keep")).toMatchObject({ card: "cad" });
  expect(last(world, "update")).toBeDefined();
});

test("/thread writes nothing when refused, mismatched, or already done", async ($, on) => {
  const world = setUp(on, { card: null, haiku: OPENING, choice: "Not now" });
  expect((await $.command.run(thread())).text).toBe("This session is on no card.");
  world.mismatched = true;
  expect((await $.command.run(thread("Title"))).text).toContain("stays off both");
  world.mismatched = false;
  world.card = CARD;
  expect((await $.command.run(thread())).text).toContain("“CAD”");
  expect(last(world, "keep")).toBeUndefined();
});

test("/thread with a title asks nothing, even when Haiku is out of reach", async ($, on) => {
  const world = setUp(on, { card: null, haiku: null });
  await $.command.run(thread("My CAD"));
  expect(world.options).toEqual([]);
  expect(last(world, "keep")).toMatchObject({ title: "My CAD", what: {} });
});

test("a notebook that fails says why", async ($, on) => {
  setUp(on, { failure: "node:internal\nError: /home/u/config.json: Unexpected token\n    at x" });
  expect((await $.command.run(thread())).text).toBe(
    "Loose threads: Error: /home/u/config.json: Unexpected token",
  );
});

test("a notebook that fails under an old Node says which one it needs", async ($, on) => {
  setUp(on, {
    failure:
      'node:internal\nTypeError [ERR_UNKNOWN_FILE_EXTENSION]: Unknown file extension ".ts"\n    at x',
    node: "v20.20.2",
  });
  expect((await $.command.run(thread())).text).toBe(
    "Loose threads: the notebook did not answer. Node 20.20.2 is too old: it needs 26 or later",
  );
});

// What Claude does with a tool of the mod, and what it is told. The session starts with someone at the prompt.
type Tool = "read_card" | "add_to_card" | "correct_card" | "close_on_card";
async function use($: Engine, name: Tool, input: Record<string, unknown>, isAttended = true) {
  await $.session.start({ ...START, isInteractive: isAttended });
  const { result, text } = await $.tool.call({ tool: `mcp__loose-threads__${name}`, ...input });
  return text ?? result; // a refusal is the error of the tool, which has a text
}

test("Claude is given four tools, and reads the card that the session is on", async ($, on) => {
  mock.clock(on);
  const world = setUp(on);
  expect(await use($, "read_card", {})).toBe(`${CARD.path}\n\n## Question\n`);
  expect(world.tools).toEqual(["read_card", "add_to_card", "correct_card", "close_on_card"]);
  expect(last(world, "look")).toMatchObject({ session: "s1", card: null });
});

test("the tool that reads a card tells Claude of the command for the rest", async ($, on) => {
  mock.clock(on);
  const world = setUp(on);
  await use($, "read_card", {});
  expect(world.told["read_card"]).toContain("run the command `loose-threads` in Bash");
});

test("adding and correcting ask nothing, and write no key", async ($, on) => {
  mock.clock(on);
  const world = setUp(on, { already: ["Ask Paul"] });
  const tasks = ["Ask Paul", "Hide sk-secret"];
  expect(await use($, "add_to_card", { tasks, step: "Draw", card: "other" })).toBe(
    "Added to the card “CAD”. On the card “CAD” already: Ask Paul.",
  );
  expect(last(world, "add")).toMatchObject({
    ...{ card: "other", tasks: ["Ask Paul", "Hide [REDACTED]"], step: "Draw", facts: [] },
  });
  expect(await use($, "add_to_card", { tasks: ["Ask Paul"] })).toBe(
    "On the card “CAD” already: Ask Paul.",
  );
  expect(await use($, "correct_card", { from: "It can.", to: "It can, with sk-secret." })).toBe(
    "The card “CAD” is corrected.",
  );
  expect(last(world, "correct")).toMatchObject({ from: "It can.", to: "It can, with [REDACTED]." });
  expect(world.asked).toEqual([]);
});

test("ticking waits for the person, who reads what it is about and what shows it", async ($, on) => {
  mock.clock(on);
  const world = setUp(on, { choice: "Yes" });
  const why = "The part opens in the slicer.";
  expect(await use($, "close_on_card", { as: "done", tasks: ["Try"], why })).toBe(
    "The person agreed: it is written on the card “CAD”.",
  );
  expect(world.asked).toEqual([
    `${why}\n\n- Task: Try a part (Draw a part)\n\nTick this on the card “CAD”?`,
  ]);
  expect(world.options).toEqual([["Yes", "No"]]);
  expect(last(world, "prepare")).toMatchObject({
    closing: { as: "done", tasks: ["Try"], steps: [], thread: false },
  });
  expect(last(world, "close")).toMatchObject({ card: "cad", closing: world.prepared.closing });
});

test("nothing is ticked when the person says no, or something else", async ($, on) => {
  mock.clock(on);
  const world = setUp(on, { choice: "No" });
  const given = { as: "done", tasks: ["Try"], why: "It is there." };
  expect(await use($, "close_on_card", given)).toContain("The person didn't agree");
  world.choice = "Only once it is printed";
  expect(await use($, "close_on_card", given)).toContain("“Only once it is printed”");
  expect(last(world, "close")).toBe(undefined);
});

test("a question that can't be asked isn't said to be refused", async ($, on) => {
  mock.clock(on);
  const world = setUp(on, { choice: "Yes" });
  const given = { as: "done", tasks: ["Try"], why: "It is there." };
  world.unasked = "The user doesn't want to proceed with this tool use.";
  expect(await use($, "close_on_card", given)).toContain("The person didn't agree");
  world.unasked = "InputValidationError";
  const failed = await use($, "close_on_card", given);
  expect(failed).toContain("couldn't be asked");
  expect(failed).toContain("InputValidationError");

  // The dialog takes 2000 characters: what the person would tick is never cut.
  world.unasked = "";
  world.asked = [];
  const around = "\n\n- Task: Try a part (Draw a part)\n\nTick this on the card “CAD”?".length;
  const why = "x".repeat(2000 - around);
  expect(await use($, "close_on_card", { ...given, why: `${why}x` })).toContain("fewer things");
  expect(world.asked).toEqual([]);
  expect(last(world, "close")).toBe(undefined);
  expect(await use($, "close_on_card", { ...given, why })).toContain("The person agreed");
  expect(world.asked[0]).toHaveLength(2000);
});

test("setting a thread aside says what goes with it", async ($, on) => {
  mock.clock(on);
  const world = setUp(on, {
    choice: "No",
    prepared: {
      closing: { as: "aside", what: [], thread: true },
      left: { steps: 2, tasks: 1 },
    },
  });
  await use($, "close_on_card", { as: "aside", thread: true, why: "No printer." });
  expect(world.asked).toEqual([
    "No printer.\n\nSet aside with it, though still to do: 2 steps and 1 task.\n\nSet the thread “CAD” aside?",
  ]);
});

test("nobody is asked in a program, and what the notebook refuses isn't asked about", async ($, on) => {
  mock.clock(on);
  const world = setUp(on, { choice: "Yes" });
  const given = { as: "done", thread: true, why: "" };
  expect(await use($, "close_on_card", given, false)).toContain("nobody is at the prompt");
  world.failure = 'Error: "cad" has something left over: Ask Paul';
  expect(await use($, "close_on_card", given)).toContain("something left over: Ask Paul");
  expect(world.asked).toEqual([]);
  expect(last(world, "close")).toBe(undefined);
});

test("a mismatched session changes no card", async ($, on) => {
  mock.clock(on);
  setUp(on, { mismatched: true });
  expect(await use($, "add_to_card", { tasks: ["Try"] })).toContain("stays off both");
});

test("a card that exists isn't edited as a file, and any other file is", async ($, on) => {
  const card = "/home/u/perso/.loose-threads/threads/cad.md",
    shared = "/home/u/.config/loose-threads/threads/cad.md";
  mock.clock(on);
  setUp(on, { files: [card, "/work/cad.md"] });
  on("tool.check", () => ({ decision: "ask" }));
  const check = async (tool: string, file_path: string) =>
    (await $.tool.check({ tool, input: { file_path } })).decision;
  expect(await check("Edit", card)).toBe("deny");
  expect(await check("Edit", shared)).toBe("deny");
  expect(await check("Edit", "/work/cad.md")).toBe("ask");
  expect(await check("Write", card)).toBe("deny");
  expect(await check("Write", shared)).toBe("ask"); // a new one
  expect(await check("Write", "/work/cad.md")).toBe("ask");
});

test("the tools don't ask for a permission, unless the person denied one", async ($, on) => {
  let decision: "ask" | "deny" = "ask";
  mock.clock(on);
  setUp(on);
  on("tool.check", () => ({ decision }));
  const check = async () =>
    (await $.tool.check({ tool: "mcp__loose-threads__add_to_card", input: {} })).decision;
  expect(await check()).toBe("allow");
  decision = "deny";
  expect(await check()).toBe("deny");
});

test("the cards are exchanged as a session starts and once each reply is on its card, if the notebook says so", async ($, on) => {
  const world = setUp(on, { isSynced: true }),
    clock = mock.clock(on);
  const wanted = () => world.requests.map((request) => request.do);
  await $.session.start(START);
  await clock.settle();
  expect(wanted()).toEqual(["find", "sync"]);
  await $.turn.complete(ended("Drawn."));
  await clock.settle();
  expect(wanted()).toEqual(["find", "sync", "replied", "update", "claim", "sync"]);
  expect(world.status.at(-1)).toBeUndefined();

  world.trouble = "Not synchronized with your other machines since yesterday";
  await $.turn.complete(ended("Drawn again."));
  await clock.settle();
  expect(world.status.at(-1)).toBe(world.trouble);

  world.isSynced = false;
  await $.turn.complete(ended("Done."));
  await clock.settle();
  expect(wanted().filter((one) => one === "sync")).toHaveLength(3);
});

test("once a session is over, the cards are exchanged without it", async ($, on) => {
  const world = setUp(on, { isSynced: true }),
    clock = mock.clock(on);
  const left = () => world.requests.filter((request) => request.do === "leave").length;
  const leave = async () => {
    await $.session.end({
      ...{ reason: "prompt_input_exit", sessionId: world.session },
      resume: { id: world.session },
    });
    await clock.settle();
  };
  await $.session.start(START);
  await clock.settle();
  await swap($, world); // another conversation goes on here
  await clock.settle();
  expect(left()).toBe(0);
  await leave();
  expect(left()).toBe(1);

  world.isSynced = false;
  await $.session.start(START);
  await clock.settle();
  await leave();
  expect(left()).toBe(1);
});
