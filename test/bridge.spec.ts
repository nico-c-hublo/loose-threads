import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname } from "node:path";
import type { AbsolutePath } from "../src/card.ts";
import { inside } from "../src/paths.ts";
import { readPast } from "../src/protocol.ts";
import type { RunningSession } from "../src/protocol.ts";
import {
  bridge,
  folder,
  runBridge,
  said,
  tempHome,
  uuid,
  write,
  writeTranscript,
} from "./helpers.ts";

const HOME = tempHome(),
  perso = folder(HOME, "perso"),
  cad = folder(perso, "cad"),
  work = folder(HOME, "work");
const PERSO = folder(perso, ".loose-threads", "threads"),
  WORK = inside(HOME, ".config", "loose-threads", "threads");
const PERSO_CLAUDE = inside(perso, ".claude-perso"),
  WORK_CLAUDE = inside(HOME, ".claude");
write(
  inside(perso, ".loose-threads", "config.json"),
  JSON.stringify({ claudeConfigDir: "~/perso/.claude-perso", lang: "fr", machine: "Mac" }),
);

// A session of `cwd`, with its transcript where that Claude configuration keeps it.
const session = (
  n: number,
  cwd: AbsolutePath,
  claudeDir: AbsolutePath,
  lines: object[] = [],
): RunningSession => ({
  session: uuid(n),
  folder: cwd,
  cwd,
  transcript: writeTranscript(claudeDir, cwd, uuid(n), lines),
  carried: null,
});

test("a session kept from the terminal gets a card, then finds it again", () => {
  const running = session(1, cad, PERSO_CLAUDE, [
    said("user", "Can Claude do CAD?", cad),
    said("assistant", "Yes. Which printer?", cad),
  ]);
  const none = bridge({ do: "find", ...running });
  assert.deepEqual([none.lang, none.card, none.mismatched], ["fr", null, undefined]);
  assert.match(none.today, /^\w+day \d{4}-\d\d-\d\d$/);
  const past = readPast(runBridge({ do: "read", ...running }));
  assert.ok(!past.mismatched);
  assert.deepEqual(
    [past.prompts, past.reply, past.cards],
    [["Can Claude do CAD?"], "Yes. Which printer?", []],
  );
  const { card } = bridge({
    do: "keep",
    ...running,
    title: "CAD with Claude",
    what: { question: "Can it?", where: "It can.", asks: "Which printer?", add: ["Try it"] },
  });
  assert.ok(card);
  assert.deepEqual(
    [card.title, card.status, card.question, card.where, card.asks, card.todo],
    ["CAD with Claude", "active", "Can it?", "It can.", "Which printer?", ["Try it"]],
  );
  assert.match(
    readFileSync(inside(PERSO, `${card.id}.md`), "utf8"),
    /\ndir: ~\/perso\/cad\n[\s\S]*## Sessions\n\n- \S+ · Mac · CAD with Claude · `3b5452ce\S+` · ~\/perso\/cad\n$/,
  );
  const again = bridge({ do: "find", ...running });
  assert.deepEqual(again.card, card);
  assert.equal(again.mismatched ? null : again.last, "Yes. Which printer?");
  assert.equal(bridge({ do: "keep", ...running, title: "Twice", what: {} }).card?.id, card.id);
});

test("the mod is given the steps of the card, and ticks them", () => {
  const path = write(
    inside(PERSO, "plan.md"),
    `## Steps\n\n- [ ] One\n  Done when it runs.\n- [ ] Two [[idea]]\n\n## Sessions\n\n- a · b · c · \`${uuid(20)}\`\n`,
  );
  const running = session(20, cad, PERSO_CLAUDE),
    { card } = bridge({ do: "find", ...running });
  assert.deepEqual(card?.steps, [
    { name: "One", detail: "Done when it runs.", done: false, thread: null },
    { name: "Two", detail: "", done: false, thread: "idea" },
  ]);
  bridge({ do: "update", ...running, card: "plan", what: { steps: ["One"] } });
  assert.match(readFileSync(path, "utf8"), /- \[x\] One\n {2}Done when it runs\.\n- \[ \] Two/);
});

test("a session joins a card that exists; an idea is then under way", () => {
  write(inside(PERSO, "idea.md"), "---\ntitle: Idea\nstatus: idea\ndate: 2026-12-01\n---\n");
  const running = session(2, perso, PERSO_CLAUDE),
    { card } = bridge({ do: "keep", ...running, card: "idea" });
  assert.deepEqual([card?.id, card?.status], ["idea", "active"]);
  assert.equal(
    bridge({ do: "update", ...running, card: "idea", what: { where: "Started." } }).card?.where,
    "Started.",
  );
});

