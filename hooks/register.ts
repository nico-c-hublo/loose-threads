import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'
import type { CardForMod, Past, RunningSession } from '../src/protocol.ts'
import { cardAfterReply, changeCard, createCard, findCard, joinCard, readConversation, thisSession } from './notebook'
import type { $ } from './notebook'
import { afterExchange, fromConversation } from './summary'
import type { Opening } from './summary'
import { words } from './words'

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
async function show($: $, lang: string, card: CardForMod | null) {
  $.ui.status(undefined)
  await update($, onCard, () => (card ? words(lang).onCard(card.title) : null))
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
    $.ui.status(words(lang).late(card.title))
    $.ui.log(`card "${card.id}" not updated: ${reason(e)}`, { to: 'debug' })
  }
}

// Which thread the session is part of, in the person's words when they gave a title.
async function choose($: $, lang: string, past: Past, title: string, opening: Opening | null) {
  const W = words(lang)
  const plain = (s: string) => s.trim().toLowerCase()
  if (title) return { title, card: past.cards.find((c) => plain(c.title) === plain(title)) }
  const suggested = opening?.title || past.title || past.prompts[0]?.trim().split(/\s+/).slice(0, 6).join(' ') || ''
  const fresh = W.fresh(suggested)
  const same = opening?.same
  const options = [...(same ? [W.join(same.title)] : []), fresh, W.notNow]
  const answer = await $.ui.ask(W.ask, { header: W.header, options }).catch(() => W.notNow) // closed without an answer
  if (answer === W.notNow || !answer.trim()) return null
  if (same && answer === W.join(same.title)) return { title: same.title, card: same }
  return { title: answer === fresh ? suggested : answer.trim(), card: undefined }
}

async function keepSession($: $, title: string): Promise<string> {
  const session = await thisSession($)
  const conversation = await readConversation($, session)
  const W = words(conversation.lang)
  if (conversation.mismatched) return W.mismatched
  const { lang, today, card, ...past } = conversation
  if (card) return W.kept(card.title, card.path)
  if (!past.prompts.length && !title) return W.nothing

  const opening = past.prompts.length ? await fromConversation($, today, past).catch(() => null) : null // without Haiku, the card is only less filled
  const chosen = await choose($, lang, past, title, opening)
  if (!chosen) return W.notKept
  const { title: _, same: __, ...what } = opening ?? { title: '', same: null }
  const kept = chosen.card
    ? await joinCard($, session, chosen.card.id)
    : await createCard($, session, chosen.title, what)
  if (!kept.card) return W.notKept
  await show($, lang, kept.card)
  if (chosen.card && past.reply) await updateCard($, session, past.prompts.slice(-3), past.reply, await $.clock.now())
  return W.kept(kept.card.title, kept.card.path)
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
    $.clock.after(0, () => void showCard($, session).catch((error) => $.ui.status(words('en').failed(reason(error)))))
    return next(e)
  }).catch(($, e, next) => next(e))

  on('command.run', { command: 'thread' }, async ($, e) => {
    try {
      return { text: await keepSession($, e.args.trim()) }
    } catch (error) {
      return { text: words('en').failed(reason(error)) }
    }
  })

  on('ui.render', { component: 'PromptHint' }, async ($, e, next) => {
    const words = await read($, onCard)
    return next(words ? { ...e, props: { ...e.props, tail: [e.props.tail, words].filter(Boolean).join(' · ') } } : e)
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
          $.ui.status(words('en').failed(reason(error)))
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
