# Loose threads

A notebook of the things you explore with Claude Code. One Markdown card per thread says where you
were, what Claude asked and what's left to do; one key picks the thread up again in a Rex tab.

    node /path/to/loose-threads/bin/loose-threads.js

Needs Node 26 or later, [Rex](https://www.superlogical.com/rex) and Claude Code. No other dependency, except to
build the web interface.

| Key     |                                                                                                                                   |
| ------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `⏎`     | Go to the session where it's open, or resume the latest. For an idea, or if the transcript is gone, start one, linked to the card |
| `e`     | Reply to what Claude asked                                                                                                        |
| `/`     | Search. If nothing fits, `⏎` notes what you typed as an idea                                                                      |
| `n`     | Note an idea                                                                                                                      |
| `s`     | Next status: in progress, paused, done unless something is left over                                                              |
| `o`     | Open the card in `$EDITOR`                                                                                                        |
| `→` `←` | Open and close the card on a narrow screen                                                                                        |

What's meant for Claude is typed into its prompt and never sent: that stays up to you. Only [from a phone](#start-a-session-from-there)
do you send it on the page, once you have read it.

To show the right tab, Rex must let itself be driven: turn on Remote Control in its settings, where it is off by
default. When it refuses, the panel and the page say so.

A session that is open in another terminal than Rex is left there: it isn't opened a second time. One whose
folder is gone, such as a worktree that was removed, is resumed in the folder of its card or its project. One whose
tab you have just closed is resumed too, although Rex lets it go on for a minute in case you want the tab back.

Text you paste goes into the field you're typing in, on one line. With no field open, it does nothing.

## In the browser

    loose-threads web

It opens the page of the notebook of the folder you are in, and starts the server before that if it isn't running; Ctrl-C
stops it. Start it in a tab of Rex: another terminal may not find the `rex` command, and the page can't open a session without it.
What changes in the notebook shows at once. When the server has stopped, the page says so at the top, and its signs lose their
colors.

    loose-threads web --install

The server then starts by itself each time you log in, on macOS and on a Linux that has systemd, and no terminal has to stay open. Run it once, in a tab of
Rex, whose `PATH` and `EDITOR` it keeps: run it again if they change, or if this repository moves. It comes back after a
crash, and starts on the new code after a `pnpm build`. What goes wrong is in `~/Library/Logs/loose-threads.log` or,
on Linux, in `journalctl --user -u loose-threads.service`:
`loose-threads web` says so when it doesn't answer, and leaves it as it is.
`loose-threads web --uninstall` stops it, for all the notebooks.

There is one server for all your notebooks, on port 4390, and the address says which one you see: a notebook that is named
“Work” is at `http://work.localhost:4390`. Without a name, the address has that of its folder, or `loose-threads` for the
default notebook. `loose-threads web`, with or without `--install`, adds the notebook of the folder you are in; to take one
away, remove its line from `~/.config/loose-threads/notebooks`. That line is a folder of the notebook, `~` for the default one:
a session starts there when nothing on its card says where, so write another folder if it suits you better.

- The name of the notebook, if it has one, is at the top of the page and in the title of the tab, with its icon: put an `icon.svg`
  beside its `config.json`. Change the name in the settings, and the page goes to its new address by itself.

- It opens on “Projects”: a line for each, with whether Claude is working there and how many threads are yours to move, then a
  mark for each day of the last six weeks at most, the taller the more sessions there were, and at the end the thread to go back
  to, with what it is at: one that is yours to move if there is any, those of the three places first. A click on that one opens it. Drag a project to put it where it matters to
  you; with the keyboard, go to its handle with `→`, then `⏎`, the arrows and `⏎` again. A click on its name opens its threads,
  each under its parent, at the one to go back to. In a narrow window, or once you zoom in, the marks leave and that thread is under the name.
- “Pick up” has the three places, then, for each project, in the same order, the threads that wait for your answer or
  whose steps are all done, or in which something looks done, in yellow, and those that Claude is working on, in blue, the latest first,
  then the sessions to review. Behind “2 more” is never the question that has waited the longest. Each says
  what it is at, and since when it waits for your answer. In the three places, one that waits for nobody has neither color. The
  dormant ones are behind a link, which says in how many of them Claude asked something. The number beside “Pick up”, and in the
  title of the tab, is that of the threads that are yours to move and of the sessions to review. The one in the title follows within
  15 seconds when the tab is hidden, or a minute once it has been for long: the browser slows it down.
- “To review” has the new sessions that wait for you to say where they go: those that the model wasn't sure of, or all of them
  if `filing` is `ask`. Choose one: it says what the session is about, the thread it may go on with, or where a new one would go. Add it to that thread, or to another, make it a thread, or leave it
  out: it is then on no card, and doesn't come back. The next one takes its place.
- On the right, all that is on the card of the thread that is chosen. First what it is at, what Claude asks, after the sign of
  a question, or else what started the thread, a button, where you were and what blocks. Then the steps and the tasks, those
  that are done too, what is known, the sessions, each with a link to go back to it, the threads around it and its folder. It
  scrolls by itself, and the title and the button stay at the top.
- The button goes to the tab of the session that is open, or resumes the latest, and Rex comes to the front. It is a plain link once the
  thread is done or set aside. For an idea, or
  if no session can be resumed, it starts one on the card, in its folder, with a prompt that is ready and that you send.
- When the thread has steps, its card shows them all, with what says when each is done and its tasks. Those of a step that is
  done are behind their count, after its name. The name of a step that
  became a thread leads to it. In the tree, a small line under its title says how far it is, and the
  name of its step.
- “New session for this step” starts one for the step that the thread is at, which is named under the button. Its prompt names the card and the step,
  with what says when it is done and its open tasks: read it, and send it. A step that became a thread is started from the
  card of that thread, and its prompt names both cards; if a session is open there already, the button says “Go to the session of this step”. When a session of the
  thread is open, going to it comes first. When Claude asks something, so does resuming the latest one, where it was asked.
- The three dots hold what is rarer: “New session”, unless a button beside them starts one on this card already, and “Open the card in the editor”,
  the one that `$EDITOR` names, in a Rex tab. Then what you decide about the thread, under “Status” when there is much to choose from: pause
  it, mark it as done, set it aside if you give up on it, or put it back in progress, which dates it from today. The threads under it stay as they
  are. “Priority” shows the three places and the thread that has each: choose one, and this thread takes it.
- “Done in another thread…”, there too, is for a thread whose work went on in another one, as an idea that became a part
  of something larger. Choose that one: this thread is done, and each of the two cards links to the other. A thread that
  is done already can say it later. Put back in progress, it no longer does.
- “Type”, there too, says what the thread is for: an exploration, which has something to find out, a build, something to make, a
  bug, something that doesn't work as it should, or an epic, a broad question for others under it to answer. An idea can have one
  too, and a bug that nothing was done about yet is “not started”. An epic
  keeps its sessions, and Claude still keeps its card up to date. A thread that has
  others under it and no session of its own is one already, whatever you choose: “Type” isn't there.
- “Move elsewhere…”, there too, asks where to put the thread: at the root of a project or, once you type a part of a
  title, with another thread. Those that are under it follow.
- In a project, you can also drag a thread. Between two others, it takes that place: the order is yours, and a new thread comes
  first. On the name of the project, it goes to its root. With the keyboard, go to its handle with `→`, then `⏎`, the arrows or
  `Tab`, and `⏎` again.
- Dropped on another thread, or moved with one, a window asks what link there is between them: it is a part of the other, and goes
  under it; it comes after it, or before it, and one then waits until the other is done; it is the same work, which the other thread
  goes on with; or, for an idea that is only a note, it goes on the card of the other. Only those that make sense are there. A thread
  that waits for another says “After” and its title, in the tree, until that one is done.
- Note an idea where it belongs: under a thread from its three dots, or at the root of a project from the link under its
  tree. Say whether it is a bug or an epic, if it is. It only takes a title, and the page stays on the thread you were on. From the
  search, when nothing fits, `⏎` notes what you typed, in the project you are in.
- “Have Claude put the card in order”, in the three dots, is for a thread that has no steps yet: [it proposes them](#a-card-that-claude-puts-in-order).
- Drag a task by its handle, on its left, to put it before another, in its step or in another one, on the name of a step,
  or on a thread of the list to give it to that one. Its text can be selected and copied. With the keyboard, the space bar
  ticks the task that you are on: go to its handle with `→`, then `⏎`, the arrows or `Tab`, and `⏎` again. The arrow after
  its text asks where to put it: in another step, in none, or in a thread that you find by a part of its title. Neither a
  step that is done nor a thread that is done or set aside takes one.
- The branch after the name of a step makes it a thread, under the one of its plan. Its tasks go with it, on the new card,
  and what says when it is done stays in the plan. It is an idea until you start a session from it.
- What you set aside stays on the card, struck through: a task with the others, a step under the plan, with what it had to do. The
  arrow after its name puts it back to do, where it was.
- Nothing is done with something left over. When you mark as done a thread that has steps or tasks to do, or tick a step
  that has tasks, a window lists them: tick each one, set it aside, or put it elsewhere, then finish. There, a step can
  also become a thread that the plan no longer waits for, and one that is a thread already can leave the plan. The threads
  under it aren't left over. You can pause a thread or set it aside at any time.
- A thread that is done with something left over, because it was done before that, or because you or Claude wrote on its
  card since, says so. They are behind a link at the end of “Pick up”.
- What looks done after a reply says so, under the step or the task, with the words of Claude that show it, and what may be
  missing. “Done” ticks it. “Not yet” leaves it to do. A task that may no longer matter asks whether to set it aside. Until
  you answer, nothing changes on the card, and the thread is “to confirm”: the top of the card says how many there are, and
  the button leads to the first one. When something else comes first, as a question from Claude, that count is the link that leads there.
- “Undo” takes back a change of status, of priority or of place, an idea, a step that became a thread, or what you said
  of a session to review or of what looks done, for a few seconds, and for as long as the pointer or the keyboard is on
  the message, unless the lines at the top of the card have changed since, or, for a session, a task or a step, anything
  on the card.
- A click on the box of a step or of a task ticks it on the card, and a second one unticks it. A step that became a
  thread is done when that thread is, and leaves the plan if that thread is set aside. Once they are all done, the button
  says “Mark as done”: a thread is never done by itself.
- In a project, the sign of a thread says what it is: an epic, a broad question that the threads under it answer, an
  idea, one that waits for your answer, whose steps are all done, in which something looks done, whose card Claude proposes, that Claude is working on, that is in progress,
  dormant, paused, done or set aside. An epic that waits for your answer, whose steps are all done, or in which something looks done, has that sign
  instead, as any other thread. A build is a square, a bug a diamond, an exploration a circle, and while it is in progress a thread
  has the icon that its type has in the menu. The signs that say whose move it is are named above
  the threads, with those of a build, of a bug and of an epic, and stay in sight as you scroll; the others are named under the pointer. The arrows
  go from one thread to the next, `→` and `←` unfold and fold, and `⏎` goes to the button of the one that is chosen. Those that are done or set aside
  are behind a link, except the one that is chosen.
- A branch where everything is dormant or paused is folded when you open the project, and from then on only you fold and
  unfold. One that is folded says how many threads are in it, in yellow when one of them waits for your answer.
- What moves says what has changed: a ring leaves the sign of a thread that becomes yours to move, and the part of a
  card that Claude has just written lights up. An arc goes around the sign of a thread for as long as Claude is working on
  it. If you ask your system for less motion, only the colors change.
- `/` goes to the search, which shows the first thread that it finds: those that have the word on its own, then at the start of
  another one, come first. `↓` and `↑` go through the others, `⏎` goes to the button of the one that shows, and `Esc` leaves the search
  with that one still on show.
- The button at the top right opens the settings. Those of the notebook go in its `config.json`, as below: the
  name of the notebook, the language, the name of the machine, what starts Claude Code, who puts a new session on a card, and
  with which model, who ticks a task that looks done, and whether the cards go to your other machines.
  A change counts at once, here as in the file, and one that can't be kept says why, under it. That of this browser is the density: “Compact” takes away some of the room
  around things, for more threads at once, and nothing gets smaller. To read from a distance, zoom in the browser.
- A notebook whose settings you haven't chosen yet says what it is for, then asks for its settings, in the language of your browser. Nothing is
  written until you choose “Start”: close the window, and it asks again the next time.
- A notebook that has no thread yet says what one is, and how to get one there: note an idea, which
  then shows, or start from a session.

The page is built from `web/`, once and after each update: `pnpm install`, then `pnpm build`. The command says
when it wasn't.

The server can open sessions, so it is careful about who asks. It listens on 127.0.0.1 only; it refuses any host name
but those of your notebooks, so `localhost` and `127.0.0.1` too, and any request to open or change something that
another site makes. A page only reaches its own notebook: for the server, that of another one is another site.

It takes the ids of cards, of a session and of a project, the settings, and six texts: the name of the notebook, that of the
machine, the title of an idea, a note, what you want otherwise in a card that Claude proposes, each 5000 letters long at most, and the
command that starts Claude Code. There is a seventh if you let a phone start sessions, as below: what Claude is sent. Each name is 40 letters long at most, and only written in
`config.json` and, for that of the machine, on the sessions started here. The server puts the title on one line, without control characters and
200 letters long at most, and only writes it on a card. It reaches Claude as any title does: in a prompt that you send
yourself, and among the titles of your cards that Haiku reads when you type `/thread`. The command is the name of a
program, a function or an alias, 40 letters long at most: letters, digits, `.`, `_` and `-`. It never takes a path, an
argument, nor anything else that a shell would read. The page also names steps and tasks: such a name only says which
one of the card is meant, and does nothing when the card has none.

What the page changes in the notebook is the order of the projects and of the threads, what you tick, set aside or put back, what you say of what looks done and of the cards that Claude proposes, the status of a thread, in
which other it was done, whether it is an epic, the three places, where a thread is in the tree, which one it waits for, where a task is, the
steps that become threads, the ideas and the notes that you write, change or remove, the card of a session to review, and the settings. The only card it
can delete is one that it has just made, when you undo it and nothing was written on it since, or an idea that is only a note,
once it is on another card.

## A card that Claude puts in order

What you note in a hurry is a line or two. Claude can make a card of it: what started the thread, the steps and their tasks or, for an
epic, the threads to put under it. Ask for it from the menu of a thread that has no steps, or as you note it from a phone.

- It works in the background: no tab opens, and there is no session to go back to. An arc goes around the sign of the thread
  meanwhile, and you can stop it from its card. One card at a time: the next ones wait.
- What it proposes is on the page alone, in a box of dashes, until you say: “Keep this card” writes it, without the steps that you
  have left out. “Ask for something else” takes a few words, and Claude does it again. “Keep my note alone” takes the proposal
  away. Whichever you choose, what you noted stays as you wrote it, and “Undo” takes the choice back.
- What the card says already isn't proposed: its question, if it has one, nor its type. The threads that go under an epic are ideas.
- Claude is given the card, its project, the titles of the threads beside it, and can read the files of the folder of the thread, or
  of its project, on the computer that has the server. It can change nothing there, run no command, reach no address and read no file
  out of that folder. It doesn't have your own settings of Claude Code, nor your mods. Files named `.env` are closed to it: a
  key that is written in another one isn't. When no folder is there, it only has the card.
- Each time is a call to Opus on your Claude plan, which takes about ten seconds on a small project and is stopped after five minutes.
  When it fails, the card says so, and can ask again.
- What it proposes is kept in `sketches/`, beside `threads/`, one file for each card, and goes to your other machines.

## On a phone

At `/phone/`, after the address of a notebook, is a page made for a phone: try it at `http://work.localhost:4390/phone/`. It
opens on what to pick up, or on the sessions or the projects if that is where you last were, and its menu stays at the bottom.

- “Note” is there for what comes to your mind: a first line, and the details under it if there are any. Say what it is: an idea, a
  bug, an epic, or a note. The first three are threads to come, in a project, under another thread or in none. A note goes on a card, under
  “Notes” with its day; on none, it is an idea. Written from a card or a project, it goes there unless you choose
  otherwise. The ideas that are in no project wait at the top of “Pick up”, for you to put each one in its place: in a
  project, or on the card of a thread if it is only a note, and its own card then goes.
- “Claude puts the card in order”, under what you write, has [Claude propose the card](#a-card-that-claude-puts-in-order) from it, for an idea, a
  bug or an epic. The page keeps that choice for the next one. It is only there if you let a phone start sessions, as Claude works on the
  computer. Without a network, it is asked once the note has gone. For a thread that is there already, it is in its menu.
- Press a note to change it, or to remove it: on its card, or wherever it shows as long as it waits for the network. It keeps its
  day. An idea that is only a note is changed whole, its first line being its title: “Change” is on its card. It isn't removed but
  set aside. When the note has changed meanwhile, the page says so and changes nothing. What was written under “Notes” by hand can
  be changed there if it is a list.
- Without a network, the page opens all the same and, once it is on your home screen, with what it last knew. What you note is
  kept on the phone, and goes once the network is back and the page is open: until then, you can still change it, and it is
  there once even if it had arrived without the phone hearing of it. The rest waits
  for the network: a card may have changed by then.
- On a card, the steps are on the same line as on the computer. Press the name of a step to tick it, or to go to the thread that
  it became. The tasks of a step that is done are behind their count, at the end of its name.
- Press the sign of a thread, or hold its line for a moment, and its menu opens, in any list: its status, its type, the three
  places, a note on its card, or another place for it. The sign on its card and the three dots open the same one. What you choose shows
  at once, and “Undo” takes it back.
- A project has the same tree as on the computer, in the same order. Hold a thread, then move your finger: it comes along, and a
  white line says where it would go. At the end of a branch, move to the left to leave that branch. Near the top or the bottom of the
  screen, the list scrolls. Let go on another thread, and a window asks for the link between them. “Move up” and “Move down”, in
  the menu of the thread, do the same without dragging. The arrow at the end of a line folds its branch, for as long as the page is open.
- On a card, you can also tick steps and tasks, answer what looks done, pause the thread, finish it, set it aside or move it. What is
  left over, the sessions to review and the settings are for the other page.
- “Sessions” has those that are open now in the folders of the notebook, on a card or not: first those that wait for your answer, as
  to let Claude run a command, then those in which Claude is working, then the others. Each says since when it is so. Press one
  to go on with it in the app of Claude. One that isn't there says “Without Remote Control”, and leads to its card. What a program
  asks with `claude -p` isn't shown. The number beside “Sessions” is yellow when Claude can't go on without you, and blue for
  those in which it is working.
- “Open in Claude”, on the card of a thread, goes to its session that is open, in the app of Claude. The session needs
  [Remote Control](https://code.claude.com/docs/en/remote-control): without it, the card says where it is open and, if you let a
  phone start sessions, [puts it back in the app](#resume-a-session-from-there).
- While it is in sight, what changes in the notebook shows at once.
- At the top, one word says that there is no network, or that you have to sign in again, with how many notes wait. When the
  server has a newer page, “New version” is there too: press it to have that page at once, or it comes the next time you
  leave the app or come back to it, which then says that it has been updated. What you were writing is kept.

To have it on a phone, outside this computer, a program in front of the server has to answer at an address in https and ask who
is there: a reverse proxy, with a service to sign in. Say so in the `config.json` of the notebook, by hand:

    "phone": {
      "address": "https://threads.example.net",
      "user": "ana",
      "listen": "127.0.0.1:4391",
      "sessions": true
    }

- `address`: where the phone finds it. Two notebooks can't have the same one, and a notebook without `phone` can't be reached.
- `user`: the only one who may open it, as that program names them in the header `Remote-User`.
- `machines`: `true` for your other machines to come there too, [as below](#which-sessions-are-open-elsewhere). By default, none can.
- `sessions`: `true` to [start sessions from there](#start-a-session-from-there), and to have Claude put a card in order. By default,
  none can be.
- `listen`: where the server waits for that program, `127.0.0.1:4391` by default. Write `0.0.0.0:4391` if it runs in a container
  of this computer. If it runs on another machine, have what goes from one to the other encrypted, by a private tunnel,
  whose address goes here, or by https on this computer too: otherwise the secret and the cards go there in clear, and whoever
  reads them on the way no longer needs to sign in.

Start the server again: it makes a secret, in `~/.config/loose-threads/phone-secret`. Without it, or for another user, the
server answers nothing but a refusal. The program in front has to:

- let nothing through without signing in, not even what is under `/phone/`. The only exception is `/machines`, if you have
  asked for it;
- add two headers to what it lets in, in place of any that came with these names: `Remote-User`, with who signed in, and
  `X-Loose-Threads-Secret`, with that secret;
- keep the cookie of the one who signed in: the server has no use for it. If that cookie goes to all that is under the same
  domain, keep it from your other applications too: whoever gets hold of one could use it to open your cards.

Then open the address on the phone and add it to the home screen. What the phone keeps from then on, the cards and what you have
written and not sent yet, can be read on it without signing in: lock it. In the tab of a browser, the cards aren't kept. When somebody
else signs in, the cards leave, and what you wrote for Claude with them.

At that address, only this page can be opened, and it can ask for nothing that opens an editor, nor changes the
settings. It can't have a session started, unless you say so. It isn't told where your folders are, nor what starts Claude Code.

### Start a session from there

With `"sessions": true` in `phone`, a card has a button that starts a session on the computer that has the server, which needs Rex
and Claude Code, signed in.

- A window shows what Claude will be sent: the prompt that the other page would type, for you to read, change or write again.
  Under it is the name of the folder where Claude will work. What you write there stays on the phone until you send it.
- “Send” starts the session with that prompt, in a tab of Rex, and Claude gets to work at once. Without an answer, as when the
  network goes, send it again as it is: it is still the same session. It is on the card, and “Open in
  Claude” leads there after a few seconds: Remote Control is on for that session.
- It starts in the folder of the thread, or of its project. When that computer has none of them, nothing starts, and the window
  says so. When the thread has none at all, it is the folder of the notebook.
- The first time in a folder, Claude Code asks whether you trust it. Nobody can answer that for you, and the app of Claude
  doesn't show it: the card says to look in Rex.
- The session stays open in its tab until you close it there.

### Resume a session from there

The app of Claude can lose a session that is still open, as when the computer restarts at night: Rex opens its tabs again, but
Remote Control may not come back with them. With `"sessions": true` too, “Resume in Claude”, on the card of the thread, puts
that session back in the app, and “Open in Claude” takes its place. Claude is sent nothing: you write to it there.

- When the session is open, the notebook types `/remote-control` in its tab, as you would. It does so only if Claude is at rest and
  nothing is written at the prompt: otherwise it says so, and changes nothing.
- When it is closed, it is resumed in a tab of Rex, in its folder, with Remote Control. This is for the sessions of that
  computer, as long as Claude Code keeps their transcripts.
- One that is open on another machine can't be put back from here, nor one that is open in another terminal than Rex.

Think of what it allows before you turn it on. Whoever is signed in at that address, or holds your phone unlocked, can have Claude work on that
computer, on anything, with the permissions that its Claude Code has: in the mode `auto`, it doesn't ask for each one. What is sent
can't be a command of the shell, nor an option of Claude Code; one that starts with `/`, as `/thread`, is a command of Claude Code. Write `false` to take it back: it counts at once.

## From a terminal

Given a command, the same program answers it instead of opening the panel. Claude can use it too, to put a card in its
place: it refuses what makes no sense. For what a card says, the mod gives Claude tools, as below.

In a session, there is nothing to install but the mod: Claude Code then finds the command, and one of the tools tells Claude of
it. For your own terminal, run this once, in the folder of this repository:

    mkdir -p ~/.local/bin && ln -s "$PWD/bin/loose-threads" ~/.local/bin/

`~/.local/bin` has to be in your `PATH`. If `loose-threads` isn't found after that, add it in your `~/.zshrc`:

    export PATH="$HOME/.local/bin:$PATH"

| Command                                                       |                                                       |
| ------------------------------------------------------------- | ----------------------------------------------------- |
| `loose-threads web`                                           | Open the notebook in the browser, as above            |
| `loose-threads web --install` or `--uninstall`                | Have its server start by itself, or no longer         |
| `loose-threads tree [PROJECT]`                                | Every thread, under its parent                        |
| `loose-threads search WORDS`                                  | The cards that have these words                       |
| `loose-threads show CARD`                                     | A card, and what is around it in the tree             |
| `loose-threads idea TITLE`                                    | Note an idea                                          |
| `loose-threads session CARD ID`                               | Put a past session on a card, by its id               |
| `loose-threads move CARD --under CARD` or `--project PROJECT` | Put a card under another, or at the root of a project |
| `loose-threads needs CARD CARD...`                            | Say everything that must be done before the first one |
| `loose-threads priority CARD 1`                               | Put a card in one of the three places, 1 to 3         |
| `loose-threads type CARD build`, `bug` or `epic`              | Say that a thread is a build, a bug or an epic        |
| `loose-threads sync`                                          | Exchange the cards with your other machines now       |

- A card or a project goes by the name of its file, or by any part of that name or of the title that only
  one has.
- `none` takes away the project, what is needed, the priority or the type.
- `tree`, `search` and `show` answer in JSON with `--json`.
- `session` takes a session of the notebook that is on no card yet, as `bin/loose-threads-sessions.js` lists them. The card
  takes its date if it is the latest. To put the session you are in on a card, type `/thread` in it.
- The notebook is the one of the folder you are in, as below.

## Separate notebooks

A folder that holds a `.loose-threads` directory has its own notebook. Launched inside it, you see its
threads only. Launched anywhere else, you see everything but them.

    mkdir ~/personal/.loose-threads

| Launched                 | Cards and settings           | Shows             |
| ------------------------ | ---------------------------- | ----------------- |
| in `~/personal` or below | `~/personal/.loose-threads/` | `~/personal` only |
| elsewhere                | `~/.config/loose-threads/`   | everything else   |

A path belongs to the nearest folder above it that holds `.loose-threads`. A session or a card's `dir`
that belongs to another notebook is never shown as resumable, opened or used.

`config.json`, beside the cards' `threads/` directory, is optional. The page writes all of it but `claudeConfigDir`,
`phone`, which is [below the page that it is for](#on-a-phone), and `relay`, which is [with the other
machines](#which-sessions-are-open-elsewhere):

    {
      "name": "Personal",
      "claudeConfigDir": "~/personal/.claude",
      "claudeCommand": "myclaude",
      "lang": "en",
      "machine": "Mac",
      "filing": "auto",
      "filingModel": "opus",
      "ticking": "ask",
      "sync": "off"
    }

- `name`: what tells this notebook from your others, on its page and in its address. It needs a letter or a digit, and two
  notebooks can't have the same address.
- `claudeConfigDir`: the Claude Code configuration this notebook reads and opens sessions with. By
  default `CLAUDE_CONFIG_DIR` if it belongs to this notebook, otherwise `~/.claude`. The web interface doesn't read
  `CLAUDE_CONFIG_DIR`, as its server is the same for all the notebooks: it says so when it has to be written here, and what to
  write. The page then asks for the other settings.
- `claudeCommand`: what a tab runs to start or resume a session, `claude` by default. It can be a function or an
  alias of your shell, zsh or bash, and must hand over the arguments that it is given to `claude`. The page only takes
  a name: write a command that has arguments of its own in the file.
- `lang`: `en` or `fr`, for the interface.
- `machine`: the name written on the sessions started here. By default the host name.
- `filing`: who puts a new session on a card, as below. `auto`: a model does, and what it isn't sure of waits for you.
  `ask`: it proposes, and each one waits for you. `off`, the default: you do, with `/thread`.
- `ticking`: who ticks a task that looks done. `ask`, the default: you do, on the page. `auto`: Opus does when it is sure, as
  below, and the rest waits for you. A step always does.
- `filingModel`: that model, `opus` by default, `sonnet` or `haiku`. The same 51 sessions were filed four to seven
  times by each. Opus was wrong 9 times out of 306, and never when it said that it was sure. Sonnet was 11 times out
  of 357, once while sure, for half the price. Haiku was 22 times out of 204, 4 of them while sure, for next to
  nothing.

- `sync`: whether the cards go to your other machines and come from them, as below. `off` by default.

## On several machines

A notebook can be the same on several machines, each with its own copy, through a git repository that they all reach: a private
one, as it has all your cards. [`docs/sync.html`](docs/sync.html) shows how it works, with diagrams: open it in a browser, as
GitHub only shows its source. On the first machine, in the folder of the notebook:

    cd ~/personal/.loose-threads
    git init -b main
    git remote add origin <address of an empty private repository>

On another one, before you use the notebook there:

    git clone <the same address> ~/personal/.loose-threads

Then choose “Synchronize with your other machines” in the settings of each, or write `"sync": "on"` in its `config.json`.

- The cards, the projects, the order of both, the sessions to review, what looks done and the cards that Claude proposes go from one machine to the others. The settings
  don't, as each machine has its own, nor do the transcripts: a session is resumed on the machine where it ran, which its
  card names.
- It is done every minute by the server of the web interface, and by the mod as a session starts, after each reply and once the
  session is over: where there is no server, that is all. `loose-threads sync` does it now.
- Without a network, everything goes on, and what you did is sent once it is back. The page says so after ten minutes without
  an exchange, and so does Claude Code under the prompt.
- When two machines changed the same card, what each did is kept: the sessions of both, the tasks that either one ticked, added or
  moved, the latest date. Of a passage that both wrote, as where you were, that of the machine that changed the card last stays,
  even if what it changed last is something else, and the other is in the history: `git log -p threads/<name>.md`. What one
  removed comes back if the other changed it meanwhile.
- git has to reach the repository without asking you anything: nobody is there to type a password or to unlock a key. Over ssh,
  name the key in `~/.ssh/config`: the server that starts by itself knows nothing of what your shell sets, as `SSH_AUTH_SOCK`. These
  commits aren't signed, and no commit hook runs.
- All the machines are on the same branch, and one that isn't says so. What you stage yourself isn't sent, a merge that you start
  there is left to you, and a card that `.gitignore` names stays on its machine. Cards that git keeps through a filter, as
  git-crypt or LFS do, can't be synchronized: it says so, and leaves them as they are.
- Only the files of a notebook are ever written from the repository, but whoever can write there writes on your cards, which Claude
  reads.

### Which sessions are open elsewhere

git says nothing of the sessions that are open. If one of your machines is always on, and has an address [for a phone](#on-a-phone), it
can be the relay of the others: each page then shows that Claude is working in a thread, whatever the machine, and a card that
changes on one is on the others within seconds. On that machine, in the `config.json` of the notebook:

    "phone": {
      "address": "https://threads.example.net",
      "user": "ana",
      "machines": true
    }

On each of the others, and not on that one:

    "relay": "https://threads.example.net"

- Start the server again on the first one: it makes a secret, in `~/.config/loose-threads/relay-secret`. Copy that file to the
  same place on the others, for you alone to read (`chmod 600`), and start their servers again.
- The program in front has to let `/machines` through without signing in, that path only, to the letter: nobody is there to sign in. It
  takes away `Remote-User` and `X-Loose-Threads-Secret`, and leaves `Authorization` as it comes: that is where the secret is.
- A machine opens that connection itself, so none but the relay has to be reached. It tells the name of the machine, which sessions
  are open in the folders of the notebook, in which of them Claude is working or waits for you, and since when, their ids in the app of
  Claude, the name of those that are on no card, and the last commit that it knows the repository to have. No card goes that way.
- Whoever gets hold of that secret can read that, say that Claude is working where it isn't, and have the machines
  look at the repository. They can't read a card, change one, or open a session. To change it, remove the file on the relay, start its server again, and copy
  the new one.
- Each machine needs a name of its own, in its settings. One that says nothing for two minutes, as it is asleep or off, no longer has
  any session open for the others.
- A session that is open elsewhere is named with its machine, and can't be gone to from here. A phone can go to it, in the
  app of Claude.
- The cards still go through git. It is asked every five minutes instead of every minute while the relay answers, and as
  before when it doesn't. The page says so when it isn't let in, or after ten minutes without an answer.

## A card

`threads/<name>.md`. Everything is optional, sections come in any order, and one that isn't listed here
is shown as it is. A card changed elsewhere, by an editor or by Claude, shows at once.

    ---
    title: "Slow CI on main"
    status: active           (idea, active, paused, done, or aside if you gave up on it)
    type: build              (if it is something to make, bug or epic; without it, something to find out)
    date: 2026-12-18         (last activity)
    dir: ~/code/app           (if the thread has a project)
    branch: fix/slow-ci      (if its work is on one)
    parent: ci-costs         (the card it came out of, or is a part of)
    needs: node-26, cache    (the cards that must be done first)
    done-in: ci-costs        (once it is done: the card in which it was, if not in its own sessions)
    project: app             (if it has no parent: under one, a card is in its parent's project)
    priority: 1              (1, 2 or 3, with one card in each place)
    ---

    ## Question              what started it
    ## Where I was           a sentence or two, enough to go on without reading the session again
    ## Claude asks           the question left open; remove it once it's settled
    ## Steps                 - [ ] the plan of the thread, in its order, if it has one
    ## To do                 - [ ] not to forget, - [x] done, - [-] set aside
    ## Blocked by
    ## What we know          established facts, one per line
    ## Notes                 - date · what you noted from a phone, latest first
    ## Sessions              - date · machine · title · `session id` · folder, latest first

A card is about a thread, not a session: several sessions can share one. Keep the headings in English;
write the rest in any language.

A build was called a task at first: a card that says `type: task` is still read as one.

With `branch`, `dir` is the worktree the work is in. Worktrees get reused: when `dir` is on another
branch, or is gone, the card says so, and names the worktree that holds the branch. Nothing is changed for
you, and `⏎` still resumes a session in the folder it ran in.

A thread is at its first step that isn't ticked. Under a step, further in, a line or two can say when it is done,
and a box is a task of that step: the tasks under “To do” are in none.

    - [ ] Sort the sessions
      Done when each one is on a card.
      - [ ] Read their titles
      - [x] Leave out the empty ones

A step that has become a thread names its card, `- [ ] Sort the sessions [[sort-sessions]]`: it is then done when that
thread is, and no longer in the plan if that thread is set aside.

`parent`, `needs` and `done-in` name cards by their file, without `.md`: a title can change, a file's name shouldn't.
A card whose parent is gone goes back to the root of the tree, and so does one that is under itself. A card
that is done or set aside leaves its priority to another. The panel shows none of this: the web interface and
`loose-threads tree` do.

Claude Code deletes transcripts after 30 days unless `cleanupPeriodDays` says otherwise. The card stays,
and tells you when a session is about to go.

## A project

`projects/<name>.md`, beside `threads/`. The text says what the project is:

    ---
    title: "Claude Code plugins"
    dirs: ~/code/plugins, ~/code/shell-lens
    ---

    Mods and skills for Claude Code.

`dirs` leaves out the worktrees, which git knows. A card can name a project that has no file: it is then
called as the card has it.

`order`, beside `projects/`, puts the projects in your order: one name of a file on each line, without `.md`, the
first one first. Those it leaves out come next, those with the most sessions in the last six weeks first. The web
interface and `loose-threads tree` follow it.

`thread-order`, beside it, does the same for the threads that are under the same parent, or at the root of the same project: one name
of a card on each line. Those it leaves out come first, the latest at the top: nobody has put them in their place yet.

## Kept up to date by Claude Code

This folder is also a Claude Code mod. After each reply in a session that is on a card, it brings the card
up to date: where you were, what Claude asks and what blocks. It notes one more task at
most. It ticks nothing: it says on the page what looks done, and you answer there. The rest is yours and stays as you wrote it. The
name of the card shows in the line under the prompt.

    claude plugin marketplace add /path/to/loose-threads
    claude plugin install loose-threads@loose-threads

Run both once for each Claude Code configuration you use (`CLAUDE_CONFIG_DIR`).

- A session started from the notebook is on its card already. In any other, `/thread` proposes a new card, or
  the one that is already about this; `/thread <title>` asks nothing. On a card, `/thread` says which one.
- `/thread <title>` also puts a session on another card, at any time: when the subject has changed on the way, or when it
  was filed on the wrong one. It goes to the card that has this title, whatever its accents, capitals and spaces, or else to a
  new one, and says which of the two it was. A session is on one card only: the one it was on loses it, with what this
  session asked there. The rest of that card stays, even if no session is left on it: read it again, as this session may
  have written there.
- What becomes of a session that you don't put on a card is up to `filing`, in the `config.json` of its notebook. When
  it is `off`, the session is never written down, and costs no model call. When it is `auto` or `ask`, each new
  session costs one call or two to the model that `filingModel` names, even one that ends up on no card.
- That model says where a new session goes after your first exchange: on a card that is there, on a new one, or on
  none when there is nothing to come back to. With `auto`, the session goes there at once, unless the model isn't
  sure: it then waits under “To review” on the page, as they all do with `ask`. When the model says none, or isn't
  sure, it is asked once more after the second exchange. It is told the folder, what was said, your projects, and the
  titles and questions of your ten latest cards and of those of the same folder, but not of the threads that are done
  or set aside. It takes about two seconds, and each time a little of your Claude plan. What a program asks with
  `claude -p` isn't filed, nor is a session that has gone on for longer: that is for `/thread`.
- After a `/clear`, Claude Code goes on as another session, and that one stays on the card: your first message puts it
  there, and no model is asked. It is on none if the thread was done or set aside by then. For another subject, type
  `/thread <title>`: before that message, nothing is written on the card of before.
- It notes `branch` and `dir` when the work has a branch: the one the session is on when you type `/thread`,
  then any that is created or renamed between two replies. A worktree that has moved on to other work
  changes nothing on the card.
- Haiku writes the update, on the session's own Claude plan, from the card, your last messages and the reply. Keys and
  passwords that Claude Code recognises are masked first, as they are for the model that files.
- When you approve a plan that Claude proposes, give one or ask for one more step, it notes the steps on the card. What
  Claude proposes and you haven't answered is never noted, and a plan that is done at once isn't either. It misses some,
  rather than note one you didn't decide on: you can always write them yourself.
- Opus then says which of the open steps and tasks the reply shows done, with the words that show it. A second reading, apart,
  looks for what is missing in each. It is sure when it says so, the words are in the reply to the letter, and nothing is
  missing. That is one call to Opus after each reply when something is to do on the card, and one more for each thing that
  looks done. Nothing of it shows in the session, unless it fails.
- Each answer that you give on the page tells how far it can be trusted, and the settings say how often it was right about
  the tasks that it was sure of. On 45 past exchanges, replayed four times, it found all that was done and was never both sure
  and wrong: wait for about 100 of your own answers without a mistake before you choose `auto`. What it then ticks stays on the
  card with the words that show it, and you see it again when you finish the thread: ticked by mistake, a task would no longer
  be left over. What it says is kept in `claims/`, beside `threads/`, one file for each card.
- It takes two or three seconds, twice that for a plan, then about three more for what looks done. Leave Claude sooner than that after a reply, and that reply isn't on the card.
- The notebooks stay separate: a session that runs in one's folder with the other's Claude is on neither.

### What Claude can do on a card

Ask for it in your own words: “note on the card that…”, “tick this”. Claude has four tools, for the card of the session or
for another one that you name.

| Tool            |                                                                             |                              |
| --------------- | --------------------------------------------------------------------------- | ---------------------------- |
| `read_card`     | Read it                                                                     | At once                      |
| `add_to_card`   | Add tasks, in a step or in none, and facts under “What we know”             | At once                      |
| `correct_card`  | Replace a passage: a fact that is no longer true, a name, a section, a step | At once                      |
| `close_on_card` | Tick or set aside steps and tasks, mark the thread as done or set it aside  | Only if you agree, each time |

- You are asked in the session, with what is to be closed, what shows it, and what else goes with it. “No”, `Esc` or an
  answer of your own changes nothing, and Claude is told what you answered. With `claude -p`, nobody can agree: nothing is closed. When
  there is too much for one question, you aren't asked: Claude is told to close it in several goes.
- Nothing is done with something left over, here either: Claude is told what is left, and you aren't asked.
- A correction can't tick, untick, set aside, move or remove a step or a task, nor touch the lines at the top or the sessions.
- What you agree to tick counts as an answer to what Opus had said of it.
- The mod refuses `Edit`, and `Write` on a card that exists: it sends Claude to these tools. This is against an oversight, not
  against a script, which can still write there. Your own editor isn't concerned.
- What Claude writes with them has its keys and passwords masked, as the updates do.

## Filling it from past sessions

`bin/loose-threads-sessions.js` lists the Claude Code sessions of the current folder's notebook, and shows
what was said in the ones you name. To have Claude write the cards from them, start it in a folder of that
notebook and ask it to follow `prompts/fill-notebook.md`: it proposes the projects and the threads first, each in its
place, and waits for you. Tell it how you divide your work, if you know. The cards that are there already get a place
too. Their text only changes where a later session went on.

## Code

`src/notebook.ts` decides which notebook this is, `src/settings.ts` says what can be chosen for it, `src/card.ts` says
what a card holds and which statuses there are, `src/store.ts` reads and writes the cards, with `src/written.ts` for how
they are written, `src/files.ts` for their files and `src/front.ts` for the lines at their top, `src/projects.ts` does the same for the projects,
`src/tree.ts` puts the cards under one another, `src/steps.ts` says how far a thread is in its plan, `src/order.ts`
keeps the order of the projects and of the threads, `src/timeline.ts` counts their sessions by day, `src/search.ts` finds them,
`src/claude.ts` goes to a session or starts one, with `src/open-sessions.ts` for those that are open and `src/rex.ts`
to talk to Rex, `src/ui.ts` holds the state of the panel, `src/view.ts` draws it, `src/app.ts` handles the keys,
`src/field.ts` edits the text fields, `src/cli.ts` answers the commands, `src/web.ts` starts the web interface:
`src/server.ts` is its server, `src/served.ts` says which notebooks it has and at which address, `src/phone.ts` who can reach one
from a phone and what it is told, `src/service.ts` has the system start it, `src/live.ts` tells what changes, in the terms of `src/snapshot.ts`, `web/` is the
page, `web/src/phone/` that of the phone, and `web/phone/` what it takes to install it there. `src/noted.ts` says how a note is
written, and `src/prompt.ts` what Claude can be sent from there. `src/strings/` holds what the panel, the commands, the web interface and the mod say, one table per language,
`src/transcripts.ts` reads past sessions, `src/claude-files.ts` knows where Claude Code keeps them, `src/branch.ts`
compares a card's branch with its folder's, `src/git.ts` asks git, `src/paths.ts` goes from `~/app` to the whole path
and back, `src/dates.ts` from a date to a day, `src/plain.ts` takes accents and capitals off a text, `src/json.ts`
reads JSON written elsewhere, `src/run.ts` runs another program, `src/errors.ts` tells a missing file from an error.
`hooks/` is the mod, which reaches the cards through `src/bridge.ts`, in the terms of `src/protocol.ts`;
`src/worktree.ts` tells which branch a session works on. `src/filing.ts` puts a session on a card, and
`src/proposals.ts` keeps those that wait for you. `src/claims.ts` keeps what looks done, and what you said of it. `src/sketching.ts` has Claude put a
card in order, and `src/sketches.ts` keeps what it proposes.
`src/sync.ts` exchanges the cards with the other machines through git, and `src/merge.ts` puts two versions of one together.
`src/relay.ts` joins the machine that is always on, `src/machines.ts` says what they tell one another, and `src/secrets.ts` keeps
what proves who asks.
`src/tools.ts` does what Claude asks with a tool, and `src/named.ts` finds what a name stands for. `src/tui/` comes from `rex-pr-radar`.

`pnpm install` once, then `pnpm test` before a commit: it checks the formatting, the types and the lint, then
runs the tests (`test/` for the notebook and its interfaces, `tests/` for the mod). `pnpm format` does the
formatting.

The mod's types come from Claude Code and aren't in git. In a new copy of this repository, start
`claude --plugin-dir .` once: it writes them, and `pnpm test` can check the mod.
