// What the page of the phone works out before drawing: its address, the notes that it keeps, and what it lists.
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Card } from "../src/card.ts";
import { fieldsOf, isText, listOf } from "../src/json.ts";
import { expand, shorten } from "../src/paths.ts";
import type { OpenNow, PhoneSnapshot } from "../src/snapshot.ts";
import { parse } from "../src/store.ts";
import { HEADERS } from "../src/headers.ts";
import { printOf } from "../web/phone/offline.ts";
import { latestNotes, nameOf, placesFor, seenIn } from "../web/src/phone/lists.ts";
import { hasChanged } from "../web/src/phone/newer.ts";
import { answeredBy } from "../web/src/phone/reach.ts";
import { readPlace, writePlace } from "../web/src/phone/place.ts";
import type { Place } from "../web/src/phone/place.ts";
import { liveIn, openOf, resumedOf, startOf } from "../web/src/phone/sessions.ts";
import {
  NO_DRAFT,
  asKind,
  asTried,
  readDraft,
  readPrompts,
  readRewritten,
  readUnsent,
} from "../web/src/phone/unsent.ts";
import type { Draft, Unsent } from "../web/src/phone/unsent.ts";

const TODAY = "2026-12-29";
const card = (id: string, front: string[] = [], body = ""): Card =>
  parse(["---", `title: ${id}`, "date: 2026-12-28", ...front, "---", body].join("\n"), id);
const nowWith = (cards: Card[], projects: string[] = []): PhoneSnapshot => ({
  ...{ home: shorten(expand("~/x")), lang: "en", today: TODAY, cards, claims: {} },
  projects: projects.map((id) => ({ id, title: id, dirs: [], description: "" })),
  ...{ order: projects, sessions: {}, startsOn: null },
});
const ids = (cards: Card[]): string[] => cards.map(({ id }) => id);

test("the address of the phone's page brings back what was shown, or the list that was used last", () => {
  const places: Place[] = [
    { at: "resume" },
    { at: "sessions" },
    { at: "note" },
    { at: "projects" },
    { at: "search" },
    { at: "project", project: "a b&c=d" },
    { at: "project", project: null },
    { at: "card", card: "é & 100%#" },
  ];
  for (const place of places) assert.deepEqual(readPlace(writePlace(place), "resume"), place);
  for (const hash of ["", "#", "#other", "#card", "#card=", "#card=%", "#notes"])
    assert.deepEqual(readPlace(hash, "projects"), { at: "projects" }, hash);
});

test("another page than the last one says so once, and the first one says nothing", () => {
  const all = new Map<string, string>(),
    kept = {
      getItem: (key: string) => all.get(key) ?? null,
      setItem: (key: string, value: string) => void all.set(key, value),
    };
  const said = ["a.js", "a.js", "b.js", "b.js"].map((files) => hasChanged(files, kept));
  assert.deepEqual(said, [false, false, true, false]);
});

test("the notes that wait are read back, and what isn't one is left out", () => {
  const plain = { type: null, isSketched: false };
  const notes = [
    {
      ...{ at: 1, date: TODAY, text: "On a card", to: { card: "ci" }, tried: ["On it"] },
      ...plain,
    },
    {
      ...{ at: 2, date: TODAY, text: "A bug", to: { parent: "ci" }, tried: [] },
      ...{ type: "bug", isSketched: true },
    },
    { ...{ at: 3, date: TODAY, text: "An idea", to: { project: null }, tried: [] }, ...plain },
  ];
  assert.deepEqual(readUnsent(JSON.stringify(notes)), notes);
  const odd = [
    null,
    { ...notes[0], at: "1" },
    { ...notes[0], date: "soon" },
    { ...notes[0], text: "" },
    { ...notes[0], to: {} },
  ];
  assert.deepEqual(readUnsent(JSON.stringify([...odd, notes[2]])), [notes[2]]);
  const older = { ...notes[2], tried: undefined, type: undefined, isSketched: undefined }; // kept by the page of before
  assert.deepEqual(readUnsent(JSON.stringify([older])), [notes[2]]);
  for (const kept of [null, "", "{", "3"]) assert.deepEqual(readUnsent(kept), [], String(kept));
  const draft = { kind: "bug", text: "Half a ", to: { parent: "ci" }, isSketched: false };
  assert.deepEqual(readDraft(JSON.stringify(draft)), draft);
  assert.deepEqual(readDraft('{ "text": "a" }'), { ...NO_DRAFT, text: "a" });
  // What the page of before had begun on a card is still a note for it.
  const begun = { text: "a", to: { card: "ci" } };
  assert.deepEqual(readDraft(JSON.stringify(begun)), { ...NO_DRAFT, ...begun, kind: "note" });
  assert.deepEqual(readDraft("{"), NO_DRAFT);
});

