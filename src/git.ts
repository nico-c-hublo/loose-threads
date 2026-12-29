// Asking git about a folder.
import { spawnSync } from "node:child_process";
import type { AbsolutePath } from "./card.ts";
import { codeOf } from "./errors.ts";
import { expand } from "./paths.ts";

// What git prints, or null when it has nothing to tell: not a repository, no such folder or branch, no
// git here. A git that doesn't get to answer, for one because it takes too long, is an error.
export function git(dir: AbsolutePath, command: string, ...args: string[]): string | null {
  const { status, stdout, signal, error } = spawnSync("git", ["-C", dir, command, ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
    timeout: 2000,
  });
  if (status === 0) return stdout.trim();
  if (status !== null || codeOf(error) === "ENOENT") return null; // git said no, or there is no git
  throw new Error(`git ${command}: ${codeOf(error) ?? signal}`, { cause: error });
}

export type Worktree = { dir: AbsolutePath; branch: string | null };

// The worktrees of the repository that `dir` is in, itself included. None outside of a repository.
export function worktrees(dir: AbsolutePath): Worktree[] {
  return (git(dir, "worktree", "list", "--porcelain") ?? "").split("\n\n").flatMap((entry) => {
    const path = /^worktree (.+)$/m.exec(entry)?.[1];
    return path
      ? [{ dir: expand(path), branch: /^branch refs\/heads\/(.+)$/m.exec(entry)?.[1] ?? null }]
      : [];
  });
}
