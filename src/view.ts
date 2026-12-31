// The screen, drawn from the cards and the state of the panel.
//   wide (92 columns and more): the cards by standing, and the chosen one beside them
//   narrow (a split, a phone): one column saying where each thread stands and what Claude asks,
//   the card taking the whole screen when opened
//   searching (/): the matching cards take the place of the list, in both
import { Line } from "./tui/canvas.ts";
import type { Style } from "./tui/canvas.ts";
import { width, fit, wrap } from "./tui/text.ts";
import { mix } from "./tui/theme.ts";
import type { Color, Theme } from "./tui/theme.ts";
import { markedIn, search } from "./search.ts";
import { visible } from "./field.ts";
import type { Field } from "./field.ts";
import { STANDINGS, isClosed, latestFirst, standingOf, standingsInOrder } from "./card.ts";
import type { AbsolutePath, Card, Checked, Session, Standing, Tasks } from "./card.ts";
import { clamp } from "./clamp.ts";
import { DAY, isDay, noon } from "./dates.ts";
import type { Resumable } from "./store.ts";
import { shorten } from "./paths.ts";
import { asideOf, stepAt, wayOf } from "./steps.ts";
import { driftText } from "./strings/index.ts";
import type { PanelStrings } from "./strings/index.ts";
import { NOTE_IT } from "./ui.ts";
import type { Ui } from "./ui.ts";

const WIDE = 92;

// What a button does.
export type Act =
  | "resume"
  | "reply"
  | "status"
  | "edit"
  | "idea"
  | "find"
  | "open"
  | "back"
  | "enter"
  | "leave"
  | "submit"
  | "cancel"
  | "quit";
// What can be clicked. `id` is what the click selects first: a card, or NOTE_IT.
export type Hit =
  | { kind: "entry"; id: string }
  | { kind: "session"; id: string; session: string }
  | { kind: "act"; act: Act; id: string | null };
type PanelLine = Line<Hit>;

type Scene = {
  ui: Ui;
  cards: Card[];
  theme: Theme;
  strings: PanelStrings;
  root?: AbsolutePath | null; // the folder of the notebook, when it isn't the default one
  resumable: (session: Session) => Resumable;
  drifted?: (card: Card) => Checked;
  cols: number;
  rows: number;
};
export type View = {
  screen: PanelLine[];
  order: string[]; // what the arrows go through
  listWidth: number;
  wide: boolean;
  opened: boolean; // whether a card takes the whole screen
  waiting: number;
};

const blank = (bg: Color | null = null): PanelLine => new Line({ bg });
function right(line: PanelLine, end: number, text: string, style: Style): PanelLine {
  const shown = fit(text, end - line.x);
  return line.to(end - width(shown)).add(shown, style);
}
// Text over as many lines as it takes, with a `mark` before the first one, and the background up to `fill`.
type Layout = { left?: number; mark?: string; markStyle?: Style; bg?: Color | null; fill?: number };
function paragraph(
  text: string,
  room: number,
  style: Style,
  { left = 2, mark = "", markStyle = style, bg = null, fill = room }: Layout = {},
): PanelLine[] {
  return wrap(text, room - left - width(mark)).map((part, i) =>
    blank(bg)
      .to(left)
      .add(i ? " ".repeat(width(mark)) : mark, markStyle)
      .add(part, style)
      .to(fill),
  );
}

// A list: its lines, and which ones each entry takes, to scroll to it. The entries are in the order they show.
type List = { lines: PanelLine[]; places: Map<string, { from: number; to: number }> };
// `heading` comes into sight with the entry, without being part of it.
function addEntry(
  { lines, places }: List,
  id: string,
  room: number,
  entry: PanelLine[],
  heading: PanelLine[] = [],
): void {
  const from = lines.length;
  for (const line of entry) line.hits.unshift({ kind: "entry", id, x0: 0, x1: room });
  lines.push(...heading, ...entry);
  places.set(id, { from, to: lines.length });
}

