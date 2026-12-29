const assert = require('node:assert/strict')
const test = require('node:test')
const { runInNewContext } = require('node:vm')
const { readFileSync } = require('node:fs')
const { resolve } = require('node:path')

function sandbox(overrides = {}) {
  const state = overrides.state || {
    bots: [
      { id: 'a', name: 'Ooze', sleep: true },
      { id: 'b', name: 'Brainy', sleep: false },
      { id: 'c', name: 'Glitch', sleep: false },
    ],
    selected: 0,
    threads: {},
  }
  const ctx = {
    state,
    page: 'pods',
    current: () => state.bots[state.selected],
    byID: (id) => state.bots.find((b) => b.id === id),
    phase: () => 'simulate',
    clamp: (v, a, b) => Math.max(a, Math.min(v, b)),
    ...overrides,
  }
  runInNewContext(readFileSync(resolve(__dirname, '../Web/social.js'), 'utf8'), ctx)
  return ctx
}

test('shortSpeech trims long replies cleanly at word boundaries', () => {
  const { shortSpeech } = sandbox()
  assert.equal(shortSpeech('Hello   world'), 'Hello world')
  const long = 'One two three four five six seven eight nine ten eleven twelve thirteen'
  const out = shortSpeech(long, 32)
  assert(out.length <= 32)
  assert(out.endsWith('…'))
  assert(!out.endsWith(' …'))
})

test('startVisit wakes participants, scopes pods to host, and filters latest replies', () => {
  const api = sandbox()
  const now = Date.now()
  api.startVisit(['a', 'b', 'c'], now)
  assert.equal(api.state.bots[0].sleep, false)
  assert.equal(api.state.social.key, 'a_b_c')
  assert.ok(api.groupForScene())

  api.state.selected = 1
  assert.equal(api.groupForScene(), null)

  api.state.selected = 0
  api.state.threads.a_b_c = {
    id: 't1',
    lines: [
      { mine: true, text: 'old' },
      { from: 'b', text: 'old reply' },
      { mine: true, text: 'new question' },
      { from: 'a', text: 'first answer' },
      { from: 'c', text: 'second answer' },
    ],
  }
  const replies = api.latestReplies(api.currentVisit())
  assert.deepEqual(
    replies.map((l) => [l.from, l.text]),
    [
      ['a', 'first answer'],
      ['c', 'second answer'],
    ],
  )
})

test('expired visits return null', () => {
  const api = sandbox()
  api.startVisit(['a', 'b'], Date.now() - 200000)
  assert.equal(api.currentVisit(), null)
  assert.equal(api.groupForScene(), null)
})

test('a visit stays silent until a live answer or explicit replay', () => {
  const timers = []
  const api = sandbox({
    visible: true, appActive: true, $: () => ({}), clearTimeout() {},
    setTimeout(fn, delay) { timers.push({ fn, delay }) },
  })
  api.startVisit(['a'])
  const lines = Array.from({length: 40}, (_, i) => ({from:'a',text:'archive ' + i}))
  api.state.threads.a = { lines }
  const visit = api.currentVisit()
  assert.equal(api.latestReplies(visit).length, 0)
  lines.unshift({ mine: true, text: 'question' })
  lines.push({ from:'a', text:'log', activity:true }, { from:'a', text:'notice', watchEvent:true })
  assert.deepEqual(api.latestReplies(visit).map(l => l.text), ['archive 39'])
  api.gatherInScene = () => {}
  api.showVisit()
  assert.equal(timers.length, 1)
  assert.ok(timers[0].delay > 100000)
  api.speakNewReplies('b', [{ from:'b',text:'unrelated' }])
  assert.equal(timers.length, 1)
  api.speakNewReplies('a', [{ from:'a',text:'new' }])
  assert.equal(timers.length, 2)
  assert.equal(timers[1].delay, 0)
})