test("a note is on a card where a thread to come would be under it", () => {
  const draft: Draft = { kind: "note", text: "a", to: { card: "ci" }, isSketched: true },
    always = (): boolean => true;
  const bug = asKind(draft, "bug", always);
  assert.deepEqual(bug, { ...draft, kind: "bug", to: { parent: "ci" } });
  assert.deepEqual(asKind(bug, "note", always), draft);
  // An idea has no card to add to yet.
  assert.deepEqual(asKind(bug, "note", () => false).to, { project: null });
  const inProject = { ...draft, to: { project: "app" } };
  assert.deepEqual(asKind(inProject, "epic", always), { ...inProject, kind: "epic" });
});

test("a note keeps what it said each time it was sent, once each and the latest first", () => {
  let note: Unsent = {
    ...{ at: 1, date: TODAY, text: "", to: { project: null }, tried: [] },
    ...{ type: null, isSketched: false },
  };
  for (const text of ["a", "b", "b", "a", "c", "d"]) note = asTried({ ...note, text });
  assert.deepEqual(note.tried, ["d", "c", "a"]);
});

test("what a note was becoming is read back for that note only", () => {
  const kept = JSON.stringify({ note: "one", text: "" });
  assert.equal(readRewritten(kept, "one"), "");
  for (const [other, note] of [
    [kept, "two"],
    [null, "one"],
    ["{", "one"],
    ['{ "note": "one" }', "one"],
  ] as const)
    assert.equal(readRewritten(other, note), null);
});

test("what was written for Claude is read back, for each card", () => {
  const prompts = { ci: { text: "Go on,\nplease", at: 1 }, other: { text: "", at: null } };
  assert.deepEqual(readPrompts(JSON.stringify(prompts)), prompts);
  assert.deepEqual(readPrompts('{ "ci": { "text": 3 }, "b": "a", "other": { "text": "a" } }'), {
    other: { text: "a", at: null },
  });
  for (const kept of [null, "", "{", "3"]) assert.deepEqual(readPrompts(kept), {}, String(kept));
});

const id = (n: number): string => `3b5452ce-1e8d-42d8-bc86-00000000000${n}`;
const runs = (...ns: number[]): string =>
  ["## Sessions", ...ns.map((n) => `- 2026-12-27 · Mac · S${n} · \`${id(n)}\` · ~/x`)].join("\n");

test("the session to go to is the latest that the app of Claude can show", () => {
  const thread = card("ci", [], runs(3, 2, 1)),
    shown = { is: "open", busy: false, inApp: "session_2" } as const,
    hidden = { is: "open", busy: true, inApp: null } as const;
  assert.equal(openOf(thread, {}), null);
  assert.equal(openOf(thread, { [id(1)]: { is: "closed", until: null } }), null);
  assert.deepEqual(openOf(thread, { [id(3)]: hidden }), { is: "not in app", on: "Mac" });
  assert.deepEqual(openOf(thread, { [id(3)]: hidden, [id(2)]: shown }), {
    ...{ is: "in app", on: "Mac", address: "https://claude.ai/code/session_2" },
  });
  // It names the machine where it is open, whatever the card says of it.
  assert.deepEqual(openOf(thread, { [id(1)]: { ...shown, is: "away", on: "Server" } }), {
    ...{ is: "in app", on: "Server", address: "https://claude.ai/code/session_2" },
  });
  assert.deepEqual(openOf(thread, { [id(3)]: { is: "starting" }, [id(2)]: shown }), {
    ...{ is: "starting", on: "Mac" },
  });
});

