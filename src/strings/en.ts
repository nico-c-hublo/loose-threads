// The English table: the reference, which gives the other languages their type. The mod uses this module too,
// and has no Node.
import type { Standing, Type } from "../card.ts";
import { uncapped } from "../plain.ts";
import type { Sync, WhoFiles, WhoTicks } from "../settings.ts";

// After what became of a step, for the tasks that it has to do.
const withIts = (tasks: number): string =>
  tasks === 0 ? "" : `, with its ${tasks === 1 ? "task" : `${tasks} tasks`}`;
const several = (count: number, one: string): string =>
  count === 1 ? `1 ${one}` : `${count} ${one}s`;
// After what became of a thread, for those under it.
const goingOn = (left: number): string =>
  left ? `, ${left === 1 ? "1 thread goes" : `${left} threads go`} on under it` : "";

const leftOver = (steps: number, tasks: number): string =>
  [steps && several(steps, "step"), tasks && several(tasks, "task")].filter(Boolean).join(" and ");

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
      aside: "Set aside",
    } satisfies Record<Standing, string>,
    standings: {
      waiting: "Waiting for your answer",
      active: "In progress",
      idea: "Ideas",
      paused: "Paused",
      done: "Done",
      aside: "Set aside",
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
    steps: "Steps",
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
    // What the folder of a card is on, and what to do about it. `now` is empty when it is on no branch.
    drift: {
      gone: "This thread's folder is gone: its sessions will open in another one.",
      unknown: (why: string) => `Can't tell which branch this thread's folder is on: ${why}`,
      now: (now: string, branch: string) =>
        `This thread's folder is on ${now || "no branch"}, but its work is on ${branch}. Switch branches before you go on, if ${branch} is still there.`,
      at: (now: string, branch: string, folder: string) =>
        `This thread's folder is on ${now || "no branch"}, but its work is on ${branch}, in ${folder}. Ask Claude to work there.`,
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
    // What is left over in a thread, and that it isn't done for that.
    left: leftOver,
    notDone: (left: string, now: string) => `Not done, as there is something left: ${left}. ${now}`,
    noRex: "Not in Rex: I can't open a tab.",
    notResumed: (why: string) => `${why}: session not resumed.`,
    already: (title: string) => `Already open: ${title}`,
    behind: (why: string) => `Rex didn't come to the front: ${why}`,
    notShown: (why: string) => `Rex didn't show the tab: ${why}`,
    notInRex: "This session is open, but not in Rex.",
    opening: "Opening the tab…",
    opened: (title: string) => `Opened in a tab: ${title}`,
    openedElsewhere: (title: string, folder: string) =>
      `Opened in ${folder}, as its own folder is gone: ${title}`,
    noTab: "Rex didn't open the tab, and doesn't say why. Go to Rex, then try again.",
    rexNotFound:
      "Rex isn't found from where the server of the notebook was started. If that is a terminal, stop it there with Ctrl-C, then run loose-threads web in a tab of Rex. If it starts by itself, run loose-threads web --install in a tab of Rex. No Rex yet? It is at superlogical.com/rex.",
    typed: "Typed into Claude's tab. Sending it is up to you.",
    notReady: "Claude wasn't ready: nothing was typed.",
    sent: (machine: string) => `Sent to Claude, on ${machine}.`,
    notStarted: (machine: string) =>
      `It didn't start. The log of the server, on ${machine}, says why.`,
    notOnCard: (machine: string) =>
      `Sent to Claude, but the card wasn't updated. The log of the server, on ${machine}, says why.`,
    // A session that a phone resumes in the app of Claude.
    notAtRest:
      "Claude is working in this session, or waits for an answer there. Try again once it has finished.",
    promptTaken:
      "Something is already written at the prompt of this session. Send it or erase it in Rex, then try again.",
    notInApp: (machine: string) =>
      `The session is open, but Claude's app didn't get it. Its tab in Rex, on ${machine}, says why.`,
    noFolder: (folder: string, machine: string) =>
      `The folder of this thread, “${folder}”, isn't on ${machine}.`,
    edited: "Card opened in a tab.",
    card: (title: string) => `Card ${title}`,
    pickUp: (path: string) => `Read the card ${path} and let's pick this up.`,
    goOn: (path: string, step: string) =>
      `Read the card ${path} and let's move on to the step “${step}”.`,
    stepOf: (path: string, step: string) => `It is the step “${step}” of the card ${path}.`,
    tasksOf: (tasks: string[]) => `Its open tasks: ${tasks.join("; ")}.`,
    failed: (why: string) => `That didn't work: ${why}`,
    notLinked: (title: string, why: string) =>
      `Tab opened, but the card “${title}” wasn't updated: ${why}`,
    settings: (why: string) => `Claude Code's settings can't be read: ${why}`,
    notSynced: (since: string, why: string) =>
      `Not synchronized with your other machines since ${since}: ${why}`,
    notRelayed: (since: string, why: string) =>
      `Which sessions are open on your other machines isn't known since ${since}: ${why}`,
    withoutRepository: (home: string) =>
      `${home} isn't a git repository: there is nothing to synchronize it with. The README of Loose threads says how to make it one.`,
  },
  // What the commands say, in a terminal.
  cli: {
    usage: (home: string) => `loose-threads                                  open the panel
loose-threads web                              open the notebook in the browser
loose-threads web --install | --uninstall      have its server start by itself when you log in, or no longer
loose-threads tree [PROJECT] [--json]          every thread, under its parent
loose-threads search WORDS [--json]            the cards that have these words
loose-threads show CARD [--json]               a card, and what is around it
loose-threads idea TITLE                       note an idea
loose-threads session CARD ID                  put a past session on a card
loose-threads move CARD --under CARD           put a card under another
loose-threads move CARD --project PROJECT      or at the root of a project; none for no project
loose-threads needs CARD CARD...               what must be done first, in full; none for nothing
loose-threads priority CARD 1|2|3|none         put a card first, or no longer
loose-threads type CARD build|bug|epic|none    something to make, to repair, an epic, or to find out
loose-threads sync                             exchange the cards with your other machines now

CARD and PROJECT: the name of the file, or any part of it or of the title that only one has.
Notebook: ${home}. It depends on the folder you are in.`,
    notebook: (home: string) => `Notebook: ${home}`,
    places: "[1] Priority",
    noProject: "No project",
    under: "Under it",
    needs: "Needs",
    neededBy: "Needed by",
    doneIn: "Done in",
    doneHere: "Done here",
    unknown: (name: string) => `nothing here is called “${name}”`,
    unknownProject: (name: string, folder: string) =>
      `no project is called “${name}”. A file in ${folder} makes one`,
    several: (name: string, ids: string[]) =>
      `“${name}” could be any of ${ids.length}: ${ids.slice(0, 8).join(", ")}${ids.length > 8 ? "…" : ""}`,
    noted: (title: string, path: string) => `Idea noted: “${title}”. ${path}`,
    joined: (session: string, date: string, title: string) =>
      `The session “${session}”, of ${date}, is now on “${title}”.`,
    noSession: (id: string) =>
      `no session of this notebook has the id “${id}”. Give all of it, or its first 8 characters at least`,
    onCard: (session: string, title: string) =>
      `the session “${session}” is already on “${title}”. A session is on one card only`,
    moved: (title: string, place: string) => `“${title}” is now in: ${place}`,
    waitsFor: (title: string, needs: string[]) =>
      needs.length
        ? `“${title}” needs: ${needs.map((need) => `“${need}”`).join(", ")}`
        : `“${title}” needs nothing.`,
    placed: (title: string, place: number | null, before: string | null) =>
      place === null
        ? `“${title}” is no longer a priority.`
        : `“${title}” is priority ${place}${before ? `, instead of “${before}”` : ""}.`,
    synced: "The notebook is synchronized.",
    typed: (title: string, type: Type | null) =>
      `“${title}” is ${{ build: "a build", bug: "a bug", epic: "an epic", none: "an exploration" }[type ?? "none"]}.`,
  },
  // What the web interface says, and the command that starts it. The rest is the panel's.
  web: {
    started: (address: string) => `The notebook is at ${address}. Ctrl-C stops it.`,
    already: (address: string) => `The notebook is open already, at ${address}.`,
    notBuilt: (folder: string) =>
      `the web interface isn't built. In ${folder}: pnpm install, then pnpm build`,
    oldBuild: (folder: string) =>
      `The web interface is older than its sources. To update it, in ${folder}: pnpm install, then pnpm build`,
    portTaken: (port: number) =>
      `port ${port} is taken. If it is by a loose-threads web in a terminal, stop it there with Ctrl-C and start again`,
    needsClaudeDir: (claudeDir: string, config: string) =>
      `this notebook uses the Claude Code of ${claudeDir} in this terminal only. The server needs it in ${config}: "claudeConfigDir": "${claudeDir}"`,
    installed: (address: string, log: string) =>
      `The notebook is at ${address}. Its server now starts by itself each time you log in. What goes wrong is in ${log}.`,
    uninstalled: "The server of the notebooks has stopped, and no longer starts by itself.",
    notStarted: (log: string) =>
      `the server was started, but it doesn't answer. The end of ${log} may say why`,
    silent: (log: string) =>
      `the server that starts by itself doesn't answer. The end of ${log} may say why. To install it again, with the PATH and the EDITOR of this terminal: loose-threads web --install`,
    // On Linux, unless the person has asked for more.
    endsWithSession:
      "On this machine, it stops once you have logged out. For it to go on: loginctl enable-linger",
    noBrowser: (why: string) => `The browser didn't open: ${why}`,
    sessions: (count: number) => (count === 1 ? "1 session" : `${count} sessions`),
    marks: "One mark for each day. The taller it is, the more sessions there were.",
    onDay: (day: string, sessions: string) => `${day}: ${sessions}`,
    // What the marks show, for those who don't see them. `last` is null when there was none.
    sessionsSince: (count: number, from: string, last: string | null) =>
      last === null
        ? `No session since ${from}`
        : `${several(count, "session")} since ${from}, the latest on ${last}`,
    // The zones of the page, for those who go from one to the next without seeing them.
    views: "Views",
    list: "List",
    above: "Above this thread",
    threadsOf: (project: string) => `Threads: ${project}`,
    emptyProject: "No thread here yet.",
    empty: "Nothing here yet",
    aboutThreads:
      "A thread is something that you find out or make with Claude Code, over one or several sessions. Its card says where you were, what Claude asks and what's left to do, so that you can pick it up weeks later.",
    howToFill: {
      off: "Or type `/thread` in a Claude Code session: it gets its card here.",
      ask: "Your new sessions will wait for you under “To review”.",
      auto: "Your new sessions will come here by themselves.",
    } satisfies Record<WhoFiles, string>,
    needsMod: "For that, the mod must be installed, as the README says.",
    // On the arrow of a thread, which is said with its title.
    fold: "Fold",
    unfold: "Unfold",
    howToDrag: "Press Enter, choose where with the arrows or Tab, then press Enter again.",
    below: (count: number) => (count === 1 ? "1 thread under it" : `${count} threads under it`),
    kinds: {
      busy: "Claude is working",
      epic: "Epic",
      dormant: "Dormant",
      complete: "Steps all done",
      claimed: "To confirm",
      sketched: "Card to look at",
    },
    type: "Type",
    types: { exploration: "Exploration", build: "Build", bug: "Bug", epic: "Epic" },
    unstarted: "Not started",
    toYou: (count: number) => `${count} for you`,
    // How many threads of a project are closed, of each sort.
    closed: (done: number, aside: number) =>
      [
        done > 0 && (done === 1 ? "1 done thread" : `${done} done threads`),
        aside > 0 &&
          (done
            ? `${aside} set aside`
            : `${aside} ${aside === 1 ? "thread" : "threads"} set aside`),
      ]
        .filter(Boolean)
        .join(", "),
    hideClosed: "Hide them",
    today: "today",
    search: "Search",
    settings: "Settings",
    thisNotebook: "This notebook",
    thisBrowser: "This browser",
    whose: (home: string, claudeDir: string) =>
      `Its cards are in ${home}. Its sessions are those of Claude Code in ${claudeDir}.`,
    welcome: "Welcome to your notebook",
    aboutNotebook:
      "It keeps a card for each thing that you explore with Claude Code, so that you can pick it up weeks later.",
    notSetUp:
      "Choose its settings to start. You can change them later, from the button at the top right.",
    start: "Start",
    name: "Name of this notebook",
    aboutName:
      "It is at the top of the page, in the tab of the browser and in the address of the page, to tell this notebook from your others. Empty: none.",
    needsLetter: "This name needs a letter or a digit.",
    language: "Language",
    machine: "Name of this machine",
    aboutMachine:
      "It is written on the sessions started here. Those that are on a card already keep the one they have.",
    needsName: "This machine needs a name.",
    save: "Save",
    claudeCommand: "Command that starts Claude Code",
    aboutClaudeCommand:
      "The name of a program, or of a function or an alias of your shell, without arguments. Empty: claude.",
    noArguments:
      "A name only, without arguments: make an alias of it, or write the command in config.json.",
    filing: "Filing of new sessions",
    whoFiles: { off: "Off", ask: "Claude proposes", auto: "Automatic" },
    aboutFiling: {
      off: "You put a session on a card yourself, with /thread. No model is called for that.",
      ask: (model: string) =>
        `${model} says where each one goes, and it waits for you under “To review”. It takes one call to ${model} or two for each new session.`,
      auto: (model: string) =>
        `${model} puts each one on a card. One that it isn't sure of waits for you under “To review”. It takes one call to ${model} or two for each new session.`,
    },
    filingModel: "Model that files them",
    aboutModels: {
      opus: "When it was tried, it was never both sure and wrong.",
      sonnet:
        "When it was tried, it was right as often as Opus, for half the price. Once, it was sure and wrong.",
      haiku:
        "It costs next to nothing. When it was tried, it was wrong one time out of nine, and sometimes sure of it.",
    },
    ticking: "Tasks that look done",
    whoTicks: { ask: "You confirm", auto: "Ticked when sure" },
    aboutTicking: {
      ask: "After each reply, Opus says what looks done, and it waits for you on the card.",
      auto: "After each reply, Opus ticks the tasks that it is sure of. Each stays on the card with the words that show it, and you see them again when you finish the thread. The other tasks and all the steps wait for you.",
    },
    // How right it was about a task when it was sure, by what the person said.
    tally: (right: number, wrong: number, inARow: number) =>
      right + wrong === 0
        ? "You haven't confirmed any that it was sure of yet."
        : wrong === 0
          ? `When it was sure, it was right ${right} times out of ${right}.`
          : `When it was sure, it was right ${right} times out of ${right + wrong}, and ${inARow} times since its last mistake.`,
    // What to make of it, by who ticks now. `isEnough` once it was right often enough to be left alone.
    adviceOnTicking: {
      ask: (isEnough: boolean): string =>
        isEnough
          ? "That is enough to let it tick, if you want."
          : "Wait for about 100 without a mistake before you let it tick.",
      auto: () => "If it makes mistakes, go back to “You confirm”.",
    } satisfies Record<WhoTicks, (isEnough: boolean) => string>,
    sync: "Synchronize with your other machines",
    syncs: { off: "No", on: "Yes" } satisfies Record<Sync, string>,
    aboutSync: {
      off: "The cards stay on this machine.",
      on: "Every minute, and after each reply, the cards go through the git repository of the notebook. When two machines changed the same card, what each did is kept. Of a passage that both wrote, the one of the machine that last changed the card stays, and the other is in the history of the repository.",
    } satisfies Record<Sync, string>,
    addressTaken: (host: string) =>
      `Another of your notebooks is at ${host} already: choose another name.`,
    notSaved: (why: string) => `The settings stay as they were: ${why}`,
    density: "Density",
    densities: { normal: "Normal", compact: "Compact" },
    resume: "Pick up",
    priorities: "Priorities",
    notPlaced: (why: string) => `The project went back to its place: ${why}`,
    // `asking` is how many of them have something that Claude asked.
    dormant: (count: number, asking: number) =>
      count === 1
        ? `1 dormant thread${asking ? ", with a question from Claude" : ""}`
        : `${count} dormant threads${asking ? `, ${asking} with a question from Claude` : ""}`,
    askedOn: (age: string) => `Question, ${age}`,
    more: (count: number) => `${count} more`,
    stepsDone: (done: number, count: number) => `${done} of ${count}`,
    aside: "Set aside",
    allDone: "All the steps are done",
    notChanged: (why: string) => `The card stays as it was: ${why}`,
    check: "Check what looks done",
    end: "Mark as done",
    pause: "Pause",
    setAside: "Set aside",
    // When the work was done in another thread, which the person then finds.
    doneElsewhere: "Done in another thread…",
    whereDone: (title: string) => `In which thread was “${title}” done?`,
    willBeDone: (isDone: boolean): string =>
      isDone
        ? "A link will lead to that thread."
        : "It will be marked as done, with a link to that thread.",
    isDoneIn: (title: string) => `It was done in “${title}”.`,
    nowDoneIn: (title: string, other: string, left: number) =>
      `“${title}” is done, in “${other}”${goingOn(left)}.`,
    thread: "A thread",
    threads: "Threads",
    noThread: "No thread has this name.",
    priority: "Priority",
    free: "Free",
    noPlace: "None",
    move: "Move elsewhere…",
    moveOne: (title: string) => `Move “${title}”`,
    isNow: (parent: string | null, project: string | null) =>
      parent !== null
        ? `It is under “${parent}”.`
        : project !== null
          ? `It is at the root of the project “${project}”.`
          : "It is in no project.",
    willFollow: (count: number) =>
      count > 1 ? `${count} threads will follow it.` : "1 thread will follow it.",
    threadOrProject: "A thread or a project",
    destinations: "Where to move it",
    withThread: "With a thread",
    atRoot: "At the root of a project",
    sameProject: "its project",
    noteUnder: "Note an idea under it…",
    // A session that a model wasn't sure of, and what the person makes of it.
    toReview: "To review",
    whereToFile: "Where does this session go?",
    goesOnWith: (isSure: boolean): string => (isSure ? "It goes on with" : "It may go on with"),
    isNew: (place: string, isSure: boolean) =>
      `${isSure ? "It is" : "It may be"} a new thread, ${uncapped(place)}.`,
    ranIn: (day: string, folder: string) => `Session of ${day}, in ${folder}.`,
    joinThis: "Add to this thread",
    makeThread: "Make it a thread",
    joinOne: (isOther: boolean): string =>
      isOther ? "Add to another thread…" : "Add to a thread…",
    whichThread: (title: string) => `Which thread does “${title}” go on with?`,
    willJoin: "The session will be on its card.",
    leaveOut: "Leave it out",
    ifLeftOut: "Left out, it goes on no card and won't be proposed again.",
    joined: (title: string) => `Session added to “${title}”.`,
    isThread: (title: string) => `“${title}” is a thread now.`,
    leftOut: (title: string) => `“${title}” is on no card, and won't be proposed again.`,
    noProposal: "This session no longer waits for you.",
    notFiled: (why: string) => `The session stays where it was: ${why}`,
    note: "Note an idea",
    noteThis: (title: string) => `Note the idea “${title}”`,
    noteIt: "Note",
    // Where it goes: under a thread, or at the root of a project, or of none.
    goesTo: (isUnder: boolean, name: string | null) =>
      name === null
        ? "In no project"
        : isUnder
          ? `Under “${name}”`
          : `At the root of the project “${name}”`,
    noted: (isUnder: boolean, name: string | null) =>
      name === null
        ? "Idea noted, in no project."
        : isUnder
          ? `Idea noted under “${name}”.`
          : `Idea noted at the root of the project “${name}”.`,
    // Where a note was to go is gone.
    notedApart: "What it was for is no longer there: it is among the notes to sort.",
    noteChanged: "This note is no longer as you saw it: nothing was changed.",
    notNoted: (why: string) => `The idea wasn't noted: ${why}`,
    rootOf: (project: string) => `At the root of the project “${project}”`,
    dropForRoot: "drop here for the root",
    andBelow: (count: number) => `and ${count} below`,
    noDestination: "No thread nor project has this name.",
    reordered: (title: string) => `“${title}” has its new place.`,
    // A thread beside another that it waits for, or that waits for it.
    linked: {
      after: (title: string, other: string) => `“${title}” now comes after “${other}”.`,
      before: (title: string, other: string) => `“${title}” now comes before “${other}”.`,
    },
    attached: (title: string, other: string) => `“${title}” is now a note of “${other}”.`,
    // What Claude would write on a card that was only noted, and what the person makes of it.
    sketch: "Have Claude put the card in order",
    sketching: "Claude is putting the card in order",
    sketched: "Card proposed by Claude",
    notOnCard: "Nothing of it is on the card until you keep it.",
    threadsUnder: "Threads to put under it",
    dropOne: (name: string) => `Leave out “${name}”`,
    takeOne: (name: string) => `Take “${name}” back`,
    keepSketch: "Keep this card",
    otherwise: "Ask for something else",
    wish: "What has to change?",
    askAgain: "Ask Claude",
    leaveSketch: "Keep my note alone",
    sketchKept: (title: string, under: number) =>
      `The card “${title}” is written${under ? `, with ${under === 1 ? "1 idea" : `${under} ideas`} under it` : ""}.`,
    sketchLeft: (title: string) => `“${title}” keeps your note alone.`,
    sketchFailed: "Claude couldn't put the card in order.",
    tryAgain: "Try again",
    stopSketch: "Stop",
    hasPlan: "it has steps already, or is over",
    otherSketch: "there is another proposal by now",
    isAfter: (titles: string[]) => `After ${titles.map((one) => `“${one}”`).join(", ")}`,
    // What the person can say of two threads, once one was dropped on the other. The second words say what it does.
    whichLink: "How are they linked?",
    linking: (title: string, other: string) => `“${title}”, with “${other}”`,
    links: {
      part: ["It is a part of it", "It goes under it"],
      after: ["It comes after", "It waits for the other to be done"],
      before: ["It comes before", "The other waits for it to be done"],
      same: ["It is the same work", "It is done, in the other"],
      note: ["It is a note about it", "It goes on its card, and the idea leaves"],
    } satisfies Record<string, [string, string]>,
    movedUnder: (title: string, parent: string) => `“${title}” is now under “${parent}”.`,
    movedToRoot: (title: string, project: string | null) =>
      project === null
        ? `“${title}” is no longer in a project.`
        : `“${title}” is now at the root of the project “${project}”.`,
    begin: "Put in progress",
    goOn: "Put back in progress",
    // `left` is how many threads under it aren't closed.
    now: {
      active: (title: string, _left: number, wasIdea: boolean) =>
        `“${title}” is in progress${wasIdea ? "" : " again"}.`,
      paused: (title: string, left: number) => `“${title}” is paused${goingOn(left)}.`,
      done: (title: string, left: number) => `“${title}” is done${goingOn(left)}.`,
      aside: (title: string, left: number) => `“${title}” is set aside${goingOn(left)}.`,
    },
    undo: "Undo",
    undone: "It is as it was before.",
    notUndone: (why: string) => `This can't be undone: ${why}`,
    tooLate: "It is too late to undo this.",
    ticked: (task: string) => `Ticked: ${task}`,
    // What a model says of a step or of a task, and what the person makes of it.
    looksDone: (isSure: boolean): string => (isSure ? "Looks done" : "May be done"),
    looksAside: "May no longer matter",
    tickedAlone: "Ticked by Claude",
    alsoTicked: "To check before you finish",
    toCheck: (missing: string) => `To check: ${missing}`,
    // At the top of the card, how much of it looks done, in the words of what is left over.
    lookDone: (steps: number, tasks: number) =>
      `${leftOver(steps, tasks)} ${steps + tasks === 1 ? "looks" : "look"} done`,
    isRight: "Done",
    notYet: "Not yet",
    stillMatters: "Keep it",
    isRefused: (name: string) => `Still to do: ${name}`,
    // What is left over in a thread or in a step that is to be done. `left` is a count of steps and of tasks.
    finish: (title: string) => `Finish “${title}”`,
    remains: (title: string) => `What is left of “${title}”`,
    leftOver: (left: string) =>
      `Left over: ${left}. Tick what is done, set aside or put elsewhere the rest.`,
    nothingLeft: "Nothing is left over.",
    onceNothingLeft: "You can once nothing is left over.",
    endStep: "Mark the step as done",
    putAside: "Set aside",
    outOfPlan: "Take out of the plan",
    // `count` is how many tasks a step has to do, which go with it.
    isAside: (name: string, count: number) => `“${name}” is set aside${withIts(count)}.`,
    putBack: "To do again",
    isBack: (name: string) => `“${name}” is to do again.`,
    isApart: (step: string) => `“${step}” is no longer in the plan. Its thread goes on.`,
    doneButLeft: (left: string) => `Done, but there is something left: ${left}.`,
    settleLeft: "Settle",
    stillLeft: (left: string) => `Left over: ${left}`,
    doneWithLeft: (count: number) =>
      count === 1
        ? "1 thread is done with something left"
        : `${count} threads are done with something left`,
    // Where a task goes: in a step, null for none, or on the card of another thread.
    taskMoved: (task: string, step: string | null) =>
      step === null ? `“${task}” is in no step now.` : `“${task}” is now in the step “${step}”.`,
    taskGiven: (task: string, thread: string) => `“${task}” is now a task of “${thread}”.`,
    taskIsIn: (step: string | null) =>
      step === null ? "It is in no step." : `It is in the step “${step}”.`,
    noStep: "In no step",
    inThisThread: "In this thread",
    inAnotherThread: "In another thread",
    stepOrThread: "A step or a thread",
    noStepNorThread: "No step nor thread has this name.",
    intoStep: (step: string) => `In the step “${step}”`,
    // `count` is how many tasks it has to do.
    // `isApart` when the plan no longer waits for it.
    stepIsThread: (step: string, count: number, isApart: boolean) =>
      `“${step}” is a thread ${isApart ? "of its own " : ""}now${withIts(count)}.`,
    fewer: "Fewer",
    projects: "Projects",
    results: (count: number) => (count === 1 ? "1 thread" : `${count} threads`),
    chooseThread: "Choose a thread to see where it is.",
    goTo: "Go to the session",
    folder: "Folder",
    resumeLatest: "Resume the latest session",
    goToOne: "Go to it",
    resumeOne: "Resume",
    isOpen: "Open",
    working: "Claude is working",
    isOpenOn: (machine: string) => `Open on ${machine}`,
    workingOn: (machine: string) => `On ${machine}, Claude is working`,
    waits: (days: number) =>
      days <= 0
        ? "Waiting for your answer"
        : days === 1
          ? "Waiting since yesterday"
          : `Waiting for ${days} days`,
    newSession: "New session",
    next: "New session for this step",
    goToStep: "Go to the session of this step",
    forStep: (step: string) => `Step: ${step}`,
    others: "More actions",
    edit: "Open the card in the editor",
    latest: (why: string) => `Latest session: ${uncapped(why)}`,
    under: "Threads under it",
    noAnswer: "The notebook's server doesn't answer.",
    lost: "The notebook's server has stopped. If it doesn't come back by itself: loose-threads web",
    notThisOne:
      "Another notebook is at this address now, and nothing has changed. Reload the page.",
    notThere: "This session is no longer on the card.",
    noCard: "This card is no longer in the notebook.",
  },
  // What only the page of the phone says.
  phone: {
    offline: "Offline",
    reconnect: "Sign in",
    expired: "Signed out: sign in again",
    newer: "New version",
    takeNewer: "A new version is there: load it now",
    isNewer: "The app has been updated",
    unsent: "Waiting",
    // For those who listen to the page: the others see a clock and a number.
    countUnsent: (count: number) => (count === 1 ? "1 note waiting" : `${count} notes waiting`),
    sent: (count: number) => (count === 1 ? "Sent" : `${count} sent`),
    noted: "Noted",
    noteHere: "Note something on it",
    changeNote: "Change this note",
    change: "Change",
    remove: "Remove",
    changed: "Changed",
    removed: "Removed",
    hasGone: "This note has just been sent: change it from where it is now.",
    nothingYet: "Nothing is on this phone yet. It needs the network once.",
    note: "Note",
    yourNote: "Your note",
    // What is noted, and what the field says before anything is.
    whatItIs: "What it is",
    kinds: { idea: "Idea", bug: "Bug", epic: "Epic", note: "Note" },
    placeholders: {
      idea: "An idea…\nThe details, if you have some",
      bug: "What goes wrong…\nWhen it does, and what you expected",
      epic: "The broad question…\nWhat is a part of it, as it comes to you",
      note: "A note…",
    },
    putsInOrder: "Claude puts the card in order",
    notedToSketch: "Noted. Claude is putting the card in order",
    underThread: "Under a thread",
    inProject: "In a project",
    whereTo: "Where does it go?",
    sort: "Put in its place",
    toSort: "Notes to sort",
    latest: "Your latest notes",
    notes: "Notes",
    onCard: "On a card",
    asIdea: "As a new idea",
    nothingCalled: "Nothing has this name.",
    session: "Latest session",
    ticked: "Ticked",
    countDone: (count: number) => `${count} done`,
    changeThread: "Change this thread",
    menu: "Menu",
    // The sessions that are open now. `minutes` is how long it has been so.
    sessions: "Sessions",
    groups: {
      yours: "Waiting for your answer",
      busy: "Claude is working",
      rests: "Open, at rest",
    },
    forSome: (minutes: number) =>
      minutes < 1
        ? "just now"
        : minutes < 60
          ? `for ${minutes} min`
          : minutes < 48 * 60
            ? `for ${Math.round(minutes / 60)} h`
            : `for ${Math.round(minutes / 1440)} days`,
    onNoCard: "On no card",
    withoutApp: "Without Remote Control",
    unnamed: "A session without a name",
    noSession: "No session is open.",
    countBusy: (count: number) => `Claude is working in ${count}`,
    howToArrange: "Hold a thread for a moment, then move it to put it elsewhere.",
    nudge: { up: "Move up", down: "Move down" },
    openCard: "Open the card",
    nothingFound: (query: string) => `No thread has “${query}”.`,
    // A session that starts from the phone, and what Claude is sent.
    startOn: (machine: string) => `Start on ${machine}`,
    yourPrompt: "Your message to Claude",
    preparing: "One moment…",
    proposed: "Back to the proposed text",
    send: "Send",
    sending: "Sending…",
    notSent: "No answer. Send it again as it is: it won't start twice.",
    starting: (machine: string) => `Claude is starting on ${machine}…`,
    maybeAsks: (machine: string) =>
      `Still nothing? Claude may be asking there whether you trust the folder. Answer it in Rex, on ${machine}.`,
    openInApp: "Open in Claude",
    resumeInApp: "Resume in Claude",
    notInApp: (machine: string) => `A session is open on ${machine}, without Remote Control.`,
  },
  // What the mod says, inside Claude Code.
  mod: {
    onCard: (title: string) => `Thread: ${title}`,
    late: (title: string) =>
      `the card “${title}” could not be updated; the next reply will try again`,
    notRead: (title: string) =>
      `what this reply finished on the card “${title}” could not be found`,
    failed: (why: string) => `Loose threads: ${why}`,
    notFiled: (why: string) =>
      `this session could not be put on a card: ${why}. /thread puts it on one`,
    which: "Which thread is this session part of?",
    header: "Thread",
    fresh: (title: string) => `New: ${title}`,
    join: (title: string) => `Add to: ${title}`,
    notNow: "Not now",
    kept: (title: string, path: string) =>
      `This session is on the card “${title}”, updated after each reply. ${path}`,
    created: (title: string, path: string) =>
      `This session is on a new card, “${title}”, updated after each reply. ${path}`,
    left: (title: string) => `It is no longer on “${title}”.`,
    elsewhere: "To put it on another: /thread <title>",
    notKept: "This session is on no card.",
    mismatched:
      "This session runs in one notebook's folder with the other's Claude: it stays off both.",
    nothing: "Nothing to keep yet. Give a title: /thread <title>",
    // What the tools answer to Claude, which the person sees too.
    added: (title: string) => `Added to the card “${title}”.`,
    already: (title: string, those: string[]) =>
      `On the card “${title}” already: ${those.join("; ")}.`,
    corrected: (title: string) => `The card “${title}” is corrected.`,
    // What the person is asked before something is ticked, set aside or finished, and what becomes of it.
    agree: {
      header: "Card",
      step: (name: string) => `Step: ${name}`,
      task: (name: string, step: string | null) =>
        step === null ? `Task: ${name}` : `Task: ${name} (${step})`,
      left: (steps: number, tasks: number) =>
        `Set aside with it, though still to do: ${leftOver(steps, tasks)}.`,
      question(title: string, as: "done" | "aside", count: number, thread: boolean): string {
        const them = count === 1 ? "this" : `these ${count}`;
        if (!count)
          return as === "done"
            ? `Mark the thread “${title}” as done?`
            : `Set the thread “${title}” aside?`;
        if (thread)
          return as === "done"
            ? `Tick ${them}, then mark the thread “${title}” as done?`
            : `Set ${them} aside, and the thread “${title}” with it?`;
        return as === "done"
          ? `Tick ${them} on the card “${title}”?`
          : `Set ${them} aside on the card “${title}”?`;
      },
      yes: "Yes",
      no: "No",
      agreed: (title: string) => `The person agreed: it is written on the card “${title}”.`,
      refused: (title: string) =>
        `The person didn't agree: nothing has changed on the card “${title}”.`,
      tooLong: (length: number, longest: number) =>
        `The person wasn't asked, and nothing has changed on the card: the question would have ${length} characters, and ${longest} is the most. Close fewer things at a time, the tasks of a step before the step, or say why in fewer words.`,
      notAsked: (title: string, why: string) =>
        `The person couldn't be asked, and nothing has changed on the card “${title}”: ${why}`,
      instead: (words: string) =>
        `Nothing has changed on the card. The person answered: “${words}”`,
      nobody:
        "Only the person can agree to this, and nobody is at the prompt: nothing has changed.",
    },
  },
};
export type Strings = typeof en;
