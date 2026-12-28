import { watch } from "node:fs";
import { paint, hitAt } from "./tui/canvas.ts";
import { readTheme, makeTheme } from "./tui/theme.ts";
import { parseInput, MOUSE_ON, MOUSE_OFF, PASTE_ON, PASTE_OFF } from "./tui/input.ts";
import { render, groupOf, inGroup } from "./view.ts";
import { edit, paste, atEnd } from "./field.ts";
import { openInstance } from "./instance.ts";
import { openStore } from "./store.ts";
import { createLauncher } from "./claude.ts";
import { strings } from "./strings.ts";
import { branchCheck } from "./branch.ts";

const ESC = "\x1b", ST = "\x1b\\";
const NEXT = { idea: "active", active: "paused", paused: "done", done: "active" };
export const newUi = () => ({ sel: null, card: false, searching: false, query: "", queryAt: null, input: null, message: null, top: 0, cardTop: 0, follow: true });

export async function runApp({ out = process.stdout, input = process.stdin } = {}) {
  const instance = openInstance(), store = openStore(instance), S = strings(instance.lang), ui = newUi();
  let threads = store.load(), T, view, tabStatus = "";
  const drifted = branchCheck(instance.owns);
  const current = () => threads.find((t) => t.id === ui.sel);
  const say = (text, tone = "accent") => { ui.message = { text, tone }; draw(); };
  // An error that gets out of here would stop Node, and leave the terminal in the panel's hands.
  const fail = (e) => say(S.failed(e.message), "failed");
  const guarded = (f) => (...args) => { try { f(...args); } catch (e) { fail(e); } };
  const { openClaude, openEditor } = createLauncher({ instance, store, S, say });

  function draw() {
    if (!T) return;
    try { view = render({ ui, threads, T, S, root: instance.root, resumable: store.resumable, drifted, cols: out.columns || 80, rows: out.rows || 24 }); }
    catch (e) { return stop(e); } // nothing can be shown any more, not even this
    out.write(paint(view.screen));
    // What Rex shows on the tab (Program Status Protocol), sent when it changes.
    const n = inGroup(threads, "waiting").length, msg = Buffer.from(S.waiting(n)).toString("base64");
    const status = `${ESC}]7501;state=idle:app=loose-threads:msg=${msg}${ST}`;
    if (status !== tabStatus) out.write(tabStatus = status);
  }
  const reload = guarded(() => { threads = store.load(); draw(); });
  const select = (id) => { if (id !== ui.sel) ui.cardTop = 0; ui.sel = id; ui.follow = true; };
  const move = (d) => { const o = view.order; if (o.length) select(o[Math.max(0, Math.min(o.length - 1, Math.max(0, o.indexOf(ui.sel)) + d))]); };
  const leave = () => { Object.assign(ui, { searching: false, query: "", queryAt: null, top: 0, follow: true }); if (ui.sel === "+") ui.sel = null; };
  function note(text) {
    const id = store.addIdea(text.trim());
    leave(); threads = store.load(); select(id); ui.message = { text: S.noted, tone: "ok" };
  }

  const act = {
    resume: (t) => { if (t) openClaude(t).catch(fail); },
    reply: (t) => { if (t?.asks) ui.input = { kind: "reply", text: "", id: t.id }; },
    status: (t) => {
      if (!t) return;
      store.setStatus(t.id, NEXT[t.status]); threads = store.load(); ui.follow = true;
      ui.message = { text: `${t.title} : ${S.names[groupOf(current())].toLowerCase()}`, tone: "ok" };
    },
    edit: (t) => { if (t) openEditor(t).catch(fail); },
    idea: () => { ui.input = { kind: "idea", text: "" }; },
    find: () => { Object.assign(ui, { searching: true, query: "", queryAt: null, top: 0, follow: true }); },
    leave, quit: () => stop(),
    open: () => { if (!current()) return; if (view.wide) leave(); else { ui.card = true; ui.cardTop = 0; } },
    back: () => { ui.card = false; ui.follow = true; },
    enter: () => (ui.sel === "+" ? note(ui.query) : act.resume(current())),
    cancel: () => { ui.input = null; },
    submit: () => {
      const { kind, text, id } = ui.input;
      ui.input = null;
      if (!text.trim()) return;
      if (kind === "idea") return note(text);
      const t = threads.find((x) => x.id === id);
      if (t) openClaude(t, { text: text.trim() }).catch(fail);
    },
  };

  const query = () => ({ text: ui.query, at: ui.queryAt });
  function look({ text, at }) {
    if (text !== ui.query) { ui.sel = null; ui.top = 0; }
    ui.query = text; ui.queryAt = at;
  }
  function onKey(k) {
    if (k === "\x03") return stop();
    if (ui.input) {
      if (k === "\r") act.submit(); else if (k === "escape") act.cancel();
      else Object.assign(ui.input, edit(ui.input, k));
      return draw();
    }
    ui.message = null;
    const page = (out.rows || 24) - 5, sheet = view.wide && !ui.searching ? "cardTop" : view.opened ? "cardTop" : "top";
    if (k === "pagedown") ui[sheet] += page; else if (k === "pageup") ui[sheet] -= page;
    else if (view.opened && (k === "left" || k === "escape")) act.back();
    else if (view.opened && (k === "up" || k === "down")) ui.cardTop += k === "up" ? -2 : 2;
    else if (k === "up") move(-1); else if (k === "down") move(1);
    else if (ui.searching && !view.opened) {
      if (k === "\r") act.enter(); else if (k === "right" && atEnd(query())) act.open(); else if (k === "escape") leave();
      else { const next = edit(query(), k); if (next) look(next); }
    } else {
      const keys = { "\r": "resume", e: "reply", s: "status", o: "edit", n: "idea", "/": "find", right: "open", q: "quit" };
      if (k === "j") move(1); else if (k === "k") move(-1);
      else if (keys[k] && !(view.opened && (k === "/" || k === "n"))) { act[keys[k]](current()); if (k === "q") return; }
    }
    draw();
  }
  // Outside a field, pasted text is nothing: its letters aren't shortcuts.
  function onPaste(text) {
    if (ui.input) Object.assign(ui.input, paste(ui.input, text));
    else if (ui.searching && !view.opened) look(paste(query(), text));
    else return;
    draw();
  }
  function onMouse(e) {
    if (e.action === "wheel") { ui[view.opened || (view.wide && e.x > view.listWidth) ? "cardTop" : "top"] += 3 * e.wheel; return draw(); }
    if (e.action !== "press" || e.button !== "left") return;
    const h = hitAt(view.screen, e.x, e.y);
    if (!h) return;
    ui.message = null;
    if (h.id && h.id !== ui.sel) select(h.id);
    const t = current();
    if (h.kind === "act") { act[h.act](t); if (h.act === "quit") return; }
    else if (h.kind === "session") openClaude(t, { session: t.sessions.find((s) => s.id === h.session) }).catch(fail);
    draw();
  }

  function stop(error = null) {
    out.write(`${MOUSE_OFF}${PASTE_OFF}${ESC}]7501;state=clear${ST}${ESC}[?25h${ESC}[?1049l`);
    if (input.isTTY) input.setRawMode(false);
    if (error) console.error(`loose-threads: ${error.message}`);
    process.exit(error ? 1 : 0);
  }
  out.write(`${ESC}[?1049h${ESC}[?25l${ESC}]2;Loose threads${ST}`);
  if (input.isTTY) input.setRawMode(true);
  input.setEncoding("utf8"); input.resume();
  for (const s of ["SIGTERM", "SIGHUP"]) process.on(s, () => stop());
  T = makeTheme(await readTheme(input, out));
  if (store.trouble) ui.message = { text: S.settings(store.trouble), tone: "failed" };
  let pending = "", escape, changed;
  input.on("data", guarded((d) => {
    clearTimeout(escape);
    const { events, rest } = parseInput(pending + d);
    pending = rest;
    for (const e of events) e.type === "mouse" ? onMouse(e) : e.type === "paste" ? onPaste(e.text) : onKey(e.key);
    if (pending === ESC) escape = setTimeout(guarded(() => { pending = ""; onKey("escape"); }), 60); // the Escape key alone
  }));
  out.on("resize", () => { ui.follow = true; draw(); });
  // A card changed elsewhere (an editor, Claude) shows at once.
  watch(instance.dir, (_, file) => { if (!file || file.endsWith(".md")) { clearTimeout(changed); changed = setTimeout(reload, 120); } }).on("error", fail);
  setInterval(reload, 6e5).unref(); // "2 days ago" moves on
  out.write(MOUSE_ON + PASTE_ON);
  draw();
}