test("the sessions that are open are those that wait, those at work, then the others", () => {
  const cards = [
      card("asked", [], `## Claude asks\n\nWhich one?\n\n${runs(1, 2)}`),
      card("plan", ["project: app"], runs(3)),
    ],
    open = (n: number, is: OpenNow["is"], since: number | null = n): OpenNow => ({
      ...{ id: id(n), name: `S${n}`, folder: "app", on: "Mac", is, since, inApp: null },
    });
  const seen = seenIn({
    ...nowWith(cards, ["app"]),
    running: [
      ...[open(1, "rests", 50), open(2, "rests"), open(3, "busy"), open(4, "asks", 60)],
      ...[open(5, "starting", null), open(6, "rests")],
    ],
  });
  const groups = Object.entries(liveIn(seen)).map(([name, all]) => [
    name,
    all.map(({ session, thread }) => [session.name, thread?.card.id ?? null]),
  ]);
  assert.deepEqual(Object.fromEntries(groups), {
    // What the card asks was asked in its latest session only.
    yours: [
      ["S1", "asked"],
      ["S4", null],
    ],
    busy: [
      ["S3", "plan"],
      ["S5", null],
    ],
    rests: [
      ["S6", null],
      ["S2", "asked"],
    ],
  });
  // What the phone kept from an older version says nothing of them.
  assert.deepEqual(liveIn(seenIn(nowWith(cards))), { yours: [], busy: [], rests: [] });
});

test("a session starts from a thread that goes on, or from the one that its step became", () => {
  const cards = [
    card("ci", [], runs(1)),
    card("plan", [], "## Steps\n\n- [x] One\n- [ ] Two [[step]]"),
    card("step"),
    card("over", [], "## Steps\n\n- [x] One"),
    card("done", ["status: done"]),
    card("epic", ["type: epic"]),
  ];
  const now = { ...nowWith(cards), startsOn: "Server" },
    from = (name: string, one: PhoneSnapshot = now): [string, boolean] | null => {
      const found = cards.find((thread) => thread.id === name),
        start = found ? startOf(found, seenIn(one)) : null;
      return start && [start.card.id, start.isFirst];
    };
  assert.deepEqual(from("ci"), ["ci", true]);
  assert.deepEqual(from("plan"), ["step", true]);
  assert.deepEqual(from("over"), ["over", false]); // there is first to say that it is done
  assert.deepEqual([from("done"), from("epic")], [null, null]);
  assert.equal(from("ci", { ...now, startsOn: null }), null);
  // One that is open comes first, if it can be gone to.
  const open = (inApp: string | null) => ({
    ...now,
    sessions: { [id(1)]: { is: "open", busy: false, inApp } as const },
  });
  assert.deepEqual(from("ci", open("session_1")), ["ci", false]);
  assert.deepEqual(from("ci", open(null)), ["ci", true]);
});

