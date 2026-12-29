const { test } = require('node:test')
const assert = require('node:assert/strict')
const vm = require('node:vm')
const fs = require('node:fs')
process.env.TZ = 'Europe/Paris'
function studio() {
  let id = 0
  const ctx = {
    window: {},
    state: { tasks: [], bots: [{ id: 'a' }] },
    newID: () => String(++id),
    Date,
    taskAlarm: 0,
    isPet: false,
    isEdge: false,
    bridge: true,
    page: 'chat',
    clearTimeout() {
      ctx.fire = null
    },
    setTimeout(fn) {
      ctx.fire = fn
    },
    clamp: (x) => x,
    isLiveAI: () => true,
    byID: () => ctx.state.bots[0],
    cueActivity() {},
    runLiveMission() {
      ctx.calls++
    },
    calls: 0,
    save() {
      ctx.planNext()
    },
  }
  vm.runInNewContext(fs.readFileSync(__dirname + '/../Web/schedule.js', 'utf8'), ctx)
  return ctx
}
test('month end and local time survive short months and DST gaps', () => {
  const s = studio()
  const january = s.anchorRule({ due: +new Date(2027, 0, 31, 9), repeat: 'monthly' })
  const feb = s.following(january)
  assert.equal(feb.due, +new Date(2027, 1, 28, 9))
  assert.equal(s.following(feb).due, +new Date(2027, 2, 31, 9))
  const daily = s.anchorRule({ due: +new Date(2027, 2, 27, 2, 30), repeat: 'daily' })
  assert.equal(new Date(s.following(daily).due).getHours(), 3)
  assert.equal(s.following(s.following(daily)).due, +new Date(2027, 2, 29, 2, 30))
  assert.equal(
    s.following({ ...daily, repeat: 'weekdays', due: +new Date(2027, 2, 26, 2, 30) }).due,
    +new Date(2027, 2, 29, 2, 30),
  )
})
test('overrides do not duplicate or shift later occurrences', () => {
  const s = studio(),
    due = +new Date(2027, 4, 10, 9),
    day = 86400000
  const m = s.anchorRule({ id: 's', due, repeat: 'daily' })
  s.state.tasks.push(m)
  s.changeOccurrence(m, due + day, { due: due + day + 60000 }, false)
  assert.deepEqual([...s.occurrences(m, due, due + 3 * day)], [due, due + day * 2])
  assert.equal(s.state.tasks[1].repeat, 'once')
  s.changeOccurrence(m, due, null, false)
  assert.equal(s.state.tasks[2].due, due + 2 * day)
  assert.equal(s.state.tasks[2].seriesId, 's')
})
test('long runs block the queue until the actual response and never replay on restart', () => {
  const s = studio(),
    m = { id: 'a', due: Date.now() - 190000, members: ['a'], repeat: 'daily' }
  s.state.tasks.push(m, { id: 'b', due: m.due + 1, members: ['a'] })
  s.planNext()
  s.fire()
  m.start -= 180000
  s.planNext()
  assert.equal(s.fire, null)
  assert.equal(s.taskPhase(m), 'working')
  assert.equal(s.state.tasks.length, 3)
  s.finishMission(m, {})
  s.fire()
  assert.equal(s.calls, 2)
  assert.equal(s.recoverMissions(), true)
  assert.equal(s.taskPhase(s.state.tasks[1]), 'timeInterrupted')
  assert.equal(s.recoverMissions(), false)
  assert.equal(s.state.job, undefined)
  assert.equal(s.state.tasks.filter((t) => !t.start).length, 1)
})
test('native alarm ignores old deadlines and waits for a profile', () => {
  const s = studio()
  s.window.webkit = { messageHandlers: { studio: true } }
  s.post = (_, v) => (s.due = v)
  const m = { due: Date.now() - 5000, members: ['a'] }
  s.state.tasks.push(m)
  s.isLiveAI = () => false
  s.planNext()
  const old = s.due
  m.due += 1000
  s.planNext()
  s.window.onScheduleWake(old)
  assert.equal(m.waiting, undefined)
  s.window.onScheduleWake(s.due)
  assert.equal(m.waiting, true)
  s.isLiveAI = () => true
  s.planNext()
  s.window.onScheduleWake(s.due)
  assert.equal(s.calls, 1)
})
test('quiet hours defer late-night timestamps to 07:00 next morning', () => {
  const s = studio()
  s.state.quietHours = true
  const late = new Date(2026, 5, 10, 23, 30, 0).getTime()
  const afternoon = new Date(2026, 5, 10, 14, 0, 0).getTime()
  assert.equal(s.inQuietHours(late), true)
  assert.equal(s.inQuietHours(afternoon), false)
  const deferred = new Date(s.nextAfterQuietHours(late))
  assert.equal(deferred.getDate(), 11)
  assert.equal(deferred.getHours(), 7)
  assert.equal(deferred.getMinutes(), 0)
})
test('missed missions within 12h catch up by default, older than 12h or disabled skip cleanly', () => {
  const s = studio()
  const now = Date.now()
  const recent = { id: 'recent', due: now - 3 * 3600000, members: ['a'], repeat: 'once' }
  const stale = { id: 'stale', due: now - 15 * 3600000, members: ['a'], repeat: 'once' }
  const staleDaily = s.anchorRule({ id: 'daily', due: now - 20 * 3600000, members: ['a'], repeat: 'daily' })
  s.state.tasks.push(recent, stale, staleDaily)

  assert.equal(s.reconcileMissedMissions(now), true)
  // Within 12h: kept for catch-up
  assert.equal(recent.cancelled, undefined)
  assert.equal(recent.catchUp, true)
  // Older than 12h: skipped, and recurring series advances to next future occurrence
  assert.equal(stale.cancelled, true)
  assert.equal(stale.missed, true)
  assert.equal(staleDaily.cancelled, true)
  const nextFuture = s.state.tasks.find((t) => t.seriesId === 'daily' && !t.cancelled)
  assert.ok(nextFuture && nextFuture.due > now)

  // When catchUpMissed is disabled, even a 2h-old missed mission is skipped
  const sOff = studio()
  sOff.state.catchUpMissed = false
  const missedOff = { id: 'm-off', due: now - 2 * 3600000, members: ['a'], repeat: 'once' }
  sOff.state.tasks.push(missedOff)
  assert.equal(sOff.reconcileMissedMissions(now), true)
  assert.equal(missedOff.cancelled, true)
  assert.equal(missedOff.missed, true)

  // Recurring mission missed within 12h whose next occurrence is < 2h away skips catch-up to avoid double run
  const sNear = studio()
  const nearNow = new Date(2026, 5, 10, 6, 30, 0).getTime()
  const dailyNear = sNear.anchorRule({ id: 'daily-near', due: new Date(2026, 5, 9, 7, 30, 0).getTime(), repeat: 'daily', members: ['a'] })
  // Deferred to 22:30 the previous evening (8h overdue at 06:30), while next 07:30 slot is only 1h away
  dailyNear.due = new Date(2026, 5, 9, 22, 30, 0).getTime()
  sNear.state.tasks.push(dailyNear)
  assert.equal(sNear.reconcileMissedMissions(nearNow), true)
  assert.equal(dailyNear.cancelled, true)
  const advanced = sNear.state.tasks.find((t) => t.seriesId === 'daily-near' && !t.cancelled)
  assert.ok(advanced && advanced.due === new Date(2026, 5, 10, 7, 30, 0).getTime())
})
