// Two notebooks to draw and to ask about: the default one in English, and ~/perso in French.
import { execFileSync } from "node:child_process";
import { mkdirSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const uuid = (n) => `3b5452ce-1e8d-42d8-bc86-${String(n).padStart(12, "0")}`;
const front = (title, status, date, more = "") => `---\ntitle: ${JSON.stringify(title)}\nstatus: ${status}\ndate: ${date}\n${more}---\n`;
const long = "It reads the whole file each time, which was fine for a dozen of them; with two hundred, the first screen takes a second. ";

function cards(base) {
  const session = (n, date, machine, title, folder) => `- ${date} · ${machine} · ${title} · \`${uuid(n)}\` · ${folder}`;
  const list = {
    "slow-ci": front("Slow CI on main", "active", "2026-12-27", `dir: ${base}/app-ci\nbranch: fix/slow-ci\n`)
      + `\n## Question\n\nWhy does it take 20 minutes?\n\n## Where I was\n\n${long.repeat(3)}\n\n## Claude asks\n\nCache the dependencies, or split the job in two?\n\n## To do\n\n- [ ] Measure each step\n- [ ] Ask who owns the runners,\n  and what they cost\n- [x] Read the logs\n\n## What we know\n\n- The tests take 4 minutes.\n- ${long}\n\n## Links\n\n- https://example.com/${"a-very-long-path/".repeat(8)}\n\n## Sessions\n\n${session(1, "2026-12-27", "Mac", "Slow CI", `${base}/app`)}\n${session(2, "2026-12-02", "Mac", "About to go", `${base}/app`)}\n${session(3, "2026-11-20", "Mac", "Gone", `${base}/app`)}\n${session(4, "2026-11-20", "Server", "Elsewhere", `${base}/app`)}\n${session(5, "2026-11-20", "Mac", "Outside", "/etc")}\n`,
    "reused": front("A worktree that moved on", "active", "2026-12-26", `dir: ${base}/app\nbranch: fix/slow-ci\n`) + "\n## Where I was\n\nPushed, waiting for a review.\n",
    "removed": front("Its folder is gone", "active", "2025-06-01", `dir: ${base}/nowhere\nbranch: feat/x\n`) + "\n## Blocked by\n\nAn access to the server.\n",
    "wide": front("Énigme des boules 🎱 et 日本語のタイトル, avec un titre bien trop long pour tenir", "paused", "2026-10-02") + "\n## Claude asks\n\nOn continue ? 👩‍👩‍👧 ça dépend…\n",
    "idea-1": front("Print a stand for the reader", "idea", "2026-12-28"),
    "idea-2": front("Idée \"n°1\" : C:\\x", "idea", "2026-12-20"),
    "done-1": front("Themes of the terminal", "done", "2026-12-24") + "\n## Where I was\n\nInstalled, it works.\n\n## To do\n\n- [x] Choose one\n",
    "bare": "Just text, without anything else.\n",
    "notes": front("Notes and fences", "done", "2024-02-29", "mine: kept\n") + "\nA free line.\n\n## My own notes\n\n```\n## not a heading\n```\n\n- one\n- two\n",
  };
  for (let n = 1; n <= 14; n++) list[`more-${n}`] = front(`Another thread, number ${n}`, ["active", "paused", "done"][n % 3], `2026-0${1 + (n % 9)}-1${n % 10}`) + `\n## Where I was\n\nStep ${n} of it.\n`;
  return list;
}

const write = (dir, name, text) => { mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, name), text); };
export const sides = (home) => ({
  en: { folder: join(home, "work"), threads: join(home, ".config", "loose-threads", "threads"), claude: join(home, ".claude"), base: "~/work" },
  fr: { folder: join(home, "perso"), threads: join(home, "perso", ".loose-threads", "threads"), claude: join(home, "perso", ".claude-perso"), base: "~/perso" },
});

export function putCards({ threads, base }) {
  for (const [id, text] of Object.entries(cards(base))) write(threads, `${id}.md`, text);
}

export function putNotebooks(home) {
  const git = (dir, ...args) => execFileSync("git", ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@example.com", ...args],
    { env: { PATH: process.env.PATH, HOME: home, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1", GIT_COMMITTER_DATE: "2026-12-27T10:00:00Z" }, stdio: "ignore" });
  write(join(home, ".config", "loose-threads"), "config.json", JSON.stringify({ machine: "Mac" }));
  write(join(home, "perso", ".loose-threads"), "config.json", JSON.stringify({ claudeConfigDir: "~/perso/.claude-perso", lang: "fr", machine: "Mac" }));
  for (const side of Object.values(sides(home))) {
    const app = join(side.folder, "app"), projects = join(side.claude, "projects", app.replace(/[^a-zA-Z0-9]/g, "-"));
    putCards(side);
    mkdirSync(app, { recursive: true });
    git(app, "init", "-b", "main"); git(app, "commit", "--allow-empty", "-m", "start");
    git(app, "worktree", "add", join(side.folder, "app-ci"), "-b", "fix/slow-ci");
    const said = (type, content) => JSON.stringify({ type, cwd: app, timestamp: "2026-12-27T09:00:00Z", message: { content } });
    for (const [n, day] of [[1, "2026-12-27"], [2, "2026-12-02"], [6, "2026-12-27"], [7, "2026-12-27"]]) {
      write(projects, `${uuid(n)}.jsonl`, [said("user", `Question ${n}?`), said("assistant", [{ type: "text", text: `Answer ${n}, on \`fix/slow-ci\`.` }]), JSON.stringify({ type: "ai-title", aiTitle: `Title ${n}` })].join("\n"));
      utimesSync(join(projects, `${uuid(n)}.jsonl`), new Date(`${day}T12:00:00Z`), new Date(`${day}T12:00:00Z`));
    }
  }
}
