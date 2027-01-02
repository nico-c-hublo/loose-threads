# Loose threads

The things someone explores with Claude Code, each written down so that it can be picked up weeks later.

## Language

### What is kept

**Thread**:
Something that someone finds out or makes with Claude Code, over one or several sessions. It exists before and beyond
any of them. It can have a plan, made of steps, and tasks.
_Avoid_: subject, topic; exploration or build for a thread of any type; task

**Card**:
A thread as it is written down: one Markdown file. In the code, what is read, shown and changed is a card.
_Avoid_: thread (for the file or its data), note, sheet

**Notebook**:
A set of cards and their settings, for the folders that belong to it. Notebooks never show each other's.
_Avoid_: instance, workspace; notebook for the panel

**Settings**:
What the person chooses for a notebook, in its `config.json`: its name, its language, the name of the machine, what starts Claude
Code, who files the new sessions, and with which model, who ticks a task that a model is sure of, and whether it is
synchronized. How dense the page is belongs to the browser.
_Avoid_: preferences; configuration, which is Claude Code's

**Name**:
What tells a notebook from the others: at the top of its page, in the tab of the browser and in its address. It can have
none.
_Avoid_: title, which is that of a card; label

**Address**:
Where the page of a notebook is, in the browser: its name or, without one, that of its folder says which one it is. Two
notebooks can't have the same.
_Avoid_: URL, host, which is only its name in the code

**Machine**:
A computer that has a copy of the notebook. Its name is on the sessions that were started there, and its settings are its own.
_Avoid_: host, device, computer

**Synchronized**:
Said of a notebook whose machines exchange its cards, through a git repository that they all reach. Each one works on
its own copy, with or without the others.
_Avoid_: shared, replicated, backed up

**Relay**:
The machine that is always on, and that tells each of the others which sessions are open elsewhere. The cards don't go through it.
_Avoid_: hub, master; server, which every machine can have

**Word**:
What a machine tells the relay: its name, its open sessions, and the last commit that it knows of.
_Avoid_: presence, heartbeat, status

**Session**:
One conversation with Claude Code, on one card at most.
_Avoid_: conversation, chat

**Open**:
Said of a session that Claude Code is running now, in a pane of Rex or in another terminal, whether it is on a card or not. It is
busy while Claude works on a reply, it asks while Claude can't go on without an answer, and it is at rest otherwise.
_Avoid_: live, running, active

**Away**:
Said of a session that is open on another machine. It is seen from here, and can't be gone to but in the app.
_Avoid_: remote; elsewhere, which is where a closed session ran

**Starting**:
Said of a session whose tab was just opened, until Claude Code says that it is open. It may be asking whether the person trusts
the folder, which only its tab shows.
_Avoid_: pending, loading

**App**:
That of Claude, where the person goes on with an open session from a phone. Remote Control puts the session there, with an id of
its own.
_Avoid_: app for the phone page; Claude alone, which is who answers

**Prompt**:
What a session starts with. The notebook proposes it from the card. On the computer, it is typed into the tab, for the person to
send; from a phone, they read it, change it and send it on the page.
_Avoid_: message, which is what the page says; instructions

**Carried**:
Said of the card of a session that `/clear` has emptied. The session that takes its place goes on with that card, and is
on it from its first message.
_Avoid_: inherited, kept

**Filing**:
Putting a session that is on no card on one: a card that exists, or a new one. The person does it, or a model for a new
session.
_Avoid_: sorting, classifying, linking

**Proposal**:
Where a model would put a session, when it isn't sure or when the notebook lets it put none on a card by itself. It waits
for the person, who can also leave the session out: it is then on no card, and isn't proposed again.
_Avoid_: suggestion, candidate for a proposal

**Transcript**:
The file in which Claude Code keeps a session, and deletes it after a while. The card outlives it.
_Avoid_: history, log

### How threads relate

**Project**:
What several threads work towards: a name, a description and folders. A thread is in one at most.
_Avoid_: group, category

**Parent**:
The thread that this one came out of, or is a part of. A thread has one at most, and is in its project.
_Avoid_: epic, group

**Tree**:
The threads of a project, each under its parent.
_Avoid_: hierarchy, graph

**Epic**:
A broad question that the threads under it answer. A thread is one when the person says so, whatever its sessions, or
when it has others under it and no session of its own.
_Avoid_: umbrella, group, folder

**Destination**:
Where a thread is put: under a parent, or at the root of a project, or of none. That of a task is a step of its thread,
none of them, or another thread.
_Avoid_: place, which is for the three priorities; target

**Order**:
In which the person wants the threads that are side by side, as the projects. One that they never moved is before the others.
_Avoid_: priority, which is one of three places; rank

**Needs**:
The threads that must be done before this one can go on. On the page, this one comes after them.
_Avoid_: waits, dependency

