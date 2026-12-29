// Stops the programs on a Node too old to load the sources, with a sentence instead of a stack trace.
// It has to run on that Node: it stays in plain JavaScript, and is loaded before anything of src/.
import { readFileSync } from "node:fs";

const manifest = readFileSync(new URL("../package.json", import.meta.url), "utf8");
const needed = Number(/"node": "\D*(\d+)/.exec(manifest)?.[1]),
  { node } = process.versions; // of its "engines"
if (Number.parseInt(node, 10) < needed) {
  console.error(`loose-threads: Node ${node} is too old: it needs ${needed} or later`);
  process.exit(1);
}
