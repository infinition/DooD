'use strict'
function thumbnail(bot) {
  return `<span class="avatar" data-bot="${bot.id}">${creature(bot)}</span>`
}
function nextPlannedTask(bot) {
  if (!bot || !Array.isArray(state?.tasks)) return null
  let earliest = null
  for (const m of state.tasks) {
    if (m.cancelled || m.start || m.paused || !Number.isFinite(m.due)) continue
    if (!Array.isArray(m.members) || !m.members.includes(bot.id)) continue
    if (!earliest || m.due < earliest.due) earliest = m
  }
  return earliest
}
function formatPlannedPreview(bot, now = Date.now()) {
  const next = nextPlannedTask(bot)
  if (!next) return t('planned')
  const lang = state?.lang || 'en'
  const diff = next.due - now
  if (diff <= 60000) return t('plannedSoon')
  if (diff < 3600000) {
    const mins = Math.max(1, Math.ceil(diff / 60000))
    return t('plannedInMin').replace('{m}', String(mins))
  }
  if (diff < 24 * 3600000) {
    const timeStr = new Intl.DateTimeFormat(lang, { hour: '2-digit', minute: '2-digit' }).format(new Date(next.due))
    const totalMins = Math.round(diff / 60000)
    const hrs = Math.floor(totalMins / 60)
    const rem = totalMins % 60
    const rel = lang.startsWith('fr')
      ? (rem ? `${hrs} h ${String(rem).padStart(2, '0')}` : `${hrs} h`)
      : (rem ? `${hrs}h${String(rem).padStart(2, '0')}` : `${hrs}h`)
    return t('plannedAtRel').replace('{time}', timeStr).replace('{rel}', rel)
  }
  const dayStr = new Intl.DateTimeFormat(lang, { weekday: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(next.due))
  return t('plannedAtDay').replace('{day}', dayStr)
}
let plannedPreviewTimer = 0
function schedulePlannedPreviewTick(hasNearPlanned, hasDates = false) {
  clearTimeout(plannedPreviewTimer)
  plannedPreviewTimer = 0
  if (!hasNearPlanned && !hasDates) return
  if (typeof page !== 'undefined' && page !== 'chat') return
  if (typeof visible !== 'undefined' && !visible) return
  if (typeof appActive !== 'undefined' && !appActive) return
  const now = new Date()
  const wait = hasNearPlanned ? 60000 - (now % 60000) + 120 : new Date(now).setHours(24,0,0,120) - now
  plannedPreviewTimer = setTimeout(() => {
    plannedPreviewTimer = 0
    if (typeof refreshPortraits === 'function' && document.querySelector('[data-preview]')) refreshPortraits()
  }, wait)
}
function portraitActivity(bot) {
  if (typeof liveDoodStates !== 'undefined' && liveDoodStates.has(bot.id)) {
    return liveDoodStates.get(bot.id).mode || 'working'
  }
  if (bot.sleep) return 'sleep'
  const job = state.job
  const task = state.tasks.find((m) => m.id === job?.task)
  const i = state.bots.indexOf(bot)
  if (job && (i === job.lead || i === job.peer || task?.members.includes(bot.id))) {
    const phaseName = phase()
    if (phaseName === 'complete' && i !== job.lead) return 'idle'
    return phaseName
  }
  return nextPlannedTask(bot) ? 'planned' : 'idle'
}
function plainPreviewText(raw) {
  let s = String(raw || '')
  if (!s) return ''
  s = s.replace(/\r\n?/g, '\n')
  s = s.replace(/```[^\n]*\n?([\s\S]*?)```/g, ' $1 ')
  s = s.replace(/^\s*\|?(?:\s*:?-{3,}:?\s*\|)+\s*:?-{3,}:?\s*\|?\s*$/gm, ' ')
  s = s.replace(/^\s{0,3}#{1,6}\s+/gm, '')
  s = s.replace(/^\s{0,3}(?:>\s?)+/gm, '')
  s = s.replace(/^\s{0,3}(?:[-*_]\s*){3,}$/gm, ' ')
  s = s.replace(/^\s*(?:[-*+]|\d+[.)])\s+/gm, '')
  s = s.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
  s = s.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
  s = s.replace(/`([^`]+)`/g, '$1')
  s = s.replace(/(\*\*|__|~~)([\s\S]*?)\1/g, '$2')
  s = s.replace(/(^|[\s([{"'«])(\*|_)([^\s*_](?:[^*_]*[^\s*_])?)\2(?=$|[\s.,!?;:)\]}"'»])/g, '$1$3')
  s = s.replace(/\|/g, ' ')
  return s.replace(/\s+/g, ' ').trim()
}
// Calendar boundaries follow local time, including the 23 and 25 hour days.
let sidebarFormat
function threadStamp(at, now, lang) {
  if (!Number.isFinite(at) || at<=0) return null
  const d=new Date(at)
  if (!Number.isFinite(+d)) return null
  if (sidebarFormat?.lang!==lang) {
    const fmt=options=>new Intl.DateTimeFormat(lang,options)
    sidebarFormat={lang, time:fmt({hour:'2-digit',minute:'2-digit',hourCycle:'h23'}),
      weekday:fmt({weekday:'long'}), date:fmt({day:'2-digit',month:'2-digit'}),
      year:fmt({day:'2-digit',month:'2-digit',year:'2-digit'}), full:fmt({dateStyle:'long',timeStyle:'short'})}
  }
  const f=sidebarFormat
  const day=date=>Date.UTC(date.getFullYear(),date.getMonth(),date.getDate())
  const diff=(day(new Date(now))-day(d))/86400000
  const label=diff===0?f.time.format(d):diff===1?t('yesterday'):
    diff>1 && diff<7?f.weekday.format(d):
    (d.getFullYear()===new Date(now).getFullYear()?f.date:f.year).format(d)
  return {label:label.charAt(0).toLocaleUpperCase(lang)+label.slice(1),full:f.full.format(d),iso:d.toISOString()}
}
function updateThreadStamp(row, at, now, names) {
  const button=row.querySelector('.person')
  const time=row.querySelector('time')
  const cache=row.stampCache
  if (cache && cache.at===at && cache.names===names && cache.lang===state.lang &&
      now>=cache.start && now<cache.end && cache.offset===new Date(now).getTimezoneOffset()) return
  const stamp=threadStamp(at,now,state.lang)
  row.stampCache={at,names,lang:state.lang,start:now,end:new Date(now).setHours(24,0,0,0),offset:new Date(now).getTimezoneOffset()}
  const detail=stamp?names+' · '+stamp.full:names
  if (button.title!==detail) {
    button.title=detail
    button.setAttribute('aria-label',detail)
  }
  if (!time) return
  time.hidden=!stamp
  if (!stamp) return
  if (time.textContent!==stamp.label)time.textContent=stamp.label
  if (time.dateTime!==stamp.iso)time.dateTime=stamp.iso
  if (time.title!==stamp.full)time.title=stamp.full
}
function refreshPortraits() {
  const states = new Map(state.bots.map((bot) => [bot.id, portraitActivity(bot)]))
  for (const node of document.querySelectorAll('.avatar[data-bot]')) {
    const id = node.dataset.bot
    const mode = states.get(id)
    node.dataset.status = mode
    node.classList.toggle('asleep', mode === 'sleep')
    node.style.setProperty('--delay', -0.81 * state.bots.indexOf(byID(id)) + 's')
    if (mode === 'complete' && node.lastMode !== 'complete' && !state.reduce) express(node, 'laugh')
    node.lastMode = mode
  }
  let hasNearPlanned = false, hasDates = false
  const nowTs = Date.now()
  for (const node of document.querySelectorAll('[data-preview]')) {
    const id = node.dataset.preview,
      bot = byID(id)
    const status = states.get(id)
    const liveInfo = typeof liveDoodStates !== 'undefined' ? liveDoodStates.get(id) : null
    const last = state.threads[id]?.lines.at(-1)
    if (bot && !liveInfo && status === 'planned') {
      const next = nextPlannedTask(bot)
      if (next && next.due - nowTs < 24 * 3600000) hasNearPlanned = true
    }
    const previewText = liveInfo?.label
      ? liveInfo.label
      : bot && status === 'planned'
        ? formatPlannedPreview(bot, nowTs)
        : bot && status !== 'idle'
          ? t(status)
          : last?.kind === 'handoff' && last?.targetBotId
            ? `${last.text} ${byID(last.targetBotId)?.name || ''}`.trim()
            : last?.kind === 'solicited' && last?.targetBotId
              ? `${last.text} ${byID(last.targetBotId)?.name || ''}`.trim()
              : plainPreviewText(last?.text) || (bot ? t(moods[bot.mood]) : t('group'))
    node.textContent = previewText
    node.classList.toggle('livePreview', Boolean(liveInfo))
    const row = node.closest('.personRow')
    if (row) {
      const at = last?.at || state.threads[id]?.lines.findLast(l=>l.at)?.at
      if(at) hasDates=true
      updateThreadStamp(row,at,nowTs,compactName(id.split('_')))
      row.classList.toggle('hasUnread', Boolean(state.threads[id]?.unread))
      const toggle = row.querySelector('.include')
      if (toggle) toggle.setAttribute('aria-pressed', String(recipients.includes(id)))
    }
  }
  schedulePlannedPreviewTick(hasNearPlanned,hasDates)
  for (const group of document.querySelectorAll('.tribeGroup[data-tribe]')) {
    const tr = (state.tribes || []).find((x) => x.id === group.dataset.tribe)
    const unread = Boolean(tr?.members?.some((id) => state.threads[id]?.unread))
    group.classList.toggle('hasUnread', unread)
  }
}
let portraitObserver
function observeReplies() {
  portraitObserver?.disconnect()
  portraitObserver = new IntersectionObserver((entries) => {
    for (const entry of entries) entry.target.classList.toggle('distant', !entry.isIntersecting)
  })
  for (const row of document.querySelectorAll('.answerRow')) portraitObserver.observe(row)
}
function wirePortraits(root = $('.inbox')) {
  let frame = 0,
    cursor,
    active = new Set()
  const reset = (node) => {
    node.style.removeProperty('--turn')
    node.style.removeProperty('--lean')
    node.querySelectorAll('.pupil').forEach((p) => (p.style.transform = ''))
  }
  const track = () => {
    frame = 0
    if (!root.isConnected || !visible || state.reduce || !cursor) return
    const next = new Set()
    for (const node of root.querySelectorAll('.avatar:not(.asleep)')) {
      if (node.closest('.distant')) continue
      const r = node.getBoundingClientRect()
      if (!r.width) continue
      const x = cursor.x - r.left - r.width / 2,
        y = cursor.y - r.top - r.height / 2
      if (Math.hypot(x, y) > Math.max(220, 3 * r.width)) continue
      next.add(node)
      aim(node.querySelectorAll('.pupil'), cursor.x, cursor.y, 6)
      node.style.setProperty('--turn', clamp(x * 0.055, -6, 6) + 'deg')
      node.style.setProperty('--lean', clamp(y * 0.035, -3, 3) + 'px')
    }
    for (const node of active) if (!next.has(node)) reset(node)
    active = next
  }
  root.onpointermove = (e) => {
    if (state.reduce) return
    cursor = { x: e.clientX, y: e.clientY }
    if (!frame) frame = requestAnimationFrame(track)
  }
  root.onpointerleave = () => {
    cursor = null
    active.forEach(reset)
    active.clear()
  }
}
