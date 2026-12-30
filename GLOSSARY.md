# Loose threads

The things someone explores with Claude Code, each written down so that it can be picked up weeks later.

## Language

### What is kept

**Thread**:
A topic someone explores, over one or several sessions. It exists before and beyond any of them.
_Avoid_: subject, topic; exploration for a thread of any type

**Card**:
A thread as it is written down: one Markdown file. In the code, what is read, shown and changed is a card.
_Avoid_: thread (for the file or its data), note, sheet

**Notebook**:
A set of cards and their settings, for the folders that belong to it. Notebooks never show each other's.
_Avoid_: instance, workspace; notebook for the panel

**Settings**:
What the person chooses for a notebook, in its `config.json`: its language, the name of the machine, what starts Claude
Code, who files the new sessions, and with which model. How dense the page is belongs to the browser.
_Avoid_: preferences; configuration, which is Claude Code's

**Session**:
One conversation with Claude Code, on one card at most.
_Avoid_: conversation, chat

**Open**:
Said of a session that Claude Code is running now, in a pane of Rex or in another terminal. It is busy while
Claude works on a reply.
_Avoid_: live, running, active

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
Where a thread is put: under a parent, or at the root of a project, or of none.
_Avoid_: place, which is for the three priorities; target

**Needs**:
The threads that must be done before this one can go on.
_Avoid_: waits, dependency

**Done in**:
The other thread in which the work of this one was done. Only a done thread has one: put back in progress, it is no
longer done anywhere.
_Avoid_: merged, absorbed, duplicate

### Where a thread stands

**Status**:
What the person decided about a thread: idea, active, paused, done or set aside.
_Avoid_: state

**Closed**:
Said of a thread that is done or set aside: nothing is left to do about it.
_Avoid_: over, finished, archived

**Type**:
What a thread is for: an exploration has something to find out, a task something to do, whose outcome is known
from the start, and an epic is there for the threads under it. A thread is an exploration unless its card says
otherwise.
_Avoid_: kind, category; task for a step or a reminder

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
A part of the plan of a thread that was decided, in its place among the others. It can become a thread, which
then says whether it is done. Most threads have none.
_Avoid_: task, stage, milestone

**Way**:
The steps of a thread, and the one that it is at: the first that isn't done.
_Avoid_: progress

**Complete**:
Said of an active thread whose steps are all done, with no ask. It isn't a status: only the person says that a thread
is done.
_Avoid_: done, finished

**Reminder**:
Something small not to forget, on a card, under To do. In no order, and it may no longer matter one day.
_Avoid_: task, step

**Set aside**:
Said of a thread that the person gave up on, or of a reminder or a step that no longer matters: it is kept, and is no
longer shown among the others. It isn't done.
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

### The programs

**Panel**:
The screen in a Rex tab, where the person reads and changes the cards.
_Avoid_: notebook, app, interface

**Web interface**:
The notebook in the browser: a page, and the server that tells it what the notebook holds.
_Avoid_: site, app, dashboard

**Timeline**:
On the page, the sessions of the last weeks: one line for each project, one mark for each day.
_Avoid_: chart, history

**Pick up**:
The list of what to go back to: the three places, the proposals, then what is waiting or complete and what Claude is working on in
each project.
_Avoid_: inbox, queue, home

**To review**:
On the page, the proposals that wait for the person.
_Avoid_: inbox, unsorted, waiting, which is for a thread

**Kind**:
What the page says a thread is, by one sign: an epic, busy, dormant, complete, or else its standing.
_Avoid_: type, which is what the thread is for; state

**Call**:
What the page does, once, when a thread starts to wait or is complete: a ring leaves its sign, or the number that counts it lights up.
_Avoid_: alert, notification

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
