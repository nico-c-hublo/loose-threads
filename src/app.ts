// The panel: what the keys, the mouse and the files change, and when the screen is drawn again.
import { watch } from "node:fs";
import { paint, hitAt } from "./tui/canvas.ts";
import { ESC, ST } from "./tui/codes.ts";
import { readTheme, makeTheme } from "./tui/theme.ts";
import type { Tone } from "./tui/theme.ts";
import { parseInput, MOUSE_ON, MOUSE_OFF, PASTE_ON, PASTE_OFF } from "./tui/input.ts";
import type { InputEvent, MouseInput } from "./tui/input.ts";
import { STATUSES, standingOf } from "./card.ts";
import type { Card } from "./card.ts";
import { clamp } from "./clamp.ts";
import { countLeft, leftIn, wayOf } from "./steps.ts";
import { render } from "./view.ts";
import type { Act, View } from "./view.ts";
import { edit, paste, atEnd } from "./field.ts";
import type { Field } from "./field.ts";
import { openNotebook } from "./notebook.ts";
import { openStore } from "./store.ts";
import { createLauncher } from "./claude.ts";
import { messageOf } from "./errors.ts";
import { stringsFor } from "./strings/index.ts";
import { branchCheck } from "./branch.ts";
import { NOTE_IT, newUi } from "./ui.ts";

// What the panel needs of process.stdout and process.stdin: a test gives it others.
type Output = {
  columns?: number;
  rows?: number;
  write: (text: string) => unknown;
  on: (event: "resize", listener: () => void) => unknown;
};
type Listen = (event: "data", listener: (chunk: Buffer | string) => void) => unknown;
type Keyboard = {
  setRawMode?: (on: boolean) => unknown;
  setEncoding: (encoding: "utf8") => unknown;
  resume: () => unknown;
  on: Listen;
  off: Listen;
};

// What the keys do outside a field.
const SHORTCUTS: Record<string, Act> = {
  "\r": "resume",
  e: "reply",
  s: "status",
  o: "edit",
  n: "idea",
  "/": "find",
  right: "open",
  q: "quit",
};

