'use strict'
// A local timeline drives the same cues in the main window, drawer and edge.
let cueTimer
function phase() {
  const job = state.job
  if (!job) return 'simulate'
  const now = Date.now()
  if (job.finish && now >= job.finish) return 'complete'
  return now >= job.share && job.peer >= 0 ? 'collab' : 'working'
}
function acknowledge(index) {
  if (state.job?.lead === index && phase() === 'complete') {
    delete state.job
    return true
  }
  return false
}
function simulation() {
  if (state.job) stopJob()
  else {
    const lead = state.selected
    const peer = state.bots.findIndex((b, i) => i !== lead && !b.sleep)
    const now = Date.now()
    state.bots[lead].sleep = false
    state.job = { lead, peer, share: now + 5600, finish: now + 12800 }
  }
  save()
  render()
}
function badge(node, mode) {
  if (!node) return
  const mark = document.createElement('span')
  mark.className = 'jobMark ' + mode
  mark.innerHTML = icon(mode === 'complete' ? 'save' : mode === 'collab' ? 'meet' : 'forge')
  node.append(mark)
}
function cueActivity() {
  clearTimeout(cueTimer)
  const job = state.job,
    mode = phase()
  const inPeek = document.body.classList.contains('peekMode')
  const simulationButton = $('[data-action="simulate"]')
  if (simulationButton) {
    simulationButton.textContent = t(mode)
    simulationButton.title = t(mode === 'simulate' ? 'simulate' : mode === 'complete' ? 'ack' : 'cancel')
    simulationButton.setAttribute('aria-label', simulationButton.title)
    simulationButton.classList.toggle('finished', mode === 'complete')
  }
  for (const mark of document.querySelectorAll('.jobMark,.parcel')) mark.remove()
  refreshActivity()
  if (!job) return
  if (mode !== 'complete' && job.finish) {
    const target = mode === 'working' && job.peer >= 0 ? job.share : job.finish
    cueTimer = setTimeout(cueActivity, Math.max(1, target - Date.now() + 30))
  }
  if (inPeek) {
    const heads = document.querySelectorAll('.head')
    const headFor=(idx)=>Array.from(heads).find(h=>h.dataset.botId===state.bots[idx]?.id)
    badge(headFor(job.lead), mode)
    if (mode === 'collab') badge(headFor(job.peer), mode)
    return
  }
  const actor = (i) => actors.find((a) => a.bot === state.bots[i])
  const leader = actor(job.lead),
    peer = actor(job.peer)
  if (mode === 'complete') {
    for (const a of actors) {
      if (a.busy) {
        stop(a)
        a.busy = false
        a.el.classList.remove('busy')
        schedule(a)
      }
    }
    if (leader) {
      badge(leader.el, mode)
      if (!leader.bot.sleep) animate(leader, 'pet', t(mode))
    }
    return
  }
  const go = (a, x, y, text) => {
    if (!a || a.bot.sleep || drag?.actor === a) return
    a.nap = false
    updateSleep(a)
    a.busy = true
    a.el.classList.add('busy')
    walk(
      a,
      x,
      y,
      () => {
        animate(a, 'play', t(text))
      },
      1250,
    )
  }
  if (mode === 'working') {
    go(leader, 0.53, 0.87, 'working')
  } else {
    go(leader, 0.445, 0.87, 'handoff')
    go(peer, 0.555, 0.87, 'review')
    if (leader && peer) {
      const packet = document.createElement('span')
      packet.className = 'parcel'
      leader.stage.append(packet)
    }
  }
}
function refreshNotice(previous) {
  const id = $('.noticeHead')?.dataset.sender
  const idx = state.bots.findIndex((b) => b.id === id)
  if (idx < 0) return
  const before = previous.bots.find((b) => b.id === id)
  if (
    state.leftEdge !== previous.leftEdge ||
    state.eyesOnly !== previous.eyesOnly ||
    state.reduce !== previous.reduce ||
    JSON.stringify(before) !== JSON.stringify(state.bots[idx])
  ) showEyes(idx)
}
window.showEyes = (idx = state.job?.lead) => {
  const bot = state.bots[idx]
  if (!bot) return
  window.edgeLook = null
  clearLife()
  document.body.className =
    'noticeMode' + (state.eyesOnly ? ' eyesOnly' : '') + (state.leftEdge ? ' onLeft' : '') + (state.reduce ? ' reduced' : '')
  app.innerHTML = `<div class="noticeHead">${creature(bot)}</div><span class="dot"></span>`
  const head = $('.noticeHead')
  head.dataset.sender = bot.id
  const svg = head.querySelector('.toon')
  if (state.eyesOnly) fitEyePeek(svg)
  else {
    fitPortrait(svg)
    head.insertAdjacentHTML('beforeend','<svg class="edgeMail" aria-hidden="true" viewBox="0 0 42 32" stroke="#18162d" stroke-width="2.7" stroke-linejoin="round"><rect x="2" y="3" width="38" height="26" rx="5" fill="#ffd46a"/><path d="M4 5L21 19L38 5" fill="#fff3ba"/><circle cx="21" cy="18" r="4" fill="#fa725f"/></svg>')
    if(!state.reduce)svg.querySelectorAll('.arm').forEach(arm=>arm.animate([{rotate:'0deg'},{rotate:'40deg'},{rotate:'4deg'}],{delay:2500,duration:760,easing:'ease-in-out'}))
  }
}
