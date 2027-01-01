import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, rmSync } from "node:fs";
import { openFolder, rewrite } from "../src/files.ts";
import { inside } from "../src/paths.ts";
import { tempFolder, write } from "./helpers.ts";

const DIR = tempFolder();

test("what another program writes while a file is changed isn't lost", () => {
  const file = write(inside(DIR, "ci.md"), "one\n"),
    { change } = openFolder(DIR);
  let n = 0;
  change("ci", (text) => {
    if (++n === 1) write(file, `${text}theirs\n`);
    return `${text}ours\n`;
  });
  assert.deepEqual([n, readFileSync(file, "utf8")], [2, "one\ntheirs\nours\n"]);
  // Nor is one that it has just made, or changed when we were to remove it.
  rewrite(DIR, "new.md", (now) => {
    if (now === null) write(inside(DIR, "new.md"), "theirs\n");
    return `${now ?? ""}ours\n`;
  });
  assert.equal(readFileSync(inside(DIR, "new.md"), "utf8"), "theirs\nours\n");
  rewrite(DIR, "ci.md", (now) => {
    if (now?.includes("again")) return now;
    write(file, "again\n");
    return null;
  });
  assert.equal(readFileSync(file, "utf8"), "again\n");
  assert.deepEqual(readdirSync(DIR).toSorted(), ["ci.md", "new.md"]); // no draft is left
});

test("a file can be removed, and changing one that is gone is an error", () => {
  write(inside(DIR, "old.md"), "old\n");
  rewrite(DIR, "old.md", () => null);
  assert.throws(() => openFolder(DIR).change("old", (text) => text), /ENOENT/);
  rmSync(DIR, { recursive: true });
});