const byStanding = (cards: Card[]): { standing: Standing; members: Card[] }[] =>
  standingsInOrder
    .map((standing) => ({
      standing,
      members: cards.filter((card) => standingOf(card) === standing).sort(latestFirst),
    }))
    .filter(({ members }) => members.length);

// Adds `text` with every one of `words` in it standing out.
function highlight(
  line: PanelLine,
  text: string,
  words: string[],
  style: Style,
  strong: Style,
): PanelLine {
  for (const { text: part, marked } of markedIn(text, words))
    line.add(part, marked ? strong : style);
  return line;
}

export function render({
  ui,
  cards,
  theme,
  strings,
  root = null,
  resumable,
  drifted = () => null,
  cols,
  rows,
}: Scene): View {
  const wide = cols >= WIDE,
    groups = byStanding(cards);
  const text: Style = { fg: theme.fg },
    muted: Style = { fg: theme.muted },
    accent: Style = { fg: theme.accent },
    alarming: Style = { fg: theme.failed };
  const day = (date: string | Date): string => {
    const shown = typeof date === "string" ? noon(date) : date,
      year = shown.getFullYear() === new Date().getFullYear() ? undefined : "2-digit";
    return new Intl.DateTimeFormat(strings.locale, { day: "numeric", month: "short", year }).format(
      shown,
    );
  };
  const age = (date: string): string =>
    strings.age(Math.round((new Date().setHours(12, 0, 0, 0) - noon(date).getTime()) / DAY));
  const current = (): Card | undefined => cards.find((card) => card.id === ui.selected);
  const warning = (card: Card): string | null => {
    const found = card.branch ? drifted(card) : null;
    return card.branch && found ? driftText(strings, card.branch, found) : null;
  };

  const button = (
    line: PanelLine,
    max: number,
    key: string,
    name: string,
    act: Act,
    id: string | null = null,
    isMain = false,
  ): PanelLine => {
    if (line.x + width(key) + width(name) + 3 > max) return line;
    line.add(
      ` ${key} ${name} `,
      isMain ? { fg: theme.bg, bg: theme.accent, bold: true } : theme.chip("accent"),
      { kind: "act", act, id },
    );
    return line.x < max ? line.add(" ") : line;
  };
  const verb = (card: Card): string =>
    card.sessions.some((session) => resumable(session).ok)
      ? strings.resume
      : card.status === "idea"
        ? strings.start
        : strings.restart;
  const buttons = (line: PanelLine, max: number, card: Card): PanelLine => {
    button(line, max, "⏎", verb(card), "resume", card.id, true);
    if (card.asks) button(line, max, "e", strings.reply, "reply", card.id);
    button(line, max, "s", strings.status, "status", card.id);
    return button(line, max, "o", strings.edit, "edit", card.id);
  };

  function sessionLines(card: Card, session: Session, room: number): PanelLine[] {
    const found = resumable(session),
      until = found.ok ? found.until : null,
      ranOn = isDay(session.date) ? day(session.date) : session.date;
    const title = blank()
      .to(2)
      .add(
        fit(session.title, room - 4),
        found.ok ? { ...accent, underline: true } : muted,
        found.ok ? { kind: "session", id: card.id, session: session.id } : null,
      );
    const about = blank()
      .to(2)
      .add(fit(`${session.machine ? `${session.machine}, ` : ""}${ranOn}  `, room - 2), muted);
    const note = until
      ? strings.until(day(until))
      : found.ok
        ? ""
        : strings.why[found.why](session.machine);
    return [title, about.add(fit(note, room - about.x), until ? alarming : muted)];
  }
  function cardLines(card: Card | undefined, room: number): PanelLine[] {
    if (!card) return [blank(), blank().to(2).add(strings.empty, muted)];
    const lines: PanelLine[] = [],
      standing = standingOf(card),
      name = strings.standing[standing],
      moved = warning(card);
    const head = (title: string) =>
      lines.push(
        blank(),
        blank()
          .to(2)
          .add(title, { ...muted, bold: true }),
      );
    const add = (said: string, style: Style, layout?: Layout) =>
      lines.push(...paragraph(said, room, style, layout));
    lines.push(blank());
    add(card.title, { ...text, bold: true });
    lines.push(
      blank()
        .to(2)
        .add(fit(`${STANDINGS[standing].sign} ${name}`, room - 2), {
          fg: theme[STANDINGS[standing].tone],
        })
        .add(fit(`  ${day(card.date)}, ${age(card.date)}`, room - 4 - width(name)), muted),
    );
    for (const place of [card.dir, card.branch])
      if (place)
        lines.push(
          blank()
            .to(2)
            .add(fit(place, room - 2), muted),
        );
    if (moved) add(moved, alarming, { mark: "⚠ " });
    if (card.where) {
      head(strings.where);
      add(card.where, text);
    }
    if (card.asks) {
      const bg = mix(theme.bg, theme.pending, theme.light ? 0.14 : 0.12),
        edge = () => blank(bg).to(room - 1);
      lines.push(
        blank(),
        edge(),
        ...paragraph(strings.asks, room - 1, { fg: theme.pending, bold: true }, { bg }),
        ...paragraph(card.asks, room - 1, text, { bg }),
        edge(),
      );
    }
    const open: Layout = { mark: "□ ", markStyle: accent },
      ticked: Layout = { mark: "✓ ", markStyle: { fg: theme.ok } },
      dropped: Layout = { mark: "– ", markStyle: muted },
      way = wayOf(card, cards),
      stepsAside = asideOf(card, cards);
    // Those that are in a step stand under it.
    const addTasks = ({ todo, done, aside }: Tasks, left = 2): void => {
      for (const task of todo) add(task, text, { ...open, left });
      for (const task of done) add(task, muted, { ...ticked, left });
      for (const task of aside) add(task, muted, { ...dropped, left });
    };
    if (way || stepsAside.length) {
      head(strings.steps);
      for (const [n, { name, detail, tasks, done }] of (way?.steps ?? []).entries()) {
        add(name, done ? muted : { ...text, bold: n === way?.at }, done ? ticked : open);
        if (detail && !done) add(detail, muted, { left: 4 });
        // Of a step that is done, only what was left in it is worth a line.
        addTasks(done ? { ...tasks, done: [], aside: [] } : tasks, 4);
      }
      for (const { name } of stepsAside) add(name, muted, dropped);
    }
    if (card.todo.length || card.done.length || card.aside.length) {
      head(strings.todo);
      addTasks(card);
    }
    if (card.blocked) {
      head(strings.blocked);
      add(card.blocked, alarming);
    }
    if (card.question) {
      head(strings.question);
      add(card.question, { ...text, italic: true });
    }
    if (card.known.length) {
      head(strings.known);
      for (const fact of card.known) add(fact, text, { mark: "• ", markStyle: muted });
    }
    for (const note of card.notes) {
      head(note.title);
      for (const line of note.lines) if (line.trim()) add(line, text);
    }
    if (card.sessions.length) {
      head(strings.sessions);
      for (const session of card.sessions) lines.push(...sessionLines(card, session, room));
    }
    return lines;
  }

  // The cards under the title of their standing, each as `draw` has it. `gap` leaves a line after it.
  function listed(
    room: number,
    draw: (card: Card, standing: Standing) => { entry: PanelLine[]; gap: boolean },
  ): List {
    const list: List = { lines: [], places: new Map() };
    for (const { standing, members } of groups) {
      const title = blank()
        .to(1)
        .add(fit(strings.standings[standing], room - 5), {
          fg: theme[STANDINGS[standing].tone],
          bold: true,
        })
        .add(` ${members.length}`, muted);
      for (const [i, card] of members.entries()) {
        const { entry, gap } = draw(card, standing);
        addEntry(list, card.id, room, entry, i ? [] : [blank(), title]);
        if (gap) list.lines.push(blank());
      }
    }
    return list;
  }
  const columns = (room: number): List =>
    listed(room, (card) => {
      const on = card.id === ui.selected,
        when = day(card.date);
      const line = blank(on ? theme.selected : null)
        .add(on ? " ▸ " : "   ", accent)
        .add(fit(card.title, room - 5 - width(when)), {
          ...(isClosed(card) ? muted : text),
          bold: on,
        });
      return { entry: [right(line, room - 1, when, muted).to(room)], gap: false };
    });
  const feed = (room: number): List =>
    listed(room, (card, standing) => {
      const on = card.id === ui.selected,
        short = isClosed(card) || standing === "idea",
        bg = on ? theme.selected : theme.surface,
        when = age(card.date);
      const title = blank(bg)
        .add(on ? "▌" : " ", accent)
        .add(" ")
        .add(fit(card.title, room - 5 - width(when)), { ...text, bold: true });
      const entry = [right(title, room - 1, when, muted).to(room)],
        next = stepAt(wayOf(card, cards))?.name ?? card.todo[0],
        moved = on ? warning(card) : null;
      const add = (said: string, style: Style, layout?: Layout) =>
        entry.push(...paragraph(said, room - 1, style, { bg, fill: room, ...layout }));
      if (card.where) add(card.where, short ? muted : text);
      if (card.asks && !isClosed(card))
        add(
          card.asks,
          { fg: theme.pending },
          { mark: "? ", markStyle: { fg: theme.pending, bold: true } },
        );
      else if (next) add(next, accent, { mark: "→ " });
      if (moved) add(moved, alarming, { mark: "⚠ " });
      if (on) entry.push(blank(bg).to(room), buttons(blank(bg).to(2), room, card).to(room));
      return { entry, gap: !short || on };
    });
  function results(room: number, searched: string): List {
    const list: List = { lines: [], places: new Map() },
      found = search(cards, searched),
      idea = searched.trim();
    const ids = [...found.map(({ card }) => card.id), ...(idea ? [NOTE_IT] : [])],
      strong: Style = { fg: theme.pending, bold: true, underline: true };
    if (ui.selected === null || !ids.includes(ui.selected)) ui.selected = ids[0] ?? null;
    for (const { card, excerpt, words } of found) {
      const on = card.id === ui.selected,
        bg = on ? theme.selected : null,
        { sign, tone } = STANDINGS[standingOf(card)],
        when = day(card.date);
      const title = highlight(
        blank(bg).add(` ${sign} `, { fg: theme[tone] }),
        fit(card.title, room - 5 - width(when)),
        words,
        { ...text, bold: true },
        strong,
      );
      const parts = !excerpt ? [] : on ? wrap(excerpt, room - 4) : [fit(excerpt, room - 4)];
      addEntry(list, card.id, room, [
        right(title, room - 1, when, muted).to(room),
        ...parts.map((part) => highlight(blank(bg).to(3), part, words, muted, strong).to(room)),
      ]);
    }
    if (!idea) return list;
    if (!found.length)
      list.lines.push(
        blank()
          .to(1)
          .add(fit(strings.noMatch, room - 1), muted),
      );
    const on = ui.selected === NOTE_IT,
      line = blank(on ? theme.selected : null).add(" + ", { fg: theme.violet, bold: true });
    addEntry(list, NOTE_IT, room, [
      line.add(fit(strings.noteIt(idea), room - 4), { fg: theme.violet, bold: on }).to(room),
    ]);
    return list;
  }

  // ---- Put together ---------------------------------------------------------------------------
  if (!ui.search && !current()) ui.selected = groups[0]?.members[0]?.id ?? null;
  const opened = ui.opened && !wide && current() !== undefined,
    waiting = groups.find(({ standing }) => standing === "waiting")?.members.length ?? 0;
  const field = (line: PanelLine, name: string, input: Field, hint = ""): PanelLine => {
    line.add(` ${name} `, { ...accent, bold: true });
    const room = cols - line.x - 2,
      { before, under, after } = visible(input, room),
      style: Style = { ...text, bold: true };
    line.add(before, style);
    if (under) line.add(under, { fg: theme.bg, bg: theme.accent, bold: true }).add(after, style);
    else line.add("▏", accent);
    return (input.text ? line : line.add(fit(hint, room), muted)).to(cols);
  };
  function header(): PanelLine {
    const line = blank(theme.surface);
    if (opened)
      return line
        .add(
          ` ‹ ${strings.back} `,
          { ...accent, bold: true },
          { kind: "act", act: "back", id: null },
        )
        .to(cols);
    if (ui.search) return field(line, "❯", ui.search, strings.hint);
    line.add(fit(" Loose threads", cols - 2), { ...text, bold: true });
    // Which notebook this is, when it isn't the default one.
    if (root)
      line.add(
        fit(`  ${shorten(root)}`, Math.max(0, cols - line.x - width(strings.waiting(waiting)) - 3)),
        muted,
      );
    return right(
      line,
      cols - 1,
      strings.waiting(waiting),
      waiting ? { fg: theme.pending } : muted,
    ).to(cols);
  }
  const top = header();

  const height = Math.max(1, rows - 2 - (ui.input || ui.message ? 1 : 0)),
    listWidth = wide ? Math.min(46, Math.round(cols * 0.38)) : cols;
  const list = ui.search
    ? results(listWidth, ui.search.text)
    : wide
      ? columns(listWidth)
      : feed(cols);
  const place = ui.selected === null ? undefined : list.places.get(ui.selected);
  if (ui.follow && place) {
    if (place.to > ui.top + height) ui.top = place.to - height;
    if (place.from < ui.top) ui.top = place.from;
  }
  ui.follow = false;
  ui.top = clamp(ui.top, list.lines.length - height);
  const beside =
    wide || opened ? cardLines(current(), wide ? Math.min(cols - listWidth - 1, 92) : cols) : [];
  ui.cardTop = clamp(ui.cardTop, beside.length - height);
  const body = Array.from({ length: height }, (_, i) => {
    const ofList = list.lines[ui.top + i] ?? blank(),
      ofCard = beside[ui.cardTop + i] ?? blank();
    if (!wide) return opened ? ofCard : ofList;
    return blank()
      .put(ofList, 0)
      .to(listWidth)
      .add("│", { fg: theme.faint })
      .put(ofCard, listWidth + 1);
  });

  const bottom: PanelLine[] = [],
    bar = blank().to(1),
    card = current();
  if (ui.input)
    bottom.push(
      field(
        blank(theme.selected),
        ui.input.kind === "idea" ? strings.ideaField : strings.replyField,
        ui.input,
      ),
    );
  else if (ui.message)
    bottom.push(
      blank(theme.surface)
        .to(1)
        .add(fit(ui.message.text, cols - 2), { fg: theme[ui.message.tone] })
        .to(cols),
    );
  if (ui.input) {
    button(
      bar,
      cols,
      "⏎",
      ui.input.kind === "idea" ? strings.note : strings.prepare,
      "submit",
      null,
      true,
    );
    button(bar, cols, "esc", strings.cancel, "cancel");
  } else if (ui.search && !opened) {
    if (ui.selected === NOTE_IT) button(bar, cols, "⏎", strings.note, "enter", NOTE_IT, true);
    else if (card) {
      button(bar, cols, "⏎", verb(card), "enter", card.id, true);
      button(bar, cols, "→", wide ? strings.choose : strings.open, "open", card.id);
    }
    button(bar, cols, "esc", strings.close, "leave");
  } else {
    if (card && (wide || opened)) buttons(bar, cols, card);
    else if (card) button(bar, cols, "→", strings.open, "open", card.id);
    if (!opened) {
      button(bar, cols, "/", strings.find, "find");
      button(bar, cols, "n", strings.idea, "idea");
      button(bar, cols, "q", strings.quit, "quit");
    }
  }
  bottom.push(bar);
  return {
    screen: [top, ...body, ...bottom].slice(0, rows),
    order: [...list.places.keys()],
    listWidth,
    wide,
    opened,
    waiting,
  };
}
