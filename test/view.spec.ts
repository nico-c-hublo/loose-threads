import { test } from "node:test";
import assert from "node:assert/strict";
import { parse } from "../src/store.ts";
import { render } from "../src/view.ts";
import { newUi } from "../src/app.ts";
import { strings } from "../src/strings.ts";
import { makeTheme } from "../src/tui/theme.ts";
import { width } from "../src/tui/text.ts";

const long = "a text long enough to wrap several times, avec-un-mot-vraiment-interminable-qui-ne-tient-pas-sur-un-petit-écran";
const threads = ["idea", "active", "paused", "done"].flatMap((s) => [0, 1, 2].map((i) => parse(
  `---\ntitle: "Thread ${s} ${i} ${i ? long : ""}"\nstatus: ${s}\ndate: 2025-12-1${i}\ndir: ~/${long}\n---\n## Where I was\n${long}\n## Claude asks\n${i === 1 ? long : ""}\n## To do\n- [ ] ${long}\n- [x] done\n## Blocked by\n${long}\n## What we know\n- ${long}\n## Other\n${long}\n## Sessions\n- 2026-12-18 · Mac · ${long} · \`3b5452ce-1e8d-42d8-bc86-12d79a32fadd\` · ~/x\n- hand-written date · \`4b5452ce-1e8d-42d8-bc86-12d79a32fadd\``, `${s}${i}`)));
const answers = [() => ({ ok: true, until: null }), () => ({ ok: true, until: new Date() }), () => ({ ok: false, why: "outside" }), () => ({ ok: false, why: "elsewhere" }), () => ({ ok: false, why: "deleted" })];
const draw = (ui, over) => render({ ui: { ...newUi(), ...structuredClone(ui) }, threads, T: makeTheme(), S: strings("en"), resumable: answers[0], cols: 118, rows: 34, ...over });

test("every screen is exactly as large as the terminal, whatever its size", () => {
  const states = [{}, { card: true }, { searching: true }, { searching: true, query: "thread long" }, { searching: true, query: long },
    { searching: true, query: "unheard of" }, { input: { kind: "idea", text: long } }, { input: { kind: "reply", text: long, at: 40 } }, { searching: true, query: "漢字".repeat(40), queryAt: 30 }, { message: { text: long, tone: "ok" } }, { top: 1e6, cardTop: 1e6, follow: false }];
  let n = 0;
  for (const lang of ["en", "fr"]) for (const ts of [threads, []]) for (const [cols, rows] of [[200, 50], [118, 34], [92, 24], [91, 24], [46, 30], [36, 14], [20, 6]])
    for (const s of states) for (const sel of [null, "active1", "done2"]) {
      const { screen } = draw({ sel, ...s }, { threads: ts, S: strings(lang), cols, rows, resumable: answers[n++ % answers.length], root: n % 2 ? `/somewhere/${long}` : null });
      assert.equal(screen.length, rows);
      for (const l of screen) assert.ok(width(l.plain) <= cols, `${cols}x${rows} ${lang} ${JSON.stringify(s)}: ${l.plain}`);
      assert.ok(!screen.some((l) => /undefined|NaN|\[object|=>/.test(l.plain)), `${cols}x${rows} ${lang}`);
    }
});

test("the chosen thread is always in sight", () => {
  for (const cols of [120, 46]) for (const t of threads) {
    const { screen } = draw({ sel: t.id }, { cols, rows: 16 });
    assert.ok(screen.some((l) => l.hits.some((h) => h.kind === "thread" && h.id === t.id)), `${cols} ${t.id}`);
  }
});

test("the two languages say the same things", () => {
  const [en, fr] = [strings("en"), strings("fr")];
  for (const k of ["groups", "names", "why"]) assert.deepEqual(Object.keys(en[k]), Object.keys(fr[k]));
  assert.deepEqual(Object.keys(en).sort(), Object.keys(fr).sort());
});
