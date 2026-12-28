// Loaded before a program: the time stands still, so that what it shows doesn't change from day to day.
const NOW = Date.parse("2026-12-28T12:00:00+01:00"), RealDate = Date;
globalThis.Date = class extends RealDate {
  constructor(...args) { super(...(args.length ? args : [NOW])); }
  static now() { return NOW; }
};
