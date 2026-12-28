import { expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'

// The mod against a notebook and a Haiku of the test's own: what it asks of each, and what it shows.
// How a card is really written is tested with the notebook, in test/.

const CARD = {
  id: 'cad', title: 'CAD', status: 'active', path: '~/.config/loose-threads/threads/cad.md', question: 'Can Claude do CAD?',
  where: 'It can.', asks: 'Which printer?', blocked: '', todo: ['Try a part', 'Buy filament'],
}
const SAID = { where: 'A part is drawn.', asks: '', blocked: '=', done: [1, 9], add: ['Print it'] }
const OPENING = { title: 'CAD with Claude', question: 'Can it?', where: 'It can.', asks: '', blocked: '', add: [], same: 0 }

type Request = { do: string; session: string; folder: string; cwd: string; transcript: string; since?: number; said?: string; card?: string; title?: string; what?: object }
type World = {
  requests: Request[]; prompts: string[]; status: (string | undefined)[]; tail?: string; asked: string[][]
  card: object | null; past: object; mismatched?: true; haiku: object | null; answer: string; failure?: string; node: string
}

function setUp(on: On): World {
  const world: World = {
    requests: [], prompts: [], status: [], asked: [], card: CARD, haiku: SAID, answer: '', node: 'v26.10.0',
    past: { title: '', prompts: ['Can Claude do CAD?'], reply: 'It can.', cards: [] },
  }
  const ran = (stdout: string, failure?: string) =>
    ({ value: { exitCode: failure === undefined ? 0 : 1, stdout, stderr: failure ?? '', isStdoutTruncated: false, isStderrTruncated: false } })
  on('process.run', (_, e) => {
    if (e.argv.includes('--version')) return ran(`${world.node}\n`)
    const request: Request = JSON.parse(e.init?.stdin ?? '')
    world.requests.push(request)
    if (request.do === 'keep') world.card = { ...CARD, id: request.card ?? 'new', title: request.title ?? CARD.title }
    const stdout = JSON.stringify({ lang: 'en', today: 'Monday 2026-12-28', card: world.card, ...(request.do === 'read' ? world.past : {}), ...(world.mismatched ? { mismatched: true } : {}) })
    return world.failure === undefined ? ran(stdout) : ran('', world.failure)
  })
  on('model.complete', (_, e) => {
    world.prompts.push(e.prompt)
    const usage = { input_tokens: 1, output_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 }
    return { value: world.haiku ? { isAnswered: true, text: JSON.stringify(world.haiku), usage } : { isAnswered: false, reason: 'aborted', usage } }
  })
  on('session.redact', (_, e) => ({ value: e.text.replaceAll('sk-secret', '[REDACTED]') }))
  on('session.id', () => ({ value: 's1' }))
  on('session.root', () => ({ value: '/work' }))
  on('session.cwd', () => ({ value: '/work/tree' }))
  on('session.info', () => ({ value: { transcriptPath: '/home/u/.claude/projects/-work/s1.jsonl' } }))
  on('ui.status', (_, e) => (world.status.push(e.text), { value: undefined }))
  on('ui.render', { component: 'PromptHint' }, ($, e) => {
    world.tail = e.props.tail
    const { Text } = $.ui.resolve(e)
    return <Text>{e.props.hint}</Text>
  })
  on('ui.log', () => ({ value: undefined }))
  on('tool.call', { tool: 'AskUserQuestion' }, (_, e) => {
    const [question] = e.questions
    world.asked.push(question!.options.map((o) => o.label))
    return { result: { questions: e.questions, answers: { [question!.question]: world.answer } } }
  })
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.end', (_, e) => ({ sessionId: e.sessionId }))
  on('prompt.submit', (_, e) => ({ text: e.text }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  return world
}

const typed = (text: string) => ({ wait: false, origin: { kind: 'composer' }, text }) as const
const ended = (answer: string, more = {}) => ({ answer, reason: 'answer', durationMs: 1, isAborted: false, turnId: 't', ...more }) as const
const thread = (args = '') =>
  ({ command: 'thread', args, origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 80 } }) as const
const HINT = { plugin: 'loose-threads', component: 'PromptHint', requestId: 'hint', surface: 'terminal', props: { isDraft: false, isWorking: false, hint: '? for shortcuts' } } as const
const last = (world: World, what: string) => world.requests.findLast((r) => r.do === what)

test('a reply updates the card the session is on', async ($, on) => {
  const world = setUp(on), clock = mock.clock(on)
  await $.prompt.submit(typed('Draw a part. The key is sk-secret'))
  await $.turn.complete(ended('Drawn in part.scad.'))
  await clock.settle()
  expect(last(world, 'update')).toEqual({
    do: 'update', session: 's1', folder: '/work', cwd: '/work/tree', transcript: '/home/u/.claude/projects/-work/s1.jsonl', card: 'cad',
    what: { where: 'A part is drawn.', asks: '', done: ['Try a part'], add: ['Print it'] },
  })
  expect(world.prompts[0]).toContain('Today: Monday 2026-12-28')
  expect(world.prompts[0]).toContain('The key is [REDACTED]')
  expect(world.prompts[0]).toContain('1. Try a part\n2. Buy filament')
  expect(world.status.at(-1)).toBeUndefined()
  await (await $.ui.mount(HINT)).unmount()
  expect(world.tail).toBe('Thread: CAD')
})

test('a session on no card costs no model call', async ($, on) => {
  const world = setUp(on), clock = mock.clock(on)
  world.card = null
  await $.prompt.submit(typed('Hello'))
  await $.turn.complete(ended('Hi.'))
  await clock.settle()
  expect(world.requests.map((r) => r.do)).toEqual(['replied'])
  expect(world.prompts).toEqual([])
  await (await $.ui.mount(HINT)).unmount()
  expect(world.tail).toBeUndefined()
})

test('an interrupted turn and a subagent change nothing; what was said then counts at the next reply', async ($, on) => {
  const world = setUp(on), clock = mock.clock(on)
  await $.prompt.submit(typed('First question'))
  await $.turn.complete(ended('Half', { reason: 'aborted', isAborted: true }))
  await $.turn.complete(ended('A report', { agentId: 'a1' }))
  await clock.settle()
  expect(world.requests).toEqual([])
  await $.prompt.submit(typed('Second question'))
  await $.turn.complete(ended('Both answered.'))
  await clock.settle()
  expect(world.prompts[0]).toContain('First question\n---\nSecond question')
})

test('a card that could not be updated says so, and is caught up at the next reply', async ($, on) => {
  const world = setUp(on), clock = mock.clock(on)
  world.haiku = null
  await $.prompt.submit(typed('Lost question'))
  await $.turn.complete(ended('Done.'))
  await clock.settle()
  expect(last(world, 'update')).toBeUndefined()
  expect(world.status.at(-1)).toContain('“CAD” could not be updated')
  world.haiku = SAID
  await $.turn.complete(ended('More.'))
  await clock.settle()
  expect(world.prompts.at(-1)).toContain('Lost question')
  expect(last(world, 'update')).toBeDefined()
  expect(world.status.at(-1)).toBeUndefined()
})

test('what was said before a request that failed counts at the next reply', async ($, on) => {
  const world = setUp(on), clock = mock.clock(on)
  world.failure = 'Error: git worktree: ETIMEDOUT'
  await $.prompt.submit(typed('Lost question'))
  await $.turn.complete(ended('Done.'))
  await clock.settle()
  expect(world.status.at(-1)).toBe('Loose threads: Error: git worktree: ETIMEDOUT')
  delete world.failure
  await $.turn.complete(ended('More.'))
  await clock.settle()
  expect(world.prompts.at(-1)).toContain('Lost question')
})

test('each reply is told apart from the one before, for the branches made in between', async ($, on) => {
  const world = setUp(on), clock = mock.clock(on, { now: 1_000 })
  await $.session.start({ cwd: '/work', surface: 'terminal', isInteractive: true })
  await clock.advance(5_000)
  await $.turn.complete(ended('On `fix/part`.'))
  await clock.advance(5_000)
  await $.turn.complete(ended('Done.'))
  await clock.settle()
  expect(world.requests.filter((r) => r.do === 'replied')).toMatchObject([
    { said: 'On `fix/part`.', since: 1_000, cwd: '/work/tree' },
    { said: 'Done.', since: 6_000 },
  ])
})

test('/thread proposes a card from the conversation, and writes it once chosen', async ($, on) => {
  const world = setUp(on)
  Object.assign(world, { card: null, haiku: OPENING, answer: 'New: CAD with Claude' })
  const { text } = await $.command.run(thread())
  expect(world.asked).toEqual([['New: CAD with Claude', 'Not now']])
  expect(last(world, 'keep')).toMatchObject({ title: 'CAD with Claude', what: { question: 'Can it?', where: 'It can.', asks: '', add: [] } })
  expect(text).toContain('“CAD with Claude”')
  await (await $.ui.mount(HINT)).unmount()
  expect(world.tail).toBe('Thread: CAD with Claude')
})

test('/thread proposes the card that is already about this, and joins it', async ($, on) => {
  const world = setUp(on), other = { ...CARD, id: 'other', title: 'Other' }
  Object.assign(world, { card: null, haiku: { ...OPENING, same: 2 }, answer: 'Add to: CAD', past: { ...world.past, cards: [other, CARD] } })
  mock.clock(on)
  await $.command.run(thread())
  expect(world.asked).toEqual([['Add to: CAD', 'New: CAD with Claude', 'Not now']])
  expect(last(world, 'keep')).toMatchObject({ card: 'cad' })
  expect(last(world, 'update')).toBeDefined()
})

test('/thread writes nothing when refused, mismatched, or already done', async ($, on) => {
  const world = setUp(on)
  Object.assign(world, { card: null, haiku: OPENING, answer: 'Not now' })
  expect((await $.command.run(thread())).text).toBe('This session is on no card.')
  world.mismatched = true
  expect((await $.command.run(thread('Title'))).text).toContain('stays off both')
  Object.assign(world, { mismatched: undefined, card: CARD })
  expect((await $.command.run(thread())).text).toContain('“CAD”')
  expect(last(world, 'keep')).toBeUndefined()
})

test('/thread with a title asks nothing, even when Haiku is out of reach', async ($, on) => {
  const world = setUp(on)
  Object.assign(world, { card: null, haiku: null })
  await $.command.run(thread('My CAD'))
  expect(world.asked).toEqual([])
  expect(last(world, 'keep')).toMatchObject({ title: 'My CAD', what: {} })
})

test('a notebook that fails says why', async ($, on) => {
  const world = setUp(on)
  world.failure = 'node:internal\nError: /home/u/config.json: Unexpected token\n    at x'
  expect((await $.command.run(thread())).text).toBe('Loose threads: Error: /home/u/config.json: Unexpected token')
})

test('a notebook that fails under an old Node says which one it needs', async ($, on) => {
  const world = setUp(on)
  world.failure = 'node:internal\nTypeError [ERR_UNKNOWN_FILE_EXTENSION]: Unknown file extension ".ts"\n    at x'
  world.node = 'v20.20.2'
  expect((await $.command.run(thread())).text).toBe(
    'Loose threads: the notebook did not answer. Node 20.20.2 is too old: it needs 26 or later',
  )
})
