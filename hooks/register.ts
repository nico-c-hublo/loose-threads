import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'
import type { CardForMod, Past, RunningSession } from '../src/protocol.ts'
import { stringsFor } from '../src/strings/index.ts'
import type { Lang } from '../src/strings/index.ts'
import { cardAfterReply, changeCard, createCard, findCard, joinCard, readConversation, thisSession } from './notebook'
import type { $ } from './notebook'
import { afterExchange, fromConversation } from './summary'
import type { Opening } from './summary'

const onCard = atom({ plugin: 'loose-threads', key: 'onCard' } as const, null)

const reason = (e: unknown) => (e instanceof Error ? e.message : String(e))

// What the developer said since the card was last updated, an interrupted turn's messages included.
let said: string[] = []
// When the last reply came: a branch made since then is this session's work.
let replied = 0
// One update at a time, in the order of the turns: each starts from the card the last one wrote.
let updates: Promise<unknown> = Promise.resolve()

// The usual state is a few dim words; the status line, which Claude Code draws as a warning, is kept
// for a card that could not be updated.
async function show($: $, lang: Lang, card: CardForMod | null) {
  $.ui.status(undefined)
  await update($, onCard, () => (card ? stringsFor(lang).mod.onCard(card.title) : null))
}

async function showCard($: $, session: RunningSession) {
  const { lang, card } = await findCard($, session)
  await show($, lang, card)
}

async function updateCard($: $, session: RunningSession, asked: string[], answer: string, since: number) {
  const { lang, today, card } = await cardAfterReply($, session, answer, since)
  await show($, lang, card)
  if (!card) return
  try {
    await changeCard($, session, card.id, await afterExchange($, today, card, asked, answer))
  } catch (e) {
    said = [...asked, ...said]
    $.ui.status(stringsFor(lang).mod.late(card.title))
    $.ui.log(`card "${card.id}" not updated: ${reason(e)}`, { to: 'debug' })
  }
}

// Which thread the session is part of, in the person's words when they gave a title.
async function choose($: $, lang: Lang, past: Past, title: string, opening: Opening | null) {
  const strings = stringsFor(lang).mod
  const plain = (s: string) => s.trim().toLowerCase()
  if (title) return { title, card: past.cards.find((c) => plain(c.title) === plain(title)) }
  const suggested = opening?.title || past.title || past.prompts[0]?.trim().split(/\s+/).slice(0, 6).join(' ') || ''
  const fresh = strings.fresh(suggested)
  const same = opening?.same
  const options = [...(same ? [strings.join(same.title)] : []), fresh, strings.notNow]
  const answer = await $.ui.ask(strings.which, { header: strings.header, options }).catch(() => strings.notNow) // closed without an answer
  if (answer === strings.notNow || !answer.trim()) return null
  if (same && answer === strings.join(same.title)) return { title: same.title, card: same }
  return { title: answer === fresh ? suggested : answer.trim(), card: undefined }
}

async function keepSession($: $, title: string): Promise<string> {
  const session = await thisSession($)
  const conversation = await readConversation($, session)
  const strings = stringsFor(conversation.lang).mod
  if (conversation.mismatched) return strings.mismatched
  const { lang, today, card, ...past } = conversation
  if (card) return strings.kept(card.title, card.path)
  if (!past.prompts.length && !title) return strings.nothing

  const opening = past.prompts.length ? await fromConversation($, today, past).catch(() => null) : null // without Haiku, the card is only less filled
  const chosen = await choose($, lang, past, title, opening)
  if (!chosen) return strings.notKept
  const { title: _, same: __, ...what } = opening ?? { title: '', same: null }
  const kept = chosen.card
    ? await joinCard($, session, chosen.card.id)
    : await createCard($, session, chosen.title, what)
  if (!kept.card) return strings.notKept
  await show($, lang, kept.card)
  if (chosen.card && past.reply) await updateCard($, session, past.prompts.slice(-3), past.reply, await $.clock.now())
  return strings.kept(kept.card.title, kept.card.path)
}

export const register: Register = (on) => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'thread',
      description: 'Put this session on a card of your Loose threads notebook',
      argumentHint: '[title]',
    })
    const session = await thisSession($)
    replied = await $.clock.now()
    $.clock.after(0, () => void showCard($, session).catch((error) => $.ui.status(stringsFor('en').mod.failed(reason(error)))))
    return next(e)
  }).catch(($, e, next) => next(e))

  on('command.run', { command: 'thread' }, async ($, e) => {
    try {
      return { text: await keepSession($, e.args.trim()) }
    } catch (error) {
      return { text: stringsFor('en').mod.failed(reason(error)) }
    }
  })

  on('ui.render', { component: 'PromptHint' }, async ($, e, next) => {
    const shown = await read($, onCard)
    return next(shown ? { ...e, props: { ...e.props, tail: [e.props.tail, shown].filter(Boolean).join(' · ') } } : e)
  }).catch(($, e, next) => next(e))

  on('prompt.submit', ($, e, next) => {
    if (!e.isMeta) said.push(e.text)
    return next(e)
  }).catch(($, e, next) => next(e))

  // Off the turn's path, so the prompt comes back at once.
  on('turn.complete', async ($, e, next) => {
    const result = await next(e)
    if (e.agentId || e.reason !== 'answer' || !e.answer.trim()) return result
    const asked = said
    said = []
    const session = await thisSession($)
    const since = replied
    replied = await $.clock.now()
    const { answer } = e
    $.clock.after(0, () => {
      updates = updates
        .then(() => updateCard($, session, asked, answer, since))
        .catch((error) => {
          said = [...asked, ...said]
          $.ui.status(stringsFor('en').mod.failed(reason(error)))
        })
    })
    return result
  }).catch(($, e, next) => next(e))

  // Someone who leaves right after a reply gives the last update what little time an exit allows.
  on('session.end', async ($, e, next) => {
    await Promise.race([updates, $.clock.sleep(1000)])
    if (e.reason === 'clear') {
      said = []
      await show($, 'en', null)
    }
    return next(e)
  }).catch(($, e, next) => next(e))
}
