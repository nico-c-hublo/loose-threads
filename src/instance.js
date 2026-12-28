// Which notebook this is. A folder holding a .loose-threads directory has its own: launched in it,
// you see its projects and nothing else; launched anywhere else, you see everything but them.
//
// One rule decides both: a path belongs to the nearest folder above it that holds .loose-threads,
// or to the default notebook (~/.config/loose-threads) when there is none.
import { readFileSync, realpathSync, statSync } from "node:fs";
import { homedir, hostname } from "node:os";
import { basename, dirname, join, resolve, sep } from "node:path";
import { isMissing, isOutOfReach } from "./files.js";

export const MARKER = ".loose-threads";
export const expand = (p, from = "/") => resolve(from, String(p).replace(/^~(?=\/|$)/, homedir()));
export const shorten = (p) => (p === homedir() || p.startsWith(homedir() + sep) ? `~${p.slice(homedir().length)}` : p);

// A folder we can't look into holds no notebook that we could open.
const isDir = (p) => { try { return statSync(p).isDirectory(); } catch (e) { if (isOutOfReach(e)) return false; throw e; } };
// The real path of the part that exists: a link must not lead from one notebook to another.
function real(p) {
  try { return realpathSync.native(p); }
  catch (e) { if (!isOutOfReach(e)) throw e; return dirname(p) === p ? p : join(real(dirname(p)), basename(p)); }
}
// The folder whose notebook `path` belongs to, or null for the default one.
export function ownerOf(path) {
  for (let d = real(resolve(path)); ; d = dirname(d)) {
    if (isDir(join(d, MARKER))) return d;
    if (dirname(d) === d) return null;
  }
}

export function openInstance(cwd = process.cwd(), env = process.env) {
  const root = ownerOf(cwd);
  const home = root ? join(root, MARKER) : join(env.XDG_CONFIG_HOME || join(homedir(), ".config"), "loose-threads");
  let config = {};
  try { config = JSON.parse(readFileSync(join(home, "config.json"), "utf8")); }
  catch (e) { if (!isMissing(e)) throw new Error(`${join(home, "config.json")}: ${e.message}`); }
  const owns = (path) => ownerOf(path) === root;
  // CLAUDE_CONFIG_DIR may be left over from the other side of the fence: it counts only if it's ours.
  const usual = join(homedir(), ".claude"), inherited = env.CLAUDE_CONFIG_DIR && expand(env.CLAUDE_CONFIG_DIR);
  const claudeDir = config.claudeConfigDir ? expand(config.claudeConfigDir, root ?? homedir()) : inherited && owns(inherited) ? inherited : usual;
  // A session whose transcript is kept elsewhere can't be resumed from this notebook: it isn't one of its own.
  const keeps = (transcript) => Boolean(transcript) && real(resolve(transcript)).startsWith(real(join(claudeDir, "projects")) + sep);
  return { root, home, cwd: real(resolve(cwd)), dir: join(home, "threads"), claudeDir, claudeIsUsual: claudeDir === usual, owns, keeps,
    lang: config.lang === "fr" ? "fr" : "en", machine: config.machine || hostname().split(".")[0] };
}
