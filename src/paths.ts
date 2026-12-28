// From a path as written on a card to an absolute one, and back. Nothing else makes either type.
import { homedir } from "node:os";
import { resolve, sep } from "node:path";
import type { AbsolutePath, WrittenPath } from "./card.ts";

export const expand = (path: string, from = "/"): AbsolutePath => resolve(from, path.replace(/^~(?=\/|$)/, homedir())) as AbsolutePath;

export function shorten(path: AbsolutePath): WrittenPath {
  const home = homedir(), isInside = path === home || path.startsWith(home + sep);
  return (isInside ? `~${path.slice(home.length)}` : path) as WrittenPath;
}
