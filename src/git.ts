// Asking git about a folder.
import { execFileSync } from "node:child_process";

// What git prints, or null when it has nothing to tell: not a repository, no such folder or branch, no
// git here. A git that doesn't get to answer, for one because it takes too long, is an error.
export function git(dir, ...args) {
  try {
    return execFileSync("git", ["-C", dir, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 2000 }).trim();
  } catch (e) {
    if (typeof e.status === "number" || e.code === "ENOENT") return null; // git said no, or there is no git
    throw new Error(`git ${args[0]}: ${e.code ?? e.signal}`, { cause: e });
  }
}
