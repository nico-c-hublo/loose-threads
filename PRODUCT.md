# Product

<!-- impeccable:product-schema 1 -->

What design work on the web interface must know and the code doesn't say. How the product behaves is in
`README.md`, its words are in `GLOSSARY.md`: this file repeats neither.

## Platform

web

## Users

People who use Claude Code every day, on several topics at once, and who lose the thread: many sessions started
in parallel, explorations left for weeks, questions from Claude that nobody answered.

The interface is meant for a wide public. Its author is its first and, so far, only user, with one notebook for
personal projects and another planned for work. Someone who has never seen a card must be able to understand the
page alone.

## Product Purpose

A notebook of the things someone explores with Claude Code, kept outside any session, so that each can be
picked up again.

The web interface answers one question first: **what do I go back to?** The priorities, what waits for an
answer and what is dormant come before the state of a project, and before the search.

The page opens on the projects all the same, in the order that the person gives them: they choose the project first,
then the thread. Each says how many of its threads are theirs to move and names the one to go back to, so that the question is
answered from there.

It succeeds when the person goes back to the right thread without asking Claude to look through past sessions,
and without having to remember what was in progress.

## Positioning

- It follows threads, not sessions: a card outlives the transcripts that Claude Code deletes, and several
  sessions can share it.
- It leads back to the work itself: one click goes to the tab where the session is open, or resumes it.
- The cards are Markdown files on the person's own computer, which they and Claude can both edit.

## Operating Context

- The page is always on show, on a second screen, while the work goes on in Rex and Claude Code. It is looked at
  far more often than it is clicked, often from a distance, and it changes by itself as the cards do.
- An action there is short: choose a thread, go to its session, and leave the page.
- Away from the computer, a page of its own on the phone: look at where things are, and note what comes to mind, in a few
  seconds, standing up, often without a network.
- One server has all the notebooks, and can start by itself at login. It answers on 127.0.0.1, and elsewhere for the phone and
  the person's other machines alone. A page is of one notebook, which its
  address, its name and its icon say. The others are never shown there, nor hinted at, except when one of
  them has the name that this one asks for, or had.
- Notebooks can be large: the trial one holds 145 cards.

## Capabilities and Constraints

- Today the page shows the notebook, goes to sessions and starts them, for the next step too, opens a card in the
  editor, puts the projects in order, ticks steps and tasks or sets them aside, moves tasks, makes a step a thread,
  changes the status of a thread, says in which other it was done, says what it is for, puts it in one of the three places,
  moves it under another or to another project, puts it in order, links it to another, and notes ideas.
- It asks what only the person can say: where a new session goes, whether what looks done is, what becomes of what is left
  over, and what stays of a card that Claude proposes. It also holds the settings.
- No field to reply to Claude: since what is written there wouldn't be sent, the person has to go to the session anyway,
  where the question is with what led to it.
- No conversation with Claude in the page. It can have Claude put a card in order, which is one call in the background, and say in a
  few words what it wants otherwise: what comes of it is a card, never a reply. What's meant for Claude is typed into its prompt, never sent. From a phone, where nobody
  is in front of that prompt, the person reads it on the page, changes it and sends it there; what follows is in the app of Claude.
- The terms are those of `GLOSSARY.md`, and never the ones it says to avoid.
- Every text exists in English and in French, from `src/strings/`. English is the reference.
- React 19, React Aria, Lucide, plain CSS and Vite. Nothing from them runs outside the browser.
- The large page needs Rex, and brings it to the front in the macOS way. That of the phone needs it only
  to start a session, on the computer of the server.
- The page of the phone shows what to pick up, the sessions that are open, the projects and the cards, takes notes, without a network too, lets them be written again, and changes what can
  be told by a word, an icon or a tick: where a thread stands, what it is for, its place. What takes more than that stays on the other page. It goes to the sessions that the app of Claude can show, and starts one if the notebook lets it.
- A notebook is only reachable from outside when its `config.json` says so, behind a program that asks who is there.
- Out of scope: sharing a notebook with a team.

Undecided:

- Whether a wide public can use it without Rex, or on another system than macOS.

## Brand Commitments

- The name is Loose threads. A notebook can have a name and an icon of its own, which take its place on the page and in the
  tab. A logo that belongs to someone else stays beside the settings, never in this repository.
- The voice is plain: short sentences, no jargon, no selling. It says what happened, and what to do next.

## Evidence on Hand

- The repository is public, on GitHub, under the MIT licence.
- The real notebooks are personal. Nothing from them may appear in a screenshot, an example, a demo or a report kept in
  the repository.
- There is no demo notebook, screenshot, testimonial or usage figure. Don't invent any.

## Product Principles

1. **What to go back to comes first.** Anything that competes with it for attention must earn its place.
2. **Judge a feature by the attention it saves**, not by what it shows.
3. **It must be readable without a click.** The page is watched more than it is used.
4. **The person decides, the notebook tells.** Dormant is an observation, paused is a decision: the page never
   turns one into the other.
5. **Lead back to the work.** The page is a way to a session, never a place to stay.

## Accessibility & Inclusion

Everything in the tree works with the keyboard and a screen reader, which is why it is React Aria's. No
standard, such as WCAG AA, has been chosen yet. Text read from a distance calls for generous sizes and contrast.
