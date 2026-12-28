#!/usr/bin/env node
import { runApp } from "../src/app.js";
await runApp().catch((e) => { console.error(`loose-threads: ${e.message}`); process.exit(1); });
