// The cards: one Markdown file per thread. A change reads the file again and touches only the lines
// concerned, so what was written by hand stays as it was.
import { mkdirSync, readFileSync, statSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import {
  PRIORITIES,
  isClosed,
  isSame,
  isStatus,
  isWritten,
  keyOf,
  latestFirst,
  typeNamed,
} from "./card.ts";
import type {
  AbsolutePath,
  Card,
  Change,
  Claim,
  Closing,
  Destination,
  KeptClaim,
  KeptSketch,
  NewSession,
  NoteDestination,
  Priority,
  Proposal,
  Session,
  Sketch,
  Start,
  Status,
  Step,
  TaskAt,
  TaskDestination,
  Tasks,
  Tickable,
  Type,
} from "./card.ts";
import { openClaims, standing, stateOf, tallyOf, withRuling } from "./claims.ts";
import { transcriptOf } from "./claude-files.ts";
import { DAY, daysBetween, isDay, today } from "./dates.ts";
import { isMissing, isOutOfReach, messageOf } from "./errors.ts";
import { openFolder, openList } from "./files.ts";
import { eolOf, frontOf, listed, readFront, setFront, valuesIn } from "./front.ts";
import { fieldsOf } from "./json.ts";
import type { Notebook } from "./notebook.ts";
import {
  ideaOf,
  isJustNoted,
  isNotes,
  isSameNote,
  linesOf as noteLines,
  notedIn,
  notesOf,
  origin,
  spanOf,
} from "./noted.ts";
import type { Noted } from "./noted.ts";
import { inOrder, putBefore, withPlaced } from "./order.ts";
import { expand, inside, shorten } from "./paths.ts";
import { plain } from "./plain.ts";
import { openProjects } from "./projects.ts";
import { openProposals } from "./proposals.ts";
import { openSketches } from "./sketches.ts";
import type { Tally } from "./snapshot.ts";
import { leftIn, wayOf } from "./steps.ts";
import { spotOf, treeOf, wouldLoop } from "./tree.ts";
import type { Work } from "./worktree.ts";
import {
  HEADINGS,
  LINK,
  ORDER,
  UUID,
  boxed,
  isAside,
  isDone,
  items,
  itemsAt,
  oneLine,
  paragraph,
  rank,
  sectionOf,
  splitSections,
  stepNamed,
  stepsAt,
  unboxed,
} from "./written.ts";
import type { Item, Section, WrittenStep } from "./written.ts";

const sorted = (written: string[]): Tasks => ({
  todo: written.filter((item) => !isDone(item) && !isAside(item)).map(unboxed),
  done: written.filter(isDone).map(unboxed),
  aside: written.filter(isAside).map(unboxed),
});
const stepIn = ({ text, detail, tasks }: WrittenStep): Step => ({
  name: stepNamed(text),
  detail: detail.join(" "),
  tasks: sorted(tasks.map((task) => task.text)),
  done: isDone(text),
  thread: LINK.exec(text)?.[1]?.trim() ?? null,
});
function withBox(text: string, { first }: Item, sign: " " | "x" | "-"): string {
  const lines = text.split(/\r?\n/);
  lines[first] = boxed(lines[first] ?? "", sign);
  return lines.join(eolOf(text));
}
// "2026-12-26 · Mac · Title · `uuid` · ~/projects/thing"
function sessionsIn(lines: string[]): Session[] {
  const isPath = (part: string): boolean => /^[~/]/.test(part);
  return items(lines).flatMap((item) => {
    const id = UUID.exec(item)?.[0],
      parts = item.split(" · ").map((part) => part.trim()),
      [date = "", machine = "", ...rest] = parts,
      last = parts.at(-1) ?? "";
    if (!id) return [];
    const title =
      rest.filter((part) => !part.includes(id) && !isPath(part)).join(" · ") || "Session";
    return [{ id, date, machine, title, cwd: isPath(last) ? expand(last) : null }];
  });
}

export function parse(text: string, id: string): Card {
  const { fields, body } = readFront(text),
    { title, type, date = "", dir, branch, project, parent, needs, priority } = fields,
    status = isStatus(fields["status"]) ? fields["status"] : "active";
  const card: Card = {
    id,
    title: title || id,
    status,
    type: typeNamed(type),
    date: isDay(date) ? date : today(),
    dir: isWritten(dir) ? dir : null,
    branch: branch || null,
    project: project || null,
    parent: parent || null,
    needs: valuesIn(needs),
    doneIn: (status === "done" && fields["done-in"]) || null,
    priority: PRIORITIES.find((place) => String(place) === priority) ?? null,
    question: "",
    where: "",
    asks: "",
    blocked: "",
    steps: [],
    stepsAside: [],
    todo: [],
    done: [],
    aside: [],
    known: [],
    sessions: [],
    notes: [],
  };
  for (const { title: heading, lines } of splitSections(body)) {
    const section = sectionOf(heading);
    switch (section) {
      case "question":
      case "where":
      case "asks":
      case "blocked":
        card[section] = paragraph(lines);
        break;
      case "steps": {
        const written = stepsAt(lines);
        card.steps = written.filter((step) => !isAside(step.text)).map(stepIn);
        card.stepsAside = written.filter((step) => isAside(step.text)).map(stepIn);
        break;
      }
      case "todo": {
        const { todo, done, aside } = sorted(items(lines));
        card.todo.push(...todo);
        card.done.push(...done);
        card.aside.push(...aside);
        break;
      }
      case "known":
        card.known = items(lines);
        break;
      case "sessions":
        card.sessions = sessionsIn(lines);
        break;
      case "notes":
      case "links":
      case undefined:
        if (lines.some((line) => line.trim()))
          card.notes.push({ title: heading || "Notes", lines });
    }
  }
  return card;
}

// Replaces what a section says; nothing to say removes it, and a new one goes where it usually stands.
function setSection(text: string, section: Section, body: string[]): string {
  const lines = text.split(/\r?\n/),
    parts = splitSections(text),
    old = parts.find((part) => sectionOf(part.title) === section);
  if (old && body.length) lines.splice(old.at + 1, old.lines.length, "", ...body, "");
  else if (old) lines.splice(old.at, old.lines.length + 1);
  else if (body.length) {
    const next = parts.find((part) => rank(part.title) > ORDER.indexOf(section));
    while (!next && lines.at(-1) === "") lines.pop();
    const at = next?.at ?? lines.length;
    lines.splice(
      at,
      0,
      ...(lines[at - 1]?.trim() ? [""] : []),
      `## ${HEADINGS[section]}`,
      "",
      ...body,
      "",
    );
  }
  return lines.join(eolOf(text));
}

// The steps of a card, then those that aren't set aside, then its tasks, each with its lines in the whole text.
const stepsIn = (text: string): WrittenStep[] =>
  splitSections(text).flatMap(({ title, at, lines }) =>
    sectionOf(title) === "steps" ? stepsAt(lines, at + 1) : [],
  );
const planIn = (text: string): WrittenStep[] => stepsIn(text).filter((step) => !isAside(step.text));
const ownTasksIn = (text: string): Item[] =>
  splitSections(text).flatMap(({ title, at, lines }) =>
    sectionOf(title) === "todo" ? itemsAt(lines, at + 1) : [],
  );
type WrittenTask = Item & { of: string | null };
const tasksIn = (text: string): WrittenTask[] => [
  ...planIn(text).flatMap((step) =>
    step.tasks.map((task) => ({ ...task, of: keyOf(stepIn(step)) })),
  ),
  ...ownTasksIn(text).map((task) => ({ ...task, of: null })),
];

// Those that say something else than what is written already, and than one another.
function newOf(names: string[], written: string[]): string[] {
  const known = new Set(written.map(plain));
  return names.filter((name) => !known.has(plain(name)) && known.add(plain(name)));
}
// Puts new lines after the last one of a section, or starts it.
function withItems(text: string, section: Section, added: string[]): string {
  if (!added.length) return text;
  const part = splitSections(text).find(({ title }) => sectionOf(title) === section),
    last = itemsAt(part?.lines ?? []).at(-1);
  if (!part || !last) return setSection(text, section, added);
  const lines = text.split(/\r?\n/);
  lines.splice(part.at + 1 + last.last + 1, 0, ...added);
  return lines.join(eolOf(text));
}

// Adds the tasks that aren't on the card yet, in no step.
function withTasks(text: string, add: string[]): string {
  const written = tasksIn(text),
    added = newOf(add, written.map(nameOf)).map((name) => `- [ ] ${name}`);
  if (!added.length) return text;
  const last = written.findLast(({ of }) => of === null);
  if (!last) return setSection(text, "todo", added);
  const lines = text.split(/\r?\n/);
  lines.splice(last.last + 1, 0, ...added);
  return lines.join(eolOf(text));
}

// Puts new steps after the others.
function withPlan(text: string, plan: string[]): string {
  const written = stepsIn(text).map((step) => stepNamed(step.text));
  return withItems(
    text,
    "steps",
    newOf(plan, written).map((name) => `- [ ] ${name}`),
  );
}

// Nothing is done with something left over: each is done, set aside or put elsewhere first.
function mustBeClear(name: string, left: string[]): void {
  if (left.length) throw new Error(`"${name}" has something left over: ${left.join(", ")}`);
}
const isOpen = ({ text }: Item): boolean => !isDone(text) && !isAside(text);
const nameOf = ({ text }: Item): string => unboxed(text);

// Ticks a step or a task, or no longer. Of two that have the same name, the first that isn't so already.
function withTick(text: string, what: Tickable, done: boolean): string {
  const isStep = "step" in what,
    name = isStep ? what.step : what.task;
  const named = isStep
    ? planIn(text).filter((step) => stepNamed(step.text) === name)
    : tasksIn(text).filter(
        (task) => task.of === what.of && !isAside(task.text) && unboxed(task.text) === name,
      );
  if (!named.length) throw new Error(`no longer on the card: ${name}`);
  const item = named.find((one) => isDone(one.text) !== done);
  if (!item) return text;
  if (done && "tasks" in item) mustBeClear(name, item.tasks.filter(isOpen).map(nameOf));
  return withBox(text, item, done ? "x" : " ");
}

// A task is told by its name and by its step: the first one that is to do.
const openIn = (text: string, of: string | null): WrittenTask[] =>
  tasksIn(text).filter((task) => task.of === of && isOpen(task));
function openTask(text: string, { task: name, of }: TaskAt): WrittenTask {
  const task = openIn(text, of).find((one) => unboxed(one.text) === name);
  if (!task) throw new Error(`no longer to do on the card: ${name}`);
  return task;
}

const indentOf = (line = ""): string => /^\s*/.exec(line)?.[0] ?? "";
// The lines of a task, for another place: what goes on under it stays further in. In no step, a dash would start
// another task, and in one, a task has to have a box.
function linesOf(text: string, task: Item, indent: string, isInStep: boolean): string[] {
  const [first = "", ...others] = text.split(/\r?\n/).slice(task.first, task.last + 1),
    own = indentOf(first),
    line = first.trimStart();
  return [
    indent + (isOpen(task) ? boxed(line, " ") : line),
    ...others
      .filter((other) => other.trim())
      .map((other) => {
        const more = other.startsWith(own) ? other.slice(own.length) : other.trimStart(),
          said = isInStep ? more : more.replace(/^(\s*)[-*] +/, "$1");
        return `${indent}${indentOf(said) ? "" : "  "}${said}`;
      }),
  ];
}
// Without these tasks. The section of those that are in no step goes with the last of them.
function without(text: string, tasks: Item[]): string {
  const left = text
    .split(/\r?\n/)
    .filter((_, at) => !tasks.some(({ first, last }) => first <= at && at <= last))
    .join(eolOf(text));
  const todo = splitSections(left).find(({ title }) => sectionOf(title) === "todo");
  return tasks.length && todo && !todo.lines.some((line) => line.trim())
    ? setSection(left, "todo", [])
    : left;
}
// Puts a task, whose lines are asked for as far in as they have to be, before the one named, or after all those that
// are to do. The one named may have been ticked since.
function withTask(
  text: string,
  { of, before }: { of: string | null; before: string | null },
  written: (indent: string) => string[],
): string {
  const lines = text.split(/\r?\n/),
    open = openIn(text, of),
    next = open.find((task) => unboxed(task.text) === before),
    last = open.at(-1),
    closed = tasksIn(text).find((task) => task.of === of),
    beside = next ?? last ?? closed;
  const insert = (at: number, indent: string): string => {
    lines.splice(at, 0, ...written(indent));
    return lines.join(eolOf(text));
  };
  if (beside)
    return insert(
      beside === last && !next ? beside.last + 1 : beside.first,
      indentOf(lines[beside.first]),
    );
  if (of === null) return setSection(text, "todo", written(""));
  const step = planIn(text).find((one) => keyOf(stepIn(one)) === of);
  if (!step) throw new Error(`no longer on the card: ${of}`);
  return insert(step.last + 1, `${indentOf(lines[step.first])}  `);
}
function withTaskMoved(
  text: string,
  what: TaskAt,
  to: { of: string | null; before: string | null },
) {
  const steps = planIn(text).filter((step) => keyOf(stepIn(step)) === to.of);
  if (to.of !== what.of && steps.length && steps.every((step) => isDone(step.text)))
    throw new Error(`this step is done: ${to.of}`);
  const task = openTask(text, what),
    open = openIn(text, what.of),
    after = open[open.findIndex(({ first }) => first === task.first) + 1];
  if (to.of === what.of && (after ? unboxed(after.text) : null) === to.before) return text;
  return withTask(without(text, [task]), to, (indent) =>
    linesOf(text, task, indent, to.of !== null),
  );
}

// A step or a task no longer matters. What is in a step goes with it: it is no longer in the plan. One that became a
// thread leaves the plan too, and its thread goes on by itself.
function withAside(text: string, what: Tickable): string {
  const item =
    "task" in what
      ? openTask(text, what)
      : planIn(text).find((one) => {
          const step = stepIn(one);
          return keyOf(step) === what.step && (step.thread !== null || !step.done);
        });
  if (!item) throw new Error(`no longer a step to do on the card: ${"step" in what && what.step}`);
  return withBox(text, item, "-");
}
// It matters after all: it is to do again, where it was. A step comes back with all that is in it.
function withBack(text: string, what: Tickable): string {
  const item =
    "task" in what
      ? tasksIn(text).find(
          (one) => one.of === what.of && isAside(one.text) && nameOf(one) === what.task,
        )
      : stepsIn(text).find((one) => isAside(one.text) && keyOf(stepIn(one)) === what.step);
  if (!item)
    throw new Error(`no longer set aside on the card: ${"step" in what ? what.step : what.task}`);
  return withBox(text, item, " ");
}

// The step that becomes a thread, by its name. One that is done has nothing left for a thread to do.
function stepToGo(text: string, name: string): WrittenStep {
  const step = planIn(text).find((one) => {
    const { name: named, done, thread } = stepIn(one);
    return named === name && !done && thread === null;
  });
  if (!name || !step) throw new Error(`no longer a step to do on the card: ${name}`);
  return step;
}
// What is under the step stays there, but its tasks, which are on the card of the thread from then on. With `isApart`,
// the plan no longer waits for that thread.
function withThread(text: string, name: string, thread: string, isApart: boolean): string {
  const step = stepToGo(text, name),
    lines = text.split(/\r?\n/),
    line = `${lines[step.first]?.trimEnd()} [[${thread}]]`;
  lines[step.first] = isApart ? boxed(line, "-") : line;
  return without(lines.join(eolOf(text)), step.tasks);
}

// Adds the tasks that aren't on the card yet, at the end of what is to do in a step.
function withTasksOf(text: string, of: string, add: string[]): string {
  if (planIn(text).some((step) => keyOf(stepIn(step)) === of && isDone(step.text)))
    throw new Error(`this step is done: ${of}`);
  return newOf(add, tasksIn(text).map(nameOf)).reduce(
    (now, name) => withTask(now, { of, before: null }, (indent) => [`${indent}- [ ] ${name}`]),
    text,
  );
}
const withFacts = (text: string, add: string[]): string =>
  withItems(
    text,
    "known",
    newOf(add, parse(text, "").known).map((fact) => `- ${fact}`),
  );

// What a correction leaves as it is, as it isn't a text: the state of each step and task, in their order, the threads
// that steps became, and the sessions. A box without a name says nothing: it counts for none.
const signOf = ({ text }: Item): string => (isDone(text) ? "x" : isAside(text) ? "-" : " ");
function decidedIn(text: string): { boxes: string[]; others: string } {
  const steps = stepsIn(text).map((step) => ({ step, thread: stepIn(step).thread })),
    boxOf = (kind: string, item: Item): string[] => (nameOf(item) ? [kind + signOf(item)] : []);
  return {
    boxes: [
      ...steps.flatMap(({ step }) => [
        ...boxOf("step", step),
        ...step.tasks.flatMap((task) => boxOf("task", task)),
      ]),
      ...ownTasksIn(text).flatMap((task) => boxOf("task", task)),
    ],
    others: JSON.stringify([steps.flatMap(({ thread }) => thread ?? []), parse(text, "").sessions]),
  };
}
// Whether all that was there still is, with nothing more than steps and tasks to do.
function isKept(before: string[], after: string[]): boolean {
  let at = 0;
  for (const box of after)
    if (box === before[at]) at++;
    else if (!box.endsWith(" ")) return false;
  return at === before.length;
}
// Replaces a passage that is on the card once.
function withPassage(text: string, from: string, to: string): string {
  const written = (passage: string): string => passage.replace(/\r?\n/g, eolOf(text)),
    old = written(from),
    front = frontOf(text),
    parts = old ? text.slice(front.length).split(old) : [];
  if (parts.length < 2)
    throw new Error(
      old && front.includes(old)
        ? "the lines at the top of a card aren't a text to correct"
        : "this passage isn't on the card, to the letter",
    );
  if (parts.length > 2)
    throw new Error(`this passage is on the card ${parts.length - 1} times: give more of it`);
  const after = front + parts.join(written(to)),
    [was, is] = [decidedIn(text), decidedIn(after)];
  if (frontOf(after) !== front || is.others !== was.others)
    throw new Error(
      "a correction can't change the lines at the top, a session or a link to a card",
    );
  if (!isKept(was.boxes, is.boxes))
    throw new Error("a correction can't tick, untick, set aside, move or remove a step or a task");
  return after;
}

function withChange(
  text: string,
  { where = "", asks, blocked, plan = [], add = [] }: Change,
): string {
  const now = parse(text, ""),
    said = {
      where: oneLine(where, 600),
      asks: oneLine(asks ?? "", 400),
      blocked: oneLine(blocked ?? "", 300),
    };
  let changed = setFront(text, "date", today());
  if (said.where && said.where !== now.where) changed = setSection(changed, "where", [said.where]);
  if (asks !== undefined && said.asks !== now.asks)
    changed = setSection(changed, "asks", said.asks ? [said.asks] : []);
  if (blocked !== undefined && said.blocked !== now.blocked)
    changed = setSection(changed, "blocked", said.blocked ? [said.blocked] : []);
  const named = (names: string[], longest: number): string[] =>
    names.map((name) => oneLine(name, longest)).filter(Boolean);
  return withPlan(withTasks(changed, named(add, 200)), named(plan, 120));
}

// Writes what Claude proposed, once the person agreed: after what is there, which stays as it was.
function withSketch(text: string, { question, type, steps, todo }: Sketch): string {
  const now = parse(text, ""),
    written = stepsIn(text).map((step) => stepNamed(step.text)),
    fresh = new Set(
      newOf(
        steps.map(({ name }) => name),
        written,
      ),
    );
  let changed = setFront(text, "date", today());
  if (type && !now.type) changed = setFront(changed, "type", type);
  if (question && !now.question) changed = setSection(changed, "question", [question]);
  const added = steps
    .filter(({ name }) => fresh.has(name))
    .flatMap(({ name, detail, tasks }) => [
      `- [ ] ${name}`,
      ...(detail ? [`  ${detail}`] : []),
      ...tasks.map((task) => `  - [ ] ${task}`),
    ]);
  return withTasks(withItems(changed, "steps", added), todo);
}

function withWork(text: string, dir: AbsolutePath | null, branch: string | null): string {
  const placed = dir ? setFront(text, "dir", shorten(dir)) : text;
  return branch ? setFront(placed, "branch", branch) : placed;
}

// A session that waited for the person to say where it goes, or a note that waited for the network, isn't the latest thing
// that happened on the card.
function withDate(text: string, date: string): string {
  const last = readFront(text).fields["date"] ?? "";
  return isDay(last) && last > date ? text : setFront(text, "date", date);
}
// What the person noted, the latest first. When the answer to a note is lost on the way, it is sent again: one that is
// there already, to the letter, isn't written twice.
function withNote(text: string, note: Noted): string {
  const part = splitSections(text).find(({ title }) => sectionOf(title) === "notes"),
    first = part?.lines.findIndex((line) => line.trim()) ?? -1,
    written = noteLines(note);
  if (!part || first < 0) return withDate(setSection(text, "notes", written), note.date);
  const all = notedIn(part.lines);
  if (all?.some((one) => isSameNote(one, note))) return text;
  const lines = text.split(/\r?\n/);
  lines.splice(part.at + 1 + first, 0, ...written, ...(all ? [] : [""]));
  return withDate(lines.join(eolOf(text)), note.date);
}
// Writes a note again, where it is, or takes it away with null. The day stays that of the note, and so does that of the card:
// a word that is put right isn't something new. Gives null when the note is no longer there as it was.
function withNoteChanged(text: string, was: Noted, now: string | null): string | null {
  for (const part of splitSections(text).filter(({ title }) => isNotes(title))) {
    const span = spanOf(part.lines, was);
    if (!span) continue;
    const lines = text.split(/\r?\n/),
      from = part.at + 1,
      isAlone = notedIn(part.lines)?.length === 1;
    if (now === null && isAlone) lines.splice(part.at, part.lines.length + 1);
    else
      lines.splice(
        from + span.first,
        span.end - span.first,
        ...(now === null ? [] : noteLines({ ...was, text: now })),
      );
    return lines.join(eolOf(text));
  }
  return null;
}
// The same for the note that made an idea: its first line is the title of the card.
function withIdeaChanged(text: string, card: Card, now: string): string | null {
  const { title, more } = ideaOf(now),
    titled = title === card.title ? text : setFront(text, "title", JSON.stringify(title)),
    rest = card.notes.flatMap(({ lines }) => notedIn(lines) ?? []).at(-1);
  if (rest) return withNoteChanged(titled, rest, more || null);
  return more ? setSection(titled, "notes", noteLines({ date: card.date, text: more })) : titled;
}

function withSession(text: string, { id, date, machine, title, cwd }: NewSession): string {
  const line = `- ${date} · ${machine} · ${oneLine(title, 120).replaceAll(" · ", " - ")} · \`${id}\` · ${shorten(cwd)}`;
  const dated = withDate(text, date),
    heading = /^## +Sessions[ \t]*(?:\r?\n)+/im.exec(dated);
  if (!heading) return setSection(dated, "sessions", [line]);
  const start = heading.index + heading[0].length,
    listed = dated.slice(start).split(/(?<=\n)/),
    next = listed.findIndex((one) => (/^- (\d{4}-\d\d-\d\d) /.exec(one)?.[1] ?? "") <= date),
    later = (next < 0 ? listed : listed.slice(0, next)).join(""),
    head = dated.slice(0, start) + later;
  return `${head}${head.endsWith("\n") ? "" : "\n"}${line}\n${dated.slice(head.length)}`;
}

function withoutSession(text: string, id: string): string {
  const part = splitSections(text).find(({ title }) => sectionOf(title) === "sessions");
  if (!part) return text;
  const gone = itemsAt(part.lines).filter((item) => UUID.exec(item.text)?.[0] === id),
    left = part.lines.filter((_, at) => !gone.some(({ first, last }) => first <= at && at <= last));
  if (!left.some((line) => line.trim())) return setSection(text, "sessions", []);
  const lines = text.split(/\r?\n/);
  lines.splice(part.at + 1, part.lines.length, ...left);
  return lines.join(eolOf(text));
}

function mustHave(cards: Card[], id: string): void {
  if (!cards.some((card) => card.id === id)) throw new Error(`no such card: ${id}`);
}

// How many days Claude Code keeps a transcript. Settings that can't be read only cost the date a session
// goes away: the cards are shown all the same, and `trouble` says why.
function readKeepDays(claudeDir: AbsolutePath): { keepDays: number; trouble: string | null } {
  const file = inside(claudeDir, "settings.json"),
    usual = 30;
  try {
    const { cleanupPeriodDays: days } = fieldsOf(JSON.parse(readFileSync(file, "utf8")));
    return { keepDays: typeof days === "number" ? days : usual, trouble: null };
  } catch (error) {
    return {
      keepDays: usual,
      trouble: isMissing(error) ? null : `${shorten(file)}: ${messageOf(error)}`,
    };
  }
}

// Whether a session can be resumed here. `until` is when Claude Code deletes its transcript, if that is soon.
export type Resumable =
  | { ok: true; until: Date | null }
  | { ok: false; why: "outside" | "elsewhere" | "deleted" };

// A card for a thread already under way: what a change says, and the session it comes from.
type NewCard = Start & {
  title: string;
  dir?: AbsolutePath | null;
  branch?: string | null;
  to?: Destination;
  session: NewSession;
};

// `of` is what the step of these tasks goes by, null for those that are in none.
type Addition = { tasks: string[]; of: string | null; facts: string[] };

// What a change wrote on a card, to take it back. `before` is null for a card that it made, `after` for one that it removed.
export type Written = { id: string; before: string | null; after: string | null };

// Where a thread was done goes with its status: once it is no longer done, that says nothing.
const withStatus = (text: string, status: Status, doneIn: string | null = null): string =>
  setFront(setFront(text, "status", status), "done-in", doneIn);
// `cards` are all those there are, as a step that became a thread is done when that thread is.
function withDecision(
  text: string,
  { id, status, doneIn = null }: { id: string; status: Status; doneIn?: string | null },
  cards: Card[],
): string {
  if (status === "done") {
    const card = parse(text, id),
      left = leftIn(card, wayOf(card, cards));
    mustBeClear(
      id,
      left.flatMap(({ step, tasks }) => [...(step?.done === false ? [step.name] : []), ...tasks]),
    );
  }
  return withStatus(text, status, doneIn);
}
// The tasks first, as a step can only be done without any left, then the thread.
function withClosed(
  text: string,
  id: string,
  { as, what, thread }: Closing,
  cards: Card[],
): string {
  const inOrder = [...what.filter((one) => "task" in one), ...what.filter((one) => "step" in one)],
    closed = inOrder.reduce(
      (now, one) => (as === "done" ? withTick(now, one, true) : withAside(now, one)),
      text,
    );
  return thread ? withDecision(closed, { id, status: as }, cards) : closed;
}

// What is written on a card, as it is given: cut short, it could say something else.
export const LONGEST = { task: 200, fact: 1000 } as const;
function whole(text: string, longest: number): string {
  const line = oneLine(text, Infinity);
  if (!line) throw new Error("nothing is said of a task or of a fact");
  if (line.length > longest)
    throw new Error(`too long, ${longest} characters at most: "${line.slice(0, 60)}…"`);
  return line;
}

export type Store = ReturnType<typeof openStore>;
// The order that the person gave the threads, in the folder of the notebook.
export const THREAD_ORDER = "thread-order";

export function openStore(notebook: Notebook) {
  const { dir, claudeDir, machine, owns } = notebook;
  mkdirSync(dir, { recursive: true });
  const { keepDays, trouble } = readKeepDays(claudeDir);
  const { pathOf, read, readAll, change, create, remove, restore } = openFolder(dir);
  const newCard = (title: string, status: Status, edit = (text: string): string => text): string =>
    create(
      title,
      "idea",
      edit(`---\ntitle: ${JSON.stringify(title)}\nstatus: ${status}\ndate: ${today()}\n---\n`),
    );
  const projects = openProjects(notebook),
    threads = openList(notebook.home, THREAD_ORDER);
  // A card about a folder that belongs to another notebook isn't shown here.
  const load = (): Card[] =>
    readAll()
      .map(({ id, text }) => parse(text, id))
      .filter((card) => !card.dir || owns(expand(card.dir)));

  function rewrite(id: string, edit: (text: string) => string): Written {
    let before = "",
      after = "";
    change(id, (text) => {
      before = text;
      after = edit(text);
      return after;
    });
    return { id, before, after };
  }
  // Puts back the lines at the top of each card, or of none when one of them has changed again. The rest of a card
  // stays as it is by then: Claude may have written there. A card that was made is deleted, and one on which a session
  // was put loses it, if nothing at all was written there since. One that was removed is back, as it was.
  const bodyOf = (text: string): string => text.slice(frontOf(text).length);
  function undo(written: Written[]): void {
    for (const { id, before, after } of written) {
      const now = read(id),
        isWhole = before === null || after === null || bodyOf(before) !== bodyOf(after),
        isSame = isWhole ? now === after : frontOf(now ?? "") === frontOf(after);
      if (!isSame) throw new Error(`"${id}" has changed since`);
    }
    for (const { id, before, after } of written)
      if (before === null) remove(id);
      else if (after === null) restore(id, before);
      else change(id, (text) => (text === after ? before : frontOf(before) + bodyOf(text)));
    const gone = new Set(written.flatMap(({ id, before }) => (before === null ? [id] : []))),
      order = threads.load();
    if (order.some((id) => gone.has(id))) threads.save(order.filter((id) => !gone.has(id)));
  }

  // Writes where a card is, once it is known that there is such a place.
  function placing(cards: Card[], to: Destination): (text: string) => string {
    if ("parent" in to) {
      mustHave(cards, to.parent);
      return (text) => setFront(setFront(text, "project", null), "parent", to.parent);
    }
    const { project } = to,
      known = [...projects.load().map((written) => written.id), ...cards.map((c) => c.project)];
    if (project !== null && !known.includes(project))
      throw new Error(`no such project: ${project}`);
    return (text) => setFront(setFront(text, "parent", null), "project", project);
  }
  function goingTo(cards: Card[], id: string, to: Destination): (text: string) => string {
    if ("parent" in to && wouldLoop(cards, "parent", id, to.parent))
      throw new Error(`"${id}" can't go under "${to.parent}": that would be under itself`);
    return placing(cards, to);
  }
  const move = (id: string, to: Destination): Written[] => [rewrite(id, goingTo(load(), id, to))];
  const made = (id: string): Written => ({ id, before: null, after: read(id) ?? "" });
  const noteIdea = (title: string, to: Destination, type: Type | null = null): Written[] => {
    const place = placing(load(), to);
    return [made(newCard(title, "idea", (text) => setFront(place(text), "type", type)))];
  };
  // What the person noted, on a card or as an idea in a project: nothing is written when it is there already. `tried` is
  // what it said when it was sent before, without an answer: if it arrived then, it is that one that changes.
  // `type` is what an idea is for.
  function note(
    said: Noted,
    to: NoteDestination,
    { tried = [], type = null }: { tried?: string[]; type?: Type | null } = {},
  ): Written[] {
    for (const text of tried) {
      const was = { date: said.date, text },
        id = "card" in to ? to.card : ideaFrom(was);
      const changed = id === undefined ? null : changeNote(id, was, said.text);
      if (changed) return changed;
    }
    if ("card" in to) {
      const written = rewrite(to.card, (text) => withNote(text, said));
      return written.before === written.after ? [] : [written];
    }
    const { title, more } = ideaOf(said.text),
      cards = load(),
      place = placing(cards, to);
    const isThere = cards.some(
      (card) =>
        card.status === "idea" &&
        card.title === title &&
        card.date === said.date &&
        (!more || notesOf({ ...card, title: "" }).some(({ text }) => text.trim() === more)),
    );
    if (isThere) return [];
    const id = newCard(title, "idea", (text) => {
      const placed = setFront(setFront(place(text), "type", type), "date", said.date);
      return more ? withNote(placed, { ...said, text: more }) : placed;
    });
    return [made(id)];
  }
  const ideaFrom = (note: Noted): string | undefined =>
    load().find((card) => {
      const first = origin(card);
      return first !== null && isSameNote(first, note);
    })?.id;
  // The person writes one of their notes again, or takes it away with null. `was` is what they had in front of them: null
  // when it has changed since. When the answer is lost on the way, it is asked again: nothing is written the second time.
  function changeNote(id: string, was: Noted, now: string | null): Written[] | null {
    const card = load().find((one) => one.id === id);
    if (!card) throw new Error(`no such card: ${id}`);
    const first = origin(card),
      isOrigin = first !== null && isSameNote(first, was);
    if (isOrigin && now === null) throw new Error(`"${id}" is an idea: it is set aside`);
    const edit = (text: string): string | null =>
      isOrigin && now !== null
        ? withIdeaChanged(text, parse(text, id), now)
        : withNoteChanged(text, was, now);
    if (edit(read(id) ?? "") === null) {
      const all = first ? notesOf(card) : card.notes.flatMap(({ lines }) => notedIn(lines) ?? []);
      return now !== null && all.some((one) => isSameNote(one, { ...was, text: now })) ? [] : null;
    }
    const written = rewrite(id, (text) => edit(text) ?? text);
    return written.before === written.after ? [] : [written];
  }
  // An idea that is nothing but a note goes on the card of another thread, and its own is removed. On the other one first:
  // were this to stop halfway, it would be on both rather than on none.
  function attach(id: string, other: string): Written[] {
    const cards = load(),
      text = read(id) ?? "",
      card = cards.find((one) => one.id === id);
    mustHave(cards, other);
    if (!card || id === other || !isJustNoted(card)) throw new Error(`"${id}" is more than a note`);
    const isNamed = cards.some(
      ({ parent, needs, doneIn, steps, stepsAside }) =>
        [parent, doneIn, ...needs].includes(id) ||
        [...steps, ...stepsAside].some(({ thread }) => thread === id),
    );
    if (isNamed) throw new Error(`another card names "${id}"`);
    const written = rewrite(other, (theirs) => notesOf(card).reduceRight(withNote, theirs));
    remove(id);
    return [written, { id, before: text, after: null }];
  }
  // Puts a session on a card, with the branch that it works on. An idea is then under way.
  function join(id: string, session: NewSession, work: Work | null = null): Written[] {
    const isIdea = load().some((card) => card.id === id && card.status === "idea");
    return [
      rewrite(id, (text) => {
        const placed = work ? withWork(text, work.dir, work.branch) : text;
        return withSession(isIdea ? withStatus(placed, "active") : placed, session);
      }),
    ];
  }
  // Takes a session off a card, for another. What it asked there goes with it: nobody could answer that from this card
  // any more. `asked` is the last thing it is known to have asked, and one that is alone on a card asked all there is.
  function takeOff({ id, sessions }: Card, session: string, asked?: string): void {
    const isAlone = sessions.every((one) => one.id === session);
    change(id, (text) => {
      const isIts = isAlone || parse(text, id).asks === asked;
      return withoutSession(isIts ? setSection(text, "asks", []) : text, session);
    });
  }
  function addCard({
    title,
    question = "",
    dir: folder = null,
    branch = null,
    to,
    session,
    ...what
  }: NewCard): Written {
    const place = to ? placing(load(), to) : (text: string): string => text;
    const id = newCard(oneLine(title, 80) || "Session", "active", (text) => {
      const placed = withWork(place(text), folder, branch),
        started = oneLine(question, 400);
      return withSession(
        withChange(started ? setSection(placed, "question", [started]) : placed, what),
        session,
      );
    });
    return made(id);
  }

  const proposals = openProposals(notebook.proposalsDir);
  const isOnCard = (id: string, cards: Card[]): boolean =>
    cards.some((card) => card.sessions.some((session) => session.id === id));
  // Those that wait for the person, latest first. Once its session is on a card, however it got there, a proposal has
  // nothing left to say. A card or a project that it names may be gone since, and the card be closed: where the session
  // goes is then no longer sure.
  function loadProposals(cards = load()): Proposal[] {
    const goesOn = (id: string): boolean => cards.some((card) => card.id === id && !isClosed(card)),
      known = new Set(treeOf(cards, projects.load()).map(({ project }) => project?.id ?? null));
    const isThere = (to: Destination): boolean =>
      "parent" in to ? goesOn(to.parent) : known.has(to.project);
    return proposals
      .load()
      .filter(({ isLeftOut }) => !isLeftOut)
      .map(({ proposal }) => proposal)
      .filter(({ session }) => owns(session.cwd) && !isOnCard(session.id, cards))
      .map((one) => ({
        ...one,
        card: one.card !== null && goesOn(one.card) ? one.card : null,
        to: isThere(one.to) ? one.to : { project: null },
        isSure: one.isSure && (one.card === null ? isThere(one.to) : goesOn(one.card)),
      }))
      .toSorted((a, b) => b.session.date.localeCompare(a.session.date));
  }
  const isLeftOut = (id: string): boolean =>
    proposals.load().some((one) => one.isLeftOut && one.proposal.session.id === id);
  // Takes the place of what was proposed before for the same session. What was settled long ago goes: its session has
  // no transcript any more.
  function propose({ title, question, ...proposal }: Proposal): void {
    const cards = load();
    for (const {
      proposal: { session },
      isLeftOut: isOut,
    } of proposals.load()) {
      const isSettled = isOut || isOnCard(session.id, cards);
      if (isSettled && daysBetween(session.date, today()) > keepDays) proposals.remove(session.id);
    }
    proposals.write({
      ...proposal,
      title: oneLine(title, 80) || "Session",
      question: oneLine(question, 400),
    });
  }

  const sketches = openSketches(notebook.sketchesDir);
  // Those of the threads that are there and still go on.
  function loadSketches(cards = load()): Record<string, KeptSketch> {
    const kept = sketches.load();
    return Object.fromEntries(
      cards.flatMap((card) => {
        const sketch = isClosed(card) ? undefined : kept.get(card.id);
        return sketch ? [[card.id, sketch]] : [];
      }),
    );
  }
  // What Claude proposed goes on the card, and the threads of an epic under it.
  function putSketch(id: string, sketch: Sketch): Written[] {
    const written = rewrite(id, (text) => withSketch(text, sketch)),
      place = placing(load(), { parent: id });
    const ids = sketch.threads.map(({ title, question }) =>
      newCard(title, "idea", (text) =>
        question ? setSection(place(text), "question", [question]) : place(text),
      ),
    );
    // They stay in the order in which Claude gave them, after those that are there.
    if (ids.length) threads.save([...threads.load().filter((one) => !ids.includes(one)), ...ids]);
    return [written, ...ids.map(made)];
  }

  const claims = openClaims(notebook.claimsDir);
  // Those that still say something, by the id of the card, and how right the model was.
  function loadClaims(cards = load()): { claims: Record<string, KeptClaim[]>; tally: Tally } {
    const kept = claims.load(),
      shown = cards.map((card) => [card.id, standing(card, kept.get(card.id) ?? [])] as const);
    return {
      claims: Object.fromEntries(shown.filter(([, those]) => those.length)),
      tally: tallyOf([...kept.values()].flat()),
    };
  }
  const now = (): string => new Date().toISOString();
  // What a model says after a reply, in the place of what it said before of the same steps and tasks. Where the notebook
  // lets it, a task that it is sure of is ticked at once.
  function claim(id: string, session: string, said: Claim[]): void {
    const card = parse(read(id) ?? "", id),
      isToDo = ({ what }: Pick<Claim, "what">): boolean => stateOf(card, what) === "to do",
      those = said.filter(isToDo);
    const isTicked = ({ what, is, isSure }: Claim): boolean =>
      notebook.ticking === "auto" && "task" in what && is === "done" && isSure;
    // What it was sure of stays until the person rules, whatever it says later: or it would leave the count unseen.
    const isLess = (one: Claim, waiting: KeptClaim): boolean =>
      isSame(one.what, waiting.what) && waiting.isSure && !one.isSure;
    claims.change(id, (kept) => {
      const waiting = kept.filter((one) => one.ruling === null && isToDo(one)),
        fresh = those.filter((one) => !waiting.some((before) => isLess(one, before)));
      return [
        ...kept.filter(
          (one) =>
            one.ruling !== null ||
            (waiting.includes(one) && !fresh.some(({ what }) => isSame(what, one.what))),
        ),
        ...fresh.map((one): KeptClaim => ({
          ...one,
          date: today(),
          session,
          ruling: isTicked(one) ? { is: "alone", at: now() } : null,
        })),
      ];
    });
    // Last: were this to stop halfway, the task would be left to do rather than ticked without a word.
    for (const { what } of those.filter(isTicked)) change(id, (text) => withTick(text, what, true));
  }
  // Ticking what looks done says that it is, and no longer ticking it takes that back. For a task that was ticked without
  // the person, it says that it isn't.
  function tick(id: string, what: Tickable, done: boolean): void {
    change(id, (text) => withTick(text, what, done));
    ruleTick(id, what, done);
  }
  function ruleTick(id: string, what: Tickable, done: boolean): void {
    claims.change(id, (kept) =>
      withRuling(kept, what, (ruling) => {
        if (done) return ruling ?? { is: "right", at: now() };
        if (ruling?.is === "alone") return { is: "wrong", at: now() };
        return ruling?.is === "right" ? null : ruling;
      }),
    );
  }
  // What the card would be once all this is closed. It fails when something would be left over: all of it is, or nothing.
  const closed = (id: string, closing: Closing): Card =>
    parse(withClosed(read(id) ?? "", id, closing, load()), id);
  function close(id: string, closing: Closing): void {
    const cards = load();
    change(id, (text) => withClosed(text, id, closing, cards));
    if (closing.as === "done") for (const one of closing.what) ruleTick(id, one, true);
  }
  // The person says that it isn't so. A task that was ticked without them is then to do again. Gives what takes it back.
  function refuse(id: string, what: Tickable): () => void {
    const card = parse(read(id) ?? "", id),
      one = standing(card, claims.load().get(id) ?? []).findLast((said) => isSame(said.what, what));
    if (!one) throw new Error("nothing is said of it any more");
    const wrong = { is: "wrong", at: now() } as const,
      before = one.ruling;
    if (before) change(id, (text) => withTick(text, what, false));
    claims.change(id, (kept) =>
      kept.map((said) =>
        isSame(said.what, what) && said.ruling?.at === before?.at
          ? { ...said, ruling: wrong }
          : said,
      ),
    );
    return () => {
      claims.change(id, (kept) =>
        kept.map((said) =>
          isSame(said.what, what) && said.ruling?.at === wrong.at
            ? { ...said, ruling: before }
            : said,
        ),
      );
      if (before) change(id, (text) => withTick(text, what, true));
    };
  }
  // The person says that it matters after all, whatever a model said of it.
  function putBack(id: string, what: Tickable): Written[] {
    const written = [rewrite(id, (text) => withBack(text, what))];
    claims.change(id, (kept) =>
      kept.map((one) =>
        one.is === "aside" && one.ruling === null && isSame(one.what, what)
          ? { ...one, ruling: { is: "wrong", at: now() } }
          : one,
      ),
    );
    return written;
  }
  function moveTask(id: string, what: TaskAt, to: TaskDestination): Written[] {
    if (!("card" in to)) return [rewrite(id, (text) => withTaskMoved(text, what, to))];
    const cards = load(),
      other = cards.find((card) => card.id === to.card);
    if (!other) throw new Error(`no such card: ${to.card}`);
    if (isClosed(other)) throw new Error(`"${to.card}" is done or set aside`);
    if (other.id === id) throw new Error(`"${what.task}" is on this card already`);
    const text = read(id) ?? "",
      task = openTask(text, what),
      written = (indent: string): string[] => linesOf(text, task, indent, false);
    // On the other card first: were this to stop halfway, it would be on both rather than on none.
    return [
      rewrite(other.id, (theirs) => withTask(theirs, { of: null, before: null }, written)),
      rewrite(id, (ours) => without(ours, [openTask(ours, what)])),
    ];
  }
  // A step becomes a thread, under the one that has the plan, and takes its tasks. It is an idea until a session starts
  // from it. The number that a step has in its plan isn't a part of the title.
  function makeThread(id: string, name: string, isApart = false): Written[] {
    const plan = load().find((card) => card.id === id),
      text = read(id) ?? "",
      { tasks } = stepToGo(text, name),
      place = placing(load(), { parent: id });
    const thread = newCard(oneLine(name.replace(/^\d+[.)] +/, ""), 120), "idea", (made) => {
      const placed = setFront(place(made), "type", plan?.type === "build" ? "build" : null),
        inFolder = plan?.dir ? setFront(placed, "dir", plan.dir) : placed;
      return setSection(
        inFolder,
        "todo",
        tasks.flatMap((task) => linesOf(text, task, "", false)),
      );
    });
    return [made(thread), rewrite(id, (now) => withThread(now, name, thread, isApart))];
  }
  // What the card needs already isn't checked again: it may have gone since, or make a loop written by hand.
  function needing(cards: Card[], id: string, needs: string[]): (text: string) => string {
    const already = cards.find((card) => card.id === id)?.needs ?? [];
    for (const need of needs.filter((name) => !already.includes(name))) {
      mustHave(cards, need);
      if (wouldLoop(cards, "needs", id, need))
        throw new Error(`"${id}" can't need "${need}": they would wait for each other`);
    }
    const line = needs.length ? listed([...new Set(needs)]) : null;
    return (text) => setFront(text, "needs", line);
  }
  const setNeeds = (id: string, needs: string[]): void => change(id, needing(load(), id, needs));
  // One of two threads comes after the other, and needs it. The one that is named first goes beside the other.
  function link(id: string, other: string, as: "after" | "before"): Written[] {
    const cards = load(),
      [later, first] = as === "after" ? [id, other] : [other, id],
      needs = cards.find((card) => card.id === later)?.needs ?? [];
    mustHave(cards, other);
    const beside = spotOf(treeOf(cards, projects.load()), other),
      parent = beside?.above.at(-1),
      place = goingTo(
        cards,
        id,
        parent ? { parent: parent.id } : { project: beside?.project?.id ?? null },
      ),
      need = needing(cards, later, [...needs, first]);
    return as === "after"
      ? [rewrite(id, (text) => need(place(text)))]
      : [rewrite(id, place), rewrite(other, need)];
  }
  // Puts a thread in order among those that are beside it, or leaves it where a new one goes, with null. They are all written
  // down from then on, so that they stay where they were seen. Gives what takes it back.
  function arrange(
    id: string,
    at: { before: string | null } | { after: string } | null,
  ): () => void {
    const order = threads.load(),
      spot = spotOf(treeOf(load().toSorted(latestFirst), projects.load(), order), id);
    if (!spot) throw new Error(`no such card: ${id}`);
    const others = spot.beside.map((card) => card.id).filter((one) => one !== id),
      mark = at && ("after" in at ? at.after : at.before);
    if (mark !== null && !others.includes(mark)) throw new Error(`"${mark}" isn't beside "${id}"`);
    const next = at && "after" in at ? (others[others.indexOf(at.after) + 1] ?? null) : mark,
      now = at ? withPlaced(order, putBefore(others, id, next)) : order.filter((one) => one !== id);
    if (isDeepStrictEqual(now, order)) return () => {};
    threads.save(now);
    return () => {
      if (!isDeepStrictEqual(threads.load(), now)) throw new Error("the order has changed since");
      threads.save(order);
    };
  }
  function setStatus(id: string, status: Status, doneIn: string | null = null): Written[] {
    const cards = load();
    return [rewrite(id, (text) => withDecision(text, { id, status, doneIn }, cards))];
  }
  // A thread is done, and the work was done in another.
  function finishIn(id: string, other: string): Written[] {
    const cards = load();
    mustHave(cards, other);
    if (wouldLoop(cards, "doneIn", id, other))
      throw new Error(`"${id}" can't be done in "${other}": each would be done in the other`);
    return setStatus(id, "done", other);
  }
  // There is one card in each place: whichever was there loses it.
  function setPriority(id: string, priority: Priority | null): Written[] {
    const cards = load(),
      others = cards.filter(
        (card) => priority !== null && card.priority === priority && card.id !== id,
      );
    if (priority !== null && cards.some((card) => card.id === id && isClosed(card)))
      throw new Error(`"${id}" is done or set aside: it can't be a priority`);
    const place = priority === null ? null : String(priority);
    return [
      ...others.map((card) => rewrite(card.id, (text) => setFront(text, "priority", null))),
      rewrite(id, (text) => setFront(text, "priority", place)),
    ];
  }

  // Every project is written down from then on, so that the others stay where they were seen.
  function placeProject(id: string, before: string | null): void {
    const order = projects.loadOrder(),
      trees = inOrder(treeOf(load(), projects.load()), order, today()),
      known = trees.flatMap(({ project }) => project?.id ?? []);
    for (const name of [id, before])
      if (name !== null && !known.includes(name)) throw new Error(`no such project: ${name}`);
    if (id !== before)
      projects.saveOrder(putBefore([...new Set([...order, ...known])], id, before));
  }
  return {
    trouble,
    pathOf,
    load,
    loadProjects: projects.load,
    loadOrder: projects.loadOrder,
    placeProject,
    addProject: projects.add,
    loadThreadOrder: threads.load,
    move,
    link,
    arrange,
    setNeeds,
    setPriority,
    setType: (id: string, type: Type | null): Written[] => [
      rewrite(id, (text) => setFront(text, "type", type)),
    ],
    undo,
    setStatus,
    finishIn,
    // The person goes on with a thread. That is something new: left at its last date, it could be dormant at once.
    goOn: (id: string): Written[] => [
      rewrite(id, (text) => setFront(withStatus(text, "active"), "date", today())),
    ],
    tick,
    bodyOf: (id: string): string => bodyOf(read(id) ?? ""),
    sketches,
    loadSketches,
    putSketch,
    loadClaims,
    claim,
    refuse,
    setAside: (id: string, what: Tickable): Written[] => [
      rewrite(id, (text) => withAside(text, what)),
    ],
    putBack,
    moveTask,
    makeThread,
    // The branch the work is on, and the worktree that holds it.
    setWork: (id: string, work: Work): void =>
      change(id, (text) => withWork(text, work.dir, work.branch)),
    join,
    takeOff,
    update: (id: string, what: Change): void => change(id, (text) => withChange(text, what)),
    // Tasks, in a step or in none, and facts. What the card says already isn't written again.
    add(id: string, { tasks, of, facts }: Addition): void {
      const named = tasks.map((task) => whole(task, LONGEST.task)),
        known = facts.map((fact) => whole(fact, LONGEST.fact));
      change(id, (text) =>
        withFacts(of === null ? withTasks(text, named) : withTasksOf(text, of, named), known),
      );
    },
    correct: (id: string, from: string, to: string): void =>
      change(id, (text) => withPassage(text, from, to)),
    closed,
    close,
    addIdea: (title: string): string => newCard(title, "idea"),
    noteIdea,
    note,
    changeNote,
    attach,
    addCard,
    loadProposals,
    isLeftOut,
    propose,
    withdraw: proposals.remove,
    leaveOut: proposals.leaveOut,
    resumable: ({
      id,
      cwd,
      machine: ranOn,
    }: Pick<Session, "id" | "cwd" | "machine">): Resumable => {
      if (!cwd || !owns(cwd)) return { ok: false, why: "outside" };
      try {
        const end = new Date(statSync(transcriptOf(claudeDir, cwd, id)).mtimeMs + keepDays * DAY);
        return { ok: true, until: end.getTime() - Date.now() < 14 * DAY ? end : null };
      } catch (error) {
        if (!isOutOfReach(error)) throw error;
        return { ok: false, why: ranOn && ranOn !== machine ? "elsewhere" : "deleted" };
      }
    },
  };
}
