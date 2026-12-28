#!/usr/bin/env node
import "./check-node.js";
await import("../src/sessions.ts"); // not a plain import: those are all loaded before the check runs
