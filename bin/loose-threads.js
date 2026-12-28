#!/usr/bin/env node
import "./check-node.js";
const { runApp } = await import("../src/app.js"); // not a plain import: those are all loaded before the check runs
await runApp().catch((e) => { console.error(`loose-threads: ${e.message}`); process.exit(1); });
