// Stops the programs on a Node too old to load the sources, with a sentence instead of a stack trace.
// It has to run on that Node: it stays in plain JavaScript, and is loaded before anything of src/.
import { readFileSync } from "node:fs";

const { engines } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const needed = Number.parseInt(engines.node.replace(/^\D+/, ""), 10), { node } = process.versions;
if (Number.parseInt(node, 10) < needed) {
  console.error(`loose-threads: Node ${node} is too old: it needs ${needed} or later`);
  process.exit(1);
}
