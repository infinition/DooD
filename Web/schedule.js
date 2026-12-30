'use strict'
const repeats = ['once', 'daily', 'weekdays', 'weekly', 'monthly']
const repeatsFor = (m) => (repeats.includes(m.repeat) ? m.repeat : 'once')
const minute = 60000,
  hour = 60 * minute,
  day = 24 * hour,
  CATCH_UP_WINDOW_MS = 12 * hour
function shouldCatchUpMissed() {
  return state?.catchUpMissed !== false
}
function inQuietHours(ts = Date.now()) {
  if (!state?.quietHours) return false
  const h = new Date(ts).getHours()
  return h >= 22 || h < 7
}
function nextAfterQuietHours(ts = Date.now()) {
  const d = new Date(ts)
  if (d.getHours() >= 22) d.setDate(d.getDate() + 1)
  d.setHours(7, 0, 0, 0)
  return d.getTime()
}
function nextDate(m, at = m.due) {
  const d = new Date(at)
  const rule = repeatsFor(m)
  if (rule === 'once') return Infinity
  if (rule === 'monthly') {
    const target = m.anchorDay || new Date(m.due).getDate()
    d.setDate(1)
    d.setMonth(d.getMonth() + 1)
    d.setDate(Math.min(target, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()))
  } else {
    d.setDate(d.getDate() + (rule === 'weekly' ? 7 : 1))
    if (rule === 'weekdays') while ([0, 6].includes(d.getDay())) d.setDate(d.getDate() + 1)
  }
  if (m.wallTime != null) d.setHours(Math.floor(m.wallTime / 60), m.wallTime % 60)
  return d.getTime()
}
function occurrences(m, start, end) {
  if (m.cancelled || !Number.isFinite(m.due)) return []
  if (m.start || repeatsFor(m) === 'once') return m.due >= start && m.due < end ? [m.due] : []
  const dates = []
  let at = m.due
  for (let i = 0; at < end && i < 40000; i++) {
    if (at >= start && !m.skip?.includes(at)) dates.push(at)
    const next = nextDate(m, at)
    if (!(next > at)) break
    at = next
  }
  return dates
}
function anchorRule(m) {
  const d = new Date(m.due)
  if (m.repeat === 'weekdays' && [0, 6].includes(d.getDay())) {
    d.setDate(d.getDate() + (d.getDay() === 0 ? 1 : 2))
    m.due = d.getTime()
  }
  m.wallTime = d.getHours() * 60 + d.getMinutes()
  m.anchorDay = d.getDate()
  if (m.repeat !== 'once') m.seriesId ??= m.id
  return m
}
function following(m, after = m.due) {
  if (repeatsFor(m) === 'once') return null
  const next = anchorRule({ ...m })
  next.anchorDay = m.anchorDay || next.anchorDay
  next.wallTime = m.wallTime ?? next.wallTime
  for (let i = 0; i < 40000; i++) {
    next.due = nextDate(next)
    if (next.due > after && !next.skip?.includes(next.due)) {
      next.skip = (next.skip || []).filter((at) => at > next.due)
      next.id = newID()
      return next
    }
  }
  return null
}
function changeOccurrence(m, at, values, series) {
  if (!state.tasks.includes(m) || m.start || m.cancelled) return false
  const log = state.scheduleHistory ??= []
  log.unshift({at:Date.now(), zone:Intl.DateTimeFormat().resolvedOptions().timeZone, title:(m.text||'').slice(0,120),
    members:m.members||[], from:at, to:values?.due, series:!!series, rule:values?.repeat})
  if(log.length>100)log.length=100
  if (repeatsFor(m) === 'once' || series) {
    if (!values) m.cancelled = true
    else {
      const first = values.repeat === m.repeat && at !== m.due && values.due === at ? m.due : values.due
      if (first !== m.due || values.repeat !== m.repeat) m.skip = []
      Object.assign(m, values, { due: first })
      anchorRule(m)
    }
  } else {
    if (at === m.due) {
      const next = following(m)
      if (next) state.tasks.push(next)
      m.cancelled = true
    } else m.skip = [...new Set([...(m.skip || []), at])]
    if (values)
      state.tasks.push({
        ...values,
        id: newID(),
        kind: 'mission',
        created: Date.now(),
        live: true,
        repeat: 'once',
      })
  }
  return true
}
function isNextOccurrenceNear(task, next, now) {
  if (!next || !Number.isFinite(next.due)) return false
  const remaining = next.due - now
  if (remaining <= 0) return true
  const rule = repeatsFor(task)
  const periodMs = rule === 'weekly' ? 7 * day : rule === 'monthly' ? 30 * day : day
  const threshold = Math.min(2 * hour, Math.max(15 * minute, periodMs * 0.25))
  return remaining <= threshold
}
function reconcileMissedMissions(now = Date.now()) {
  let changed = false
  const allowCatchUp = shouldCatchUpMissed()
  const snapshot = state.tasks.slice()
  for (const task of snapshot) {
    if (task.cancelled || task.start || task.paused || !Number.isFinite(task.due)) continue
    const overdueMs = now - task.due
    if (overdueMs <= 15000) continue
    const next = repeatsFor(task) !== 'once' ? following(task, now) : null
    const nearNext = next && isNextOccurrenceNear(task, next, now)
    if (allowCatchUp && overdueMs <= CATCH_UP_WINDOW_MS && !nearNext) {
      if (!task.catchUp) {
        task.catchUp = true
        changed = true
      }
    } else {
      if (next) state.tasks.push(next)
      task.cancelled = true
      task.missed = true
      changed = true
    }
  }
  return changed
}
function recoverMissions() {
  let changed = false
  for (const task of state.tasks) {
    if (task.running && !task.finish) {
      task.interrupted = true
      task.running = false
      if (state.job?.task === task.id) delete state.job
      changed = true
    }
  }
  if (reconcileMissedMissions()) changed = true
  return changed
}
function taskPhase(m) {
  if (m.cancelled) return 'cancelled'
  if (m.interrupted) return 'timeInterrupted'
  if (m.failed) return 'timeFailed'
  if (m.paused) return 'timePaused'
  if (!m.start) return m.due > Date.now() ? 'planned' : m.waiting ? 'timeWait' : 'queued'
  if (m.running) return m.members.length > 1 ? 'collab' : 'working'
  return m.finish && Date.now() >= m.finish ? 'complete' : 'working'
}
let missionRun
function stopJob() {
  const task = state.tasks.find((m) => m.id === state.job?.task)
  if (task && task.running) {
    task.cancelled = true
    if (missionRun) {
      if (typeof stopActiveTurn === 'function' && missionRun.threadKey) stopActiveTurn(missionRun.threadKey)
      else cancelRun(missionRun)
    }
  }
  delete state.job
}
let scheduleAlarm
if (typeof window !== 'undefined')
  window.onScheduleWake = (due) => {
    if (scheduleAlarm?.due === due) scheduleAlarm.fire()
  }
