const assert = require('node:assert/strict')
const test = require('node:test')
const { runInNewContext } = require('node:vm')
const { readFileSync } = require('node:fs')
const { resolve } = require('node:path')
function sandbox(stubs = {}) {
  const ctx = { window: {}, ...stubs }
  for (const file of ['runtime', 'inbox'])
    runInNewContext(readFileSync(resolve(__dirname, '../Web', file + '.js'), 'utf8'), ctx)
  return ctx
}
const req = {
  id: 'a',
  text: 'bonjour',
  session: 'local',
  members: ['one'],
  kind: 'conversation',
  context: [{ animals: ['Pixel'] }],
}
test('first launch retains originals, snapshots stay independent and migration is idempotent', () => {
  const state = { bots: [{ name: 'Neb', items: [{ x: 0.31 }], rig: { eyes: { x: 1 } } }] }
  const { migrate } = sandbox({ state })
  migrate()
  migrate()
  assert.equal(state.gallery.length, 1)
  assert.equal(state.follow, true)
  state.bots[0].rig.eyes.x = 22
  assert.equal(state.gallery[0].rig.eyes.x, 1)
  assert.equal(state.gallery[0].items[0].x, 0.31)
  assert.equal(state.gallery[0].id, undefined)
})
test('stream events cannot cross sessions, launch tools or revive a deleted thread', () => {
  const { laRucheExchange, collectReply } = sandbox()
  const thread = { id: 'local', lines: [] }
  const emit = (event) => collectReply(thread, req, event, (x) => x)
  const session = '30360b3a-1341-40d1-ae8a-b6bb9ee78116'
  const exchange = laRucheExchange(req, 'one', null, emit)
  assert.equal(JSON.stringify(exchange.message), JSON.stringify({ type: 'message', text: 'bonjour' }))
  exchange.receive({ type: 'session', session_id: session })
  exchange.receive({ type: 'token', text: 'hel', session_id: session })
  exchange.receive({ type: 'token', text: 'unrelated', session_id: 'other' })
  exchange.receive({ type: 'tool_call' })
  exchange.receive({ type: 'token', text: 'lo', session_id: session })
  exchange.receive({ type: 'done', session_id: session })
  exchange.receive({ type: 'token', text: 'late', session_id: session })
  assert.equal(thread.sessions.one, session)
  assert.equal(thread.lines.length, 1)
  assert.equal(thread.lines[0].text, 'hello')
  assert.equal(laRucheExchange(req, 'one', session, emit).message.session_id, session)
  assert.equal(laRucheExchange({ ...req, kind: 'mission' }, 'one', session, emit), null)
  assert.equal(collectReply({ id: 'recreated' }, req, { type: 'token', from: 'one' }, String), false)
})
test('simulator enqueues missions and reports each recipient of a conversation', () => {
  const { simulationAdapter } = sandbox()
  const queue = [],
    replies = []
  const adapter = simulationAdapter({
    enqueue: (x) => queue.push(x),
    translate: String,
    botFor: () => ({ mood: 1 }),
  })
  adapter.dispatch({ ...req, members: ['a', 'b'] }, (x) => replies.push(x.from))
  assert.deepEqual(replies, ['a', 'b'])
  adapter.dispatch({ ...req, kind: 'mission' }, () => {})
  assert.equal(queue.length, 1)
})
test('timer selects the earliest eligible request, defers the next and skips cancellations', () => {
  let tick, delay
  const state = {
    bots: [{ id: 'one' }, { id: 'two' }],
    tasks: [
      { due: 3, members: ['one'] },
      { due: 1, cancelled: true },
      { due: 2, members: ['one', 'two'], id: 'first' },
    ],
  }
  const api = sandbox({
    state,
    page: 'forge',
    isPet: false,
    isEdge: false,
    clearTimeout() {},
    setTimeout(fn, ms) {
      tick = fn
      delay = ms
    },
    Date: { now: () => 1000 },
    clamp: (v, a, b) => Math.max(a, Math.min(v, b)),
    save: () => api.planNext(),
  })
  api.planNext()
  tick()
  assert.equal(state.job.task, 'first')
  assert.equal(state.job.peer, 1)
  assert.equal(delay, 15600)
  assert.equal(api.taskPhase(state.tasks[1]), 'cancelled')
  api.stopJob()
  assert.equal(state.tasks[2].cancelled, true)
})
