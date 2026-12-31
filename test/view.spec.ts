import { test } from "node:test";
import assert from "node:assert/strict";
import type { Checked } from "../src/card.ts";
import { fieldsOf } from "../src/json.ts";
import { expand, shorten } from "../src/paths.ts";
import { parse } from "../src/store.ts";
import type { Resumable } from "../src/store.ts";
import { driftText, stringsFor } from "../src/strings/index.ts";
import type { Lang } from "../src/strings/index.ts";
import { makeTheme } from "../src/tui/theme.ts";
import { width } from "../src/tui/text.ts";
import { newUi } from "../src/ui.ts";
import type { Ui } from "../src/ui.ts";
import { render } from "../src/view.ts";
import { uuid } from "./helpers.ts";

const long =
  "a text long enough to wrap several times, avec-un-mot-vraiment-interminable-qui-ne-tient-pas-sur-un-petit-écran";
const cards = ["idea", "active", "paused", "done"].flatMap((status) =>
  [0, 1, 2].map((i) =>
    parse(
      `---\ntitle: "Thread ${status} ${i} ${i ? long : ""}"\nstatus: ${status}\ndate: 2025-12-1${i}\ndir: ~/${long}\n---\n## Where I was\n${long}\n## Claude asks\n${i === 1 ? long : ""}\n## Steps\n- [x] ${long}\n- [ ] ${long}\n  ${long}\n  - [ ] ${long}\n  - [x] ${long}\n  - [-] ${long}\n## To do\n- [ ] ${long}\n- [x] done\n- [-] ${long}\n## Blocked by\n${long}\n## What we know\n- ${long}\n## Other\n${long}\n## Sessions\n- 2026-12-18 · Mac · ${long} · \`${uuid(1)}\` · ~/x\n- hand-written date · \`${uuid(2)}\``,
      `${status}${i}`,
    ),
  ),
);
const RESUMABLE: Resumable[] = [
  { ok: true, until: null },
  { ok: true, until: new Date() },
  { ok: false, why: "outside" },
  { ok: false, why: "elsewhere" },
  { ok: false, why: "deleted" },
];
const draw = (ui: Partial<Ui>, scene: Partial<Parameters<typeof render>[0]>) =>
  render({
    ui: { ...newUi(), ...structuredClone(ui) },
    cards,
    theme: makeTheme(),
    strings: stringsFor("en").panel,
    resumable: () => ({ ok: true, until: null }),
    cols: 118,
    rows: 34,
    ...scene,
  });