**Link**:
What the person says that two threads are to each other when they put one on the other: a part of it, after it, before it, the same
work, or a note about it.
_Avoid_: relation, related; link for a parent alone

**Done in**:
The other thread in which the work of this one was done. Only a done thread has one: put back in progress, it is no
longer done anywhere.
_Avoid_: merged, absorbed, duplicate

### Where a thread stands

**Status**:
What the person decided about a thread: idea, active, paused, done or set aside.
_Avoid_: state

**Idea**:
A thread that was noted and isn't started yet. It is a status, whatever the type of the thread.
_Avoid_: draft, suggestion; idea for a type of thread

**Note**:
Some words that the person wrote from their phone, with their day. It is on a card, or is an idea of its own, which can be that of a bug
or of an epic. They can change it
or remove it later, and its day stays.
_Avoid_: memo, comment; message, which is what the page says

**To sort**:
Said of an idea that is in no project and under no thread. The person puts it in a project, or on the card of a thread when it is
only a note.
_Avoid_: unsorted, inbox; to review, which is for a session

**Closed**:
Said of a thread that is done or set aside: nothing is left to do about it.
_Avoid_: over, finished, archived

**Type**:
What a thread is for: an exploration, a build, a bug or an epic. A thread is an exploration unless its card says otherwise.
_Avoid_: kind, category

**Exploration**:
A thread that has something to find out: nobody knows the answer when it starts.
_Avoid_: research, investigation

**Build**:
A thread that has something to make: what it must come to is known from the start.
_Avoid_: task, which is a line on a card; job, project

**Bug**:
A thread about something that doesn't work as it should. As long as nothing was done about it, it isn't started: nobody had the
idea of it, although its status is that of an idea.
_Avoid_: issue, ticket, defect

**Question**:
What started the thread.
_Avoid_: ask

**Ask**:
What Claude is waiting on the person for. A thread has one at most, and it goes once settled.
_Avoid_: question, request

**Waiting**:
Said of an active thread that has an ask. It isn't a status: a paused thread with an ask is paused.
_Avoid_: pending, blocked

**Standing**:
Where the panel lists a thread: under its status, or under waiting.
_Avoid_: group

**Blocked by**:
What keeps the thread from moving and that neither the person nor Claude can settle in the conversation.
When it is another thread, that is Needs.
_Avoid_: waiting

**Priority**:
One of the three places for the threads that the person puts first.
_Avoid_: focus, pinned

**Step**:
A part of the plan of a thread that was decided, in its place among the others. It can have tasks. It can become a
thread, which takes its tasks and then says whether it is done. Most threads have none.
_Avoid_: stage, milestone; task, which waits for no other

**Way**:
The steps of a thread, and the one that it is at: the first that isn't done.
_Avoid_: progress

**Complete**:
Said of an active thread that has steps, no leftover and no ask. It isn't a status: only the person says that a thread
is done.
_Avoid_: done, finished

**Task**:
One thing to do, in a step or directly in the thread. Tasks are in the order that the person gives them, those that
matter most first, but one can be done before those above it. It may no longer matter one day.
_Avoid_: reminder, to-do; step, which is a part of the plan; task for a thread, which is a build

**Leftover**:
A step or a task that is neither done nor set aside. A thread or a step can't be done with one: each is done, set aside
or moved elsewhere first. A thread can be set aside with its leftovers. The threads under it aren't leftovers, unless a
step became one of them.
_Avoid_: remainder; open, which is for a session

**Done**:
Said of a thread, a step or a task when the person has said so, on the page or by agreeing in the session, and nothing is
left over. A step that became a thread is done when that thread is. A model can only claim it, Claude can only ask for it,
and the program can only refuse, with one exception that the person chooses in the settings: a task of which the model is
sure is ticked alone, and they see it again before the thread is done.
_Avoid_: complete, finished, closed

**Claim**:
What a model says of a step or of a task that is to do, after a reply: that it looks done, with the words that show it, or
that it may no longer matter. It waits for the person, and changes nothing on the card until then.
_Avoid_: proposal, which is for filing; suggestion

**Sketch**:
What Claude would write on a card that was only noted, in the background: what started the thread, its steps and its tasks or, for an
epic, the threads to put under it. It is asked, then ready or failed, and changes nothing on the card until the person keeps it. To
them, the page calls it a card that Claude proposes.
_Avoid_: proposal, which is for filing; draft, which is what the person is writing; plan, which is the steps

**Wish**:
What the person wants to be otherwise in a sketch.
_Avoid_: feedback, prompt

**Sure**:
Said of a claim when the model says that it is, its words are in the reply to the letter, and a second reading finds nothing
missing.
_Avoid_: certain, confident