function planNext() {
  clearTimeout(taskAlarm)
  if (isPet || isEdge || !bridge) return
  const native = globalThis.window?.webkit?.messageHandlers?.studio
  if (scheduleAlarm) {
    scheduleAlarm = null
    post('scheduleWake', '')
  }
  if (missionRun || state.tasks.some((m) => m.running)) return
  if (reconcileMissedMissions()) save()
  const queue = state.tasks.filter((m) => !m.cancelled && !m.start && !m.paused).sort((a, b) => a.due - b.due)
  const m = queue.find((m) => !m.waiting || m.members.every((id) => isLiveAI(byID(id))))
  if (!m) return
  const fire = () => {
    scheduleAlarm = null
    if (!state.tasks.includes(m) || m.cancelled || m.start || m.paused || m.due > Date.now())
      return planNext()
    if (inQuietHours(Date.now())) {
      m.due = nextAfterQuietHours(Date.now())
      save()
      return planNext()
    }
    const ids = m.members.map((id) => state.bots.indexOf(byID(id)))
    if (ids.includes(-1)) {
      m.cancelled = true
      save()
      return
    }
    if (!m.members.every((id) => isLiveAI(byID(id)))) {
      m.waiting = true
      save()
      if (page === 'timeline') paintTimeline()
      return
    }
    const now = Date.now(),
      next = following(m, now)
    if (next) state.tasks.push(next)
    const [lead, peer = -1] = ids
    Object.assign(m, { start: now, share: now, waiting: false, running: true })
    state.job = { task: m.id, lead, peer, live: true, share: now }
    ids.forEach((i) => (state.bots[i].sleep = false))
    save()
    runLiveMission(m)
    if (['home', 'pods'].includes(page)) render()
    else if (page === 'timeline') paintTimeline()
    else cueActivity()
  }
  if (native) {
    scheduleAlarm = { due: String(m.due), fire }
    post('scheduleWake', scheduleAlarm.due)
  } else taskAlarm = setTimeout(fire, clamp(m.due - Date.now(), 10, 2147483000))
}
function finishMission(m, run, failed = false) {
  const task = state.tasks.find((t) => t.id === m.id) || m
  task.finish = Date.now()
  task.running = false
  task.failed = failed
  if (run.cancelled) task.cancelled = true
  if (state.job?.task === m.id) {
    if (task.cancelled || failed) delete state.job
    else state.job.finish = task.finish
  }
  if (missionRun === run) missionRun = null
  save()
  if (page === 'timeline') paintTimeline()
}
