const assert = require('node:assert/strict')
const test = require('node:test')
const { runInNewContext } = require('node:vm')
const { readFileSync } = require('node:fs')
const { resolve } = require('node:path')
function sandbox(stubs = {}) {
  const ctx = { window: {}, ...stubs }
  for (const file of ['runtime', 'schedule', 'inbox'])
    runInNewContext(readFileSync(resolve(__dirname, '../Web', file + '.js'), 'utf8'), ctx)
  return ctx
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
    bridge:true, isLiveAI:()=>true, runLiveMission(){},cueActivity(){},activeRun:null,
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
  assert.equal(state.tasks[2].running, true)
  assert.equal(state.job.finish, undefined)
  assert.equal(api.taskPhase(state.tasks[1]), 'cancelled')
  api.stopJob()
  assert.equal(state.tasks[2].cancelled, true)
})