test("a session that isn't in the app is resumed first, unless a step is to be started", () => {
  const plan = "## Steps\n\n- [ ] One\n\n",
    cards = [
      card("ci", [], runs(1)),
      card("plan", [], plan + runs(2)),
      card("asks", [], `${plan}## Claude asks\n\nWhich?\n\n${runs(3)}`),
      card("done", ["status: done"], runs(4)),
      card("new"),
    ];
  const main = { ci: id(1), plan: id(2), asks: id(3), done: id(4) },
    now = { ...nowWith(cards), startsOn: "Server", main };
  const firstOf = (name: string, one: PhoneSnapshot = now): (boolean | undefined)[] => {
    const found = cards.find((thread) => thread.id === name),
      seen = seenIn(one);
    assert.ok(found);
    return [resumedOf(found, seen)?.isFirst, startOf(found, seen)?.isFirst];
  };
  // undefined when it isn't offered at all.
  assert.deepEqual(firstOf("ci"), [true, false]);
  assert.deepEqual(firstOf("plan"), [false, true]);
  assert.deepEqual(firstOf("asks"), [true, false]); // it is answered where it was asked
  assert.deepEqual(firstOf("done"), [false, undefined]);
  assert.deepEqual(firstOf("new"), [undefined, true]);
  // One that is open without Remote Control, here or on another machine, where only that one can do something about it.
  const open = { is: "open", busy: false, inApp: null } as const,
    inApp = "session_1";
  const at = (state: PhoneSnapshot["sessions"][string]) => ({
    ...now,
    sessions: { [id(2)]: state },
  });
  assert.deepEqual(firstOf("plan", at(open)), [true, false]);
  assert.deepEqual(firstOf("plan", at({ ...open, is: "away", on: "Mac" })), [undefined, true]);
  // There is somewhere to go, or there will be soon.
  assert.deepEqual(firstOf("plan", at({ ...open, inApp })), [undefined, false]);
  assert.deepEqual(firstOf("plan", at({ is: "starting" })), [undefined, false]);
  // A notebook that starts nothing from a phone says nothing of them, as what a phone kept from before.
  assert.deepEqual(firstOf("ci", { ...nowWith(cards), startsOn: null }), [undefined, undefined]);
});

test("the last notes are those of the cards and the ideas together, the latest first", () => {
  const cards = [
    card("ci", [], "## Notes\n\n- 2026-12-29 · New\n  lines\n- 2026-12-20 · Old\n- no day"),
    card("idea", ["status: idea"], "## Notes\n\n- 2026-12-28 · its own"),
    card("words", [], "## Notes\n\nIn words."),
    card("mine", [], "## Mine\n\n- 2026-12-29 · not a note"),
  ];
  assert.deepEqual(
    latestNotes(cards).map(({ text, isIdea }) => [text, isIdea]),
    [
      ["New\nlines", false],
      ["idea", true],
      ["Old", false],
    ],
  );
});

test("the ideas that are in no project are to be sorted, unless they are under a thread", () => {
  const seen = seenIn(
    nowWith(
      [
        card("loose", ["status: idea"]),
        card("sorted", ["status: idea", "project: garden"]),
        card("parent"),
        card("under", ["status: idea", "parent: parent"]),
      ],
      ["garden"],
    ),
  );
  assert.deepEqual(ids(seen.toSort.map((one) => one.card)), ["loose"]);
});

test("the threads of a project are the person's to move first, then Claude's, and the closed ones apart", () => {
  const open = "3b5452ce-1e8d-42d8-bc86-000000000001",
    run = `## Sessions\n- 2026-12-27 · Mac · S · \`${open}\` · ~/x`;
  const seen = seenIn({
    ...nowWith([
      card("calm", ["date: 2026-12-29"]),
      card("busy", [], run),
      card("asks", ["date: 2026-12-27"], "## Claude asks\n\nWhich?"),
      card("done", ["status: done"]),
      card("aside", ["status: aside"]),
    ]),
    sessions: { [open]: { is: "open", busy: true, inApp: null } },
  });
  const [row] = seen.rows;
  assert.ok(row);
  assert.deepEqual(ids(row.open.map((one) => one.card)), ["asks", "busy", "calm"]);
  assert.deepEqual(ids(row.closed.map((one) => one.card)).toSorted(), ["aside", "done"]);
  assert.equal(seen.yours, 1);
});

