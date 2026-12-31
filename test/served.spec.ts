// Which notebooks the server of the web interface has, and the address of each.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, rmSync } from "node:fs";
import { openNotebook } from "../src/notebook.ts";
import { inside } from "../src/paths.ts";
import { addServed, hostOf, loadServed, openServed, sameAddress } from "../src/served.ts";
import { folder, tempHome, write } from "./helpers.ts";

const HOME = tempHome(),
  LIST = inside(HOME, ".config", "loose-threads", "notebooks");
const settingsOf = (name: string) => inside(HOME, name, ".loose-threads", "config.json");
const named = (at: string, settings: object) => {
  write(settingsOf(at), JSON.stringify(settings));
  return openNotebook(inside(HOME, at), {});
};
const homes = (): string[] => loadServed({}).map(({ home }) => home);

test("the address has the name of the notebook, or else that of its folder", () => {
  assert.equal(hostOf(named("a", { name: "Été 2027 !" })), "ete-2027.localhost");
  assert.equal(hostOf(named("Mon carnet", {})), "mon-carnet.localhost");
  assert.equal(hostOf(openNotebook(HOME, {})), "loose-threads.localhost");
});

test("each notebook that was asked for is served, once", () => {
  assert.deepEqual(loadServed({}), []);
  const work = folder(HOME, "work"),
    perso = named("perso", { name: "Perso" });
  addServed(openNotebook(work, {}), {});
  addServed(openNotebook(folder(HOME, "perso", "app"), {}), {});
  addServed(openNotebook(folder(HOME, "elsewhere"), {}), {}); // the default notebook too
  assert.equal(readFileSync(LIST, "utf8"), "~\n~/perso\n");
  const all = loadServed({});
  assert.deepEqual(
    all.map((one) => one.ok && [hostOf(one.notebook), one.notebook.cwd]),
    [
      ["loose-threads.localhost", HOME], // where its sessions start when nothing else says where
      ["perso.localhost", perso.root],
    ],
  );
});

test("the default notebook stays when the folder that it was asked from is gone", () => {
  const worktree = folder(HOME, "worktree");
  write(LIST, "");
  addServed(openNotebook(worktree, {}), {});
  rmSync(worktree, { recursive: true });
  assert.deepEqual(homes(), [inside(LIST, "..")]);
});

test("what the person wrote in the list stays, and a folder that is gone is left out", () => {
  named("kept", {});
  write(LIST, "\n  ~/kept  \n~/gone\n~/kept/below\n");
  folder(HOME, "kept", "below");
  assert.deepEqual(homes(), [inside(HOME, "kept", ".loose-threads")]);
  addServed(named("added", {}), {});
  assert.equal(readFileSync(LIST, "utf8"), "~/kept\n~/gone\n~/kept/below\n~/added\n");
});

test("two notebooks that come to the same address are told apart", () => {
  const first = named("first", { name: "Jardin" }),
    second = named("second", { name: "jardin…" });
  write(LIST, "~/first\n");
  assert.equal(sameAddress(second, loadServed({}))?.home, first.home);
  assert.equal(sameAddress({ ...second, name: "Potager" }, loadServed({})), null);
  assert.equal(sameAddress(first, loadServed({})), null);
});

test("a notebook whose settings can't be read says why, and leaves the others", () => {
  named("sound", {});
  write(settingsOf("broken"), "{");
  write(LIST, "~/broken\n~/sound\n");
  const [broken, sound] = loadServed({});
  assert.ok(broken && !broken.ok);
  assert.match(broken.why, /broken\/\.loose-threads\/config\.json: /);
  assert.ok(sound?.ok);
  rmSync(settingsOf("broken"));
  assert.ok(loadServed({})[0]?.ok);
});

test("the server reads the configuration of Claude Code that the settings name, whatever its terminal had", () => {
  const { root, claudeDir } = named("own", {}),
    env = { CLAUDE_CONFIG_DIR: inside(HOME, "own", ".claude") };
  assert.ok(root);
  assert.equal(openNotebook(root, env).claudeDir, env.CLAUDE_CONFIG_DIR);
  assert.equal(openServed(root, env).claudeDir, claudeDir);
});
