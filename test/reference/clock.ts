// Loaded before a program: the date stands still, so that what it shows doesn't change from day to day.
import { mock } from "node:test";

mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-28T12:00:00+01:00") });
