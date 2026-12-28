// The notebook, through src/bridge.js: a hooks module has no Node, and the panel's own code decides
// which notebook a session belongs to and how a card is written.
import type { EngineInterface } from 'claude-code'

export type $ = EngineInterface
export type Session = { session: string; folder: string; cwd: string; transcript: string }
export type Card = {
  id: string
  title: string
  path: string
  question: string
  where: string
  asks: string
  blocked: string
  todo: string[]
}
export type Change = { where?: string; asks?: string; blocked?: string; done?: string[]; add?: string[] }
export type Past = { title: string; prompts: string[]; reply: string; cards: Card[] }
type Answer = { lang: string; today: string; card: Card | null; outside?: true }

// Read inside the hook: after a /clear, the same process goes on as another session.
export async function thisSession($: $): Promise<Session> {
  return {
    session: await $.session.id(),
    folder: await $.session.root(),
    cwd: await $.session.cwd(),
    transcript: (await $.session.info()).transcriptPath,
  }
}

// The bridge runs on the session's Node, which a project can set to an older one than package.json asks for.
const OLDEST_NODE = 26
async function nodeTooOld($: $): Promise<string> {
  const { stdout } = await $.process.run(['node', '--version'], { cwd: $.plugin.root, timeoutMs: 5_000 })
  const version = stdout.trim().replace(/^v/, '')
  return Number.parseInt(version) < OLDEST_NODE ? `. Node ${version} is too old: it needs ${OLDEST_NODE} or later` : ''
}

async function ask<T>($: $, session: Session, request: object): Promise<Answer & T> {
  const run = await $.process.run(['node', `${$.plugin.root}/src/bridge.js`], {
    cwd: $.plugin.root,
    stdin: JSON.stringify({ ...session, ...request }),
    timeoutMs: 10_000,
  })
  if (run.exitCode !== 0) {
    const reason = run.stderr.match(/^\w*Error: .*/m)?.[0] ?? 'the notebook did not answer'
    throw new Error(reason + (await nodeTooOld($)))
  }
  return JSON.parse(run.stdout)
}

export function findCard($: $, s: Session) {
  return ask($, s, { do: 'find' })
}
// The card, once the branch that the work got since the time `since` is noted on it.
export function cardAfterReply($: $, s: Session, said: string, since: number) {
  return ask($, s, { do: 'replied', said, since })
}
export function readConversation($: $, s: Session) {
  return ask<Past>($, s, { do: 'read' })
}
export function changeCard($: $, s: Session, card: string, what: Change) {
  return ask($, s, { do: 'update', card, what })
}
export function joinCard($: $, s: Session, card: string) {
  return ask($, s, { do: 'keep', card })
}
export function createCard($: $, s: Session, title: string, what: Change & { question?: string }) {
  return ask($, s, { do: 'keep', title, what })
}
