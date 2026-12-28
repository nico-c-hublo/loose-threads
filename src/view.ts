// The screen, drawn from the cards and the state of the interface.
//   wide (92 columns and more): the threads by status, and the chosen one's card beside them
//   narrow (a split, a phone): one column saying where each thread stands and what Claude asks,
//   the card taking the whole screen when opened
//   searching (/): the matching threads take the place of the list, in both
import { Line } from "./tui/canvas.ts";
import { width, fit, wrap } from "./tui/text.ts";
import { mix } from "./tui/theme.ts";
import { search } from "./search.ts";
import { visible } from "./field.ts";
import { plain } from "./store.ts";
import { shorten } from "./instance.ts";
import { whyText } from "./strings.ts";

export const WIDE = 92;
const GROUPS = ["waiting", "active", "idea", "paused", "done"];
const TONE = { waiting: "pending", active: "accent", idea: "violet", paused: "muted", done: "ok" };
const SIGN = { waiting: "●", active: "▶", idea: "✦", paused: "‖", done: "✓" };
export const groupOf = (t) => (t.status === "active" && t.asks ? "waiting" : t.status);
export const inGroup = (threads, g) => threads.filter((t) => groupOf(t) === g).sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title));
const byGroup = (threads) => GROUPS.map((g) => [g, inGroup(threads, g)]).filter(([, ts]) => ts.length);

const noon = (d) => new Date(`${d}T12:00`);
const clamp = (v, max) => Math.max(0, Math.min(v, Math.max(0, max)));

