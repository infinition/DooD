'use strict'
// Only the thread pointer and timing travel between views. Text stays in its original thread.
const visitDuration = 120000
let visitTimer, speechTimer, socialResize, sceneSpeech

function currentVisit() {
  const g = state.social
  if (!g || Date.now() - g.at >= visitDuration || !g.ids.every(byID)) return null
  return g
}
function startVisit(ids, at = Date.now()) {
  const key = ids.slice().sort().join('_')
  state.social = { key, ids: ids.slice(), at }
  for (const id of ids) byID(id).sleep = false
}
function groupForScene() {
  const g = currentVisit()
  if (!g || !['pods', 'home', 'meet'].includes(page)) return null
  if (page === 'pods' && g.ids[0] !== current().id) return null
  if (
    ['working', 'collab'].includes(phase()) &&
    [state.job.lead, state.job.peer].some((i) => g.ids.includes(state.bots[i]?.id))
  )
    return null
  return g
}
function latestReplies(g) {
  const lines = state.threads[g.key]?.lines || []
  // Explicit replay only. Never read a whole imported thread or intermediate tool updates.
  const start = lines.findLastIndex((line) => line.mine)
  if (start < 0) return []
  const seen = new Set()
  return lines.slice(start + 1).reverse().filter((line) => {
    if (!g.ids.includes(line.from) || !line.text?.trim() || seen.has(line.from) ||
        line.activity || line.watchEvent || line.noRecall || line.peerIncoming || line.fiction) return false
    seen.add(line.from)
    return true
  }).reverse()
}
function shortSpeech(text, max = 84) {
  const chars = Array.from(text.replace(/\s+/gu, ' ').trim())
  if (chars.length <= max) return chars.join('')
  const head = chars.slice(0, max - 1).join('')
  return (head.lastIndexOf(' ') > max * 0.6 ? head.slice(0, head.lastIndexOf(' ')) : head) + '…'
}
let dropInTimer, nextVisitAt=0
// Local stopovers never create a chat, a task or an invitation in the message store.
function friendlyVisit(a, chance=Math.random){
  if(page!=='pods'||actors.length!==1||a.bot!==current()||!state.auto||state.night||state.chatOnly||
     isWidget||isEdge||isPet||state.reduce||lowPowerMode||!daily.enabled()||a.bot.sleep||a.nap||
     a.busy||a.scene||a.social||a.motion||a.duet||a.partner||drag||sceneSpeech||menu||contextOpen||
     state.job||liveDoodStates.size||currentVisit()||isGenerating()||inQuietHours()||
     state.tales?.[a.bot.id]?.mode==='off'||Date.now()<nextVisitAt||chance()>.075||
     document.querySelector('dialog[open],.petActions,.petEditor'))return false
  const friends=state.bots.filter(b=>b!==a.bot&&!b.sleep&&state.tales?.[b.id]?.mode!=='off'&&daily.bondType(a.bot,b))
  if(!friends.length)return false
  const friend=pick(friends)
  const side=a.x>.5?-1:1
  const guest=inviteToStage(a.stage,friend,side>0?0:1)
  guest.x=clamp(a.x+side*.098,.055,.945)
  guest.y=clamp(a.y-.05,.73,.92)
  position(guest)
  guest.el.animate([{opacity:0,translate:side*89+'px -9px'},{opacity:1,translate:'0px 0px'}],{duration:380,easing:'ease-out'})
  if(!duets.start(a,false,guest)){visitPod();return false}
  nextVisitAt=Date.now()+240000*presenceFactor()
  clearTimeout(dropInTimer)
  dropInTimer=setTimeout(()=>{
    if(!actors.includes(guest))return
    visitPod()
  },8300)
  return true
}
function clearVisit() {
  clearTimeout(dropInTimer)
  clearTimeout(visitTimer)
  clearTimeout(speechTimer)
  socialResize?.disconnect()
  sceneSpeech = null
}
function podGuests() {
  const g = groupForScene()
  return g ? g.ids.slice(1).map(byID) : []
}
function inviteToStage(stage, bot, i) {
  addActor(stage, bot, i % 2 ? 0.28 : 0.72, 0.84)
  const guest = actors.at(-1)
  guest.guest = true
  guest.el.classList.add('visitor')
  guest.el.dataset.name = bot.name
  guest.el.onpointerdown = null
  guest.el.onclick = () => duets.start(guest,true) || express(guest.el, 'laugh')
  return guest
}
function visitPod() {
  const stage = $('#stage')
  if (!stage || page !== 'pods') return
  const job = state.job
  const active = phase() === 'collab' && [job.lead, job.peer].includes(state.selected)
  const guests = active ? [state.bots[job.lead === state.selected ? job.peer : job.lead]] : podGuests()
  for (const a of actors.filter((a) => a.guest && !guests.includes(a.bot))) {
    stop(a)
    clearTimeout(a.reaction)
    a.el.remove()
    actors.splice(actors.indexOf(a), 1)
  }
  guests.forEach((bot, i) => {
    if (!actors.some((a) => a.bot === bot)) inviteToStage(stage, bot, i)
  })
}
function sendFromScene(g) {
  const input = $('#podReply')
  if (!input) return
  const text = input.value.trim()
  if (!text) return
  const existing = (state.threads[g.key] ??= { id: newID(), lines: [] })
  const request = {
    id: newID(),
    session: existing.id,
    kind: 'conversation',
    text,
    due: Date.now(),
    members: g.ids.slice(),
    context: g.ids.map((id) => ({ id, ...podContext(byID(id)) })),
    created: Date.now(),
  }
  existing.lines.push({ mine: true, text, at: request.created, task: null })
  input.value = ''
  g.at = Date.now()
  if (typeof isLiveAI === 'function' && isLiveAI()) {
    save()
    runLiveConversation(request, g.key)
    return
  }
  existing.lines.pop()
  toast(t('setupAIHint'))
}
function gatherInScene(g) {
  const members = g.ids.map((id) => actors.find((a) => a.bot.id === id)).filter(Boolean)
  if (!members.length) return
  const group = members.length > 1
  const stage = $('#stage')
  if (group) {
    const n = members.length
    const size = Math.min(
      n > 4 ? 149 : n === 2 ? 260 : 217,
      Math.max(108, ((lens.view * 3000 - 40) / Math.min(n, 4)) * 0.85),
    )
    const gap = (size + 16) / 3000
    members.forEach((a, i) => {
      a.el.style.setProperty('--size', size + 'px')
      a.social = true
      a.nap = false
      updateSleep(a)
      const columns = n > 4 ? 4 : n,
        row = Math.floor(i / columns),
        count = Math.min(columns, n - row * columns)
      const x = 0.5 + ((i % columns) - (count - 1) / 2) * gap
      const y = n > 4 ? 0.66 + row * 0.27 : 0.87 - (i % 2) * 0.07
      walk(a, x, y, () => a.el.classList.toggle('left', x > 0.5), 900)
    })
    if (page === 'home') {
      const others = actors.filter((a) => !members.includes(a))
      others.forEach((a, i) => {
        const dir = i % 2 ? -1 : 1
        const x = 0.5 + dir * ((gap * Math.min(n, 4)) / 2 + 0.049 + Math.floor(i / 2) * 0.078)
        if (!a.busy && Math.abs(a.x - 0.5) < (gap * Math.min(n, 4)) / 2 + 0.05) walk(a, x, 0.87, undefined, 880)
      })
    }
    if (lens.follow) lens.centerGroup?.()
  }
  const frame = stage.parentElement
  const placeholder = group
    ? t('replyInPod')
    : t('chatHint').replace('{name}', members[0].bot.name)
  frame.insertAdjacentHTML(
    'beforeend',
    `<aside class="visitBar">
 ${btn('returnThread', icon('chat') + `<span>${esc(group ? t('groupPod').replace('{name}', members[0].bot.name) : members[0].bot.name)}</span>`, 'backToThread')}
 <div class="visitReply"><input id="podReply" maxlength="400" placeholder="${esc(placeholder)}" aria-label="${esc(placeholder)}">${ib('up', 'sendPodReply', 'primary')}</div>
 ${ib('play', 'replayLines') + ib('close', 'endVisit')}</aside>`,
  )
  const replyInput = $('#podReply')
  if (replyInput) {
    replyInput.onkeydown = (e) => {
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault()
        sendFromScene(g)
      }
    }
  }
  socialResize = new ResizeObserver(positionSpeech)
  socialResize.observe(frame)
}
function positionSpeech() {
  if (!sceneSpeech?.frame) return
  const { node, actor, frame } = sceneSpeech
  if (!node.isConnected) return
  const r = actor.el.getBoundingClientRect(),
    box = frame.getBoundingClientRect()
  const x = r.left + r.width / 2 - box.left,
    y = r.top - box.top
  node.hidden = false
  const width = node.offsetWidth,
    h = node.offsetHeight
  const left = clamp(x - width / 2, 8, box.width - width - 8)
  node.style.left = left + 'px'
  node.style.top = clamp(y - h + 5, box.width < 750 ? 95 : 56, box.height - h - 72) + 'px'
  node.style.setProperty('--tip', clamp(x - left, 16, width - 16) + 'px')
  node.hidden = x < 0 || x > box.width
}
function finishLine() {
  clearTimeout(speechTimer)
  if (sceneSpeech) {
    sceneSpeech.actor?.el.classList.remove('talk')
    sceneSpeech.node.remove()
    sceneSpeech = null
  }
}
function speakNewReplies(key, lines) {
  const g = groupForScene()
  if (!g || g.key !== key || !visible || !appActive || !$('.visitBar') || !lines.length) return
  playReplies(g, lines)
}
function playReplies(g, lines) {
  finishLine()
  if (!lines.length) return
  let index = 0
  function speak() {
    finishLine()
    if (!visible || !appActive || groupForScene()?.key !== g.key) return
    if (index >= lines.length) {
      if(page!=='meet' && g.ids.length>1) duets.start(actors.find(a=>a.bot.id===g.ids[0]))
      return
    }
    const line = lines[index++],
      bot = byID(line.from)
    if (!bot) return
    const node = document.createElement(page === 'meet' ? 'span' : 'button')
    if (page !== 'meet') node.type = 'button'
    node.className = 'sceneLine'
    node.dataset.action = 'returnThread'
    node.title = t('backToThread')
    const excerpt = shortSpeech(line.text, page === 'meet' ? 47 : 86)
    node.innerHTML = `<strong>${esc(bot.name)}</strong><span>${esc(excerpt)}</span>`
    if (page === 'meet') {
      const room = document.querySelectorAll('.miniRoom')[state.bots.indexOf(bot)]
      if (!room) return
      room.append(node)
      sceneSpeech = { node, actor: { el: room } }
      room.classList.add('talk')
    } else {
      const actor = actors.find((a) => a.bot === bot)
      if (!actor) return
      const frame = actor.stage.parentElement
      frame.append(node)
      recap.add(actor,shortSpeech(line.text,720))
      sceneSpeech = { actor, node, frame }
      actor.el.classList.add('talk')
      express(actor.el, /[?？]$/.test(excerpt) ? 'surprised' : 'laugh')
      if (!state.reduce) {
        const speaker = actor.el.getBoundingClientRect()
        for (const listener of actors.filter(a=>a.social && a!==actor && !a.bot.sleep && !a.duet)) {
          aim(listener.pupils,speaker.left+speaker.width*.5,speaker.top+speaker.height*.45,5)
          listener.el.querySelector('.bounce')?.animate([
            {transform:'none'},{transform:'scaleY(.91) rotate(3deg)'},{transform:'none'},
            {transform:'scaleY(.96)'},{transform:'none'}
          ],{duration:860,delay:260,easing:'ease-in-out'})
        }
      }
      positionSpeech()
    }
    speechTimer = setTimeout(speak, page==='meet'?clamp(1700+excerpt.length*39,3000,5350):readTime(excerpt))
  }
  speechTimer = setTimeout(speak, 0)
}
function showVisit() {
  const g = groupForScene()
  if (!g || !['home', 'pods', 'meet'].includes(page)) return
  if (page !== 'meet') gatherInScene(g)
  armVisitExpiry(g)
}
function armVisitExpiry(g) {
  clearTimeout(visitTimer)
  visitTimer = setTimeout(() => {
    if (state.social !== g) return
    if (currentVisit()) armVisitExpiry(g)
    else render()
  }, Math.max(1, g.at + visitDuration - Date.now() + 40))
}
function visitAction(k) {
  const g = currentVisit()
  if (!g) return false
  if (k === 'endVisit') {
    delete state.social
    save()
    render()
    return true
  }
  if (k === 'replayLines') {
    playReplies(g, latestReplies(g))
    return true
  }
  if (k === 'sendPodReply') {
    sendFromScene(g)
    return true
  }
  if (k === 'returnThread') {
    recipients = g.ids.slice()
    compose = 'conversation'
    agendaOpen = false
    pageTo('chat')
    return true
  }
  return false
}
