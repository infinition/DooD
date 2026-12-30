'use strict'
const scales = [6 * hour, day, 7 * day, 30 * day]
const scaleNames = ['timeHours', 'timeDay', 'timeWeek', 'timeMonth']
const planner = { span: 7 * day, start: 0, filter: '', events: [], watches: true }
let timelineClock, timelineObserver
const timeFormat = (at, options) => new Intl.DateTimeFormat(state.lang, options).format(at)
const clockLabel = (at) => timeFormat(at, { hour: '2-digit', minute: '2-digit' })
const dateLabel = (at) => timeFormat(at, { day: 'numeric', month: 'short' })
const planFaces = (ids) =>
  `<span class="timeFaces">${ids.map(byID).filter(Boolean).map(thumbnail).join('')}</span>`
const repeatOptions = (rule) =>
  repeats.map((k) => `<option value="${k}" ${k === rule ? 'selected' : ''}>${t(k)}</option>`).join('')
const planButton = (k, content, title = k, cls = '') =>
  `<button type="button" class="${cls}" data-plan="${k}" aria-label="${esc(t(title))}" title="${esc(t(title))}">${content}</button>`
const floorTime = (at, unit) => Math.floor(at / unit) * unit
function localInput(at) {
  const d = new Date(at)
  return new Date(at - d.getTimezoneOffset() * minute).toISOString().slice(0, 16)
}
function centerNow() {
  const p = planner,
    now = Date.now(),
    d = new Date(now)
  d.setHours(0, 0, 0, 0)
  p.start = p.span >= 6 * day ? +d - day : floorTime(now - p.span * 0.22, hour)
}
function timelineHTML() {
  if (!planner.start) {
    if (innerWidth < 660) planner.span = day
    centerNow()
  }
  if (!byID(planner.filter)) planner.filter = ''
  return `<main class="planner">
   <div class="timeTools"><div class="timePeriod">
    <strong id="period"></strong>${planButton('timePrev', icon('left'))}${planButton('timeNext', icon('right'))}${planButton('timeNow', t('timeNow'))}
    <input id="jumpDay" type="date" aria-label="${t('timeFrom')}">
   </div><div class="timeScale">
    ${planButton('in', icon('add'), 'zoomIn')}<input type="range" min="0" max="100" step="1" id="timeZoom" aria-label="${t('timeZoom')}">${planButton('out', icon('minus'), 'zoomOut')}
    <select id="scaleName" aria-label="${t('timeZoom')}">${scaleNames.map((k, i) => `<option value="${i}">${t(k)}</option>`).join('')}</select>
   </div>${planButton('timeNew', icon('add') + t('timeNew'), 'timeNew', 'timePrimary')}</div>
   <div class="timeGrid" tabindex="0" aria-label="${t('timeMove')}"></div>
   <section class="nextTimes"><div class="nextTop"><h2>${t('timeUpcoming')}</h2>
   ${planButton('timeLog',icon('repeat'))}
   <select id="timeFilter"  aria-label="${t('timeFilter')}"><option value="">${t('timeAll')}</option>${state.bots.map((b) => `<option value="${esc(b.id)}" ${planner.filter === b.id ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select>
   </div><div class="nextList"></div></section>
   <dialog class="planDialog"></dialog></main>`
}
function gridTicks(width) {
  const { start, span } = planner
  const gap =
    [
      15 * minute,
      30 * minute,
      hour,
      2 * hour,
      3 * hour,
      6 * hour,
      12 * hour,
      day,
      2 * day,
      3 * day,
      7 * day,
      14 * day,
    ].find((step) => (step * width) / span >= Math.min(89, width / 4.5)) || 14 * day
  const d = new Date(start)
  d.setHours(0, 0, 0, 0)
  if (gap > day) d.setDate(d.getDate() - Math.abs(Math.floor(+d / day) % (gap / day)))
  const ticks = []
  while (+d < start + span) {
    if (+d >= start) ticks.push({ at: +d, x: ((+d - start) / span) * width, day: gap >= day })
    if (gap >= day) d.setDate(d.getDate() + gap / day)
    else d.setTime(+d + gap)
  }
  return ticks
}
const shownTask = (m) => !m.cancelled && (!planner.filter || m.members.includes(planner.filter))
function paintTimeline() {
  const grid = $('.timeGrid')
  if (!grid || !grid.clientWidth) return
  const p = planner,
    { start, span } = p,
    now = Date.now()
  const label = grid.clientWidth < 600 ? 58 : 145
  const width = grid.clientWidth - label
  p.width = width
  p.label = label
  const end = start + span
  const pct = (at) => ((at - start) / span) * 100 + '%'
  const ticks = gridTicks(width).filter((o) => o.x < width - 42)
  const tickLines = ticks.map((o) => `<i class="timeLine" data-geometry="left:${o.x}px"></i>`).join('')
  const tickText = ticks
    .map(
      ({ at, x, day: long }) =>
        `<span data-geometry="left:${x}px"><small>${timeFormat(at, long ? { weekday: 'short' } : { day: 'numeric', month: 'short' })}</small>${long ? dateLabel(at) : clockLabel(at)}</span>`,
    )
    .join('')
  const fmt = new Intl.DateTimeFormat(state.lang, { month: 'short', day: 'numeric', year: 'numeric' })
  $('#period').textContent = fmt.formatRange(new Date(start), new Date(end - 1))
  $('#jumpDay').value = localInput(start).slice(0, 10)
  $('#timeZoom').value = (Math.log(span / scales[0]) / Math.log(scales.at(-1) / scales[0])) * 100
  $('#scaleName').value = scales.reduce(
    (a, b, i) => (Math.abs(Math.log(span / b)) < Math.abs(Math.log(span / scales[a])) ? i : a),
    0,
  )
  const tasks = state.tasks.filter(shownTask)
  const events = tasks
    .flatMap((m) => occurrences(m, start, end).map((at) => ({ m, at })))
    .sort((a, b) => a.at - b.at)
  p.events = events
  const rows = state.bots.filter((b) => !p.filter || p.filter === b.id)
  const rowHeight = clamp((grid.clientHeight - 59) / rows.length, 76, 108)
  const lanes = rows
    .map((b) => {
      const tone = colors[b.color] || '#bcfb66'
      const items = events.filter((o) => o.m.members.includes(b.id))
      const monitors = state.watchers.filter((w) => w.active && w.botId === b.id)
      const strips = monitors
        .map((w, i) => {
          const step = Math.max(15000, w.intervalMinutes * minute)
          const spacing = (width * step) / span
          const first = w.created || now
          const origin = first + Math.max(1, Math.ceil((start - first) / step)) * step
          const hint =
            w.name +
            ' · ' +
            t('timeMinutes').replace('{n}', Number(w.intervalMinutes).toLocaleString(state.lang))
          return origin < end
            ? `<button type="button" class="timeStrip" title="${esc(hint)}" aria-label="${esc(hint)}" data-watch="${esc(w.id)}" data-geometry="top:${i * 19 + 3}px;left:${pct(origin)};--spacing:${Math.max(spacing, 4)}px"></button>`
            : ''
        })
        .join('')
      const extra = monitors.length * 19
      const ends = []
      const cards = items
        .map((o) => {
          const { at, m } = o,
            index = events.indexOf(o)
          const x = ((at - start) / span) * width
          const dense = span > 11 * day || (width < 420 && span > day)
          const size = dense ? 16 : Math.min(166, Math.max(76, (width * day) / span - 8))
          const wideDay = !dense && span > 3 * day
          const midnight = new Date(at)
          midnight.setHours(0, 0, 0, 0)
          const startX = wideDay ? ((+midnight - start) / span) * width + 4 : x
          const left = Math.max(0, Math.min(startX, width - size - 2))
          let row = ends.findIndex((right) => left >= right + 4)
          if (row < 0) row = ends.length
          ends[row] = left + size
          const info = `${stamp(at)} · ${m.text} · ${compactName(m.members)}`
          return `<button type="button" data-event="${index}" title="${esc(info)}" aria-label="${esc(info)}" class="timeEvent ${dense ? 'pin' : ''} ${m.paused ? 'dim' : ''} ${m.start ? 'past' : ''}" data-geometry="top:${extra + row * (dense ? 24 : 52) + 12}px;left:${left}px;width:${size}px;--offset:${x - left}px">
       ${dense ? '' : `<small>${clockLabel(at)} ${m.paused ? 'Ⅱ' : m.start ? icon('save') : repeatsFor(m) !== 'once' ? icon('repeat') : ''}${m.members.length > 1 ? icon('group') : ''}</small><b>${esc(m.text)}</b>`}</button>`
        })
        .join('')
      const index = state.bots.indexOf(b)
      return `<div class="timeLane" data-geometry="--ink:${tone};min-height:${Math.max(rowHeight, extra + ends.length * (span > 11 * day || (width < 420 && span > day) ? 24 : 52) + 17)}px">
       ${planButton('lane:' + index, thumbnail(b) + `<b>${esc(b.name)}</b>`, 'timeNew', 'laneName')}
       <div class="laneSpace" data-lane="${index}">${tickLines}${strips}${cards}</div></div>`
    })
    .join('')
  grid.style.setProperty('--label', label + 'px')
  const needle =
    now >= start && now < end
      ? `<div class="timeNeedle" data-geometry="left:${pct(now)}"><b>${clockLabel(now)}</b></div>`
      : ''
  grid.innerHTML = `<div class="timeAxis"><div>${timeFormat(now, { timeZoneName: 'short' }).split(' ').at(-1)}</div><div class="axisTicks">${tickText}</div></div><div class="laneGroup">${lanes}<div class="needleWrap">${needle}</div></div>`
  for (const node of grid.querySelectorAll('[data-geometry]')) {
    for (const entry of node.dataset.geometry.split(';')) {
      const [key, value] = entry.split(':')
      if (value) node.style.setProperty(key, value)
    }
  }
  const upcoming = tasks
    .filter((m) => !m.start || m.running || m.interrupted || m.failed)
    .sort((a, b) => a.due - b.due)
  p.upcoming = upcoming
  const list = upcoming
    .map((m, i) => {
      const status = taskPhase(m)
      const repeat = repeatsFor(m)
      const tag = status === 'planned' ? repeat : status
      return `<button type="button" class="timeListItem" data-next="${i}">
      ${planFaces(m.members)}<span class="nextTitle"><b>${esc(m.text)}</b><small>${esc(compactName(m.members))}</small></span>
      <span class="ruleName">${repeat !== 'once' ? icon('repeat') : ''}${t(tag)}</span><time>${dateLabel(m.due)}<b>${clockLabel(m.due)}</b></time>${icon('right')}</button>`
    })
    .join('')
  const watches = state.watchers.filter((w) => byID(w.botId) && (!p.filter || p.filter === w.botId))
  const monitors = watches
    .map(
      (w) => `<button type="button" class="timeListItem" data-watch="${esc(w.id)}">
    ${planFaces([w.botId])}<span class="nextTitle"><b>${esc(w.name)}</b><small>${t('watchers')}</small></span>
    <time>${w.active ? t('timeMinutes').replace('{n}', Number(w.intervalMinutes).toLocaleString(state.lang)) : t('timePaused')}</time>${icon('right')}</button>`,
    )
    .join('')
  $('.nextList').innerHTML =
    list + monitors ||
    `<div class="planEmpty">${icon('plan')}<b>${t('timeEmpty')}</b><small>${t('timeHint')}</small></div>`
  refreshPortraits()
}
function clearTimeline() {
  clearTimeout(timelineClock)
  timelineObserver?.disconnect()
}
function timelineVisibility(flag) {
  clearTimeout(timelineClock)
  if (!flag || !$('.timeGrid')) return
  if (!$('.planDialog')?.open && !planner.dragging) paintTimeline()
  timelineClock = setTimeout(() => timelineVisibility(visible), minute - (Date.now() % minute) + 50)
}
function scaleTo(span, anchor = 0.5) {
  const target = clamp(span, scales[0], scales.at(-1))
  planner.start += (planner.span - target) * anchor
  planner.span = target
  paintTimeline()
}
function wireTimeline() {
  const root = $('.planner'),
    grid = $('.timeGrid'),
    p = planner
  $('#timeFilter').onchange = (e) => {
    p.filter = e.target.value
    paintTimeline()
  }
  $('#jumpDay').onchange = (e) => {
    if (e.target.value) {
      p.start = +new Date(e.target.value + 'T00:00')
      paintTimeline()
    }
  }
  $('#timeZoom').oninput = (e) => scaleTo(scales[0] * (scales.at(-1) / scales[0]) ** (+e.target.value / 100))
  $('#scaleName').onchange = (e) => scaleTo(scales[+e.target.value])
  root.onclick = (e) => {
    if (e.target.closest('dialog')) return
    const node = e.target.closest('button')
    if (!node || p.blockClick) return
    const { plan, event, next, watch } = node.dataset
    if (event != null) return editPlan(p.events[+event])
    if (next != null) {
      const m = p.upcoming[+next]
      p.start = m.due - p.span * 0.22
      paintTimeline()
      return editPlan({ m, at: m.due })
    }
    if (watch) {
      const w = state.watchers.find((x) => x.id === watch)
      if (w) {
        recipients = [w.botId]
        agendaOpen = true
        detailView = 'activity'
        pageTo('chat')
      }
      return
    }
    if (plan?.startsWith('lane:')) return editPlan({ bot: state.bots[+plan.split(':')[1]] })
    if (plan === 'timeLog') return scheduleChanges()
    if (plan === 'timeNew') return editPlan({})
    if (plan === 'timeNow') centerNow()
    if (plan === 'timePrev') p.start -= p.span
    if (plan === 'timeNext') p.start += p.span
    if (plan === 'in' || plan === 'out') return scaleTo(p.span * (plan === 'in' ? 0.5 : 2))
    paintTimeline()
  }
  let pinch
  grid.addEventListener('gesturestart', (e) => {
    e.preventDefault()
    pinch = p.span
  })
  grid.addEventListener('gesturechange', (e) => {
    e.preventDefault()
    if (pinch) scaleTo(pinch / e.scale)
  })
  grid.addEventListener('gestureend', () => { pinch = null })
  grid.onwheel = (e) => {
    if (e.ctrlKey) {
      // Chromium exposes trackpad pinch as a control-wheel event.
      e.preventDefault()
      if (pinch) return
      const offset = clamp((e.clientX - grid.getBoundingClientRect().left - p.label) / p.width, 0, 1)
      scaleTo(p.span * Math.exp(e.deltaY * 0.005), offset)
      return
    }
    if (!e.shiftKey && Math.abs(e.deltaY) >= Math.abs(e.deltaX)) return
    e.preventDefault()
    p.start += ((e.deltaX || e.deltaY) * p.span) / p.width
    paintTimeline()
  }
  grid.onkeydown = (e) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault()
      p.start += p.span * (e.key === 'ArrowRight' ? 0.2 : -0.2)
      paintTimeline()
    }
    if (e.key === '+' || e.key === '-') scaleTo(p.span * (e.key === '+' ? 0.5 : 2))
  }
  grid.onpointerdown = (e) => {
    if (e.button !== 0 || p.dragging || e.target.closest('.laneName,[data-watch]')) return
    const card = e.target.closest('[data-event]'),
      lane = e.target.closest('[data-lane]')
    const item = card && p.events[+card.dataset.event]
    if (item?.m.start) return
    const x = e.clientX,
      start = p.start,
      ratio = p.span / p.width
    const round = (at) => Math.round(at / (5 * minute)) * 5 * minute
    let moving = false,
      due
    grid.onpointermove = (ev) => {
      if (ev.pointerId !== e.pointerId || (Math.abs(ev.clientX - x) < 5 && !moving)) return
      if (!moving) {
        grid.setPointerCapture(e.pointerId)
        moving = p.dragging = true
      }
      const dx = ev.clientX - x
      if (card) {
        due = round(item.at + dx * ratio)
        card.style.transform = `translateX(${dx}px)`
        card.classList.add('moving')
        $('#period').textContent = stamp(due)
      } else {
        p.start = start - dx * ratio
        paintTimeline()
      }
    }
    grid.onpointercancel = grid.onpointerup = (ev) => {
      if (e.pointerId !== ev.pointerId) return
      grid.onpointermove = grid.onpointercancel = grid.onpointerup = null
      p.dragging = false
      if (moving) {
        p.blockClick = true
        setTimeout(() => (p.blockClick = false), 0)
        paintTimeline()
      }
      if (ev.type === 'pointercancel') return
      if (card && moving) return editPlan({ ...item, due })
      if (!card && !moving && lane) {
        const at = round(start + (x - lane.getBoundingClientRect().left) * ratio)
        editPlan({ bot: state.bots[+lane.dataset.lane], due: at })
      }
    }
  }
  timelineObserver = new ResizeObserver(() => paintTimeline())
  timelineObserver.observe(grid)
  timelineVisibility(visible)
  wirePortraits(root)
}

function editPlan({ m, at, due, bot }) {
  const dialog = $('.planDialog')
  const history = Boolean(m?.start)
  const multi = m && !history && repeatsFor(m) !== 'once'
  const title = history ? t(taskPhase(m)) : t(m ? 'timeEdit' : 'timeNew')
  const selected = new Set(m?.members || [bot?.id || planner.filter || current().id])
  const initial = Math.ceil((Date.now() + 10 * minute) / (5 * minute)) * 5 * minute
  const proposed = due ?? at ?? Math.max(initial, Math.ceil(planner.start / hour) * hour)
  const original = JSON.stringify(m)
  dialog.innerHTML = `<div class="nextTop"><h2>${title}</h2>${planButton('close', icon('close'), 'close')}</div>
    ${m?.interrupted ? `<p>${t('timeRecheck')}</p>` : ''}
    <textarea id="timeText" rows="3" maxlength="4000" placeholder="${t('timeTitle')}" aria-label="${t('timeTitle')}" ${history ? 'readonly' : ''}>${esc(m?.text || '')}</textarea>
    <div class="timePeople">${state.bots.map((b, i) => `<button type="button" aria-pressed="${selected.has(b.id)}" data-index="${i}" ${history ? 'disabled' : ''}>${thumbnail(b)}${esc(b.name)}</button>`).join('')}</div>
    ${multi ? `<label>${t('timeEditSeries')}<select id="applyTo"><option value="one">${t('timeOne')}</option><option value="series">${t('timeSeries')}</option></select></label>` : ''}
    ${
      history
        ? `<p>${stamp(m.due)}</p>`
        : `<label>${t('timeAt')}<input type="datetime-local" value="${localInput(proposed)}" id="timeDue"></label>
    <label>${t('timeRepeat')}<select id="timeRule">${repeatOptions(repeatsFor(m || {}))}</select></label>`
    }
    <small id="timeInfo" role="status"></small>
    <div class="timeActions">${
      history
        ? planButton('history', t('timeHistory'), 'timeHistory', 'timePrimary') +
          (m.running
            ? planButton('abort', t('stop'), 'stop', 'danger')
            : planButton('copy', t('timeRetry'), 'timeRetry'))
        : `
      ${m ? planButton('remove', t('timeRemove'), 'timeRemove', 'danger') + planButton('pause', t(m.paused ? 'timeResume' : 'timePause'), 'timePause') : ''}
      ${planButton('commit', t(m ? 'timeSave' : 'timeNew'), 'timeSave', 'timePrimary')}`
    }</div>`
  const info = $('#timeInfo')
  const changeScope = () => {
    if (!multi) return
    const single = $('#applyTo').value === 'one'
    $('#timeRule').parentNode.hidden = single
    dialog.querySelector('[data-plan="pause"]').hidden = single
    dialog.querySelector('[data-plan="remove"]').textContent = t(single ? 'timeSkip' : 'timeRemove')
    $('#timeDue').value = localInput(single ? proposed : m.due + (proposed - at))
  }
  if (multi) {
    $('#applyTo').onchange = changeScope
    changeScope()
  }
  if (!history && (!bridge || !isLiveAI())) info.textContent = t('timeNoModel')
  dialog.showModal()
  if (!m) $('#timeText').focus()
  dialog.onclick = (e) => {
    const button = e.target.closest('button')
    if (!button) return
    const { plan, index } = button.dataset
    if (plan === 'close') return dialog.close()
    if (index != null) {
      const id = state.bots[+index].id
      if (selected.has(id)) {
        if (selected.size > 1) selected.delete(id)
      } else selected.add(id)
      button.setAttribute('aria-pressed', selected.has(id))
      return
    }
    const task = m && state.tasks.find((x) => x.id === m.id)
    if (m && JSON.stringify(task) !== original) {
      info.textContent = t('timeChanged')
      return
    }
    if (plan === 'history') {
      recipients = m.members.filter(byID)
      agendaOpen = false
      compose = 'conversation'
      dialog.close()
      pageTo('chat')
      return
    }
    if (plan === 'copy') {
      dialog.close()
      editPlan({ m: undefined, due: initial, bot: byID(m.members[0]) })
      $('#timeText').value = m.text
      for (const b of dialog.querySelectorAll('[data-index]')) {
        if (m.members.slice(1).includes(state.bots[+b.dataset.index].id)) b.click()
      }
      return
    }
    const series = !multi || $('#applyTo').value === 'series'
    if (plan === 'abort') {
      stopJob()
    } else if (plan === 'pause') {
      task.paused = !task.paused
    } else if (plan === 'remove') {
      if (!button.dataset.confirm) {
        button.dataset.confirm = '1'
        button.textContent = t('timeConfirm')
        return
      }
      changeOccurrence(task, at, null, series)
    } else if (plan === 'commit') {
      const text = $('#timeText').value.trim(),
        due = Date.parse($('#timeDue').value)
      if (!text) {
        $('#timeText').focus()
        info.textContent = t('timeTitle')
        return
      }
      if (!Number.isFinite(due) || due < Date.now()) {
        info.textContent = t('timeLater')
        return
      }
      const members = [...selected].filter(byID)
      if (!members.length) {
        info.textContent = t('timeWho')
        return
      }
      const fields = { text, due, repeat: series ? $('#timeRule').value : 'once', members, waiting: false }
      if (task) changeOccurrence(task, at, fields, series)
      else
        state.tasks.push(
          anchorRule({ ...fields, id: newID(), kind: 'mission', created: Date.now(), live: true }),
        )
      if (due < planner.start || due > planner.start + planner.span) planner.start = due - planner.span * 0.22
      if (planner.filter && !members.includes(planner.filter)) planner.filter = $('#timeFilter').value = ''
    } else return
    dialog.close()
    save()
    paintTimeline()
  }
  dialog.onclose = () => {
    if (!dialog.open) paintTimeline()
  }
}

function scheduleChanges() {
  const local = Intl.DateTimeFormat().resolvedOptions().timeZone
  const zones = new Set([local,'UTC',...(Intl.supportedValuesOf?.('timeZone') || ['Europe/Paris','America/New_York','Asia/Tokyo'])])
  const dialog = openSheet(t('timeLog'),`<div class="stack"><label>${t('timeDisplayZone')} <select>${[...zones].map(z=>`<option>${esc(z)}</option>`).join('')}</select></label><small>${t('timeLogHelp')}</small><div class="timeEvents"></div></div>`)
  const select=dialog.querySelector('select')
  select.onchange=()=>{
    const format = zone=>new Intl.DateTimeFormat(state.lang,{timeZone:zone,dateStyle:'medium',timeStyle:'short'})
    const rows=(state.scheduleHistory||[]).filter(r=>r.members.some(byID)&&(!planner.filter||r.members.includes(planner.filter)))
    dialog.querySelector('.timeEvents').innerHTML=rows.map(r=>{
      const times=zone=>{
        const fmt=format(zone)
        return esc(zone+' · '+fmt.format(r.from)+' → '+(r.to?fmt.format(r.to):t('timeDeleted')))
      }
      return `<article><b>${esc(r.title)}</b><br><small>${esc(r.members.map(byID).filter(Boolean).map(b=>b.name).join(', '))} · ${format(select.value).format(r.at)} · ${t(r.series?'logSeries':'logSingle')}</small>
      <p>${times(select.value)}${r.zone!==select.value?'<br>'+times(r.zone):''}</p></article>`
    }).join('') || t('timeNoChanges')
  }
  select.onchange()
}
