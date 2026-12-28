# Loose threads

A notebook of the things you explore with Claude Code. One Markdown card per thread says where you
were, what Claude asked and what's left to do; one key picks the thread up again in a Rex tab.

    node /path/to/loose-threads/bin/loose-threads.js

Needs Node 22 or later, [Rex](https://www.superlogical.com/rex) and Claude Code. No other dependency.

| Key | |
|---|---|
| `⏎` | Resume the thread's latest session in a tab. For an idea, or when the transcript is gone, start a session and link it to the card |
| `e` | Reply to what Claude asked |
| `/` | Search. If nothing fits, `⏎` notes what you typed as an idea |
| `n` | Note an idea |
| `s` | Next status: in progress, paused, done |
| `o` | Open the card in `$EDITOR` |
| `→` `←` | Open and close the card on a narrow screen |

What's meant for Claude is typed into its prompt and never sent: that stays up to you.

## Separate notebooks

A folder that holds a `.loose-threads` directory has its own notebook. Launched inside it, you see its
threads only. Launched anywhere else, you see everything but them.

    mkdir ~/personal/.loose-threads

| Launched | Cards and settings | Shows |
|---|---|---|
| in `~/personal` or below | `~/personal/.loose-threads/` | `~/personal` only |
| elsewhere | `~/.config/loose-threads/` | everything else |

A path belongs to the nearest folder above it that holds `.loose-threads`. A session or a card's `dir`
that belongs to another notebook is never shown as resumable, opened or used.

`config.json`, beside the cards' `threads/` directory, is optional:

    {
      "claudeConfigDir": "~/personal/.claude",
      "lang": "en",
      "machine": "Mac"
    }

- `claudeConfigDir`: the Claude Code configuration this notebook reads and opens sessions with. By
  default `CLAUDE_CONFIG_DIR` if it belongs to this notebook, otherwise `~/.claude`.
- `lang`: `en` or `fr`, for the interface.
- `machine`: the name written on the sessions started here. By default the host name.

## A card

`threads/<name>.md`. Everything is optional, sections come in any order, and one that isn't listed here
is shown as it is. A card changed elsewhere, by an editor or by Claude, shows at once.

    ---
    title: "Slow CI on main"
    status: active           (idea, active, paused or done)
    date: 2026-12-18         (last activity)
    dir: ~/code/app           (if the thread has a project)
    ---

    ## Question              what started it
    ## Where I was           a sentence or two, enough to go on without reading the session again
    ## Claude asks           the question left open; remove it once it's settled
    ## To do                 - [ ] to do, - [x] done
    ## Blocked by
    ## What we know          established facts, one per line
    ## Sessions              - date · machine · title · `session id` · folder, latest first

A card is about a thread, not a session: several sessions can share one. Keep the headings in English;
write the rest in any language.

Claude Code deletes transcripts after 30 days unless `cleanupPeriodDays` says otherwise. The card stays,
and tells you when a session is about to go.

## Filling it from past sessions

`bin/loose-threads-sessions.js` lists the Claude Code sessions of the current folder's notebook, and shows
what was said in the ones you name. To have Claude write the cards from them, start it in a folder of that
notebook and ask it to follow `prompts/fill-notebook.md`: it proposes the threads first, and waits for you.

## Code

`src/instance.js` decides which notebook this is, `src/store.js` reads and writes the cards,
`src/claude.js` opens the tabs, `src/view.js` draws, `src/app.js` handles the keys, `src/strings.js` holds
both languages, `src/transcripts.js` reads past sessions. `src/tui/` comes from `rex-pr-radar`. Tests: `npm test`.