export function render({ ui, threads, T, S, root = null, resumable, drifted = () => null, cols, rows }) {
  const day = (d) => {
    const x = typeof d === "string" ? noon(d) : d;
    return new Intl.DateTimeFormat(S.locale, { day: "numeric", month: "short", ...(x.getFullYear() !== new Date().getFullYear() && { year: "2-digit" }) }).format(x);
  };
  const age = (d) => S.age(Math.round((new Date().setHours(12, 0, 0, 0) - noon(d)) / 864e5));
  const wide = cols >= WIDE, L = (bg) => new Line({ bg });
  const right = (l, w, text, style) => { const s = fit(text, w - l.x); return l.to(w - width(s)).add(s, style); };
  const para = (out, text, w, style, { left = 2, mark = "", bg, markStyle, fill = w } = {}) =>
    wrap(text, w - left - width(mark)).forEach((x, i) =>
      out.push(L(bg).to(left).add(i ? " ".repeat(width(mark)) : mark, markStyle ?? style).add(x, style).to(fill)));
  const button = (l, max, key, name, act, id, strong) => {
    if (l.x + width(key) + width(name) + 3 > max) return l;
    l.add(` ${key} ${name} `, strong ? { fg: T.bg, bg: T.accent, bold: true } : T.chip("accent"), { kind: "act", act, id });
    return l.x < max ? l.add(" ") : l;
  };
  const verb = (t) => (t.sessions.some((s) => resumable(s).ok) ? S.resume : t.status === "idea" ? S.start : S.restart);
  const buttons = (l, max, t) => {
    button(l, max, "⏎", verb(t), "resume", t.id, true);
    if (t.asks) button(l, max, "e", S.reply, "reply", t.id);
    button(l, max, "s", S.status, "status", t.id);
    return button(l, max, "o", S.edit, "edit", t.id);
  };
  const current = () => threads.find((t) => t.id === ui.sel);

  function card(t, w) {
    const out = [], head = (x) => out.push(L(), L().to(2).add(x, { fg: T.muted, bold: true }));
    if (!t) return [L(), L().to(2).add(S.empty, { fg: T.muted })];
    const g = groupOf(t);
    out.push(L()); para(out, t.title, w, { fg: T.fg, bold: true });
    out.push(L().to(2).add(fit(`${SIGN[g]} ${S.names[g]}`, w - 2), { fg: T[TONE[g]] }).add(fit(`  ${day(t.date)}, ${age(t.date)}`, w - 4 - width(S.names[g])), { fg: T.muted }));
    if (t.dir) out.push(L().to(2).add(fit(t.dir, w - 2), { fg: T.muted }));
    if (t.branch) out.push(L().to(2).add(fit(t.branch, w - 2), { fg: T.muted }));
    const moved = drifted(t);
    if (moved) para(out, S.drift(t.branch, moved), w, { fg: T.failed }, { mark: "⚠ " });
    if (t.where) { head(S.where); para(out, t.where, w, { fg: T.fg }); }
    if (t.asks) {
      const bg = mix(T.bg, T.pending, T.light ? 0.14 : 0.12);
      out.push(L(), L(bg).to(w - 1)); para(out, S.asks, w - 1, { fg: T.pending, bold: true }, { bg });
      para(out, t.asks, w - 1, { fg: T.fg }, { bg }); out.push(L(bg).to(w - 1));
    }
    if (t.todo.length || t.done.length) {
      head(S.todo);
      t.todo.forEach((x) => para(out, x, w, { fg: T.fg }, { mark: "□ ", markStyle: { fg: T.accent } }));
      t.done.forEach((x) => para(out, x, w, { fg: T.muted }, { mark: "✓ ", markStyle: { fg: T.ok } }));
    }
    if (t.blocked) { head(S.blocked); para(out, t.blocked, w, { fg: T.failed }); }
    if (t.question) { head(S.question); para(out, t.question, w, { fg: T.fg, italic: true }); }
    if (t.known.length) { head(S.known); t.known.forEach((x) => para(out, x, w, { fg: T.fg }, { mark: "• ", markStyle: { fg: T.muted } })); }
    for (const n of t.notes) { head(n.title); for (const x of n.lines) if (x.trim()) para(out, x, w, { fg: T.fg }); }
    if (t.sessions.length) {
      head(S.sessions);
      for (const s of t.sessions) {
        const r = resumable(s);
        out.push(L().to(2).add(fit(s.title, w - 4), r.ok ? { fg: T.accent, underline: true } : { fg: T.muted }, r.ok ? { kind: "session", id: t.id, session: s.id } : null));
        const l = L().to(2).add(fit(`${s.machine ? `${s.machine}, ` : ""}${/^\d{4}-\d\d-\d\d$/.test(s.date) ? day(s.date) : s.date}  `, w - 2), { fg: T.muted });
        out.push(l.add(fit(r.until ? S.until(day(r.until)) : whyText(S, r, s), w - l.x), { fg: r.until ? T.failed : T.muted }));
      }
    }
    return out;
  }

  // Each list returns its lines, and where each thread is among them, to scroll to it.
  function columns(w) {
    const lines = [], at = {}, order = [];
    for (const [g, ts] of byGroup(threads)) {
      lines.push(L(), L().to(1).add(fit(S.groups[g], w - 5), { fg: T[TONE[g]], bold: true }).add(` ${ts.length}`, { fg: T.muted }));
      ts.forEach((t, i) => {
        const on = t.id === ui.sel, when = day(t.date), l = L(on ? T.selected : null);
        l.add(on ? " ▸ " : "   ", { fg: T.accent }).add(fit(t.title, w - 5 - width(when)), { fg: g === "done" ? T.muted : T.fg, bold: on });
        right(l, w - 1, when, { fg: T.muted }).to(w);
        l.hits.push({ kind: "thread", id: t.id, x0: 0, x1: w });
        order.push(t.id); at[t.id] = [lines.length - (i ? 0 : 2), lines.length + 1];
        lines.push(l);
      });
    }
    return { lines, at, order };
  }
  const own = (lines, id, w) => lines.map((l) => { l.hits.unshift({ kind: "thread", id, x0: 0, x1: w }); return l; });
  function feed(w) {
    const lines = [], at = {}, order = [];
    for (const [g, ts] of byGroup(threads)) {
      lines.push(L(), L().to(1).add(fit(S.groups[g], w - 5), { fg: T[TONE[g]], bold: true }).add(` ${ts.length}`, { fg: T.muted }));
      ts.forEach((t, i) => {
        const on = t.id === ui.sel, bg = on ? T.selected : T.surface, short = g === "done" || g === "idea", c = [];
        c.push(right(L(bg).add(on ? "▌" : " ", { fg: T.accent }).add(" ").add(fit(t.title, w - 5 - width(age(t.date))), { fg: T.fg, bold: true }), w - 1, age(t.date), { fg: T.muted }).to(w));
        if (t.where) para(c, t.where, w - 1, { fg: short ? T.muted : T.fg }, { bg, fill: w });
        if (t.asks && g !== "done") para(c, t.asks, w - 1, { fg: T.pending }, { bg, fill: w, mark: "? ", markStyle: { fg: T.pending, bold: true } });
        else if (t.todo[0]) para(c, t.todo[0], w - 1, { fg: T.accent }, { bg, fill: w, mark: "→ " });
        const moved = on && drifted(t);
        if (moved) para(c, S.drift(t.branch, moved), w - 1, { fg: T.failed }, { bg, fill: w, mark: "⚠ " });
        if (on) c.push(L(bg).to(w), buttons(L(bg).to(2), w, t).to(w));
        order.push(t.id); at[t.id] = [lines.length - (i ? 0 : 2), lines.length + c.length];
        lines.push(...own(c, t.id, w));
        if (!short || on) lines.push(L());
      });
    }
    return { lines, at, order };
  }
  function highlight(l, text, words, style) {
    const cs = [...text], p = plain(text), on = cs.map(() => false), strong = { fg: T.pending, bold: true, underline: true };
    for (const m of words) for (let i = p.indexOf(m); i >= 0; i = p.indexOf(m, i + 1)) on.fill(true, i, i + m.length);
    for (let i = 0; i < cs.length;) { let j = i; while (j < cs.length && on[j] === on[i]) j++; l.add(cs.slice(i, j).join(""), on[i] ? strong : style); i = j; }
    return l;
  }
  function results(w) {
    const lines = [], at = {}, found = search(threads, ui.query), order = [...found.map((r) => r.t.id), ...(ui.query.trim() ? ["+"] : [])];
    if (!order.includes(ui.sel)) ui.sel = order[0] ?? null;
    const push = (id, ls) => { at[id] = [lines.length, lines.length + ls.length]; lines.push(...own(ls, id, w)); };
    for (const { t, excerpt, words } of found) {
      const on = t.id === ui.sel, bg = on ? T.selected : null, g = groupOf(t), when = day(t.date);
      const l = highlight(L(bg).add(` ${SIGN[g]} `, { fg: T[TONE[g]] }), fit(t.title, w - 5 - width(when)), words, { fg: T.fg, bold: true });
      const ls = [right(l, w - 1, when, { fg: T.muted }).to(w)];
      if (excerpt) for (const x of on ? wrap(excerpt, w - 4) : [fit(excerpt, w - 4)]) ls.push(highlight(L(bg).to(3), x, words, { fg: T.muted }).to(w));
      push(t.id, ls);
    }
    if (ui.query.trim()) {
      const on = ui.sel === "+";
      if (!found.length) lines.push(L().to(1).add(fit(S.noMatch, w - 1), { fg: T.muted }));
      push("+", [L(on ? T.selected : null).add(" + ", { fg: T.violet, bold: true }).add(fit(S.noteIt(ui.query.trim()), w - 4), { fg: T.violet, bold: on }).to(w)]);
    }
    return { lines, at, order };
  }

  // ---- Put together ---------------------------------------------------------------------------
  if (!ui.searching && !current()) ui.sel = byGroup(threads)[0]?.[1][0].id ?? null;
  const opened = ui.card && !wide && current(), waiting = inGroup(threads, "waiting").length, top = [];
  const field = (l, name, { text, at }, max, hint) => {
    l.add(` ${name} `, { fg: T.accent, bold: true });
    const room = max - l.x - 2, { before, under, after } = visible({ text, at }, room), style = { fg: T.fg, bold: true };
    l.add(before, style);
    if (under) l.add(under, { fg: T.bg, bg: T.accent, bold: true }).add(after, style); else l.add("▏", { fg: T.accent });
    return (text || !hint ? l : l.add(fit(hint, room), { fg: T.muted })).to(max);
  };
  if (opened) top.push(L(T.surface).add(` ‹ ${S.back} `, { fg: T.accent, bold: true }, { kind: "act", act: "back" }).to(cols));
  else if (ui.searching) top.push(field(L(T.surface), "❯", { text: ui.query, at: ui.queryAt }, cols, S.hint));
  else {
    const l = L(T.surface).add(fit(" Loose threads", cols - 2), { fg: T.fg, bold: true });
    // Which notebook this is, when it isn't the default one.
    if (root) l.add(fit(`  ${shorten(root)}`, Math.max(0, cols - l.x - width(S.waiting(waiting)) - 3)), { fg: T.muted });
    top.push(right(l, cols - 1, S.waiting(waiting), { fg: waiting ? T.pending : T.muted }).to(cols));
  }

  const h = Math.max(1, rows - 2 - (ui.input || ui.message ? 1 : 0)), lw = wide ? Math.min(46, Math.round(cols * 0.38)) : cols;
  const list = ui.searching ? results(lw) : wide ? columns(lw) : feed(cols);
  if (ui.follow && list.at[ui.sel]) {
    const [from, to] = list.at[ui.sel];
    if (to > ui.top + h) ui.top = to - h;
    if (from < ui.top) ui.top = from;
  }
  ui.follow = false;
  ui.top = clamp(ui.top, list.lines.length - h);
  const sheet = wide || opened ? card(current(), wide ? Math.min(cols - lw - 1, 92) : cols) : [];
  ui.cardTop = clamp(ui.cardTop, sheet.length - h);
  const body = [];
  for (let i = 0; i < h; i++) {
    if (opened) body.push(sheet[ui.cardTop + i] ?? L());
    else if (!wide) body.push(list.lines[ui.top + i] ?? L());
    else body.push(L().put(list.lines[ui.top + i] ?? L(), 0).to(lw).add("│", { fg: T.faint }).put(sheet[ui.cardTop + i] ?? L(), lw + 1));
  }

  const bottom = [], bar = L().to(1), t = current();
  if (ui.input) bottom.push(field(L(T.selected), ui.input.kind === "idea" ? S.ideaField : S.replyField, ui.input, cols));
  else if (ui.message) bottom.push(L(T.surface).to(1).add(fit(ui.message.text, cols - 2), { fg: T[ui.message.tone] ?? T.fg }).to(cols));
  if (ui.input) { button(bar, cols, "⏎", ui.input.kind === "idea" ? S.note : S.prepare, "submit", null, true); button(bar, cols, "esc", S.cancel, "cancel"); }
  else if (ui.searching && !opened) {
    if (ui.sel === "+") button(bar, cols, "⏎", S.note, "enter", "+", true);
    else if (t) { button(bar, cols, "⏎", verb(t), "enter", t.id, true); button(bar, cols, "→", wide ? S.choose : S.open, "open", t.id); }
    button(bar, cols, "esc", S.close, "leave");
  } else {
    if (t && (wide || opened)) buttons(bar, cols, t); else if (t) button(bar, cols, "→", S.open, "open", t.id);
    if (!opened) { button(bar, cols, "/", S.find, "find"); button(bar, cols, "n", S.idea, "idea"); button(bar, cols, "q", S.quit, "quit"); }
  }
  bottom.push(bar);
  return { screen: [...top, ...body, ...bottom].slice(0, rows), order: list.order, listWidth: lw, wide, opened: Boolean(opened) };
}