test("every screen is exactly as large as the terminal, whatever its size", () => {
  const states: Partial<Ui>[] = [
    {},
    { opened: true },
    { search: { text: "" } },
    { search: { text: "thread long" } },
    { search: { text: long } },
    { search: { text: "unheard of" } },
    { input: { kind: "idea", text: long } },
    { input: { kind: "reply", id: "active1", text: long, at: 40 } },
    { search: { text: "漢字".repeat(40), at: 30 } },
    { message: { text: long, tone: "ok" } },
    { top: 1e6, cardTop: 1e6, follow: false },
  ];
  let n = 0;
  for (const lang of ["en", "fr"] as const)
    for (const shown of [cards, []])
      for (const [cols, rows] of [
        [200, 50],
        [118, 34],
        [92, 24],
        [91, 24],
        [46, 30],
        [36, 14],
        [20, 6],
      ] as const)
        for (const state of states)
          for (const selected of [null, "active1", "done2"]) {
            const resumable = RESUMABLE[n++ % RESUMABLE.length]!;
            const { screen } = draw(
              { selected, ...state },
              {
                cards: shown,
                strings: stringsFor(lang).panel,
                cols,
                rows,
                resumable: () => resumable,
                root: n % 2 ? expand(`/somewhere/${long}`) : null,
              },
            );
            assert.equal(screen.length, rows);
            for (const line of screen)
              assert.ok(
                width(line.plain) <= cols,
                `${cols}x${rows} ${lang} ${JSON.stringify(state)}: ${line.plain}`,
              );
            assert.ok(
              !screen.some((line) => /undefined|NaN|\[object|=>/.test(line.plain)),
              `${cols}x${rows} ${lang}`,
            );
          }
});

test("the tasks of a step are under it, and only what was left in one that is done", () => {
  const plan = parse(
    "---\ntitle: Plan\n---\n## Steps\n- [x] One\n  - [ ] Left\n  - [x] Past\n- [ ] Two\n  - [ ] Next\n  - [x] Drawn\n  - [-] Dropped\n- [-] Three\n  - [ ] Gone with it\n",
    "plan",
  );
  const { screen } = draw({ selected: "plan", opened: true }, { cards: [plan], cols: 60 }),
    said = screen.map((line) => line.plain.trimEnd()),
    from = said.findIndex((line) => line.includes("Steps"));
  assert.deepEqual(said.slice(from + 1, from + 9), [
    "  ✓ One",
    "    □ Left",
    "  □ Two",
    "    □ Next",
    "    ✓ Drawn",
    "    – Dropped",
    "  – Three",
    "",
  ]);
});

test("the chosen thread is always in sight", () => {
  for (const cols of [120, 46])
    for (const card of cards) {
      const { screen } = draw({ selected: card.id }, { cols, rows: 16 });
      assert.ok(
        screen.some((line) => line.hits.some((hit) => hit.kind === "entry" && hit.id === card.id)),
        `${cols} ${card.id}`,
      );
    }
});

test("a date that doesn't exist, on a card or a session, is shown without stopping the panel", () => {
  for (const date of ["2026-13-45", "2026-02-30"]) {
    const card = parse(
      `---\ntitle: Dated\nstatus: active\ndate: ${date}\n---\n## Sessions\n- ${date} · Mac · S · \`${uuid(1)}\` · ~/x`,
      "dated",
    );
    for (const cols of [120, 46])
      for (const ui of [
        {},
        { opened: true },
        { search: { text: "dated" } },
      ] satisfies Partial<Ui>[]) {
        const text = draw(ui, { cards: [card], cols })
          .screen.map((line) => line.plain)
          .join("\n");
        assert.match(text, /Dated/);
        assert.doesNotMatch(text, /NaN|Invalid/);
        if (cols === 120 || ui.opened)
          assert.match(
            text,
            new RegExp(`Mac, ${date}`),
            "a session keeps its date as it is written",
          );
      }
  }
});

test("the card and the chosen thread of a narrow screen say when the folder is on another branch", () => {
  const card = parse(
    `---\ntitle: "T"\nstatus: active\ndate: 2025-12-10\ndir: ~/space\nbranch: feat/x\n---\n`,
    "t",
  );
  assert.equal(card.branch, "feat/x");
  for (const cols of [120, 60]) {
    const { screen } = draw(
      { selected: "t" },
      {
        cards: [card],
        drifted: () => ({ now: "main", at: shorten(expand("~/work2")) }),
        cols,
        rows: 30,
      },
    );
    const text = screen
      .map((line) => line.plain)
      .join(" ")
      .replace(/[│▌\s]+/g, " ");
    assert.match(
      text,
      /This thread's folder is on main, but its work is on feat\/x, in ~\/work2\. Ask Claude to work there\./,
      `${cols}`,
    );
  }
});

test("a folder that isn't on the card's branch comes with what to do about it", () => {
  const said = (lang: Lang, found: NonNullable<Checked>): string =>
    driftText(stringsFor(lang).panel, "feat/x", found);
  assert.match(
    said("en", { now: "main", at: null }),
    /on main, .* on feat\/x\. Switch branches before you go on, if feat\/x is still there\.$/,
  );
  assert.match(said("en", { now: "", at: null }), /is on no branch, but its work is on feat\/x\./);
  assert.match(said("fr", { now: "", at: null }), /n'est sur aucune branche, mais son travail/);
  assert.match(said("en", { gone: true }), /its sessions will open in another one/);
});

test("the two languages say the same things", () => {
  const names = (table: unknown): string[] =>
    Object.entries(fieldsOf(table))
      .flatMap(([name, said]) =>
        typeof said === "object" ? names(said).map((inner) => `${name}.${inner}`) : name,
      )
      .sort();
  assert.deepEqual(names(stringsFor("en")), names(stringsFor("fr")));
});
