#!/usr/bin/env node
import "./check-node.js";
const args = process.argv.slice(2);
// Not plain imports: those are all loaded before the check runs.
const start = args.length
  ? async () => (await import("../src/cli.ts")).runCli(args)
  : async () => (await import("../src/app.ts")).runApp();
await start().catch((error) => {
  console.error(`loose-threads: ${error instanceof Error ? error.message : error}`);
  process.exit(1);
});
