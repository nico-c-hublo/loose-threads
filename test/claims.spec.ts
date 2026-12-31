// What a model says of the steps and tasks of a card, and what becomes of it once the person has said.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import type { Claim, KeptClaim, Tickable } from "../src/card.ts";
import { tallyOf } from "../src/claims.ts";
import { openNotebook } from "../src/notebook.ts";
import { inside } from "../src/paths.ts";
import { openStore } from "../src/store.ts";
import { tempHome, write } from "./helpers.ts";

const HOME = tempHome(),
  notebook = openNotebook(HOME, {}),
  store = openStore(notebook),
  alone = openStore({ ...notebook, ticking: "auto" }); // where the model may tick
const TEXT = `## Steps

- [ ] Draw
  - [ ] Test
- [ ] Print
- [ ] Paint [[painting]]

## To do

- [ ] Test
- [ ] Sell
- [x] Buy
`;
const put = (id: string, text = TEXT) => write(inside(notebook.dir, `${id}.md`), text);
const get = (id: string) => readFileSync(inside(notebook.dir, `${id}.md`), "utf8");
const own = (task: string): Tickable => ({ task, of: null });
const done = (what: Tickable, more: Partial<Claim> = {}): Claim => ({
  ...{ what, is: "done", quote: "It is done.", isSure: true, missing: "" },
  ...more,
});
// What the page is told of a card, in brief.
const shown = (id: string) =>
  (store.loadClaims().claims[id] ?? []).map(({ what, is, quote, ruling }) => [
    "step" in what ? what.step : [what.of, what.task].filter(Boolean).join(" › "),
    is,
    quote,
    ruling?.is ?? null,
  ]);
const tally = () => store.loadClaims().tally;

test("what looks done waits for the person, and the card stays as it was", () => {
  put("waits");
  store.claim("waits", "s1", [
    done(own("Test")),
    done({ step: "Print" }),
    // Neither what is done, nor a step that became a thread, nor what isn't there.
    ...[own("Buy"), { step: "Paint" }, own("Gone"), { task: "Test", of: "Print" }].map((what) =>
      done(what),
    ),
  ]);
  assert.equal(get("waits"), TEXT);
  assert.deepEqual(shown("waits"), [
    ["Test", "done", "It is done.", null],
    ["Print", "done", "It is done.", null],
  ]);
});

test("a later reply takes the place of an earlier one about the same thing, unless only that one was sure", () => {
  put("later");
  const inStep = { task: "Test", of: "Draw" };
  store.claim("later", "s1", [done(own("Test"), { isSure: false }), done(inStep)]);
  store.claim("later", "s1", [
    done(own("Test"), { quote: "Tested." }),
    done(inStep, { quote: "Perhaps.", isSure: false }),
    done(own("Sell"), { is: "aside", quote: "" }),
  ]);
  assert.deepEqual(shown("later"), [
    ["Draw › Test", "done", "It is done.", null],
    ["Test", "done", "Tested.", null],
    ["Sell", "aside", "", null],
  ]);
});

test("ticking what looks done says that it is, and no longer ticking it takes that back", () => {
  put("yes");
  const before = tally().right;
  store.claim("yes", "s1", [done(own("Test"))]);
  store.tick("yes", own("Test"), true);
  assert.deepEqual([shown("yes"), tally().right], [[], before + 1]);
  store.tick("yes", own("Test"), false);
  assert.deepEqual([shown("yes").length, tally().right], [1, before]);
  // A step with something left over is still to do, and still waits.
  store.claim("yes", "s1", [done({ step: "Draw" })]);
  assert.throws(() => store.tick("yes", { step: "Draw" }, true), /something left over/);
  assert.equal(shown("yes").length, 2);
});

