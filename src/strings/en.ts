// The English table: the reference, which gives the other languages their type. The mod uses this module too,
// and has no Node.
import type { Standing } from "../card.ts";

export const en = {
  // What the panel says.
  panel: {
    locale: "en-GB",
    // Where one thread stands, and the title of the list of those that stand there.
    standing: {
      waiting: "Waiting for your answer",
      active: "In progress",
      idea: "Idea",
      paused: "Paused",
      done: "Done",
    } satisfies Record<Standing, string>,
    standings: {
      waiting: "Waiting for your answer",
      active: "In progress",
      idea: "Ideas",
      paused: "Paused",
      done: "Done",
    } satisfies Record<Standing, string>,
    waiting: (count: number) => (count ? `${count} waiting for you` : "Nothing waiting"),
    age: (days: number) =>
      days <= 0
        ? "today"
        : days === 1
          ? "yesterday"
          : days < 60
            ? `${days} days ago`
            : `${Math.round(days / 30)} months ago`,
    where: "Where I was",
    asks: "Claude asks",
    todo: "To do",
    blocked: "Blocked by",
    question: "Question",
    known: "What we know",
    sessions: "Sessions",
    empty: "Nothing here yet. Press n to note an idea.",
    back: "Back",
    hint: "What do you remember? One word is enough",
    noMatch: "Nothing about this here.",
    noteIt: (query: string) => `Note the idea “${query}”`,
    // Why a session can't be resumed here. `machine` is the one it ran on.
    why: {
      outside: () => "Belongs to another notebook",
      elsewhere: (machine: string) => `Resume it on ${machine}`,
      deleted: () => "No transcript",
    },
    until: (day: string) => `Deleted around ${day}`,
    drift: {
      gone: "This folder is gone.",
      unknown: (why: string) => `Can't tell which branch this folder is on: ${why}`,
      now: (now: string, branch: string) =>
        `This folder is on ${now || "no branch"}, not ${branch}.`,
      at: (branch: string, folder: string) => `${branch} is in ${folder}.`,
    },
    resume: "Resume",
    start: "Start",
    restart: "Start again",
    reply: "Reply",
    status: "Status",
    edit: "Edit",
    open: "Card",
    choose: "Choose",
    find: "Search",
    idea: "Idea",
    quit: "Quit",
    close: "Close",
    note: "Note",
    prepare: "Prepare",
    cancel: "Cancel",
    ideaField: "Idea",
    replyField: "Reply",
    noted: "Idea noted.",
    noRex: "Not in Rex: I can't open a tab.",
    notResumed: (why: string) => `${why}: session not resumed.`,
    already: (title: string) => `Already open: ${title}`,
    opening: "Opening the tab…",
    opened: (title: string) => `Opened in a tab: ${title}`,
    noTab: "Rex didn't open the tab.",
    typed: "Typed into Claude's tab. Sending it is up to you.",
    notReady: "Claude wasn't ready: nothing was typed.",
    edited: "Card opened in a tab.",
    card: (title: string) => `Card ${title}`,
    pickUp: (path: string) => `Read the card ${path} and let's pick this up.`,
    failed: (why: string) => `That didn't work: ${why}`,
    notLinked: (title: string, why: string) =>
      `Tab opened, but the card “${title}” wasn't updated: ${why}`,
    settings: (why: string) => `Claude Code's settings can't be read: ${why}`,
  },
  // What the mod says, inside Claude Code.
  mod: {
    onCard: (title: string) => `Thread: ${title}`,
    late: (title: string) =>
      `the card “${title}” could not be updated; the next reply will try again`,
    failed: (why: string) => `Loose threads: ${why}`,
    which: "Which thread is this session part of?",
    header: "Thread",
    fresh: (title: string) => `New: ${title}`,
    join: (title: string) => `Add to: ${title}`,
    notNow: "Not now",
    kept: (title: string, path: string) =>
      `This session is on the card “${title}”, updated after each reply. ${path}`,
    notKept: "This session is on no card.",
    mismatched:
      "This session runs in one notebook's folder with the other's Claude: it stays off both.",
    nothing: "Nothing to keep yet. Give a title: /thread <title>",
  },
};
export type Strings = typeof en;
