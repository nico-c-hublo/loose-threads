---
name: Loose threads
description: What to go back to, as the stops of a night train.
colors:
  night: "#111d45"
  night-deep: "#0c1535"
  night-raised: "#1a2859"
  night-pale: "#1b2a5c"
  ink: "#f1f4ff"
  ink-soft: "#aab6e0"
  rule: "#2c3a70"
  edge: "#7d8cc4"
  track: "#5a6aac"
  yellow-line: "#ffb938"
  blue-line: "#6ea0ff"
  mint: "#6fe3c4"
  on-line: "#17122b"
  alarm: "#ff9d8a"
  yellow-lit: "#ffc95f"
  yellow-pressed: "#eaa526"
  closed: "#34437d"
  light: "#ffffff14"
  faint: "#ffffff0a"
  shade: "#03071880"
  veil: "#060b1fb8"
typography:
  title:
    fontFamily: "Cabin Variable, system-ui, sans-serif"
    fontSize: "2.5rem"
    fontWeight: 700
    lineHeight: 1.12
    letterSpacing: "-0.012em"
  window:
    fontFamily: "Cabin Variable, system-ui, sans-serif"
    fontSize: "2.125rem"
    fontWeight: 700
    lineHeight: 1.12
  name:
    fontFamily: "Cabin Variable, system-ui, sans-serif"
    fontSize: "1.3125rem"
    fontWeight: 400
    lineHeight: 1.2
  body:
    fontFamily: "Cabin Variable, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 400
    lineHeight: 1.5
  small:
    fontFamily: "Cabin Variable, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
rounded:
  box: "4px"
  control: "8px"
  window: "14px"
  ends: "999px"
components:
  button-main:
    backgroundColor: "{colors.yellow-line}"
    textColor: "{colors.on-line}"
    rounded: "{rounded.control}"
    padding: "0.5rem 1.75rem"
    height: "3.375rem"
  button-main-hover:
    backgroundColor: "{colors.yellow-lit}"
  button-main-active:
    backgroundColor: "{colors.yellow-pressed}"
  field-search:
    backgroundColor: "{colors.night-pale}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    height: "2.75rem"
  field-search-hover:
    backgroundColor: "{colors.rule}"
  menu:
    backgroundColor: "{colors.night-raised}"
    textColor: "{colors.ink}"
    rounded: "{rounded.window}"
    padding: "0.375rem"
  menu-item-hover:
    backgroundColor: "{colors.light}"
    rounded: "{rounded.control}"
  window:
    backgroundColor: "{colors.night-raised}"
    textColor: "{colors.ink}"
    rounded: "{rounded.window}"
---

# Design System: Loose threads

What the web interface looks like, and why. What it is for is in `PRODUCT.md`. The values are those of
`web/src/theme.css`, `web/src/style.css` and `web/src/phone/phone.css`, which win if they differ.

## Overview

**Creative North Star: "The night metro"**

The page is a line map at night, on a second screen. Threads are stops, what joins them is a line, and one color
means one thing: yellow is the person's move, blue is Claude's. It is watched more than it is used, often from a
distance, so it says little, in large letters.

It replaces a page that had five zones, light and dark themes, a color for each project and an icon on each row.
Its author found it far too busy. What came of that is the first rule here: a new thing on the page takes the
place of another, or goes behind a click.

**Key Characteristics:**

- Two zones: a list, and the thread that is chosen.
- One theme, dark.
- One yellow button at a time.
- Titles only in the lists.

## Colors

Four blues of the same night, and two colors that mean something.

### Primary