test("what the person says isn't so is no longer shown, until another reply says it, and can be taken back", () => {
  put("no");
  const before = tally().wrong;
  store.claim("no", "s1", [done(own("Test")), done(own("Sell"), { is: "aside", quote: "" })]);
  const takeBack = store.refuse("no", own("Test"));
  assert.equal(get("no"), TEXT);
  assert.deepEqual([shown("no").length, tally().wrong], [1, before + 1]);
  assert.throws(() => store.refuse("no", own("Test")), /nothing is said of it/);
  takeBack();
  assert.deepEqual([shown("no").length, tally().wrong], [2, before]);
  store.refuse("no", own("Test"));
  store.refuse("no", own("Sell")); // it still matters: that isn't counted
  assert.deepEqual([shown("no"), tally().wrong], [[], before + 1]);
  // Ticked later, it was still wrong then.
  store.tick("no", own("Test"), true);
  assert.equal(tally().wrong, before + 1);
  store.tick("no", own("Test"), false);
  store.claim("no", "s2", [done(own("Test"), { quote: "This time." })]);
  assert.deepEqual(shown("no"), [["Test", "done", "This time.", null]]);
});

test("what the person puts back matters, whatever was said of it", () => {
  put("back");
  store.claim("back", "s1", [done(own("Sell"), { is: "aside", quote: "" })]);
  assert.equal(shown("back").length, 1);
  store.setAside("back", own("Sell"));
  store.putBack("back", own("Sell"));
  assert.equal(get("back"), TEXT);
  assert.deepEqual(shown("back"), []);
});

test("where the notebook lets it, a task that the model is sure of is ticked, and stays in sight", () => {
  put("alone");
  const before = tally();
  alone.claim("alone", "s1", [
    done(own("Test")),
    done(own("Sell"), { isSure: false }),
    done({ step: "Print" }),
  ]);
  assert.equal(get("alone"), TEXT.replace("\n- [ ] Test", "\n- [x] Test"));
  assert.deepEqual(shown("alone"), [
    ["Test", "done", "It is done.", "alone"],
    ["Sell", "done", "It is done.", null],
    ["Print", "done", "It is done.", null],
  ]);
  assert.deepEqual(tally(), before); // the person hasn't said
  const takeBack = store.refuse("alone", own("Test"));
  assert.equal(get("alone"), TEXT);
  assert.equal(tally().wrong, before.wrong + 1);
  takeBack();
  assert.equal(get("alone"), TEXT.replace("\n- [ ] Test", "\n- [x] Test"));
  store.tick("alone", own("Test"), false); // its box says the same
  assert.equal(tally().wrong, before.wrong + 1);
  assert.equal(shown("alone").length, 2);
});

test("what is gone from the card is no longer shown", () => {
  put("gone");
  store.claim("gone", "s1", [done(own("Test")), done(own("Sell"))]);
  put("gone", TEXT.replace("\n- [ ] Test", "").replace("[ ] Sell", "[-] Sell"));
  assert.deepEqual(shown("gone"), []);
  const file = inside(notebook.claimsDir, "none.json");
  put("none");
  store.claim("none", "s1", []);
  store.tick("none", own("Test"), true);
  assert.ok(!existsSync(file));
});

test("the count says how often the model was right when it was sure, and since when", () => {
  const ruled = (n: number, is: "right" | "wrong" | "alone", more: Partial<KeptClaim> = {}) => ({
    ...done(own("Test")),
    ...{ date: "2026-12-31", session: "s1", ruling: { is, at: `2026-12-31T10:0${n}:00Z` } },
    ...more,
  });
  const all = [
    ruled(4, "right"),
    ruled(1, "right"),
    ruled(2, "wrong"),
    ruled(3, "right"),
    ruled(5, "alone"),
    ruled(6, "wrong", { isSure: false }),
    ruled(7, "wrong", { what: { step: "Draw" } }),
    { ...ruled(8, "right"), ruling: null },
  ];
  assert.deepEqual(tallyOf(all), { right: 3, wrong: 1, inARow: 2 });
  assert.deepEqual(tallyOf([]), { right: 0, wrong: 0, inARow: 0 });
});

test("a file of claims that can't be read says which", () => {
  const broken = openNotebook(inside(HOME, "broken"), {}),
    dir = inside(HOME, "claims-broken");
  write(inside(dir, "ci.json"), "{");
  assert.throws(() => openStore({ ...broken, claimsDir: dir }).loadClaims([]), /claims\/ci\.json/);
});
