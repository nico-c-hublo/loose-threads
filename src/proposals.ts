// Where a model would put a session that waits for the person, until they say: one Markdown file for each, named
// after the session, in the folder beside the cards'. Its text is the question of the card that it could have.
import { mkdirSync } from "node:fs";
import { isWritten } from "./card.ts";
import type { AbsolutePath, Proposal } from "./card.ts";
import { isDay, today } from "./dates.ts";
import { isMissing } from "./errors.ts";
import { openFolder, replaceFile } from "./files.ts";
import { readFront, setFront } from "./front.ts";
import { expand, shorten } from "./paths.ts";

// One that the person left out is kept, so that it isn't proposed again.
export type Kept = { proposal: Proposal; isLeftOut: boolean };

const LEFT_OUT = "left-out";
const ID = /^[0-9a-f-]{36}$/; // it names a file

function parse(text: string, id: string): Kept[] {
  const { fields, body } = readFront(text),
    { title = "", card, parent, project, sure, date = "", machine = "", session, dir } = fields;
  if (!isWritten(dir)) return []; // without its folder, a session can't go on a card
  const proposal: Proposal = {
    card: card || null,
    title,
    question: body.trim(),
    to: parent ? { parent } : { project: project || null },
    isSure: sure === "yes",
    session: {
      id,
      date: isDay(date) ? date : today(),
      machine,
      title: session || title,
      cwd: expand(dir),
    },
  };
  return [{ proposal, isLeftOut: LEFT_OUT in fields }];
}

export function openProposals(dir: AbsolutePath) {
  const { readAll, change, remove } = openFolder(dir);
  function load(): Kept[] {
    try {
      return readAll().flatMap(({ id, text }) => parse(text, id));
    } catch (error) {
      if (isMissing(error)) return [];
      throw error;
    } // nothing was ever proposed
  }
  function write({ card, title, question, to, isSure, session }: Proposal): void {
    if (!ID.test(session.id)) throw new Error(`not the id of a session: ${session.id}`);
    const fields = {
      title: JSON.stringify(title),
      card,
      parent: "parent" in to ? to.parent : null,
      project: "project" in to ? to.project : null,
      sure: isSure ? "yes" : null,
      session: JSON.stringify(session.title),
      date: session.date,
      machine: session.machine,
      dir: shorten(session.cwd),
    };
    const front = Object.entries(fields).reduce(
      (text, [key, value]) => (value === null ? text : setFront(text, key, value)),
      "---\n---\n",
    );
    mkdirSync(dir, { recursive: true });
    replaceFile(dir, `${session.id}.md`, `${front}\n${question}\n`);
  }
  const leaveOut = (id: string, isOut: boolean): void =>
    change(id, (text) => setFront(text, LEFT_OUT, isOut ? "yes" : null));
  // Nothing to do when it isn't there.
  function withdraw(id: string): void {
    if (load().some(({ proposal }) => proposal.session.id === id)) remove(id);
  }
  return { load, write, leaveOut, remove: withdraw };
}
