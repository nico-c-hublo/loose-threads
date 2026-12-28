# Loose threads

The things someone explores with Claude Code, each written down so that it can be picked up weeks later.

## Language

### What is kept

**Thread**:
A topic someone explores, over one or several sessions. It exists before and beyond any of them.
_Avoid_: exploration, subject, topic

**Card**:
A thread as it is written down: one Markdown file. In the code, what is read, shown and changed is a card.
_Avoid_: thread (for the file or its data), note, sheet

**Notebook**:
A set of cards and their settings, for the folders that belong to it. Notebooks never show each other's.
_Avoid_: instance, workspace; notebook for the panel

**Session**:
One conversation with Claude Code, on one card at most.
_Avoid_: conversation, chat

**Transcript**:
The file in which Claude Code keeps a session, and deletes it after a while. The card outlives it.
_Avoid_: history, log

### Where a thread stands

**Status**:
What the person decided about a thread: idea, active, paused or done.
_Avoid_: state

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
_Avoid_: waiting

### When things no longer match

**Drift**:
A card's folder is on another branch than the card's, or is gone.
_Avoid_: moved, stale

**Gone**:
Said of a card's folder that no longer exists.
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

### The two programs

**Panel**:
The screen in a Rex tab, where the person reads and changes the cards.
_Avoid_: notebook, app, interface

**Mod**:
The part that runs inside Claude Code and keeps the card of the current session up to date.
_Avoid_: plugin, hooks

**Request**:
What the mod asks of the notebook, through the bridge.
_Avoid_: ask
