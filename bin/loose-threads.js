#!/usr/bin/env node
import "./check-node.js";
const { runApp } = await import("../src/app.ts"); // not a plain import: those are all loaded before the check runs
await runApp().catch((error) => {
  console.error(`loose-threads: ${error instanceof Error ? error.message : error}`);
  process.exit(1);
});