test("a session emptied by /clear goes on its card at the first message, and not before", () => {
  const path = write(
    inside(PERSO, "clear.md"),
    `---\ntitle: Clear\nstatus: active\ndate: 2026-12-01\n---\n\n## Sessions\n\n- a · b · c · \`${uuid(30)}\`\n`,
  );
  const before = readFileSync(path, "utf8"),
    emptied = { ...session(31, cad, PERSO_CLAUDE), carried: "clear" };
  assert.equal(bridge({ do: "find", ...emptied }).card?.id, "clear");
  assert.equal(readPast(runBridge({ do: "read", ...emptied })).card?.id, "clear");
  assert.equal(readFileSync(path, "utf8"), before);

  assert.equal(bridge({ do: "started", ...emptied }).card?.id, "clear");
  assert.match(
    readFileSync(path, "utf8"),
    /## Sessions\n\n- \S+ · Mac · Clear · `3b5452ce\S+31` · ~\/perso\/cad\n- a · b · c · /,
  );
  const once = readFileSync(path, "utf8"),
    replied = { do: "replied", said: "Done.", since: Date.now() } as const;
  bridge({ ...replied, ...emptied });
  assert.equal(readFileSync(path, "utf8"), once);
  assert.equal(bridge({ do: "find", ...emptied, carried: null }).card?.id, "clear");
  // When the first message couldn't.
  bridge({ ...replied, ...session(34, cad, PERSO_CLAUDE), carried: "clear" });
  assert.match(readFileSync(path, "utf8"), /## Sessions\n\n- [^\n]*34` · [^\n]*\n- [^\n]*31` · /);
});

test("a session emptied by /clear can go on another card, and leaves one that is closed or gone", () => {
  write(inside(PERSO, "elsewhere.md"), "---\ntitle: Elsewhere\nstatus: active\n---\n");
  const moved = { ...session(32, cad, PERSO_CLAUDE), carried: "clear" };
  assert.equal(bridge({ do: "keep", ...moved, card: "elsewhere" }).card?.id, "elsewhere");
  assert.equal(
    bridge({ do: "replied", ...moved, said: "Done.", since: Date.now() }).card?.id,
    "elsewhere",
  );
  for (const status of ["done", "aside"])
    write(inside(PERSO, `${status}.md`), `---\ntitle: ${status}\nstatus: ${status}\n---\n`);
  for (const carried of ["done", "aside", "nowhere"]) {
    const left = { ...session(33, cad, PERSO_CLAUDE), carried };
    assert.equal(bridge({ do: "find", ...left }).card, null);
    assert.equal(bridge({ do: "started", ...left }).card, null);
    assert.equal(bridge({ do: "replied", ...left, said: "Done.", since: Date.now() }).card, null);
  }
});

test("a session without a transcript yet can be kept; one that can't be read is an error", () => {
  const running = session(7, cad, PERSO_CLAUDE),
    { transcript } = running;
  const past = readPast(
    runBridge({ do: "read", ...running, transcript: transcript.replace(".jsonl", "-new.jsonl") }),
  );
  assert.ok(!past.mismatched);
  assert.deepEqual(past.prompts, []);
  assert.throws(
    () => runBridge({ do: "read", ...running, transcript: dirname(transcript) }),
    /EISDIR/,
  );
});

test("a request that can't be right is refused, and says why", () => {
  const running = session(8, cad, PERSO_CLAUDE);
  const refused: [request: object, why: RegExp][] = [
    [{ do: "find" }, /no session/],
    [{ do: "replied", ...running, said: "Yes." }, /no since/],
    [{ do: "keep", ...running }, /no title/],
    [{ do: "forget", ...running }, /unknown request: "forget"/],
    [{ do: "keep", ...running, card: "nowhere" }, /no such card: nowhere/],
  ];
  for (const [request, why] of refused) assert.throws(() => runBridge(request), why);
});

test("each side writes in its own notebook", () => {
  const { card } = bridge({
    do: "keep",
    ...session(3, work, WORK_CLAUDE),
    title: "Work",
    what: {},
  });
  assert.ok(card && readdirSync(WORK).includes(`${card.id}.md`));
  assert.ok(!readdirSync(PERSO).includes(`${card.id}.md`));
});

test("a session run with the other side's Claude is on neither notebook", () => {
  const before = [readdirSync(PERSO), readdirSync(WORK)],
    leftover = { CLAUDE_CONFIG_DIR: PERSO_CLAUDE };
  const crossed = [
    session(4, work, PERSO_CLAUDE),
    session(5, cad, WORK_CLAUDE),
    { session: uuid(6), folder: cad, cwd: cad, transcript: "", carried: null },
  ];
  for (const running of crossed)
    for (const env of [{}, leftover]) {
      assert.deepEqual(
        [
          bridge({ do: "find", ...running }, env).mismatched,
          bridge({ do: "keep", ...running, title: "No", what: {} }, env).card,
        ],
        [true, null],
      );
    }
  assert.deepEqual([readdirSync(PERSO), readdirSync(WORK)], before);
});
