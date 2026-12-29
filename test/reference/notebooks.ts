// Two notebooks to draw and to ask about: the default one in English, and ~/perso in French.
import { utimesSync } from "node:fs";
import type { AbsolutePath } from "../../src/card.ts";
import { inside } from "../../src/paths.ts";
import type { Lang } from "../../src/strings/index.ts";
import { gitOn, newRepository, said, uuid, write, writeTranscript } from "../helpers.ts";

const front = (title: string, status: string, date: string, more = ""): string =>
  `---\ntitle: ${JSON.stringify(title)}\nstatus: ${status}\ndate: ${date}\n${more}---\n`;
const long =
  "It reads the whole file each time, which was fine for a dozen of them; with two hundred, the first screen takes a second. ";

function cards(base: string): Record<string, string> {
  const session = (
    n: number,
    date: string,
    machine: string,
    title: string,
    folder: string,
  ): string => `- ${date} · ${machine} · ${title} · \`${uuid(n)}\` · ${folder}`;
  const list: Record<string, string> = {
    "slow-ci":
      front(
        "Slow CI on main",
        "active",
        "2026-12-27",
        `dir: ${base}/app-ci\nbranch: fix/slow-ci\n`,
      ) +
      `\n## Question\n\nWhy does it take 20 minutes?\n\n## Where I was\n\n${long.repeat(3)}\n\n## Claude asks\n\nCache the dependencies, or split the job in two?\n\n## To do\n\n- [ ] Measure each step\n- [ ] Ask who owns the runners,\n  and what they cost\n- [x] Read the logs\n\n## What we know\n\n- The tests take 4 minutes.\n- ${long}\n\n## Links\n\n- https://example.com/${"a-very-long-path/".repeat(8)}\n\n## Sessions\n\n${session(1, "2026-12-27", "Mac", "Slow CI", `${base}/app`)}\n${session(2, "2026-12-02", "Mac", "About to go", `${base}/app`)}\n${session(3, "2026-11-20", "Mac", "Gone", `${base}/app`)}\n${session(4, "2026-11-20", "Server", "Elsewhere", `${base}/app`)}\n${session(5, "2026-11-20", "Mac", "Outside", "/etc")}\n`,
    reused:
      front(
        "A worktree that moved on",
        "active",
        "2026-12-26",
        `dir: ${base}/app\nbranch: fix/slow-ci\n`,
      ) + "\n## Where I was\n\nPushed, waiting for a review.\n",
    removed:
      front(
        "Its folder is gone",
        "active",
        "2025-06-01",
        `dir: ${base}/nowhere\nbranch: feat/x\n`,
      ) + "\n## Blocked by\n\nAn access to the server.\n",
    wide:
      front(
        "Énigme des boules 🎱 et 日本語のタイトル, avec un titre bien trop long pour tenir",
        "paused",
        "2026-10-02",
      ) + "\n## Claude asks\n\nOn continue ? 👩‍👩‍👧 ça dépend…\n",
    "idea-1": front("Print a stand for the reader", "idea", "2026-12-28"),
    "idea-2": front('Idée "n°1" : C:\\x', "idea", "2026-12-20"),
    "done-1":
      front("Themes of the terminal", "done", "2026-12-24") +
      "\n## Where I was\n\nInstalled, it works.\n\n## To do\n\n- [x] Choose one\n",
    bare: "Just text, without anything else.\n",
    notes:
      front("Notes and fences", "done", "2024-02-29", "mine: kept\n") +
      "\nA free line.\n\n## My own notes\n\n```\n## not a heading\n```\n\n- one\n- two\n",
  };
  for (let n = 1; n <= 14; n++)
    list[`more-${n}`] =
      front(
        `Another thread, number ${n}`,
        ["active", "paused", "done"][n % 3]!,
        `2026-0${1 + (n % 9)}-1${n % 10}`,
      ) + `\n## Where I was\n\nStep ${n} of it.\n`;
  return list;
}

type Side = { folder: AbsolutePath; threads: AbsolutePath; claude: AbsolutePath; base: string };
export const sides = (home: AbsolutePath): Record<Lang, Side> => ({
  en: {
    folder: inside(home, "work"),
    threads: inside(home, ".config", "loose-threads", "threads"),
    claude: inside(home, ".claude"),
    base: "~/work",
  },
  fr: {
    folder: inside(home, "perso"),
    threads: inside(home, "perso", ".loose-threads", "threads"),
    claude: inside(home, "perso", ".claude-perso"),
    base: "~/perso",
  },
});

export function putCards({ threads, base }: Side): void {
  for (const [id, text] of Object.entries(cards(base))) write(inside(threads, `${id}.md`), text);
}

export function putNotebooks(home: AbsolutePath): void {
  const git = gitOn("2026-12-27T10:00:00Z"),
    timestamp = "2026-12-27T09:00:00Z";
  write(
    inside(home, ".config", "loose-threads", "config.json"),
    JSON.stringify({ machine: "Mac" }),
  );
  write(
    inside(home, "perso", ".loose-threads", "config.json"),
    JSON.stringify({ claudeConfigDir: "~/perso/.claude-perso", lang: "fr", machine: "Mac" }),
  );
  for (const side of Object.values(sides(home))) {
    putCards(side);
    const app = newRepository(inside(side.folder, "app"), git);
    git(app, "worktree", "add", inside(side.folder, "app-ci"), "-b", "fix/slow-ci");
    for (const [n, day] of [
      [1, "2026-12-27"],
      [2, "2026-12-02"],
      [6, "2026-12-27"],
      [7, "2026-12-27"],
    ] as const) {
      const answer = [{ type: "text", text: `Answer ${n}, on \`fix/slow-ci\`.` }],
        last = new Date(`${day}T12:00:00Z`);
      utimesSync(
        writeTranscript(side.claude, app, uuid(n), [
          said("user", `Question ${n}?`, app, { timestamp }),
          said("assistant", answer, app, { timestamp }),
          { type: "ai-title", aiTitle: `Title ${n}` },
        ]),
        last,
        last,
      );
    }
  }
}