**Ruling**:
What the person says of a claim: that it is right, or wrong. Those on the tasks of which the model was sure make the tally,
which tells whether it can tick alone.
_Avoid_: answer, verdict, feedback

**Alone**:
Said of a task that a model ticked without the person. It stays in sight with the words that show it.
_Avoid_: automatic, auto-ticked

**Agreement**:
What the person gives in the session before Claude closes something on a card: they are shown what, and what shows it.
_Avoid_: permission, which is Claude Code's; ruling, which is about a claim

**Set aside**:
Said of a thread that the person gave up on, or of a task or a step that no longer matters: it is kept, and is no
longer shown among the others. It isn't done, and can be put back.
_Avoid_: deleted, cancelled, dropped, archived

**Dormant**:
Said of an active thread with nothing new for 7 days. It isn't a status.
_Avoid_: stale, sleeping

### When things no longer match

**Drift**:
A card's folder is on another branch than the card's, or is gone.
_Avoid_: moved, stale

**Gone**:
Said of a card's folder, or of a card that another one names, that no longer exists.
_Avoid_: deleted, missing

**Deleted**:
Said of a transcript that Claude Code has removed. Its session can't be resumed.
_Avoid_: gone

**Outside**:
Said of a session or a folder that belongs to another notebook.
_Avoid_: foreign

**Mismatched**:
Said of a session that runs in one notebook's folder with the other's Claude configuration. It goes on
neither.
_Avoid_: outside

**Merge**:
To make one card of the two that two machines have, when both changed it: what each did is kept, and of a passage that
both wrote, that of the machine that changed the card last.
_Avoid_: reconcile, resolve; conflict, as none is left to the person

### The programs

**Panel**:
The screen in a Rex tab, where the person reads and changes the cards.
_Avoid_: notebook, app, interface

**Web interface**:
The notebook in the browser: a page, and the server that tells it what the notebook holds.
_Avoid_: site, app, dashboard

**Server**:
The program that answers the pages. There is one for all the notebooks, and the address of a page says which one it is
of.
_Avoid_: backend, daemon

**Served**:
Said of a notebook that the server has, since `loose-threads web` was run in it.
_Avoid_: registered, open, which is for a session

**Service**:
The server as the system starts it when the person logs in, without a terminal: launchd on macOS, systemd on Linux.
_Avoid_: daemon, agent

**Phone page**:
The part of the web interface that is made for a phone, where it can be installed. It works without a network for what was last known,
and for notes.
_Avoid_: mobile app, PWA; application for the page

**Phone address**:
Where the phone page of a notebook is, outside this computer. Few notebooks have one.
_Avoid_: public address, domain

**Front**:
The program that answers at the phone address, in https, and lets in only the person. The server answers nobody else there.
_Avoid_: proxy, gateway

**Reach**:
Whether the phone page has an answer from the server: it is online, offline, or signed out when the front asks who is there.
_Avoid_: status, connection

**Unsent**:
Said of a note that the phone keeps until the server has it.
_Avoid_: waiting, which is for a thread; pending, queued

**Timeline**:
On the page, the sessions of the last weeks: one line for each project, one mark for each day.
_Avoid_: chart, history

**Pick up**:
The list of what to go back to: the three places, what is waiting, complete or sketched and what Claude is working on in each project, then
the proposals.
_Avoid_: inbox, queue, home

**To review**:
On the page, the proposals that wait for the person.
_Avoid_: inbox, unsorted, waiting, which is for a thread

**Kind**:
What the page says a thread is, by one sign: an epic, busy, dormant, complete, claimed when something in it looks done, sketched
when its sketch waits for the person, or else its standing.
_Avoid_: type, which is what the thread is for; state

**Turn**:
Whose move a thread is, which gives its line a color in Pick up: the person's, Claude's, or nobody's.
_Avoid_: owner, assignee

**Call**:
What the page does, once, when a thread starts to wait, is complete or has a sketch to look at: a ring leaves its sign, or the number that counts it lights up.
_Avoid_: alert, notification

**Lap**:
What the page shows for as long as Claude works on a thread: an arc that goes around its sign.
_Avoid_: spinner, loader; ring, which is the one of a call

**CLI**:
What `loose-threads` does when it is given a command: read the cards and put them in their place from a
terminal, for Claude as for the person.
_Avoid_: tool, script

**Mod**:
The part that runs inside Claude Code and keeps the card of the current session up to date.
_Avoid_: plugin, hooks

**Request**:
What the mod asks of the notebook, through the bridge.
_Avoid_: ask

**Tool**:
What the mod gives Claude to read a card, add to it, correct it, or close something on it.
_Avoid_: command, which is the CLI's

**Correction**:
What Claude changes in the words of a card. The state of a step or a task, the sessions and the lines at the top aren't
words.
_Avoid_: edit, update, which is what the mod does after a reply