export async function runApp({
  out = process.stdout,
  input = process.stdin,
}: { out?: Output; input?: Keyboard } = {}): Promise<void> {
  const notebook = openNotebook(),
    store = openStore(notebook),
    strings = stringsFor(notebook.lang).panel,
    ui = newUi();
  const drifted = branchCheck(notebook.owns);
  let cards = store.load(),
    tabStatus = "";
  let view: View = { screen: [], order: [], listWidth: 0, wide: false, opened: false, waiting: 0 }; // until the first drawing

  function stop(error?: unknown): void {
    out.write(`${MOUSE_OFF}${PASTE_OFF}${ESC}]7501;state=clear${ST}${ESC}[?25h${ESC}[?1049l`);
    input.setRawMode?.(false);
    if (error !== undefined) console.error(`loose-threads: ${messageOf(error)}`);
    process.exit(error === undefined ? 0 : 1);
  }
  out.write(`${ESC}[?1049h${ESC}[?25l${ESC}]2;Loose threads${ST}`);
  input.setRawMode?.(true);
  input.setEncoding("utf8");
  input.resume();
  for (const signal of ["SIGTERM", "SIGHUP"]) process.on(signal, () => stop());
  const theme = makeTheme(await readTheme(input, out));

  function draw(): void {
    try {
      view = render({
        ui,
        cards,
        theme,
        strings,
        root: notebook.root,
        resumable: store.resumable,
        drifted,
        cols: out.columns || 80,
        rows: out.rows || 24,
      });
    } catch (error) {
      return stop(error);
    } // nothing can be shown any more, not even this
    out.write(paint(view.screen));
    // What Rex shows on the tab (Program Status Protocol), sent when it changes.
    const status = `${ESC}]7501;state=idle:app=loose-threads:msg=${Buffer.from(strings.waiting(view.waiting)).toString("base64")}${ST}`;
    if (status !== tabStatus) out.write((tabStatus = status));
  }
  const say = (text: string, tone: Tone = "accent"): void => {
    ui.message = { text, tone };
    draw();
  };
  // An error that gets out of here would stop Node, and leave the terminal in the panel's hands.
  const fail = (error: unknown): void => say(strings.failed(messageOf(error)), "failed");
  const guarded =
    <Args extends unknown[]>(run: (...args: Args) => void) =>
    (...args: Args): void => {
      try {
        run(...args);
      } catch (error) {
        fail(error);
      }
    };
  const { openClaude, openEditor } = createLauncher({ notebook, store, strings, say });

  const current = (): Card | undefined => cards.find((card) => card.id === ui.selected);
  const reload = guarded(() => {
    cards = store.load();
    draw();
  });
  const select = (id: string): void => {
    if (id !== ui.selected) ui.cardTop = 0;
    ui.selected = id;
    ui.follow = true;
  };
  function move(by: number): void {
    const { order } = view,
      next = order[clamp(Math.max(0, order.indexOf(ui.selected ?? "")) + by, order.length - 1)];
    if (next !== undefined) select(next);
  }
  const leave = (): void => {
    Object.assign(ui, { search: null, top: 0, follow: true });
    if (ui.selected === NOTE_IT) ui.selected = null;
  };
  function note(text: string): void {
    const id = store.addIdea(text.trim());
    leave();
    cards = store.load();
    select(id);
    ui.message = { text: strings.noted, tone: "ok" };
  }

  // Each is given the selected card, if there is one.
  const act: Record<Act, (card?: Card) => void> = {
    resume: (card) => {
      if (card) openClaude(card).catch(fail);
    },
    reply: (card) => {
      if (card?.asks) ui.input = { kind: "reply", text: "", id: card.id };
    },
    status: (card) => {
      if (!card) return;
      // A thread with something left over can't be done: the key goes on to the next status, or it would stay here.
      const { next } = STATUSES[card.status],
        left = next === "done" ? leftIn(card, wayOf(card, cards)) : [],
        status = left.length ? STATUSES[next].next : next;
      store.setStatus(card.id, status);
      cards = store.load();
      ui.follow = true;
      const now = `${card.title} : ${strings.standing[standingOf({ status, asks: card.asks })].toLowerCase()}`;
      ui.message = left.length
        ? { text: strings.notDone(strings.left(...countLeft(left)), now), tone: "pending" }
        : { text: now, tone: "ok" };
    },
    edit: (card) => {
      if (card) openEditor(card).catch(fail);
    },
    idea: () => {
      ui.input = { kind: "idea", text: "" };
    },
    find: () => {
      Object.assign(ui, { search: { text: "" }, top: 0, follow: true });
    },
    leave: () => leave(),
    quit: () => stop(),
    open: (card) => {
      if (!card) return;
      if (view.wide) leave();
      else {
        ui.opened = true;
        ui.cardTop = 0;
      }
    },
    back: () => {
      ui.opened = false;
      ui.follow = true;
    },
    enter: (card) => {
      if (ui.search && ui.selected === NOTE_IT) note(ui.search.text);
      else act.resume(card);
    },
    cancel: () => {
      ui.input = null;
    },
    submit: () => {
      const written = ui.input;
      ui.input = null;
      if (!written?.text.trim()) return;
      if (written.kind === "idea") return note(written.text);
      const card = cards.find(({ id }) => id === written.id);
      if (card) openClaude(card, { text: written.text.trim() }).catch(fail);
    },
  };

  function lookFor(searched: Field): void {
    if (searched.text !== ui.search?.text) {
      ui.selected = null;
      ui.top = 0;
    }
    ui.search = searched;
  }
  function onKey(key: string): void {
    if (key === "\x03") return stop();
    if (ui.input) {
      if (key === "\r") act.submit();
      else if (key === "escape") act.cancel();
      else ui.input = { ...ui.input, ...edit(ui.input, key) };
      return draw();
    }
    ui.message = null;
    const page = (out.rows || 24) - 5,
      scrolled = view.opened || (view.wide && !ui.search) ? "cardTop" : "top";
    if (key === "pagedown") ui[scrolled] += page;
    else if (key === "pageup") ui[scrolled] -= page;
    else if (view.opened && (key === "left" || key === "escape")) act.back();
    else if (view.opened && (key === "up" || key === "down")) ui.cardTop += key === "up" ? -2 : 2;
    else if (key === "up") move(-1);
    else if (key === "down") move(1);
    else if (ui.search && !view.opened) {
      if (key === "\r") act.enter(current());
      else if (key === "right" && atEnd(ui.search)) act.open(current());
      else if (key === "escape") leave();
      else {
        const next = edit(ui.search, key);
        if (next) lookFor(next);
      }
    } else if (key === "j") move(1);
    else if (key === "k") move(-1);
    else {
      const wanted = SHORTCUTS[key];
      if (wanted && !(view.opened && (wanted === "find" || wanted === "idea")))
        act[wanted](current());
      if (wanted === "quit") return;
    }
    draw();
  }
  // Outside a field, pasted text is nothing: its letters aren't shortcuts.
  function onPaste(text: string): void {
    if (ui.input) ui.input = { ...ui.input, ...paste(ui.input, text) };
    else if (ui.search && !view.opened) lookFor(paste(ui.search, text));
    else return;
    draw();
  }
  function onMouse(event: MouseInput): void {
    if (event.action === "wheel") {
      ui[view.opened || (view.wide && event.x > view.listWidth) ? "cardTop" : "top"] +=
        3 * event.wheel;
      return draw();
    }
    if (event.action !== "press" || event.button !== "left") return;
    const hit = hitAt(view.screen, event.x, event.y);
    if (!hit) return;
    ui.message = null;
    if (hit.id && hit.id !== ui.selected) select(hit.id);
    const card = current();
    if (hit.kind === "act") {
      act[hit.act](card);
      if (hit.act === "quit") return;
    } else if (hit.kind === "session") {
      const session = card?.sessions.find(({ id }) => id === hit.session);
      if (card && session) openClaude(card, { session }).catch(fail);
    }
    draw();
  }
  function onEvent(event: InputEvent): void {
    switch (event.type) {
      case "key":
        return onKey(event.key);
      case "paste":
        return onPaste(event.text);
      case "mouse":
        return onMouse(event);
    }
  }

  if (store.trouble) ui.message = { text: strings.settings(store.trouble), tone: "failed" };
  let pending = "",
    escape: NodeJS.Timeout | undefined,
    changed: NodeJS.Timeout | undefined;
  input.on(
    "data",
    guarded((chunk) => {
      clearTimeout(escape);
      const { events, rest } = parseInput(pending + chunk.toString());
      pending = rest;
      for (const event of events) onEvent(event);
      if (pending === ESC)
        escape = setTimeout(
          guarded(() => {
            pending = "";
            onKey("escape");
          }),
          60,
        ); // the Escape key alone
    }),
  );
  out.on("resize", () => {
    ui.follow = true;
    draw();
  });
  // A card changed elsewhere (an editor, Claude) shows at once.
  watch(notebook.dir, (_, file) => {
    if (!file || file.endsWith(".md")) {
      clearTimeout(changed);
      changed = setTimeout(reload, 120);
    }
  }).on("error", fail);
  setInterval(reload, 6e5).unref(); // "2 days ago" moves on
  out.write(MOUSE_ON + PASTE_ON);
  draw();
}