test("a note goes on a card that isn't closed, or in a project, and a thread never under itself", () => {
  const cards = [
      card("garden-fence"),
      card("fence-paint", ["parent: garden-fence"]),
      card("shed", ["status: done"]),
      card("roof", ["status: idea"]),
      card("fuller", ["status: idea"], "## To do\n\n- [ ] One"),
    ],
    seen = seenIn(nowWith(cards, ["garden", "house"]));
  const places = (query: string, moved: string | null = null) => {
    const found = cards.find(({ id }) => id === moved) ?? null,
      { cards: on, projects } = placesFor(seen, query, "In no project", found);
    return [ids(on).toSorted(), projects.map((project) => project?.id ?? null)];
  };
  assert.deepEqual(places(""), [
    ["fence-paint", "garden-fence"],
    ["garden", "house", null],
  ]);
  assert.deepEqual(places("gard"), [["garden-fence"], ["garden"]]);
  assert.deepEqual(places("no proj"), [[], [null]]);
  assert.deepEqual(places("", "roof")[0], ["fence-paint", "garden-fence"]); // a note, which goes on a card
  assert.deepEqual(places("fence", "garden-fence")[0], []); // itself, and the one that is under it
  assert.deepEqual(places("fence", "fence-paint")[0], []); // it is there already
  assert.deepEqual(places("fence", "fuller")[0], ["fence-paint", "garden-fence"]);
});

test("a place that is gone still has a name", () => {
  const seen = seenIn(nowWith([card("ci")], ["garden"]));
  assert.deepEqual(
    [
      { card: "ci" },
      { card: "gone" },
      { project: "garden" },
      { project: "gone" },
      { project: null },
    ].map((to) => nameOf(seen, to, "none")),
    ["ci", "none", "garden", "gone", "none"],
  );
});

test("the phone can install the page: what the manifest names is there, and stays under its address", () => {
  const at = new URL("../web/phone/public/", import.meta.url),
    manifest = fieldsOf(JSON.parse(readFileSync(new URL("manifest.webmanifest", at), "utf8"))),
    files = readdirSync(at);
  for (const name of ["start_url", "scope", "id"]) assert.equal(manifest[name], "/phone/", name);
  assert.equal(manifest["display"], "standalone");
  const icons = listOf(manifest["icons"]).map((icon) => fieldsOf(icon)["src"]);
  assert.ok(icons.length);
  const page = readFileSync(new URL("../web/phone/index.html", import.meta.url), "utf8");
  for (const icon of [...icons, /apple-touch-icon" href="([^"]+)/.exec(page)?.[1]])
    assert.ok(isText(icon) && files.includes(icon), String(icon));
});

test("only the server is heard, and what it refuses is for somebody else", () => {
  const by = (status: number, type: Response["type"] = "basic") => answeredBy({ status, type });
  assert.deepEqual(
    [200, 304, 400, 409].map((status) => by(status)),
    Array(4).fill("online"),
  );
  assert.deepEqual([by(401), by(0, "opaqueredirect")], ["expired", "expired"]);
  assert.deepEqual(
    [404, 500, 502, 503].map((status) => by(status)),
    Array(4).fill("offline"),
  );
  assert.equal(by(403), "refused");
});

test("a phone takes the page again when only what the page may do has changed", async () => {
  const files = ["/phone/", "/phone/assets/index-a.js"],
    print = await printOf(files, "<html>", HEADERS);
  assert.equal(await printOf([...files], "<html>", { ...HEADERS }), print);
  const others = await Promise.all([
    printOf(files, "<html>", { ...HEADERS, "content-security-policy": "default-src 'none'" }),
    printOf(files, "<html lang>", HEADERS),
    printOf(files.slice(1), "<html>", HEADERS),
  ]);
  for (const other of others) assert.notEqual(other, print);
});