- **Yellow line** (#ffb938): what is the person's move, the button that makes it, and what they have chosen: a tab, a
  setting.

### Secondary

- **Blue line** (#6ea0ff): what Claude is working on.

### Tertiary

- **Mint** (#6fe3c4): an idea, in the tree. It was chosen by measure: the violet tried first was too close to the
  blue, for everyone.

### Neutral

- **Night** (#111d45): behind the card. **Deep night** (#0c1535): behind the list. **Raised night** (#1a2859): a
  window. **Pale night** (#1b2a5c): a field, and what the pointer is on.
- **Ink** (#f1f4ff): text. **Soft ink** (#aab6e0): what can be read second.
- **Track** (#5a6aac): the lines of a tree, where no thread is ahead of another. It has 3 to 1 on deep night and no
  more: brighter, there is so much of it that it hides the yellow. It is also behind the words that a search finds and behind
  the text that is selected: a dark yellow was there first, and yellow is for whose move it is.
- **Rule** (#2c3a70): a line between two parts. It is also behind what has just changed on a card, and a field that the pointer
  is on. **Edge** (#7d8cc4): around what can be pressed, and under a link.
- **Closed** (#34437d): the sign of a thread that is done.
- **Light** (#ffffff14): over any of the blues, what the pointer or the keyboard is on in a menu or a window, and behind code.
  **Faint** (#ffffff0a): what the pointer is on, beside one that is chosen.
- **Alarm** (#ff9d8a): a card's folder that is on another branch, a session that didn't open.

### Named Rules

**The Two Lines Rule.** Yellow and blue are never decoration. A project has no color of its own.

**The Sign Rule.** The shape of a sign says the type of the thread, its color and its icon say where it is. A color
never says it alone, and the name is close: above the tree for whose move it is and for what isn't a plain exploration, under the
pointer for the others, on the card, and in what a screen reader says.

## Typography

**Font:** Cabin, a variable font served by the page itself, from 400 to 700.

### Hierarchy

- **Title** (700, 2.5rem, 1.12): the thread that is chosen. One on the page.
- **Window** (700, 2.125rem, 1.12): the title of the settings, and the word of welcome, which would reach the cross in the size of a
  title.
- **Name** (400, 1.3125rem, 1.2; 700 when chosen): a thread or a project in a list, and what Claude asks. In bold, the title of
  the other windows, and the two parts of the settings.
- **Body** (400, 1.125rem, 1.5): the text of a card, 40rem wide at most.
- **Heading** (600, body size, soft ink): the parts of a card. No capitals, no icon.
- **Small** (400, 1rem, soft ink): a date, a folder. Nothing on the page is smaller.
- **Code** (the size of the text around it): in the font that the system has for it. `font-size-adjust` makes its letters as tall
  as Cabin's, which are 0.49 of their size: Menlo's are taller, and would look like the larger text.

## Layout

The list takes 39% of the width, between 26 and 40rem, and scrolls with the page; the card stays in place beside
it. A row is 3.375rem high, whatever the list, so that a project and its days share theirs. Under 900px, the card
comes over the bottom of the list, and the days aren't shown.

The search starts where the card does, beside the list of what it finds. It is 20rem wide, and 40 like the text of a card while it is
in use. At the other end are the settings and, before them, the icon and the name of the notebook, when it has one: it is read once, to
know which of two pages this is, and must not come before what to go back to. Under 40rem, only the icon is left.

Titles that take several lines are further from each other than their lines are: 1rem in a list, 0.625 in _Compact_.

The person chooses the density. It changes the room around things and nothing else: letters, signs, buttons and the width of the
list are the same in both. _Compact_ lowers the rows to 2.375rem and takes away about half of the margins, so that more threads
show at once and a card has its two columns on a narrower screen. To read from a distance, the browser has its zoom.

## Elevation & Depth

Depth is a lighter blue. Only a window and a menu have a shadow (`0 24px 70px #03071880`), over a veil (`#060b1fb8`).

## Shapes

- A line is 6px wide. It turns at 45 degrees, and only to become a branch.
- A stop is round for an exploration, square for a build and a square on its corner for a bug, in which the icon stays upright. The
  one that is chosen has a second
  ring. An epic is round, and the only one filled with white: it is no stop, the threads under it are.
- A type has one icon, everywhere: a compass for an exploration, a hammer for a build, an insect for a bug, sheets for an epic. It is in
  the sign of a thread in progress, which has nothing more urgent to say, in that of a bug that isn't started, and beside its name wherever it
  is chosen.
- Corners have three sizes. **Box** (4px) is for what is small: the box of a task, the sign of a build, what is behind a word.
  **Control** (8px) is for what can be pressed or typed in, and for a row that is lit. **Window** (14px) is for what is over the
  page: a window, a menu, a message. One inside another follows it: a menu leaves 6px around its rows, and 8 and 6 make 14.
- The ends of a line are round.
- No borders around zones, rows or parts of a card. Space separates them.

## Motion

The page stays on a second screen all day: what moves says that something has changed, once, and then rests. Nothing
moves when the page opens, under the pointer or in a loop, and nothing has to end before the page can be used. One thing
is an exception, since it says what goes on and not what has changed: the lap.

**The Lap Rule.** For as long as Claude works on a thread, an arc goes around its sign, in 2.4s, and nothing else on the page
ever loops. It must stay weaker than the call: it never leaves the sign, the sign is hollow while those of the person are
filled, and all the arcs go around together, so that six sessions make one movement. It goes by steps, 30 a second, which
halves what it costs on a page that is open all day. When the server has stopped, it does too: the page no longer knows. A cursor
that blinks in the icon was tried, and was lost from afar; a sign that pales and comes back said less that work goes on.

**The One Call Rule.** Only a thread that becomes the person's to move calls for their eyes, because Claude asks something or
its last step is done: a ring leaves its sign, for 1.2s. Where the thread is only counted, beside a project or a folded branch, the number lights up instead. Nothing
else may use a ring, or be as strong. What looks done can wait: its thread is yellow, and doesn't call.

- **Claude starts or ends**: the color of the sign fades, for 600ms, and the arc comes in with it. When Claude ends, the call waits four seconds,
  since the card may still have a question that is settled.
- **A branch unfolds or folds**: its threads come out of their parent, for 350ms, and go back into it, for 250ms. At 200ms,
  the eye only saw that it was done.
- **A thread or a task comes, leaves or changes place**: the others slide, for 400ms.
- **A step ends**: the marker goes to the next stop, for 900ms, and the name of the new step fades in. On the card, the
  steps slide, for 400ms. A marker that pulsed all day was tried, and would have weakened the ring.
- **Another card**: it comes in from the side of the list, for 300ms, except when the arrows go through many.
- **The card changes**: the part that did lights up, for two seconds. It is behind the text, which stays readable. What the
  person has just ticked doesn't: they know.
- **A message or a window**: it fades in, for 250ms.

For those who asked their system for less motion, nothing slides or fades in, a marker is at its new stop at once, and there
is no ring and no lap: the sign of what Claude works on is filled with blue. Colors still change
gradually, and what has changed still lights up.

## Components

### The line

What to pick up: one line for each project, under its name, and one for the three places. Its stops carry no icon:
the line already says what they are, yellow where it is the person's to move, blue where Claude is working, and each stop has the same color: filled for the person, a ring with the lap for Claude. Those of the person
were white rings at first, and Claude's work drew the eye more than what waited for them. A thread
keeps its place when it goes from one to the other. Alone in its project, a stop has no line. One of
the three places can hold a thread that waits for nobody: its part of the line is the color of a track, and its stop is a white ring.

The name of this list, at the top, has a number in yellow beside it: the threads that are the person's to move and the sessions to
review. The title of the tab has it too, for a page that is behind another. It is all that changes on a page that is out of sight: the rest
waits for someone to see it, with what moves to say what has changed.

A color never says it alone: at the end of a stop is what the thread is at and, for one that waits for an answer, since when. In the
three places, that goes under the title, after the name of the project. Three are shown for each
project, the latest first, with the one whose question has waited the longest: it is about to be dormant, and must be seen before. The dormant ones are behind a link, which says in how many Claude asked something. What is at the end of a stop goes under its title when the list is too narrow
for both.

### To review

The sessions that wait for the person to say where they go have a line of their own, after those of the projects, as they can wait: it is yellow, as they
are the person's to move, and it isn't there when there are none. One that is chosen takes the place of the card, with what
it takes to decide and no more: what is asked of the person, in bold, then where it may go, its question, one yellow button that does
what was proposed, and what becomes of it if it is left out. No ring calls
for them.

### The tree

The threads of a project. Threads side by side share a line, which leaves their parent at 45 degrees. Their sign
is on the line: filled with yellow when the person has to act, a blue ring with the lap while Claude works, a white ring in progress, a dashed one for an
idea, pale for what is dormant, paused, done or set aside. The titles of all those, ideas too, are in soft ink: what is in progress
stands out. The title of one that is set aside is struck through, as a
task's is. A branch passes under the signs that it joins.

Over the tree, the signs that don't say what they mean have their name: the yellow ones, the blue one, that of a build, that of a bug and that of an
epic. They stay under the tabs as the tree scrolls, on a screen of 45rem at least. A moon, a pause or a tick needs no name there: all of
them took three lines, which left with the first threads.

When the project opens, its tree scrolls to the thread whose card shows, even if nobody chose it: the card says which project it is in.
From then on, the page only moves for a thread that the person chooses. On a narrow screen, where that card doesn't show, it stays at the top.

A branch where everything is dormant or paused is folded when the project opens. After that, only the person folds
and unfolds, and what they do on a thread changes no other: a thread that they finish stays in its place as long as it is
chosen. A folded branch says how many threads are in it, before
its arrow: yellow and bold when one of them waits for the person, soft ink otherwise.

A thread that has steps shows its way under its title: a small line, 3px wide, with a stop for each step, a white
marker on the one it is at, and the name of that one, cut when it is too long. The stops get closer when there are many. It is
the one thing that a row holds besides a title and what it comes after, and few rows have it. A count such as 4/9 would pass for the number of
threads in a folded branch.

A row has no button but its arrow, with one exception: the handle to drag it, in the margin, on the row that the
pointer or the keyboard is on and on no other. The whole row can be dragged; the handle is there for the keyboard, and to
say that it can.

While a thread is dragged, a line of ink between two rows says where it would go, and starts at the line of the branch that would
have it. The row that it is on is raised to pale night with a white edge: the two would be linked. The name of the project
stays in sight, with an edge, for the root. The thread and those that go with it are dimmed, and
nothing else moves until the drop.

A drop on a row never decides alone: a window asks for the link between the two, one line for each that makes sense, with its sign,
its name and what it does under it. The sign is an arrow that goes to the side for a part, down for what comes after, up for what comes before,
two equal lines for the same work, and the sheet of a note. Nothing there is yellow: no link is likelier than another.

A thread that waits for another says so under its title, in soft ink: “After” and the title of that one. It leaves once that one is done.

### The projects

One row for each, in the person's order. The handle that drags one is in the margin, and shows on the row that has
the pointer or the keyboard. A line of ink says where it will go. What is in no project stays last.

At the end of a row, whose move it is: “Claude is working” in blue and how many are the person's in yellow, both when both are true.
Between 900px and 80rem, they go under one another, for the name to keep its room.

Under 900px, which is also what zooming in comes to, there is no room for the days. The stop that they lead to goes under the name of its
project, with what it is at: from a distance, it is what the page is read for.

### The days

A thin line for each project, on the row of its name, which leads to a stop: the thread to go back to there, the one that opening the
project shows, with what it is at. A thread that is the person's to move comes before one of the three places that waits
for nobody, as when it is paused. The stop is yellow or blue as in Pick up, and there is none where nothing waits. The
days came first and in white, on the whole width: seen from afar, the past was all that the first page said.

One mark for each day, in soft ink, taller when there were more sessions, on a scale that is the same for every project. The
scale never starts lower than six sessions, so that a quiet week doesn't look like a busy one. Only the first day and today are named.

### The card

All of it, in one place that scrolls by itself. What it takes to go back comes first, and shows without scrolling on a screen of
1440 by 900: what the thread is at, what Claude asks, the button and where the person was, then what blocks. When the card has
50rem, what is to do goes beside that, then the sessions and what is around the thread, and what is only to be read goes under it.
Otherwise all is in one column: what is to do, what is to be read, what is around. Nothing is cut or folded, but the tasks of the
steps that are done, and a part that has nothing to say isn't there.

Once the button is out of sight, a bar takes the top of the card: the title on one line, and that same button, lower. It isn't there
before, so that there is only ever one yellow button.

A task has a box with corners: it isn't a stop. Only the box takes the click, on 0.6rem around it too, since the text has links.
What the thread is at is said close under the title, in words and in soft ink: its sign is in the list. When something looks done, a
few words there say how many. They are a link to the first one, which can be far down, unless the yellow button leads there. For a thread that was done in
another, a line there leads to that one.

What Claude asks comes first, after the sign of a question, which tells it from what started the thread: that one has
no sign. The sign is yellow when the answer is awaited, and soft on a thread that is dormant, paused or closed.

### The steps

The way of a thread, on its card: a line that goes down, 4px wide, soft behind the thread and track ahead of it. The
step it is at is the largest stop, a white ring, in bold, with what is written under it, then its tasks: their boxes
have corners, so that they aren't stops. Neither yellow nor blue: a step is nobody's move. Once they are all done, the
line ends with a yellow flag, the sign of the thread is one too, and the main button marks it as done: that is the
person's move. They all show, with their tasks, then come the tasks that are in no step. Those of a step that is
done are behind their count, after its name, for the one that the thread is at to come sooner. They show when one is left to do, or
was ticked without the person. Under one another, where the person was
comes before the steps, which can be long. Those that were set aside are under the end of the line, which doesn't go through them:
a ring, the name struck through, and the tasks that went with it.

The handle of a task is before its box, on the row that has the pointer or the keyboard. A task is dragged by it and by
nothing else, unlike a thread or a project: its text is there to be read, selected and copied. After the last word come two
icons, seen at the same time only: an arrow puts a task elsewhere, a branch makes a step a thread. On one that was set aside, an
arrow that turns back puts it back to do. They take no room, so
the text never moves for them. While a task is dragged, a line of ink says where it will go in a list, and the names of
the steps that can take it have an edge, as the name of a project has for a thread. In the list on the left, the thread
that would take it is raised. A step that is done takes none, and shows it by having no edge.

### What looks done

Under the step or the task, in small letters: two or three words in yellow, since it is the person's to say, then the words of the
reply in ink, between the quotation marks of the language, and what may be missing. Two links answer. They aren't yellow: the
main button is, and leads to the first of them, with a ring around it for the pointer too. It says “check”, since it confirms nothing by itself.
Each answer is 2rem high and wider than its word, which a pale ground shows under the pointer; the words stay in line with the note. One that was
ticked alone has the same note without the yellow: nobody waits.

### Buttons

- **Main**: yellow, 3.375rem high, one on the page and one in a window. Lighter under the pointer, darker when
  pressed, at 60% while a session opens. It is the likeliest move: check what looks done when the thread is yellow for that, say that the thread is done, go to the session that
  is open, start one for the step that the thread is at, resume the latest session, or else start one. When Claude asks something, resuming comes before the
  next step: the answer goes where the question was asked. A thread that is done or set aside has none: resuming it is underlined text,
  as nothing is left to do.
- **Others**: underlined text, beside the yellow one for the second likeliest move. An icon alone is for closing, for
  the settings, for the menu of a card and for putting a task or a step elsewhere, with its name for those
  who don't see it.
- A double click counts as one, and so does a key that is held down: what is done often puts another button, or the next line, in
  the same place.
- **Finder**: the window that asks where to put a thread or a task, or in which other it was done. Its title names the thread, a line
  says where it is and how many follow it, or what choosing one will do. A field, then what can be chosen, in
  rows as those of a menu, under a name for each group. The first one that matches is ready for `⏎`. Its height doesn't
  change while something is typed.
- **From the keyboard**: `⏎` on the thread that is chosen, in a list or in the search, goes to its button. A second one presses it.
- **Leftovers**: the window that lists what is left over in a thread or a step that is to be done, by step, then in none.
  A box ticks each, as on the card, and underlined text at the end of its line sets it aside or puts it elsewhere. A step that has tasks
  left can't be ticked yet: it has a small full stop, as a ring would look like its box. The
  yellow button is at 60% until nothing is left, and words beside it say so. For a thread that is done already there is none: the window closes by
  itself.
- **Idea**: the window where one is typed is the finder with its field alone, and a yellow button. Over the field, what it is, among an idea, a bug
  and an epic, each with its icon. It says where the idea
  goes, and stays open, with what was typed, when it can't be noted. A search that finds nothing offers the same, as a row
  with the sign of an idea.
- **A card that Claude proposes**: a box of dashes under the title, as the sign of an idea is made of dashes: nothing of it is there yet. The
  same part, from the same styles, on both pages. It has the steps of a card, hollow, and boxes that can't be ticked. A cross at the end of a step
  leaves it out: it is struck through, as what is set aside, and an arrow takes it back. One yellow button keeps it, and the two other
  choices are underlined beside it, or under it on a phone. What the person wants otherwise is typed in its place, under what was
  proposed. Until all that is settled, the button that starts a session is a plain link. It comes in 300ms, from half a line lower.
  While Claude is at it, the box has one line, and the lap is on the sign of the thread alone.
- **Menu**: behind three dots, at the end of the row, what is rarer: where else to open the thread, then what the person
  decides about it, with a line between the two. What it can become is behind “Status”, which says what it is now, unless there are only
  one or two choices. What it is for is behind “Type”. Each status and each type has its icon there, and a tick follows the one that it has.
  It offers only what makes sense for that thread, and nothing that the
  yellow button does already. Raised night over the page. What the pointer or the keyboard is on is lighter.
- A message that says what was changed has a button to undo it, when what was changed is no longer in sight. It leaves
  after six seconds, but not while the pointer or the keyboard is on it. It is at the bottom of the card, for the list to stay in sight.
- What has the keyboard has a 3px ring of ink around it.

### The empty notebook

As long as it has no thread, what one is takes the place of the card, and of the days: a title, two sentences, and the yellow
button that notes an idea. Under it, in soft ink, how sessions get there, by who files them.

### The server that has stopped

A line over the page, which stays in sight as the list scrolls, and the signs without their colors, dimmer: what they say may no
longer be so, and seen from afar, a page that no longer changes would pass for a quiet one. When it stops before the page has
shown anything, that line is there alone. What can't be read in the settings of Claude Code is said in the same place, and the page
starts under both, however many lines they take.

### Windows

The settings, what is left over in a thread, and where to put something. Escape, the cross or a click beside closes them.
They fade in for 250ms. What is only to be read is never in one.

The settings are in two parts, with a line between them: those of the notebook, then those of the browser. A choice counts at
once, and what it means is under it. Only what is typed has a button, which is yellow once there is something to save. The
title has the keyboard first: on a choice, an arrow would make another one by surprise. The first time, the same choices are under a
word of welcome, which says what the notebook is for, without those of the browser, and one yellow button starts. It stays at the bottom of the window when the choices
are too long for the screen: they fade away over it, which says that there are more.

### On a phone

A page of its own, for one hand and a few seconds: the same night, signs and words, and one thing at a time. A list or a card fills the
screen, and the menu stays under the thumb: Pick up, Sessions, Note, Projects. It opens on the list that was used last, never
on the note.

- **Letters**: the title of a list is 1.75rem and that of a card 1.875rem, a name is 1.25rem, the text 1.0625rem, and nothing is under
  1rem: a phone zooms in on a smaller field.
- **Under the thumb**: what can be pressed is 2.75rem high at least, and takes the whole line when it can. Nothing depends on a
  pointer that rests, or on a drag.
- **The note**: the field has the keyboard at once. Over it, what is noted, in a row of four, each with its icon: an idea, a bug, an epic or a
  note. What the field says while it is empty changes with it. Under it, a switch has Claude put the card in order: the whole line is pressed, and its knob
  slides in 180ms. It is white when on, and not yellow: it is a choice, not a move. Where the note goes is under that, underlined, beside the one yellow button:
  a tap changes it. Once noted, the field is empty again, and a message can undo it.
- **A note written again**: the whole note is pressed, with a pen at its right that says so. Its window has the field, “Remove”
  underlined on the left and the yellow “Save” on the right. Nothing is asked first: the message that follows can undo it.
- **The reach**: one line at the top, when there is something to say and only then: an icon and a single word, then a clock with how many
  notes wait. Signed out, it is a link, in ink. It explains nothing: what was noted isn't lost, and the count says it. A newer page
  is said in the same place, as a button: nothing changes under the fingers of who is reading. The page that follows says once that it is new.
- **The menu**: 3.25rem high, over the bar that the phone has there, in the room that the phone asks for: the words come
  0.875rem lower than it says. How many there are is at the corner of an icon, so that no word moves: in yellow for what is the
  person's to move, in blue for the sessions in which Claude works, when none of them waits.
- **The sessions**: one list in three parts, whose move it is first. A session has the sign of its thread, and its title. On no card, it has
  its own name, in the circle of an exploration. An arrow that leaves its box, at the end of the line, says that the line leads to the app of Claude.
  One that goes from a part to another slides there in 300ms, so that the eye can follow it.
- **What is pressed** lights up at once, as wide as the screen, and fades in 250ms: a finger hides what it is on.
- **The steps** have the line of the card on the computer, from the same styles. The whole name is pressed, not the stop alone.
  The count of the tasks of a step that is done is at the end of its name. A tick is drawn, for 250ms, and the lines that
  follow slide.
- **The menu of a thread**: its sign opens it, in 2.75rem, or its line once it is held for 400ms: a finger that moves by 9px scrolls
  instead. The line stays lit under it. Its status, its type and its place are each a row of choices, with the icon of
  each over its name, and the one that is so is on a lighter blue. What is pressed becomes that one, and the window leaves 140ms later.
  Nothing there is yellow: no choice is likelier than another. Holding is a shortcut, never the only way.
- **The tree of a project**: the lines and the signs of the computer, from the same styles, with 1.5rem for each branch and a word under each title. Once
  held, a thread follows the finger when it moves by 9px: its sign and its title, in a box of pale night over the finger, while
  its line is dimmed. The line of ink and the white edge say where it would go, as on the computer. Let go, it is in its
  new place, and the message that follows can take it back. What a drag does, the menu of the thread does too.
- **Sheets**: what chooses a place comes from the top, over the keyboard; the menu of a card comes from the bottom, near the thumb.
  They slide from their edge for 280ms, and back for 180ms. A message rises for 200ms. With less motion, they fade instead. Nothing
  moves by itself but the lap.
- **The session**: one yellow button under the title, which opens the session in the app of Claude, or the window that starts one.
  While Claude starts, a line has the place of that button, without its color, so that nothing jumps.
- **The window that starts one**: the whole prompt, in a field that grows with it, the name of the folder under it, and “Send”. The
  keyboard waits for a tap: there is something to read first. When nothing can start, it only says why.

## Do's and Don'ts

### Do:

- **Do** say what a color means in words too.
- **Do** keep a contrast of 4.5 to 1 for text on each blue it can be on.
- **Do** check a new sign at 1.25rem, the size it has in the legend.
- **Do** say what has changed when something moves, and let it be used meanwhile.
- **Do** try a change with a hundred threads, and with titles of sixty letters, or of a hundred without a space.
- **Do** say why something failed where it was asked for: a window can be longer than the screen.

### Don't:

- **Don't** put a question, a date or a button on a row of the tree. A thread's way, and the thread it comes after, are all that it
  can have.
- **Don't** show a choice that is made once: it goes in the settings.
- **Don't** add a second theme, or a color for a project.
- **Don't** use yellow for a heading, a link or a chart.
