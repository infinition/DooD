'use strict'
const $ = (s) => document.querySelector(s)
const app = $('#app')
const icons = {
  sproutLeaf: 'M4 20L17 7M7 17Q1 5 21 3Q22 21 7 17Z',
  heartPet: 'M5 19Q1 17 7 13L10 10Q12 8 14 10L18 14Q23 19 16 20L12 18Z M3 9a1.6 2 0 1 0 3 0a1.6 2 0 1 0-3 0M9 5a1 2 0 1 0 2 0a1 2 0 1 0-2 0M14 5a1 2 0 1 0 2 0a1 2 0 1 0-2 0M19 9a1 2 0 1 0 2 0a1 2 0 1 0-2 0',
  change: 'M3 21l5-1L21 7l-4-4L4 16ZM14 6l4 4',
  nimbo:'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M5 11Q-1 16 2 17C7 20 24 11 22 7Q21 5 17 6',
  person: 'M12 12a4 4 0 1 0 0-8a4 4 0 1 0 0 8M4 21a8 6 0 0 1 16 0',
  selectShape: 'M4 3l16 10-7 1-4 7Z',
  rubber: 'M3 14L14 3l7 7-11 11H8ZM8 9l7 7m-6 5h12',
  free: 'M3 21l5-1L21 7l-4-4L4 16ZM14 6l4 4',
  stick: 'M4 20L20 4',
  curve: 'M3 19Q6 -4 21 9M3 17h3v3H3ZM18 7h3v3h-3Z',
  triangle: 'M12 3L22 20H2Z',
  oval: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0',
  boxShape: 'M4 4h16v16H4Z',
  undo: 'M10 5L4 11l6 6M4 11h10q6 0 6 8',
  redo: 'M14 5l6 6-6 6M20 11H10q-6 0-6 8',
  duplicateShape: 'M8 8h13v13H8ZM4 15H3V3h12v1',
  mirrorShape: 'M12 2V22M8 5L2 17H8ZM16 5l6 12H16Z',
  moveUp: 'M12 20V4m-7 7 7-7 7 7',
  moveDown: 'M12 4v16m-7-7 7 7 7-7',
  deleteShape: 'M3 6H21M6 6l1 15h10l1-15M10 3h4',

  up: 'M12 20V4m-7 7 7-7 7 7',
  search: 'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0M16 16l6 6',
  info: 'M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0M12 11v6m0-10v.5',
  group: 'M14 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M3 21v-2a7 5 0 0 1 14 0v2M17 5a4 4 0 0 1 0 7m2 3q3 1 3 6',
  follow: 'M3 12Q12 -3 21 12Q12 27 3 12ZM9 12a3 3 0 1 0 6 0a3 3 0 1 0 -6 0',
  chat: 'M3 4H21V17H10L5 21V17H3ZM7 9h10m-10 4h6',
  stop: 'M6 6h12v12H6z',
  mic: 'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0ZM5 11a7 7 0 0 0 14 0M12 18v4M8 22h8',
  repeat: 'M4 10V8a3 3 0 0 1 3-3h13m-4-4 4 4-4 4M20 14v2a3 3 0 0 1-3 3H4m4-4-4 4 4 4',
  timeline: 'M4 3v18M8 6h8v3H8zm5 9h8v3h-8z',
  plan: 'M3 5H21V21H3ZM3 10H21M8 3v5m8-5v5M8 14h2m4 0h2m-8 3h2',
  minus: 'M5 12h14',
  fit: 'M9 4H4v5M15 4h5v5M4 15v5h5m6 0h5v-5',
  focus: 'M12 2v4m0 12v4M2 12h4m12 0h4M5 12a7 7 0 1 0 14 0a7 7 0 1 0 -14 0M11 12h2',
  context: 'M3 5q4 -2 9 1q5 -3 9 -1v15q-4 -2 -9 0q-4 -2 -9 0ZM12 6v14',
  home: 'M2 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0M3 15q6 -6 18 0M12 12V8Q9 3 6 6q0 4 6 3M12 10q2 -6 6 -4q-1 5 -6 4',
  pods: 'M3 10l9 -7 9 7v10H3ZM9 20v-7h6v7',
  forge: 'M8 3h8m-6 0v7l-6 9q-1 2 2 2h12q3 0 2 -2l-6 -9V3M7 15h10',
  pin: 'M8 3h8l-1 7 4 4v1H5v-1l4-4zM12 15v7',
  meet: 'M3 6h12v12H3ZM15 10l6 -3v10l-6 -3',
  settings: 'M4 6h16M4 12h16M4 18h16M8 4v4m8 2v4m-6 2v4',
  chatPod: 'M3 16v-10q0-2 2-2h14q2 0 2 2v12q0 2-2 2h-14q-2 0-2-2Z M3 15h18 M9 12v-2l3-2.5 3 2.5v2',
  companion: 'M9 6 6 2m9 4 3-4M5 18C1 15 2 6 9 6h6c7 0 8 9 4 12Q12 23 5 18ZM9 11v2m6-2v2M5 18l-2 2m16-2 2 2',
  float: 'M13 4h7v7m0 -7L9 15M9 5H4v15h15v-5',
  night: 'M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12',
  day: 'M12 7a5 5 0 1 1 0 10a5 5 0 1 1 0 -10M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1 -1M18 6l1 -1',
  pet: 'M12 21L3 12C-2 5 7 0 12 7C17 0 26 5 21 12Z',
  play: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0M12 3q-8 9 0 18M3 12q9 -6 18 0',
  sleep: 'M3 10h10L3 21h10M15 3h6l-6 7h6',
  wake: 'M12 7a5 5 0 1 1 0 10a5 5 0 1 1 0 -10M12 2v2m0 16v2M2 12h2m16 0h2',
  help: 'M2 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0M9 9a3 3 0 1 1 5 2l-2 2v1m0 3v.1',
  add: 'M12 5v14M5 12h14',
  ephemeral: 'M12 3a9 9 0 0 1 0 18M8 4l-2 1.4M4 8l-1 2M3 14l1 2M6 19l2 1M12 7v5l3 2',
  down: 'M6 9l6 6 6 -6',
  right: 'M9 5l7 7 -7 7',
  left: 'M15 5l-7 7 7 7',
  close: 'M6 6l12 12M6 18L18 6',
  erase: 'M3 6h18M9 3h6M6 6l1 15h10l1 -15M10 10v7m4 -7v7',
  save: 'M4 12l5 5L20 6',
  random: 'M3 6h3c6 0 6 12 12 12h3m-3 -3 3 3 -3 3M3 18h3q2 0 4 -3M14 9q2 -3 4 -3h3m-3 -3 3 3 -3 3',
  send: 'M3 3l18 9 -18 9 3 -9ZM6 12h11',
  room: 'M12 22q8 -9 8 -13a8 8 0 0 0 -16 0q0 4 8 13M9 9a3 3 0 1 0 6 0a3 3 0 1 0 -6 0',
  library: 'M4 4h4v16H4zm4 2h4v14H8zm5 0 4-1 4 14-4 1z',
  returnPath: 'M20 12H4m7-7-7 7 7 7',
  moveProps: 'M12 2v20M2 12h20M9 5l3-3 3 3M5 9l-3 3 3 3m14-6 3 3-3 3M9 19l3 3 3-3',
  furnish: 'M4 13V8q0-4 4-4h8q4 0 4 4v5M6 17v4m12-4v4M2 12a2 2 0 0 1 4 0v2h12v-2a2 2 0 0 1 4 0v6H2z',
  archive: 'M3 5h18v4H3ZM5 9v11h14V9M10 13h4',
  folder: 'M3 7a2 2 0 0 1 2-2h4.2l2 2H19a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z',
  widget: 'M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM4 13h16M11 13v6',
  lock: 'M7 11V8a5 5 0 0 1 10 0v3M5 11h14v9H5Z',
  unlock: 'M7 11V8a5 5 0 0 1 9.5-2M5 11h14v9H5Z',
  copy: 'M9 9h11v11H9ZM5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1',
}
const icon = (k) =>
  `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[k]}"/></svg>`
const esc = (s) =>
  String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
function copyToClipboard(text) {
  const value = String(text ?? '')
  if (!value) return
  if (bridge) {
    post('copyText', value)
    return
  }
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(value).catch(() => fallbackCopyText(value))
    return
  }
  fallbackCopyText(value)
}
function fallbackCopyText(value) {
  const ta = document.createElement('textarea')
  ta.value = value
  ta.setAttribute('readonly', '')
  ta.style.position = 'fixed'
  ta.style.opacity = '0'
  document.body.appendChild(ta)
  ta.select()
  try {
    document.execCommand('copy')
  } catch {}
  ta.remove()
}
function copyBubbleButton(text) {
  const label = esc(t('copyMessage'))
  return `<button type="button" class="copyBubbleBtn" data-copy-bubble="1" data-copy-text="${esc(text || '')}" title="${label}" aria-label="${label}">${icon('copy')}</button>`
}
let state,
  locales,
  isPet = false,
  isEdge = false,
  isWidget = false,
  widgetActive = false,
  platformCaps = { os: 'web', desktopWidget: false, edgeOverlay: false, nativeMenuBar: false },
  browserStatus = { running: false, connected: false, port: 18419, extensionId: '', extensionPath: '' },
  page = 'home',
  menu = '',
  erase = false,
  draft,
  editing,
  detached = false,
  toastTimer,
  historyLog = [],
  audience = -1,
  settingsTab = 'general',
  newChatPick = [],
  meetActive = false,
  meetInvited = [],
  meetTopic = ''
const t = (k) => locales[state.lang][k] ?? k
const current = () => state.bots[state.selected]
const bridge = window.webkit?.messageHandlers?.studio
const post = (action, value = '') => bridge?.postMessage({ action, value })
const btn = (action, content, title = '', cls = '') =>
  `<button type="button" class="${cls}" data-action="${action}" title="${esc(t(title))}" aria-label="${esc(t(title))}">${content}</button>`
const ib = (k, action = k, cls = '') => btn(action, icon(k), k, 'square ' + cls)
const maxBotsLimit = () => clamp(Number(state?.maxBots) || 12, 4, 24)
function botLastActivity(bot) {
  if (!bot) return 0
  let latest = Number(bot.createdAt) || 0
  const threads = state?.threads || {}
  for (const [k, th] of Object.entries(threads)) {
    if (k !== bot.id && !k.split('_').includes(bot.id)) continue
    const last = th?.lines?.at(-1)?.at || 0
    if (last > latest) latest = last
  }
  return latest
}
function orderedEdgeCandidates() {
  const bots = state?.bots || []
  const byId = new Map(bots.map((b) => [b.id, b]))
  const custom = Array.isArray(state?.edgeCustomOrder) ? state.edgeCustomOrder : []
  const out = []
  const seen = new Set()
  for (const id of custom) {
    const b = byId.get(id)
    if (b && !seen.has(id)) {
      seen.add(id)
      out.push(b)
    }
  }
  for (const b of bots) {
    if (!seen.has(b.id)) {
      seen.add(b.id)
      out.push(b)
    }
  }
  return out
}
function edgeRoster() {
  const ordered = orderedEdgeCandidates()
  const visible = ordered.map((b, idx) => ({ b, idx })).filter((x) => x.b.onEdge !== false)
  if (state?.edgeRecent === true) {
    visible.sort((a, b) => botLastActivity(b.b) - botLastActivity(a.b) || a.idx - b.idx)
  }
  return visible.map((x) => x.b)
}
function petBot(s = state) {
  const bots = s?.bots || []
  if (s?.petBotId) {
    const pinned = bots.find((b) => b.id === s.petBotId)
    if (pinned) return pinned
  }
  return bots[s?.selected] || bots[0]
}
let lastPetAvatarSig = ''
function syncPetAvatars() {
  if (!bridge || isPet || isEdge || isWidget || !state?.bots?.length) return
  if (typeof document === 'undefined' || typeof Image === 'undefined') return
  const sig = JSON.stringify(
    state.bots.map((b) => [b.id, b.form, b.color, b.back, b.hair, b.hat, b.eyes, b.mouth, b.draw]),
  )
  if (sig === lastPetAvatarSig) return
  lastPetAvatarSig = sig
  const bots = state.bots.slice()
  Promise.all(
    bots.map(
      (b) =>
        new Promise((resolve) => {
          try {
            const svg = creature(b).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ')
            const img = new Image()
            img.onload = () => {
              try {
                const c = document.createElement('canvas')
                c.width = 44
                c.height = 44
                const ctx = c.getContext('2d')
                ctx.drawImage(img, 2, 2, 40, 40)
                resolve([b.id, c.toDataURL('image/png')])
              } catch {
                resolve([b.id, ''])
              }
            }
            img.onerror = () => resolve([b.id, ''])
            img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
          } catch {
            resolve([b.id, ''])
          }
        }),
    ),
  ).then((entries) => {
    const map = {}
    for (const [id, dataUrl] of entries) {
      if (dataUrl) map[id] = dataUrl
    }
    if (Object.keys(map).length) post('petAvatars', JSON.stringify(map))
  })
}
// A single contact can change the prop, a preference and a journal entry.
let sceneDirty = false
function saveScene(){
  if(sceneDirty || isWidget || isPet)return
  sceneDirty=true
  queueMicrotask(()=>{
    if(!sceneDirty)return
    sceneDirty=false
    if(bridge)post('saveScene',JSON.stringify({...state,threads:undefined}))
    else localStorage.setItem('studio',JSON.stringify(state))
  })
}
const save = () => {
  sceneDirty=false
  planNext()
  if (state?.bots) state.edgeOrder = edgeRoster().map((b) => b.id)
  if(bridge)bridge.postMessage({
    action:'save',value:JSON.stringify({...state,threads:undefined}),threads:JSON.stringify(state.threads||{})
  })
  else localStorage.setItem('studio',JSON.stringify(state))
  if (typeof syncWatchersNative === 'function') syncWatchersNative()
  syncPetAvatars()
}
function toast(text) {
  $('#toast').textContent = text
  $('#toast').classList.add('show')
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => $('#toast').classList.remove('show'), 3700)
}
window.saveError = () => toast(t('failed'))
window.setDetached = (val) => {
  detached = val
  const button = $('[data-action="float"]')
  if (button) {
    button.classList.toggle('active', val)
    button.title=t(val?'hideCompanion':'showCompanion')
    button.setAttribute('aria-label',button.title)
    button.setAttribute('aria-pressed',String(!!val))
  }
}
window.setWidgetActive = (val) => {
  widgetActive = !!val
  $('[data-action="toggleWidget"]')?.classList.toggle('active', widgetActive)
}
function ensureWidgetConfig() {
  state.widget ??= { enabled: false, view: 'home', botId: '', size: 'medium', floating: false, locked: false }
  return state.widget
}
window.onWidgetBounds = (x, y, w, h, isCustom) => {
  const cfg = ensureWidgetConfig()
  cfg.x = Math.round(x)
  cfg.y = Math.round(y)
  if (isCustom && w >= 220 && h >= 150) {
    cfg.size = 'custom'
    cfg.width = Math.round(w)
    cfg.height = Math.round(h)
  }
  save()
}
window.onWidgetMoved = (x, y) => window.onWidgetBounds(x, y, 0, 0, false)
window.openFromWidget = (raw) => {
  try {
    const info = JSON.parse(raw || '{}')
    if (info.view === 'pods' && info.botId) {
      const idx = state.bots.findIndex((b) => b.id === info.botId)
      if (idx >= 0) state.selected = idx
      pageTo('pods')
      return
    }
    pageTo(info.view === 'pods' ? 'pods' : 'home')
  } catch {
    pageTo('home')
  }
}
window.onSkillFile = (raw) => {
  try {
    const parsed = JSON.parse(raw || '{}')
    const content = String(parsed.content || '').trim()
    if (!content) return toast(t('skillImportInvalid'))
    const nameMatch = content.match(/^name:\s*(.+)$/m)
    const skillName = (nameMatch ? nameMatch[1].trim() : String(parsed.name || 'Imported Skill')).slice(0, 48)
    const body = content.replace(/^---[\s\S]*?---\s*/, '').trim() || content
    const dialog = openSheet(
      t('skillImportTitle') + ' · ' + skillName,
      `<div class="docBody">
       <small>${t('skillImportHint')}</small>
       <pre class="skillPreviewBody">${esc(body.slice(0, 4000))}</pre>
       <div class="aiActions">
        <button type="button" class="primary" id="confirmSkillImport">${esc(t('skillImportConfirm'))}</button>
        <button type="button" id="cancelSkillImport">${esc(t('cancel'))}</button>
       </div>
      </div>`,
    )
    dialog.querySelector('#cancelSkillImport').onclick = () => dialog.close()
    dialog.querySelector('#confirmSkillImport').onclick = () => {
      post('saveProcedure', JSON.stringify({ id: '__import__', name: skillName, steps: body }))
      setTimeout(() => post('refreshSkills'), 200)
      toast(t('skillImported'))
      dialog.close()
    }
  } catch {
    toast(t('skillImportInvalid'))
  }
}
window.onBrowserStatus = (raw) => {
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw
    if (parsed && typeof parsed === 'object') browserStatus = { ...browserStatus, ...parsed }
  } catch {}
  if (menu === 'settings') render()
}
let loginItem = ''
function loginControls(failed=false){
  const enabled = loginItem === 'enabled'
  const approval = loginItem === 'approval'
  return `<button type="button" role="switch" aria-checked="${enabled}" data-action="loginItem">
    ${esc(t('loginStart'))}<span class="switch ${enabled?'on':''}"></span></button>
    ${approval || failed ? `<small role="status" class="permHint">${esc(t(approval?'loginApproval':'loginUnavailable'))}</small>` : ''}
    ${failed && !approval ? btn('loginSettings',t('loginSettings'),'loginSettings','chipBtn'):''}
    ${approval ? btn('loginCancel',t('loginCancel'),'loginCancel','chipBtn') : ''}`
}
window.onLoginItem = (status, failed) => {
  const box = $('#loginControls')
  loginItem = status
  if(box){
    const focus = box.contains(document.activeElement)
    if(!box.querySelector('button')?.disabled && !failed && box.dataset.status===status)return
    box.innerHTML=loginControls(failed)
    box.dataset.status=status
    if(focus)box.querySelector('button').focus({preventScroll:true})
  }
  if(failed)toast(t('loginError'))
}
window.boot = (args) => {
  loginItem = args.loginItem || ''
  locales = args.locales
  isPet = args.pet
  if (args.browserStatus) browserStatus = { ...browserStatus, ...args.browserStatus }
  if (typeof hasApiKey !== 'undefined') hasApiKey = !!args.hasKey
  if (typeof window.onAuthStatus === 'function' && args.authStatus) window.onAuthStatus(args.authStatus)
  if (typeof installedSkills !== 'undefined' && Array.isArray(args.skills)) installedSkills = args.skills
  try {
    state = JSON.parse(args.state)
  } catch {}
  const firstRun = !state
  state ??= {
    bots: [0, 1, 2].map((i) => starter(i, args.lang)),
    lang: args.lang,
    selected: 0,
    world: 0,
    night: false,
    auto: true,
    reduce: args.reduced,
  }
  if (firstRun) {
    state.bots.forEach((bot, i) => {
      const pet = 15 + i
      bot.items = [
        {
          kind: pet,
          name: t('animal' + pet),
          coat: [0, 4, 6][i],
          pattern: [2, 1, 0][i],
          collar: [3, 1, 2][i],
          x: 0.414,
          y: 0.88,
          on: false,
        },
        { kind: [13, 12, 9][i], x: 0.591, y: 0.88, on: false },
        { kind: [6, 14, 7][i], x: 0.176, y: 0.86, on: false },
        { kind: [12, 8, 13][i], x: 0.827, y: 0.87, on: false },
      ]
    })
  }
  migrate()
  state.skyClock ??= true
  state.traces ??= true
  let libraryChanged = false
  if (Array.isArray(args.libraryBots)) {
    const grants = new Set(args.libraryBots)
    for (const bot of state.bots) {
      const allowed = grants.has(bot.id)
      if (Boolean(bot.libraryRoot) === allowed) continue
      bot.libraryRoot = allowed
      delete bot.documentConsent
      libraryChanged = true
    }
  }
  if (args.libraryTopics && typeof args.libraryTopics === 'object') {
    window.libraryTopicsByBot = args.libraryTopics
  }
  state.edge ??= true
  state.leftEdge ??= false
  state.eyesOnly ??= false
  state.edgeRecent ??= true
  if (args.petBotId && state.bots.some((b) => b.id === args.petBotId)) {
    state.petBotId = args.petBotId
  }
  state.edgeSlots = clamp(Math.round(Number(state.edgeSlots)||6),1,8)
  state.edgeAlign = ['top', 'center', 'bottom'].includes(state.edgeAlign) ? state.edgeAlign : 'center'
  state.maxBots ??= 12
  state.quietHours ??= false
  state.catchUpMissed ??= true
  state.memoryCurator ??= true
  state.memoryContextLimit = clamp(Math.round(Number(state.memoryContextLimit) || 50), 10, 100)
  state.presence ??= 'balanced'
  ensureWidgetConfig()
  if (args.platformCapabilities && typeof args.platformCapabilities === 'object') {
    platformCaps = { ...platformCaps, ...args.platformCapabilities }
  }
  isEdge = args.edgeView
  isWidget = !!args.widgetView
  if (isEdge) {
    hideEdge()
    return
  }
  if (isWidget) {
    window.syncWidget(JSON.stringify(state))
    return
  }
  if (isPet) {
    window.syncPet(JSON.stringify(state))
    return
  }
  if (recoverMissions() || libraryChanged || (state.version === 2 && (!args.state || !args.state.includes('"version":2')))) save()
  else {
    planNext()
    if (typeof syncWatchersNative === 'function') syncWatchersNative()
    if (typeof memoryCurator !== 'undefined') memoryCurator.startScheduler()
  }
  document.body.classList.toggle('native', !!bridge)
  if (bridge) {
    page = 'chat'
    post('listMCP')
    post('listInterrupted')
    syncPetAvatars()
  }
  render()
  if(firstRun && !isEdge && !isPet && !isWidget && !args.capture) welcomeNimbo()
}
let lastPetSig = ''
window.setPetBot = (id) => {
  if (!state?.bots?.some((b) => b.id === id)) return
  state.petBotId = id
  if (isPet) {
    window.syncPet(JSON.stringify(state))
    return
  }
  save()
}
window.syncPet = (json) => {
  const incoming = JSON.parse(json)
  const nextSig = JSON.stringify([petBot(incoming), incoming.auto, incoming.night, incoming.reduce])
  if (incoming.chatOnly) {
    lastPetSig = ''
    clearLife()
    app.replaceChildren()
    return
  }
  if (actors.length && lastPetSig === nextSig) return
  lastPetSig = nextSig
  clearLife()
  state = incoming
  document.body.className = 'petMode' + (state.reduce ? ' reduced' : '') + (visible ? '' : ' paused') + (typeof lowPowerMode !== 'undefined' && lowPowerMode ? ' lowPower' : '')
  app.innerHTML = '<div id="stage"></div>'
  addActor($('#stage'), petBot(state), 0.5, 1)
  desktopPet.sync()
}
window.reactPet = () => {
  const a = actors[0]
  if (a) {
    a.bot.sleep = false
    touch(a)
    desktopPet.sync()
  }
}
let widgetSig = ''
let widgetHudTimer = 0
window.setWidgetHud = (show) => {
  const frame = $('.widgetFrame')
  if (!frame) return
  clearTimeout(widgetHudTimer)
  if (!show) {
    frame.classList.remove('hudVisible')
    if (document.activeElement?.closest?.('.widgetFrame')) document.activeElement.blur()
    return
  }
  frame.classList.add('hudVisible')
  widgetHudTimer = setTimeout(() => {
    frame.classList.remove('hudVisible')
    if (document.activeElement?.closest?.('.widgetFrame')) document.activeElement.blur()
  }, 2400)
}
let pendingWidgetJSON = ''
window.flushPendingWidget = () => {
  if (!isWidget || !visible || !pendingWidgetJSON) return
  const latest = pendingWidgetJSON
  pendingWidgetJSON = ''
  window.syncWidget(latest)
}
window.setWidgetPaused = (p) => {
  setVisible(!p)
  if (!isWidget) return
  if (!p) {
    if (pendingWidgetJSON) {
      window.flushPendingWidget()
      return
    }
    if ($('#stage') && !actors.length) {
      startStage($('#stage'))
      cueActivity()
    }
  }
}
window.syncWidget = (json) => {
  if (isWidget && !visible && $('#stage')) {
    pendingWidgetJSON = json
    return
  }
  pendingWidgetJSON = ''
  const incoming = JSON.parse(json)
  incoming.threads??=state?.threads||{}
  state = incoming
  const w = ensureWidgetConfig()
  const pod = w.view === 'pods'
  if (pod) {
    const idx = state.bots.findIndex((b) => b.id === w.botId)
    state.selected = idx >= 0 ? idx : clamp(state.selected || 0, 0, Math.max(0, state.bots.length - 1))
    w.botId = state.bots[state.selected]?.id || ''
  }
  page = pod ? 'pods' : 'home'
  const bot = current()
  const room = pod ? (bot?.room ?? 0) : state.common
  const sig = JSON.stringify([
    page,
    room,
    pod?null:state.sharedLayouts?.[room],
    state.night, state.skyClock, state.skyStart, state.skyRate, state.weather,
    state.reduce,
    w.size,
    w.floating,
    w.locked,
    pod ? bot : state.bots.map((b) => [b.id, b.name, b.color, b.form, b.eyes, b.mouth, b.hair, b.hairColor, b.hat, b.back, b.mood, b.sleep, b.rig]),
  ])
  if (sig === widgetSig && $('#stage')) return
  widgetSig = sig
  clearLife()
  document.documentElement.lang = state.lang
  document.body.className = 'widgetMode' + (state.reduce ? ' reduced' : '') + (visible ? '' : ' paused') + (typeof lowPowerMode !== 'undefined' && lowPowerMode ? ' lowPower' : '')
  const title = pod ? `${t('pods')} · ${bot?.name || ''}` : t('home')
  const sizeBadge = w.size === 'custom' ? '↔' : w.size === 'wide' ? 'XL' : w.size === 'large' ? 'L' : 'M'
  app.innerHTML = `<section class="frame panorama widgetFrame ${pod ? 'privateRoom' : 'publicRoom'} ${state.night ? 'night' : ''} ${w.locked ? 'locked' : ''}">
   <div id="stage">${pod ? landscape(room, true) : commonRoom(room)}</div>
   <div class="widgetHud">
    <div class="widgetDrag" title="${esc(t('widgetDragHint'))}">${icon('widget')}<span>${esc(title)}</span></div>
    <div class="widgetOps">
     ${btn('widgetModeToggle', pod ? t('home') : t('pods'), 'widgetScene')}
     ${pod && state.bots.length > 1 ? btn('widgetNextBot', icon('right'), 'next') : ''}
     ${btn('widgetCycleSize', sizeBadge, 'widgetSize')}
     ${btn('widgetToggleFloat', icon('float'), 'widgetFloating', w.floating ? 'active' : '')}
     ${btn('widgetToggleLock', icon(w.locked ? 'lock' : 'unlock'), 'widgetLocked', w.locked ? 'active' : '')}
     ${btn('widgetOpenMain', icon('context'), 'openInDood')}
     ${btn('widgetHide', icon('close'), 'close')}
    </div>
   </div>
   ${
     !w.locked
       ? `<div class="widgetEdgeResize edgeT" data-edge="t"></div>
          <div class="widgetEdgeResize edgeR" data-edge="r"></div>
          <div class="widgetEdgeResize edgeB" data-edge="b"></div>
          <div class="widgetEdgeResize edgeL" data-edge="l"></div>
          <div class="widgetCornerResize cornerTL" data-edge="tl"></div>
          <div class="widgetCornerResize cornerTR" data-edge="tr"></div>
          <div class="widgetCornerResize cornerBL" data-edge="bl"></div>
          <div class="widgetCornerResize cornerBR" data-edge="br" title="${esc(t('widgetResizeHint'))}"></div>`
       : ''
   }
  </section>`
  const stageEl = $('#stage')
  if (stageEl) {
    startStage(stageEl)
    if (visible) cueActivity()
  }
  const wireDrag = (el) => {
    if (!el || w.locked) return
    el.onpointerdown = (e) => {
      if (e.button !== 0 || e.target.closest('button, .widgetEdgeResize, .widgetCornerResize')) return
      if (bridge) {
        e.preventDefault()
        post('widgetStartDrag')
        return
      }
      let startX = e.screenX, startY = e.screenY, lastX = e.screenX, lastY = e.screenY, moved = false
      el.setPointerCapture(e.pointerId)
      el.onpointermove = (ev) => {
        if (!moved && Math.hypot(ev.screenX - startX, ev.screenY - startY) < 4) return
        moved = true
        const dx = ev.screenX - lastX, dy = ev.screenY - lastY
        lastX = ev.screenX
        lastY = ev.screenY
        if (dx || dy) post('widgetMove', JSON.stringify({ dx, dy }))
      }
      const stopDrag = () => {
        el.onpointermove = null
        el.onpointerup = null
        el.onpointercancel = null
        if (moved) post('widgetSnap')
      }
      el.onpointerup = stopDrag
      el.onpointercancel = stopDrag
    }
  }
  wireDrag($('.widgetDrag'))
  wireDrag($('#stage'))
  for (const handle of document.querySelectorAll('.widgetEdgeResize, .widgetCornerResize')) {
    handle.onpointerdown = (e) => {
      if (e.button !== 0 || w.locked) return
      e.stopPropagation()
      const edge = handle.dataset.edge || 'br'
      if (bridge) {
        e.preventDefault()
        post('widgetStartResize', edge)
        return
      }
      let lastX = e.screenX, lastY = e.screenY
      handle.setPointerCapture(e.pointerId)
      handle.onpointermove = (ev) => {
        const dw = ev.screenX - lastX, dh = ev.screenY - lastY
        lastX = ev.screenX
        lastY = ev.screenY
        if (dw || dh) post('widgetResize', JSON.stringify({ dw, dh, edge }))
      }
      const stopResize = () => {
        handle.onpointermove = null
        handle.onpointerup = null
        handle.onpointercancel = null
        post('widgetResizeEnd')
      }
      handle.onpointerup = stopResize
      handle.onpointercancel = stopResize
    }
  }
  $('#stage').ondblclick = () =>
    post('openFromWidget', JSON.stringify({ view: w.view, botId: current()?.id || '' }))
}
if (!bridge)
  Promise.all(['fr', 'en'].map((l) => fetch('locales/' + l + '.json').then((r) => r.json()))).then(
    ([fr, en]) =>
      window.boot({
        locales: { fr, en },
        lang: navigator.language.startsWith('fr') ? 'fr' : 'en',
        state: localStorage.studio,
        reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
      }),
  )
let lastHabitat=null
function returnHabitat(){
  if(page==='pods'||page==='home'){
    const ids = groupForScene()?.ids
    if(ids && ids.length > 1) return visitAction('returnThread')
    if(recipients.length > 1 && recipients.every(byID) &&
        state.threads[threadId()] && !state.threads[threadId()].archived) return pageTo('chat')
    if(page==='home' && recipients.length === 1 && byID(recipients[0])) return pageTo('chat')
    return enterChat()
  }
  if(state.chatOnly)return pageTo('chat')
  const target=lastHabitat
  if(!target||!byID(target.id))return pageTo('home')
  state.selected=state.bots.indexOf(byID(target.id))
  if(target.page==='home')state.common=target.room
  save()
  pageTo(target.page)
}
function header() {
  if (isEdge)
    return `<header><nav>${['chat', 'home', 'pods'].map((k) => btn('page:' + k, icon(k) + t(k), k, k === page ? 'active' : '')).join('')}</nav><div class="tools">${btn('studio', icon('float'), 'studio', 'square')}${ib('close', 'hideEdge')}</div></header>`
  const pages = state.chatOnly ? ['chat','timeline'] : ['planetNav', 'chat', 'timeline', 'meet']
  const back=lastHabitat&&!state.chatOnly&&!['home','pods'].includes(page)&&byID(lastHabitat.id)
  const target=back?t((lastHabitat.page==='home'?venues:worlds)[lastHabitat.room]):t(state.chatOnly?'chat':'home')
  const label=esc(page==='pods'||page==='home'?t('backToThread'):t('backHabitat').replace('{name}',target))
  return `<header><div class="brand"><button type="button" class="brandLink" data-action="backHabitat" title="${label}" aria-label="${label}"><img src="dood.webp" width="1344" height="756" alt="${esc(t('brand'))}" decoding="async"></button></div>
 <nav>${pages.map((k) => k==='planetNav'?btn('planetNav',icon('nimbo')+t(k),k,['home','pods','forge'].includes(page)?'active':''):btn('page:' + k, icon(k) + t(k), k, k === page ? 'active' : '')).join('')}</nav>
 <div class="tools">${page==='chat'&&!state.chatOnly?btn('chatPod',icon('chatPod'),state.chatPod?'hideChatPod':'showChatPod','square podToggle'): ''}${platformCaps.desktopWidget ? ib('widget', 'toggleWidget', widgetActive ? 'active' : '') : ''}${btn('float',icon('companion'),detached?'hideCompanion':'showCompanion','square companionButton'+(detached?' active':''))}${ib('settings')}</div></header>`
}
function popup() {
  if (!menu) return ''
  let html = ''
  if (menu === 'room')
    html = (page==='pods'?`<small class="layoutHelp">${esc(t('layoutHelp'))}</small>`:'') + (page === 'home' ? venues : worlds)
      .map((k, i) =>
        btn(
          'room:' + i,
          (page==='pods'?'<span class="miniSky sky'+i+'"></span>':icon('room')) + t(k),
          k,
          (page === 'home' ? state.common : current().room) === i ? 'active' : '',
        ),
      )
      .join('')
  if (menu === 'settings') {
    const ai = typeof ensureAIConfig === 'function' ? ensureAIConfig() : state.ai || defaultAI()
    const activePid = settingsProviderId || ai.defaultProvider || ai.preset || 'deepseek'
    const pcfg = typeof getProviderConfig === 'function' ? getProviderConfig(activePid) : ai
    const ready = typeof isProviderReady === 'function' ? isProviderReady(pcfg) : hasApiKey
    const isDefault = activePid === (ai.defaultProvider || ai.preset || 'deepseek')
    const oauthKey = pcfg.authMode === 'oauth-codex' ? 'codex' : pcfg.authMode === 'oauth-xai' ? 'xai' : ''
    const oauthInfo = oauthKey ? authStatus?.oauth?.[oauthKey] : null
    const pendingOAuth = oauthFlow && oauthFlow.provider === oauthKey ? oauthFlow : null
    const providerList = typeof PROVIDER_ORDER !== 'undefined' ? PROVIDER_ORDER : ['deepseek', 'openai', 'ollama', 'custom']
    const modelOptions = (pcfg.models || []).map((m) => `<option value="${esc(m)}"></option>`).join('')
    const permMode = typeof currentPermissionMode === 'function' ? currentPermissionMode() : 'auto'
    const authBlock = oauthKey
      ? `<div class="oauthBox">
   <div class="oauthHead">
    <span class="statusDot ${oauthInfo?.connected ? 'on' : ''}"></span>
    <span>${esc(oauthInfo?.connected ? t('oauthConnected').replace('{account}', oauthInfo.account || oauthKey) : t('oauthDisconnected'))}</span>
   </div>
   ${
     pendingOAuth
       ? `<div class="oauthCodeCard">
     <small>${t('oauthEnterCode')}</small>
     <code class="oauthCode">${esc(pendingOAuth.code)}</code>
     <div class="aiActions">
      <a class="mdLink" href="${esc(pendingOAuth.url)}" data-url="${esc(pendingOAuth.url)}">${t('openVerifyPage')}</a>
      ${btn('oauthCancel:' + oauthKey, t('cancel'), 'cancel', 'danger')}
     </div>
    </div>`
       : `<div class="aiActions">
     ${btn('oauthStart:' + oauthKey, t(oauthInfo?.connected ? 'oauthReconnect' : 'oauthSignIn'), 'oauthSignIn', 'primary')}
     ${btn('refreshAuth', t('refreshSkills'), 'refreshSkills')}
     ${oauthInfo?.connected ? btn('oauthSignOut:' + oauthKey, t('signOut'), 'signOut', 'danger') : ''}
    </div>`
   }
  </div>`
      : pcfg.authMode === 'local'
        ? `<small class="localNote">${t('localNoKeyHint')}</small>`
        : `<label class="stackField">${t('apiKey')}<input id="aiKey" type="password" autocomplete="off" placeholder="${esc(ready ? t('keySaved') : t('keyPlaceholder'))}"></label>
  <div class="aiActions">${btn('saveApiKey', t('saveKey'), 'saveKey', 'primary')}${ready ? btn('clearApiKey', t('clearKey'), 'clearKey', 'danger') : ''}</div>`
    const sections = {
      general:'settings', ai:'chat', memory:'context', schedule:'plan', autonomy:'focus',
      tools:'forge', desktop:'pods', world:'nimbo',
    }
    const tabs = Object.keys(sections).filter(k => (bridge || ['general','schedule','world'].includes(k)) &&
      (!state.chatOnly || k !== 'desktop'))
    const curTab = tabs.includes(settingsTab) ? settingsTab : 'general'
    const switches = keys => `${keys.map((k) =>
    `<button type="button" role="switch" aria-checked="${!!state[k]}" data-action="${k}">${esc(t(k))}<span class="switch ${state[k] ? 'on' : ''}"></span></button>`).join('')}`
    const panes = {
      ai: () => `
  ${btn('toggleAI', t('liveAI') + `<span class="switch ${ai.enabled ? 'on' : ''}"></span>`, 'liveAI')}
  <label>${t('provider')}<select id="aiPreset">${providerList
    .map((k) => {
      const c = getProviderConfig(k)
      const dot = isProviderReady(c) ? '● ' : '○ '
      const defMark = k === (ai.defaultProvider || ai.preset) ? ' ★' : ''
      return `<option value="${k}" ${activePid === k ? 'selected' : ''}>${dot}${esc(t('preset_' + k))}${defMark}</option>`
    })
    .join('')}</select></label>
  ${!isDefault ? btn('setDefaultProvider:' + activePid, t('setDefaultProvider'), 'setDefaultProvider', 'chipBtn') : `<small class="defaultTag">${t('defaultProviderBadge')}</small>`}
  ${pcfg.authMode !== 'oauth-codex' ? `<label class="stackField">${t('apiUrl')}<input id="aiUrl" value="${esc(pcfg.baseURL || '')}" placeholder="https://api.deepseek.com"></label>` : ''}
  ${
    (pcfg.models || []).length
      ? `<label>${t('modelId')}<select id="aiModelPick">${[...new Set([pcfg.model, ...(pcfg.models || [])].filter(Boolean))]
          .map((m) => `<option value="${esc(m)}" ${m === pcfg.model ? 'selected' : ''}>${esc(m)}</option>`)
          .join('')}</select></label>`
      : ''
  }
  <label class="stackField">${(pcfg.models || []).length ? '' : t('modelId')}<input id="aiModel" list="aiModelList" aria-label="${esc(t('modelId'))}" value="${esc(pcfg.model || '')}" placeholder="deepseek-v4-flash"></label>
  <datalist id="aiModelList">${modelOptions}</datalist>
  ${authBlock}
  <label>${t('fallbackProvider')}<select id="aiFallback"><option value="">${esc(t('bare'))}</option>${providerList
    .filter((k) => k !== (ai.defaultProvider || ai.preset))
    .map((k) => `<option value="${k}" ${ai.fallbackProvider === k ? 'selected' : ''}>${esc(t('preset_' + k))}</option>`)
    .join('')}</select></label>
  ${(() => {
    const fbId = String(ai.fallbackProvider || '').trim()
    if (!fbId) return ''
    const fbCfg = getProviderConfig(fbId)
    const fbCurModel = String(ai.fallbackModel || fbCfg.model || '').trim()
    const fbModels = [...new Set([fbCurModel, fbCfg.model, ...(fbCfg.models || [])].filter(Boolean))]
    const fbListHtml = fbModels.map((m) => `<option value="${esc(m)}">`).join('')
    return `${
      fbModels.length
        ? `<label>${t('fallbackModel')}<select id="aiFallbackModelPick">${fbModels
            .map((m) => `<option value="${esc(m)}" ${m === fbCurModel ? 'selected' : ''}>${esc(m)}</option>`)
            .join('')}</select></label>`
        : ''
    }<label class="stackField">${fbModels.length ? '' : t('fallbackModel')}<input id="aiFallbackModel" list="aiFallbackModelList" aria-label="${esc(t('fallbackModel'))}" value="${esc(fbCurModel)}" placeholder="${esc(fbCfg.model || '')}"></label><datalist id="aiFallbackModelList">${fbListHtml}</datalist>`
  })()}
  <div class="aiActions">${btn('discoverModels', t('loadModels'), 'loadModels')}${btn('testApi', t('testAI'), 'testAI')}</div>
  <small id="aiTestStatus" role="status">${esc(aiTestMessage || (ready ? t('providerReady') : t('setupAIHint')))}</small>`,
      autonomy: () => `
  <label>${t('permMode')}<select id="settingsPermMode">${['ask', 'auto', 'full']
    .map((m) => `<option value="${m}" ${permMode === m ? 'selected' : ''}>${esc(t('perm_' + m))}</option>`)
    .join('')}</select></label>
  <p class="permExplain">${esc(t('permTip_' + permMode))}</p>
  <label>${t('githubTools')}<select id="githubAccess">${['write','read','off'].map(k=>`<option value="${k}" ${(state.githubAccess||'write')===k?'selected':''}>${esc(t('ghAccess_'+k))}</option>`).join('')}</select></label>
  <p class="permExplain">${t('ghTrustHelp')}</p>
  ${!isEdge ? btn('ghTrust',t('ghTrust'),'ghTrust','chipBtn') : ''}`,
      tools: () => `
  <div class="permRow"><span>${t('skills')} (${(installedSkills || []).length})</span><div class="capMiniOps">${btn('importSkill', t('importSkill'), 'importSkill', 'chipBtn')}${btn('refreshSkills', t('refreshSkills'), 'refreshSkills', 'chipBtn')}${btn('openSkillsFolder', t('openSkills'), 'openSkills', 'chipBtn')}</div></div>
  <small class="permHint">${t('skillsHint')}</small>
  ${
    (installedSkills || []).length
      ? `<div class="skillManageList">${installedSkills
          .map(
            (s) =>
              `<div class="skillManageRow"><span>${esc(s.name || s.slug)}</span>${btn('exportSkill:' + s.slug, t('exportSkill'), 'exportSkill', 'chipBtn')}</div>`,
          )
          .join('')}</div>`
      : ''
  }
  <div class="settingsDivider"></div>
  <div class="permRow"><span>${t('mcpServers')} (${(mcpServersList || []).length})</span></div>
  <small class="permHint">${t('mcpHint')}</small>
  <div class="mcpList">${(mcpServersList || [])
    .map(
      (s) =>
        `<div class="mcpRow"><span><strong>${esc(s.name || s.id)}</strong> <small>${esc(s.command)}</small></span><div class="capMiniOps">${btn('testMCP:' + s.id, t('testAI'), 'testAI', 'chipBtn')}${btn('toggleMCP:' + s.id, s.enabled ? t('pause') : t('resume'), 'pause', 'chipBtn')}${btn('deleteMCP:' + s.id, icon('close'), 'delete', 'miniDel')}</div></div>`,
    )
    .join('')}</div>
  <div class="mcpAdd">
   <input id="mcpName" maxlength="32" placeholder="${esc(t('mcpNamePlaceholder'))}">
   <input id="mcpCmd" maxlength="120" placeholder="${esc(t('mcpCmdPlaceholder'))}">
   <input id="mcpArgs" maxlength="200" placeholder="${esc(t('mcpArgsPlaceholder'))}">
   ${btn('addMCP', t('new'), 'new', 'chipBtn')}
  </div>
  ${mcpTestStatus ? `<small role="status">${esc(mcpTestStatus)}</small>` : ''}
  ${
    bridge
      ? `<div class="edgePicker">
   <span class="capLabel">${esc(t('chromeBridgeTitle'))} · ${esc(browserStatus.connected ? t('chromeConnected') : t('chromeWaiting'))}</span>
   <small class="permHint">${esc(t('chromeBridgeHint').replace('{port}', String(state.browserPort || browserStatus.port || 18419)))}</small>
   <label>${esc(t('chromeBridgePort'))}<input id="browserPort" type="number" min="1024" max="65535" value="${Number(state.browserPort || browserStatus.port || 18419)}"></label>
   <div class="chipGroup">
    ${btn('openChromeExtension', esc(t('chromeOpenExt')), 'chromeOpenExt', 'chipBtn')}
    ${btn('copyChromeExtUrl', esc(t('chromeCopyUrl')), 'chromeCopyUrl', 'chipBtn')}
   </div>
  </div>`
      : ''
  }`,
      general: () => `
  <label>${t('language')}<select id="lang">${['fr', 'en'].map((k) => `<option value="${k}" ${state.lang === k ? 'selected' : ''}>${t(k)}</option>`).join('')}</select></label>
  ${loginItem ? `<div id="loginControls">${loginControls()}</div>` : ''}
  <button type="button" role="switch" aria-checked="${!!state.chatOnly}" data-action="chatOnly">${esc(t('chatOnly'))}<span class="switch ${state.chatOnly?'on':''}"></span></button>
  <small class="permHint">${esc(t('chatOnlyHint'))}</small>
  <label>${t('maxDoods')}<select id="maxBots">${[4, 6, 8, 10, 12, 16, 20, 24].map((n) => `<option value="${n}" ${maxBotsLimit() === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
  ${switches(['reduce'])}`,
      schedule: () => `
  ${switches(['quietHours','catchUpMissed'])}`,
      memory: () => `
  ${bridge ? btn('documentCenter', t('docCenter') + icon('context'), 'docCenter') : ''}
  ${switches(['memoryCurator'])}
  ${
    bridge
      ? (() => {
          const curatorBusy = typeof memoryCurator !== 'undefined' && memoryCurator.isAnyRunning()
          const curatorMsg = typeof memoryCurator !== 'undefined' ? memoryCurator.getBatchStatus() : ''
          return `<div class="memLimitBox">
   <div class="memLimitHead"><span>${esc(t('memoryContextLimit'))}</span><strong id="memLimitVal">${esc(t('memoryContextFacts').replace('{n}', String(clamp(Number(state.memoryContextLimit) || 50, 10, 100))))}</strong></div>
   <input id="memLimitSlider" type="range" min="10" max="100" step="5" value="${clamp(Number(state.memoryContextLimit) || 50, 10, 100)}" aria-label="${esc(t('memoryContextLimit'))}">
   <small class="permHint">${esc(t('memoryContextHint'))}</small>
   <div class="memCuratorOps">
    <small id="curatorSettingsStatus" role="status">${esc(curatorMsg || t('curatorNeverRun'))}</small>
    <button type="button" class="chipBtn" data-action="runCuratorAll" ${curatorBusy ? 'disabled' : ''}>${esc(curatorBusy ? t('curatorRunning') : t('curatorForceAll'))}</button>
   </div>
  </div>`
        })()
      : ''
  }`,
      world: () => `
  ${btn('doodpedia', t('doodpedia')+icon('nimbo'), 'doodpedia')}
  <label>${t('presenceLevel')}<select id="presenceLevel">${['calm', 'balanced', 'lively'].map((k) => `<option value="${k}" ${(state.presence || 'balanced') === k ? 'selected' : ''}>${esc(t('presence_' + k))}</option>`).join('')}</select></label>
  ${switches(['auto','skyClock','traces'])}
  ${!isEdge&&!state.chatOnly?soundscape.controls():''}`,
      desktop: () => `
  ${switches(['edge','eyesOnly',...(state.edge ? ['edgeRecent'] : [])])}
  ${
    bridge && !state.chatOnly && state.edge
      ? (() => {
          const ordered = orderedEdgeCandidates()
          const curAlign = ['top', 'center', 'bottom'].includes(state.edgeAlign) ? state.edgeAlign : 'center'
          return `<div class="edgePicker">
   <label>${t('edgeSide')}<select id="edgeSide"><option value="right" ${!state.leftEdge ? 'selected' : ''}>${esc(t('edgeSideRight'))}</option><option value="left" ${state.leftEdge ? 'selected' : ''}>${esc(t('edgeSideLeft'))}</option></select></label>
   <label>${t('edgeAlign')}<select id="edgeAlign">${['top', 'center', 'bottom'].map((k) => `<option value="${k}" ${curAlign === k ? 'selected' : ''}>${esc(t('edgeAlign_' + k))}</option>`).join('')}</select></label>
   <label>${t('edgeSlots')}<select id="edgeSlots">${[1,2,3,4,5,6,7,8].map(n=>`<option ${n===state.edgeSlots?'selected':''}>${n}</option>`).join('')}</select></label>
   <span class="capLabel">${t('edgeRosterLabel')} (${edgeRoster().length}/${state.bots.length})</span>
   <div class="edgeOrderList">${ordered
     .map((b, idx) => {
       const on = b.onEdge !== false
       return `<div class="edgeOrderRow ${on ? 'on' : ''}">
        <button type="button" class="edgeOrderToggle" data-action="toggleEdgeBot:${b.id}" aria-pressed="${on}">${thumbnail(b)}<span class="edgeOrderName">${esc(b.name)}</span><span class="switch ${on ? 'on' : ''}"></span></button>
        <span class="edgeOrderOps">
         <button type="button" class="edgeMoveBtn" data-action="moveEdgeBot:${b.id}:-1" title="${esc(t('edgeOrderUp'))}" aria-label="${esc(t('edgeOrderUp'))}" ${idx === 0 ? 'disabled' : ''}>${icon('moveUp')}</button>
         <button type="button" class="edgeMoveBtn" data-action="moveEdgeBot:${b.id}:1" title="${esc(t('edgeOrderDown'))}" aria-label="${esc(t('edgeOrderDown'))}" ${idx === ordered.length - 1 ? 'disabled' : ''}>${icon('moveDown')}</button>
        </span>
       </div>`
     })
     .join('')}</div>
   <small class="permHint">${t('edgeEphemeralHint')}</small>
   <small class="permHint">${t('edgeSwipeHint')}</small>
  </div>`
        })()
      : ''
  }
  ${!state.chatOnly && bridge && state.edge ? btn('previewEdge', icon('follow') + t('previewEdge'), 'previewEdge') : ''}
  ${state.chatOnly?'':'<p>'+t('edgeHint')+'</p><p>'+t('desktopHint')+'</p>'}
  ${
    !state.chatOnly && platformCaps.desktopWidget
      ? (() => {
          const w = ensureWidgetConfig()
          return `<div class="edgePicker">
   <button type="button" role="switch" aria-checked="${!!w.enabled}" data-action="toggleWidget">${esc(t('desktopWidget'))}<span class="switch ${w.enabled ? 'on' : ''}"></span></button>
   ${
     w.enabled
       ? `<label>${t('widgetScene')}<select id="widgetScene">
     <option value="home" ${w.view !== 'pods' ? 'selected' : ''}>${esc(t('home'))}</option>
     ${state.bots.map((b) => `<option value="pod:${esc(b.id)}" ${w.view === 'pods' && w.botId === b.id ? 'selected' : ''}>${esc(t('pods') + ' · ' + b.name)}</option>`).join('')}
    </select></label>
    <label>${t('widgetSize')}<select id="widgetSize">${['medium', 'large', 'wide', ...(w.size === 'custom' ? ['custom'] : [])].map((sz) => `<option value="${sz}" ${(w.size || 'medium') === sz ? 'selected' : ''}>${esc(sz === 'custom' ? t('widgetSize_custom').replace('{w}', String(Math.round(w.width || 400))).replace('{h}', String(Math.round(w.height || 240))) : t('widgetSize_' + sz))}</option>`).join('')}</select></label>
    <button type="button" role="switch" aria-checked="${!!w.floating}" data-action="widgetToggleFloat">${esc(t('widgetFloating'))}<span class="switch ${w.floating ? 'on' : ''}"></span></button>
    <button type="button" role="switch" aria-checked="${!!w.locked}" data-action="widgetToggleLock">${esc(t('widgetLocked'))}<span class="switch ${w.locked ? 'on' : ''}"></span></button>`
       : `<small class="permHint">${t('widgetHint')}</small>`
   }
  </div>`
        })()
      : ''
  }`,
    }
    const tabBody = `<section class="settingsBody" aria-label="${esc(t('settingsTab_'+curTab))}"><small class="permHint">${esc(t('settingsHelp_'+curTab))}</small>${panes[curTab]()}</section>`
    html = `<div class="modalHead"><h3>${t('settings')}</h3>${ib('close', 'dismiss')}</div>
 <div class="settingsTabs">${tabs.map((tb) => btn('settingsTab:' + tb, icon(sections[tb])+t('settingsTab_' + tb), 'settingsTab_' + tb, curTab === tb ? 'active' : '')).join('')}</div>
 ${tabBody}`
  }
  if (menu === 'newChat') {
    const picked = new Set(newChatPick.filter(byID))
    html = `<div class="modalHead"><h3>${t('newConversation')}</h3>${ib('close', 'dismiss')}</div>
 <p class="modalSub">${t('newChatHint')}</p>
 <div class="pickerList">${state.bots
   .map((b) => {
     const on = picked.has(b.id)
     return `<button type="button" class="pickDoodRow ${on ? 'on' : ''}" data-action="toggleNewChat:${b.id}">${thumbnail(b)}<span class="pickDoodMeta"><strong>${esc(b.name)}</strong><small>${esc(defaultRole(b))}</small></span><span class="pickCheck">${on ? icon('save') : ''}</span></button>`
   })
   .join('')}</div>
 <div class="modalFoot">
  ${btn('add', icon('add') + t('createNewDood'), 'createNewDood')}
  ${btn('startNewChat', t('startConversation') + (picked.size ? ` (${picked.size})` : ''), 'startConversation', 'primary')}
 </div>`
  }
  if (menu === 'help')
    html = `<h3>${t('help')}</h3><p>${t('instructions')}</p>${page === 'pods' ? '<p>' + t('podHint') + '</p>' : ''}`
  if (menu === 'clearThread')
    html = `<h3>${t('clearChat')}</h3>${btn('confirmClear', t('delete'), 'delete', 'danger') + btn('dismiss', t('cancel'), 'cancel')}`
  if (menu === 'confirm')
    html = `<h3>${t('confirm')}</h3>${btn('remove', t('delete'), 'delete', 'danger') + btn('dismiss', t('cancel'), 'cancel')}`
  return `<div class="shade" data-action="dismiss"></div><aside class="popup ${menu}">${html}</aside>`
}
function scene() {
  const pod = page === 'pods',
    room = pod ? current().room : state.common
  const activeJob = !pod && state.job
  return `<main class="habitat"><section class="frame panorama ${pod ? 'privateRoom' : 'publicRoom'} ${state.night ? 'night' : ''}">
 <div id="stage">${pod ? landscape(room, true) : commonRoom(room)}</div>${podTools(pod)}
 ${activeJob ? btn('quick', t(phase()), 'openChat', 'glass jobControl') : ''}
 <div class="hud"><div class="roomTools">${btn('rooms', icon('room') + '<span>'+esc(t((pod ? worlds : venues)[room]))+'</span>' + icon('down'), 'room', 'glass')}${pod?'':btn('selectedPod',icon('pods'),'pods','glass square')}</div><div>${btn('skySettings',icon('night')+'<span></span>','nimboClock','glass skyButton')}${ib('help', 'help', 'glass')}</div></div>
 ${isWidget?'':furnitureBar()}</section>
 <footer></footer></main>`
}
function controls() {
  const home=$('[data-action="selectedPod"]')
  if(home) {
    home.title=t('selectedPodHint').replace('{name}',()=>current().name)
    home.setAttribute('aria-label',home.title)
  }
  const foot = $('footer')
  if (!foot) return
  let n = state.bots.length
  foot.innerHTML = `<div class="roster">${state.bots.map((b, i) => btn('select:' + i, creature(b) + `<span>${esc(b.name)}<small>${t(b.sleep ? 'sleep' : moods[b.mood])}</small></span>`, '', 'member ' + (i === state.selected ? 'selected' : ''))).join('')}${ib('add')}</div>
 <div class="actions">${btn('quick', icon('chat'), 'openChat', 'square')}${['pet', 'play', current().sleep || actors.some((a) => a.bot === current() && a.nap) ? 'wake' : 'sleep'].map((k) => btn(k, icon(k) + '<span>' + t(k) + '</span>', k)).join('')}</div>`
  $('.roster').setAttribute(
    'aria-label',
    t(new Intl.PluralRules(state.lang).select(n) === 'one' ? 'countOne' : 'countOther').replace(
      '{n}',
      new Intl.NumberFormat(state.lang).format(n),
    ),
  )
  document.querySelectorAll('.member').forEach((el, i) => {
    el.setAttribute('aria-label', state.bots[i].name)
    el.style.setProperty('--tone', colors[state.bots[i].color])
  })
  $('.selected')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}
const fields = {
  form: forms.map((_, i) => 'shape' + i),
  eyes: eyeTypes,
  mouth: mouths,
  hair: hairStyles,
  hat: hats,
  back: backs,
  mood: moods,
}
let forgeStartState=''
function forgeLobby(){
  const full=state.bots.length>=maxBotsLimit()
  return `<main class="forgeLobby">
    <div><h1>${esc(t('forge'))}</h1>
    <button class="forgeNew" data-action="forgeNew" ${full?'disabled':''}>${icon('add')}${esc(t('forgeFresh'))}</button>
    ${full?`<small>${esc(t('fullLimit').replace('{n}',maxBotsLimit()))}</small>`:''}
    <h2>${esc(t('forgePick'))}</h2>
    <div class="residents">${state.bots.map((bot,i)=>`<button data-action="forgeBot:${i}" aria-label="${esc(t('forgeExisting').replace('{name}',()=>bot.name))}">${creature(bot)}<strong>${esc(bot.name)}</strong><small>${esc(defaultRole(bot))}</small>${icon('change')}</button>`).join('')}</div>
    </div></main>`
}
function pickForgeTarget(index){
  if(index!==null&&!state.bots[index])return
  if(index!==null)state.selected=index
  prepare(index!==null)
  render()
}
function chooseAgain(){
  const leave=()=>{draft=null;editing=false;render()}
  if(JSON.stringify(draft)===forgeStartState)return leave()
  const d=openSheet(t('forgeDiscard'),`<div class="discardBar"><button class="keepDraft">${esc(t('forgeKeep'))}</button><button class="dropDraft danger">${esc(t('forgeLeave'))}</button></div>`)
  d.querySelector('.keepDraft').onclick=()=>d.close()
  d.querySelector('.dropDraft').onclick=()=>{d.close();leave()}
}
function forge() {
  if(!draft)return forgeLobby()
  const title=editing?t('forgeExisting').replace('{name}',()=>byID(draft.id)?.name||draft.name):t('forgeCreate')
  return `<div class="forgeHeader">
    <button data-action="forgeBack" title="${esc(t('forgeTarget'))}">${icon('left')}${esc(t('forge'))}</button>
    <strong>${icon(editing?'change':'add')}${esc(title)}</strong>
    ${btn('save', icon('save')+'<span>'+esc(t(editing?'forgeSave':'forgeStart'))+'</span>', editing?'forgeSave':'forgeStart', 'primary')}
   </div><main class="workbench"><section class="preview">
 <div class="presets" role="group" aria-label="${esc(t('forgeModels'))}" title="${esc(t('forgeModels'))}">${seq(starters.length, (i) => btn('preset:' + i, creature(starter(i)), 'starter'+i, 'sample'))}</div>
 ${chamber(draft)}
 ${expressionBar()}<div class="previewActions">${btn('hatch', icon('wake'), 'testHatch', 'square') + btn('random', icon('random') + t('random'), 'random') + btn('draw', t('draw'), 'draw')}</div></section>
 <section class="editor"><div class="seg forgeTabs">${['appearance', 'rig', 'gallery'].map((k) => btn('tool:' + k, t(k), k, k === editorTab ? 'active' : '')).join('')}</div>
 ${
   editorTab === 'gallery'
     ? vault()
     : editorTab === 'rig'
       ? rigOptions()
       : `
 <label>${t('name')}<input maxlength="18" id="name" value="${esc(draft.name)}"></label>
 <div class="colors">${seq(colors.length, (i) => btn('color:' + i, draft.color === i ? icon('save') : '', 'color', 'swatch'))}</div>
 ${Object.keys(fields)
   .map((field) => styleFieldRow(field, draft))
   .join('')}
 <div class="brainBox">
  <div class="overline">${t('doodBrain')}</div>
  <div class="soulPresets">${['coder', 'researcher', 'reviewer', 'creative', 'ops'].map((p) => btn('soulPreset:' + p, t('soulPreset_' + p), 'soulPreset_' + p, 'chipBtn')).join('')}</div>
  <label>${t('doodRole')}<input maxlength="48" id="doodRole" value="${esc(draft.role || '')}" placeholder="${esc(defaultRole(draft))}"></label>
  <label class="promptField"><span>${t('soulIdentity')}</span><textarea id="soulIdentity" rows="2" maxlength="900" placeholder="${esc(t('soulIdentityHint'))}">${esc(draft.soul?.identity || '')}</textarea></label>
  <label class="promptField"><span>${t('soulStyle')}</span><textarea id="soulStyle" rows="2" maxlength="600" placeholder="${esc(t('soulStyleHint'))}">${esc(draft.soul?.style || '')}</textarea></label>
  <label class="promptField"><span>${t('soulRules')}</span><textarea id="soulRules" rows="2" maxlength="900" placeholder="${esc(t('soulRulesHint'))}">${esc(draft.soul?.rules || '')}</textarea></label>
  <label class="promptField"><span>${t('doodPrompt')}</span><textarea id="doodPrompt" rows="2" maxlength="1600" placeholder="${esc(t('doodPromptHint'))}">${esc(draft.prompt || '')}</textarea></label>
  <div class="soulParams">
   <label class="tempField"><span>${t('soulTemp')} <b id="soulTempVal">${(botSoul(draft).temperature).toFixed(2)}</b></span><input id="soulTemp" type="range" min="0" max="1.2" step="0.05" value="${botSoul(draft).temperature}"></label>
   <label>${t('soulReasoning')}<select id="soulReasoning">${['off', 'low', 'medium', 'high'].map((lvl) => `<option value="${lvl}" ${botSoul(draft).reasoning === lvl ? 'selected' : ''}>${t('reason_' + lvl)}</option>`).join('')}</select></label>
  </div>
  ${engineSelectorHTML(draft, 'draft')}
  ${capabilityControls(draft, 'draft')}
 </div>
 `
 }
 ${editing && state.bots.length>1 ? btn('delete',icon('erase')+esc(t('delete')),'delete','danger removeDood'):''}</section></main>`
}
function wireForge() {
  if(!draft)return
  bindRig()
  const ensureSoul = () => (draft.soul ??= { identity: '', style: '', rules: '', temperature: 0.7, reasoning: 'off' })
  if ($('#name')) $('#name').oninput = (e) => (draft.name = e.target.value)
  if ($('#doodRole')) $('#doodRole').oninput = (e) => (draft.role = e.target.value)
  if ($('#soulIdentity')) $('#soulIdentity').oninput = (e) => (ensureSoul().identity = e.target.value)
  if ($('#soulStyle')) $('#soulStyle').oninput = (e) => (ensureSoul().style = e.target.value)
  if ($('#soulRules')) $('#soulRules').oninput = (e) => (ensureSoul().rules = e.target.value)
  if ($('#doodPrompt')) $('#doodPrompt').oninput = (e) => (draft.prompt = e.target.value)
  if ($('#soulTemp'))
    $('#soulTemp').oninput = (e) => {
      const val = Number(e.target.value)
      ensureSoul().temperature = val
      if ($('#soulTempVal')) $('#soulTempVal').textContent = val.toFixed(2)
    }
  if ($('#soulReasoning')) $('#soulReasoning').onchange = (e) => (ensureSoul().reasoning = e.target.value)
  if ($('#doodProvider'))
    $('#doodProvider').onchange = (e) => {
      draft.providerId = e.target.value
      const targetPid = draft.providerId || ensureAIConfig().defaultProvider || 'deepseek'
      if (typeof maybeDiscoverModels === 'function') maybeDiscoverModels(targetPid)
      render()
    }
  if ($('#doodModelPick'))
    $('#doodModelPick').onchange = (e) => {
      draft.model = e.target.value
      if ($('#doodModel')) $('#doodModel').value = draft.model
    }
  if ($('#doodModel')) $('#doodModel').oninput = (e) => (draft.model = e.target.value)
  document.querySelectorAll('.swatch').forEach((v, i) => {
    v.style.background = colors[i]
    v.setAttribute('aria-label', t('color') + ' ' + (i + 1))
  })
  document.querySelectorAll('.sample').forEach((v, i) => v.setAttribute('aria-label', t('starter' + i)))
  document.querySelectorAll('.pickerSlider').forEach((slider) => {
    slider.oninput = (e) => {
      const field = slider.dataset.slider
      const idx = +e.target.value
      setFieldIndex(draft, field, idx)
      const bounce = $('.preview .model .bounce')
      if (bounce) bounce.innerHTML = creature(draft)
      const row = slider.closest('.pickerRow')
      const slot = fieldToSlot[field]
      const entries = catalogEntries(slot, draft)
      const active = entries[clamp(idx, 0, entries.length - 1)]
      if (row && active) {
        row.querySelector('.pickerThumb').innerHTML = active.preview()
        row.querySelector('.pickerMeta small').innerHTML =
          esc(active.label) + (active.source === 'custom' ? ` <em class="tagCustom">${t('custom')}</em>` : '')
        row.querySelector('.pickerCount').textContent =
          `${(idx + 1).toLocaleString(state.lang)}/${entries.length.toLocaleString(state.lang)}`
      }
    }
  })
}
function meet() {
  meetInvited = meetInvited.filter(byID)
  if (!meetActive) {
    const picked = new Set(meetInvited)
    return `<main class="meetHub"><aside class="meetRail"><h3>${t('meetHistory')}</h3>
    <button type="button" class="newMeet">${icon('add')}${t('meetNewRoom')}</button>
    <div class="meetRooms"></div></aside><div class="meetPane"><div class="meetLobbyWrap"><section class="meetLobby">
  <div class="meetIntro"><div class="meetLobbyHead"><h2>${t('meetLobbyTitle')}</h2><p>${t('meetLobbyHint')}</p></div></div>
  <label class="meetTopicField"><span>${t('meetTopicLabel')}</span><input id="meetTopicInput" maxlength="90" value="${esc(meetTopic)}" placeholder="${esc(t('meetTopicHint'))}"></label>
  <div class="meetPickTop"><span class="capLabel">${t('meetInvitees')} (${picked.size}/${state.bots.length})</span><div class="capMiniOps">${btn('meetSelectAll', t('selectAll'), 'selectAll', 'chipBtn')}${btn('meetSelectNone', t('clearKey'), 'clearKey', 'chipBtn')}</div></div>
  <div class="meetGrid">${state.bots
    .map((b) => {
      const on = picked.has(b.id)
      return `<button type="button" class="meetInviteCard ${on ? 'on' : ''}" data-action="toggleMeetInvite:${b.id}">${thumbnail(b)}<div class="meetInviteInfo"><strong>${esc(b.name)}</strong><small>${esc(defaultRole(b))}</small></div><span class="pickCheck">${on ? icon('save') : ''}</span></button>`
    })
    .join('')}</div>
  <div class="meetLobbyFoot">
   <label><input id="keepMeet" type="checkbox" ${(meetings.current?.keep??state.keepMeet!==false)?'checked':''} ${meetings.current?'disabled':''}>${t('meetKeep')}</label>
   ${btn('startMeet', icon('meet') + t('startCall') + (picked.size ? ` (${picked.size})` : ''), 'startCall', 'primary startCallBtn')}
  </div>
 </section></div><section class="pastCalls meetRecord" hidden></section></div></main>`
  }
  const formatTime = (ts) => (typeof formatMessageTime === 'function' ? formatMessageTime(ts) : '')
  const formatMeta = (l) => (typeof formatMessageMeta === 'function' ? formatMessageMeta(l) : '')
  const formatBody = (txt) => (typeof renderMarkdown === 'function' ? renderMarkdown(txt) : `<p>${esc(txt)}</p>`)
  const invitedBots = meetInvited.map(byID).filter(Boolean)
  const headText = meetTopic.trim() ? meetTopic.trim() : `${t('liveMeet')} (${invitedBots.length})`
  return `<main class="meeting"><section class="cards">${invitedBots
    .map((b) => {
      const idx = state.bots.indexOf(b)
      return `<button type="button" class="tile" data-action="react:${idx}" data-bot-id="${b.id}" title="${esc(t('respond'))}" aria-label="${esc(b.name)}">${miniRoom(b, idx)}<b>${esc(b.name)}</b></button>`
    })
    .join('')}</section>
 <section class="chat"><div class="chatHead"><span>${esc(headText)}</span><div class="meetHeadOps">${btn('editMeet', icon('group') + t('manageCall'), 'manageCall', 'chipBtn')}${ib('erase', 'clear')}${btn('endMeet', t('endCall'), 'endCall', 'chipBtn danger')}</div></div>
 <div id="messages">${
   historyLog.length
     ? historyLog
         .map((entry) => {
           const sender = entry.id ? byID(entry.id) : null
           if (entry.mine) return ownerRow(`<div class="line mine"><div class="lineHead"><small>${esc(state.owner?.name||t('me'))} · ${esc(formatTime(entry.at))}</small><span class="lineHeadRight">${copyBubbleButton(entry.text)}</span></div><div class="mdBody">${formatBody(entry.text)}</div></div>`,entry.at)
           return `<div class="answerRow">${sender ? thumbnail(sender) : ''}<div class="line ${entry.mine ? 'mine' : ''}"><div class="lineHead"><small>${esc(entry.name || t('me'))}${entry.at ? ' · ' + esc(formatTime(entry.at)) : ''}</small><span class="lineHeadRight">${formatMeta(entry)}${copyBubbleButton(entry.text)}</span></div><div class="mdBody">${formatBody(entry.text)}</div></div></div>`
         })
         .join('')
     : !isLiveAI()
       ? `<div class="setupNotice"><p>${t('setupAIHint')}</p>${btn('settings', t('openAISettings'), 'openAISettings', 'primary')}</div>`
       : ''
 }</div>
 <form><select id="audience"><option value="-1" ${audience === -1 ? 'selected' : ''}>${esc(t('everyoneInCall'))}</option>${invitedBots
   .map((b) => {
     const idx = state.bots.indexOf(b)
     return `<option value="${idx}" ${audience === idx ? 'selected' : ''}>${esc(b.name)}</option>`
   })
   .join('')}</select>
 <div><input id="msg" maxlength="1000" placeholder="${t('message')}">${btn('send', icon('send'), 'send', 'primary')}</div></form></section></main>`
}
function respond(i) {
  const bot = state.bots[i]
  if (bot.sleep) {
    toast(t('sleeping'))
    return
  }
  if (!isLiveAI()) {
    toast(t('setupAIHint'))
    if (bridge) {
      settingsTab = 'ai'
      menu = 'settings'
      render()
    }
    return
  }
  runLiveMeet(t('meetCheckIn'), i, meetInvited, meetTopic)
}
function submit() {
  const s = $('#msg').value.trim()
  if (!s) return
  if (!isLiveAI()) {
    toast(t('setupAIHint'))
    if (bridge) {
      settingsTab = 'ai'
      menu = 'settings'
      render()
    }
    return
  }
  $('#msg').value = ''
  runLiveMeet(s, audience, meetInvited, meetTopic)
}
function render() {
  if (window.dictating && (page!=='chat' || window.dictating.key!==draftKey()))stopVoice()
  if (page !== 'chat' && typeof reading !== 'undefined') reading.detach()
  if(state.chatOnly && ['home','pods','meet'].includes(page))page='chat'
  document.body.classList.toggle('chatOnly',!!state.chatOnly)
  clearLife()
  document.documentElement.lang = state.lang
  document.title = t('brand')
  document.body.classList.toggle('reduced', state.reduce)
  document.body.classList.toggle('messagesView', page === 'chat' || page === 'timeline')
  app.innerHTML =
    header() +
    (page === 'timeline' ? timelineHTML() : page === 'chat' ? inbox() : page === 'forge' ? forge() : page === 'meet' ? meet() : scene()) +
    popup()
  if ($('#lang'))
    $('#lang').onchange = (e) => {
      state.lang = e.target.value
      save()
      render()
    }
  if ($('#widgetScene'))
    $('#widgetScene').onchange = (e) => {
      const w = ensureWidgetConfig()
      const val = e.target.value
      if (val.startsWith('pod:')) {
        w.view = 'pods'
        w.botId = val.slice(4)
      } else {
        w.view = 'home'
        w.botId = ''
      }
      save()
      render()
    }
  if ($('#widgetSize'))
    $('#widgetSize').onchange = (e) => {
      const w = ensureWidgetConfig()
      w.size = e.target.value
      if (w.size !== 'custom') {
        w.width = null
        w.height = null
      }
      save()
      render()
    }
  if ($('#edgeSide'))
    $('#edgeSide').onchange = (e) => {
      state.leftEdge = e.target.value === 'left'
      save()
    }
  if ($('#edgeAlign'))
    $('#edgeAlign').onchange = (e) => {
      state.edgeAlign = ['top', 'center', 'bottom'].includes(e.target.value) ? e.target.value : 'center'
      save()
    }
  if ($('#edgeSlots')) $('#edgeSlots').onchange=e=>{state.edgeSlots=+e.target.value;save()}
  if ($('#maxBots'))
    $('#maxBots').onchange = (e) => {
      state.maxBots = clamp(Number(e.target.value) || 12, 4, 24)
      save()
      render()
    }
  if ($('#memLimitSlider')) {
    $('#memLimitSlider').oninput = (e) => {
      const val = clamp(Math.round(Number(e.target.value) || 50), 10, 100)
      const label = $('#memLimitVal')
      if (label) label.textContent = t('memoryContextFacts').replace('{n}', String(val))
    }
    $('#memLimitSlider').onchange = (e) => {
      const val = clamp(Math.round(Number(e.target.value) || 50), 10, 100)
      state.memoryContextLimit = val
      save()
      if (bridge) post('rebalanceMemories', JSON.stringify({ limit: val }))
    }
  }
  if ($('#browserPort'))
    $('#browserPort').onchange = (e) => {
      const p = clamp(Number(e.target.value) || 18419, 1024, 65535)
      state.browserPort = p
      save()
      post('browserSetPort', String(p))
      render()
    }
  if ($('#presenceLevel'))
    $('#presenceLevel').onchange = (e) => {
      state.presence = e.target.value
      save()
      render()
    }
  if ($('#aiFallback'))
    $('#aiFallback').onchange = (e) => {
      const ai = ensureAIConfig()
      const nextFb = e.target.value
      ai.fallbackProvider = nextFb
      ai.fallbackModel = nextFb ? getProviderConfig(nextFb).model || '' : ''
      if (nextFb && typeof maybeDiscoverModels === 'function') maybeDiscoverModels(nextFb)
      save()
      render()
    }
  if ($('#aiFallbackModelPick'))
    $('#aiFallbackModelPick').onchange = (e) => {
      const ai = ensureAIConfig()
      const val = e.target.value.trim()
      ai.fallbackModel = val
      if ($('#aiFallbackModel')) $('#aiFallbackModel').value = val
      save()
    }
  if ($('#aiFallbackModel'))
    $('#aiFallbackModel').onchange = (e) => {
      const ai = ensureAIConfig()
      const val = e.target.value.trim()
      ai.fallbackModel = val
      if ($('#aiFallbackModelPick')) $('#aiFallbackModelPick').value = val
      save()
    }
  if ($('#aiPreset'))
    $('#aiPreset').onchange = (e) => {
      settingsProviderId = e.target.value
      aiTestMessage = ''
      if (typeof maybeDiscoverModels === 'function') maybeDiscoverModels(settingsProviderId)
      render()
    }
  if ($('#aiModelPick'))
    $('#aiModelPick').onchange = (e) => {
      const ai = ensureAIConfig()
      const pid = settingsProviderId || ai.defaultProvider || 'deepseek'
      const val = e.target.value.trim()
      updateProviderConfig(pid, { model: val })
      if ($('#aiModel')) $('#aiModel').value = val
      save()
    }
  if ($('#aiUrl'))
    $('#aiUrl').onchange = (e) => {
      const ai = ensureAIConfig()
      const pid = settingsProviderId || ai.defaultProvider || 'deepseek'
      updateProviderConfig(pid, { baseURL: e.target.value.trim() })
      save()
    }
  if ($('#aiModel'))
    $('#aiModel').onchange = (e) => {
      const ai = ensureAIConfig()
      const pid = settingsProviderId || ai.defaultProvider || 'deepseek'
      updateProviderConfig(pid, { model: e.target.value.trim() })
      save()
    }
  if ($('#githubAccess')) $('#githubAccess').onchange = e => { state.githubAccess = e.target.value; save() }
  if ($('#settingsPermMode'))
    $('#settingsPermMode').onchange = (e) => {
      setPermissionMode(e.target.value)
      save()
      render()
    }
  post('lang', state.lang)
  if (page === 'timeline') wireTimeline()
  else if (page === 'chat') wireInbox()
  else if (page === 'forge') wireForge()
  else if (page === 'meet') {
    if ($('#keepMeet')) $('#keepMeet').onchange=e=>{state.keepMeet=e.target.checked;save()}
    if ($('#meetTopicInput')) $('#meetTopicInput').oninput = (e) => (meetTopic = e.target.value)
    if (meetActive) {
      cueActivity()
      refreshPortraits()
      wirePortraits($('.meeting'))
      observeReplies()
      if ($('#messages')) $('#messages').scrollTop = $('#messages').scrollHeight
      if ($('#audience')) $('#audience').onchange = (e) => (audience = +e.target.value)
      if ($('form'))
        $('form').onsubmit = (e) => {
          e.preventDefault()
          submit()
        }
    } else {
      meetings.hub()
      refreshPortraits()
    }
  } else {
    controls()
    $('#stage').classList.toggle('erasing', erase)
    startStage($('#stage'))
    cueActivity()
  }
  showVisit()
  soundscape.wire(app)
  soundscape.sync()
  reportReadThread()
}
function reportReadThread() {
  if (bridge && page === 'chat' && !menu && $('main.inbox') && recipients.length)
    post('readEdge', threadId())
}
window.addEventListener('focus', reportReadThread)
function prepare(edit) {
  editorTab = 'appearance'
  partKey = 'eyes'
  editing = edit
  draft = edit ? clone(current()) : starter(state.bots.length % starters.length)
  forgeStartState=JSON.stringify(draft)
}
window.pageTo = function (p, create = false) {
  document.querySelector('.atlasSheet[open]')?.close()
  menu = ''
  if(!isEdge&&['home','pods'].includes(page)&&!['home','pods'].includes(p)){
    const host=actors.find(a=>!a.guest)?.bot||current()
    lastHabitat={page,id:page==='home'?current().id:host.id,room:page==='home'?state.common:host.room}
  }
  page = p
  erase = false
  if (p === 'forge') {
    if(create)prepare(false)
    else {draft=null;editing=false}
  }
  render()
}
function action(key) {
  const map=document.querySelector('.atlasSheet[open]')
  if(map && key!=='planetNav'){
    map.close()
    if (key==='page:'+page) return
  }
  if(key==='selectedPod')return pageTo('pods')
  if (key === 'voiceDraft') return toggleVoice()
  if (key === 'pickFiles') return pickFiles()
  if (key === 'ghTrust') return post('repositoryApprovals', '')
  if(key==='loginSettings')return post('loginItem','settings')
  if(key==='loginItem' || key==='loginCancel'){
    if(!loginItem)return
    if(loginItem==='approval' && key==='loginItem')return post('loginItem','settings')
    const button=$('#loginControls button')
    if(button)button.disabled=true
    return post('loginItem',key==='loginCancel'||loginItem==='enabled'?'disable':'enable')
  }
  if(key==='backHabitat')return returnHabitat()
  if(key==='skySettings')return nimboSky.options()
  if(key==='pastMeet')return meetings.browse()
  if(key.startsWith('docDecision:') && page==='chat'){
    const [,mode,id]=key.split(':')
    return resolveDocumentChoice(threadId(),id,mode)
  }
  if(key.startsWith('docDismiss:') && page==='chat')return resolveDocumentChoice(threadId(),key.slice(11),'dismiss')
  if(key==='planetNav')return atlas.openMap()
  if(key==='doodpedia')return atlas.openBook()
  if(key==='welcomeNimbo')return welcomeNimbo()
  if(key==='oddAction'){contextOpen=false;refreshContext();surprises.tick(actors[0],true);return}
  if(key==='nimbo')return nimbo.open(current())
  if(key==='myProfile')return openOwnerProfile()
  if(key.startsWith('shareOwner:'))return openOwnerProfile(key.slice(11))
  if(key==='threadMemory')return openThreadMemory()
  if(key==='doodImport')return post('importDood')
  if(key==='doodExport')return exportDood()
  if(key==='session')return openSession()
  if (key === 'commonRules') return editCommonRules()
  if (key === 'memoryMore') return requestMemories(recipients[0], memoryOffsets.get(recipients[0]))
  if(key.startsWith('shareFact:'))return shareFact(...key.split(':').slice(1))
  if(key.startsWith('shortcuts:'))return reviewShortcuts(key.slice(10))
  if(key.startsWith('newProcedure:'))return newProcedure(key.slice(13))
  const sep = key.indexOf(':')
  const k = sep < 0 ? key : key.slice(0, sep)
  const arg = sep < 0 ? '' : key.slice(sep + 1)
  const v = arg.split(':')[0]
  const i = +v
  if(k==='forgeNew')return pickForgeTarget(null)
  if(k==='forgeBot')return pickForgeTarget(i)
  if(k==='forgeBack')return chooseAgain()
  if(k==='chatOnly'){
    state.chatOnly=!state.chatOnly
    if(state.chatOnly){page='chat';delete state.social}
    save()
    render()
    return
  }
  if(state.chatOnly && ['visit','toggleWidget','float','previewEdge'].includes(k))return
  if (k === 'toggleWidget') {
    const w = ensureWidgetConfig()
    w.enabled = !w.enabled
    if (w.enabled && !w.botId) w.botId = current()?.id || state.bots[0]?.id || ''
    widgetActive = w.enabled
    save()
    render()
    return
  }
  if (k === 'openChromeExtension') {
    post('openChromeExtension')
    return
  }
  if (k === 'copyChromeExtUrl') {
    copyToClipboard('chrome://extensions')
    toast(t('chromeUrlCopied'))
    return
  }
  if (k === 'widgetHide') {
    const w = ensureWidgetConfig()
    w.enabled = false
    save()
    return
  }
  if (k === 'widgetModeToggle') {
    const w = ensureWidgetConfig()
    w.view = w.view === 'pods' ? 'home' : 'pods'
    if (w.view === 'pods' && !byID(w.botId)) w.botId = current()?.id || state.bots[0]?.id || ''
    save()
    if (isWidget) {
      widgetSig = ''
      window.syncWidget(JSON.stringify(state))
    } else render()
    return
  }
  if (k === 'widgetNextBot') {
    const w = ensureWidgetConfig()
    const idx = state.bots.findIndex((b) => b.id === w.botId)
    const next = state.bots[(idx + 1) % state.bots.length]
    if (next) w.botId = next.id
    save()
    if (isWidget) {
      widgetSig = ''
      window.syncWidget(JSON.stringify(state))
    }
    return
  }
  if (k === 'widgetCycleSize') {
    const w = ensureWidgetConfig()
    const order = ['medium', 'large', 'wide']
    w.size = order[(order.indexOf(w.size || 'medium') + 1) % order.length]
    w.width = null
    w.height = null
    save()
    if (isWidget) {
      widgetSig = ''
      window.syncWidget(JSON.stringify(state))
    } else render()
    return
  }
  if (k === 'widgetToggleFloat') {
    const w = ensureWidgetConfig()
    w.floating = !w.floating
    save()
    if (isWidget) {
      widgetSig = ''
      window.syncWidget(JSON.stringify(state))
    } else render()
    return
  }
  if (k === 'widgetToggleLock') {
    const w = ensureWidgetConfig()
    w.locked = !w.locked
    save()
    if (isWidget) {
      widgetSig = ''
      window.syncWidget(JSON.stringify(state))
    } else render()
    return
  }
  if (k === 'widgetOpenMain') {
    const w = ensureWidgetConfig()
    post('openFromWidget', JSON.stringify({ view: w.view, botId: w.botId || current()?.id || '' }))
    return
  }
  if (k === 'importSkill') return post('importSkill')
  if (k === 'exportSkill') return post('exportSkill', arg)
  if (k === 'dismissQuickstart') {
    state.quickstartDismissed = true
    save()
    if (page === 'chat') refreshInbox()
    else render()
    return
  }
  if (k === 'openAISettings') {
    settingsTab = 'ai'
    menu = 'settings'
    if (typeof maybeDiscoverModels === 'function') {
      const ai = ensureAIConfig()
      maybeDiscoverModels(settingsProviderId || ai.defaultProvider || 'deepseek')
      if (ai.fallbackProvider) maybeDiscoverModels(ai.fallbackProvider)
    }
    render()
    return
  }
  if (k === 'styleBot') {
    const index = state.bots.findIndex(b => b.id === arg)
    if (index < 0 || isEdge) return
    menu = ''
    page = 'forge'
    return pickForgeTarget(index)
  }
  if (k === 'editAbout') {
    detailView = 'activity'
    editingAboutBotId = editingAboutBotId === arg ? '' : arg
    if (page === 'chat') {
      refreshInbox()
      $('#inlineBotName')?.focus()
    }
    return
  }
  if (k === 'cancelAbout') {
    editingAboutBotId = ''
    if (page === 'chat') refreshInbox()
    return
  }
  if (k === 'saveAbout') {
    const target = byID(arg)
    if (target) {
      const nextName = ($('#inlineBotName')?.value || '').trim().slice(0, 24)
      const nextRole = ($('#inlineBotRole')?.value || '').trim().slice(0, 60)
      const nextPrompt = ($('#inlineBotPrompt')?.value || '').trim().slice(0, 2000)
      if (nextName) target.name = nextName
      target.role = nextRole
      target.prompt = nextPrompt
      if (target.soul) {
        target.soul.role = nextRole
        target.soul.prompt = nextPrompt
        delete target.soul.identity
      }
      editingAboutBotId = ''
      save()
      if (page === 'chat') render()
      else refreshInbox()
    }
    return
  }
  if (k === 'revealFile' || k === 'previewFile') {
    const sep2 = arg.indexOf(':')
    if (sep2 > 0) {
      const botId = arg.slice(0, sep2)
      const rel = decodeURIComponent(arg.slice(sep2 + 1))
      post(k, JSON.stringify({ botId, path: rel }))
    }
    return
  }
  if (k === 'clearCreations') {
    const target = byID(arg)
    if (target) {
      target.creations = []
      save()
      if (page === 'chat') refreshInbox()
    }
    return
  }
  if (['follow', 'resetZoom', 'fit', 'focus', 'zoomIn', 'zoomOut', 'panLeft', 'panRight'].includes(k)) {
    lens?.command(k)
    return
  }
  if(visitAction(k))return
  if (typeof catalogAction === 'function' && catalogAction(k, arg)) return
  if (k === 'context') {
    contextOpen = !contextOpen
    refreshContext()
    return
  }
  if (k === 'quick' || (k === 'page' && v === 'chat')) {
    enterChat()
    return
  }
  if (page === 'chat' && inboxAction(k, v)) return
  if (rigAction(k, v)) return
  if (k === 'documentCenter') return openDocumentCenter()
  if (k === 'previewEdge') return post('previewEdge')
  if (k === 'simulate') {
    simulation()
    return
  }
  if (isEdge && k === 'expand') {
    post('expand', v)
    return
  }
  if (isEdge && k === 'hideEdge') {
    post('hideEdge')
    return
  }
  if (isEdge && ['studio', 'add'].includes(k)) {
    if (k === 'studio' && page === 'chat')
      post('openThread', JSON.stringify({ recipients, compose, ...drafts.get(draftKey()) }))
    else post('studio', k === 'add' ? 'add' : page)
    return
  }
  if (isEdge && k === 'page' && v === 'timeline') return post('studio', 'timeline')
  if (k === 'page') {
    pageTo(v)
    return
  }
  if (k === 'add') {
    pageTo('forge', true)
    return
  }
  if (k === 'float') {
    if (bridge) {
      post('detach')
      if (!detached) toast(t('desktopHint'))
    } else toast(t('nofloat'))
    return
  }
  if (k === 'dismiss') menu = ''
  if (['settings', 'help', 'rooms', 'delete'].includes(k)) menu = { rooms: 'room', delete: 'confirm' }[k] || k
  if (k === 'room') {
    if (page === 'pods') switchBiome(current(),i)
    else state.common = i
    menu = ''
  }
  if(k==='skyClock'){state.night=false;state.skyRate=1}
  if (k==='night')state.skyClock=false
  if (['auto', 'skyClock', 'traces', 'night', 'reduce', 'quietHours', 'catchUpMissed', 'memoryCurator', 'edge', 'leftEdge', 'eyesOnly', 'edgeRecent'].includes(k)) state[k] = !state[k]
  if (k === 'toggleAI') {
    state.ai.enabled = !state.ai.enabled
    aiTestMessage = ''
  }
  if (k === 'toggleAutoApprove') {
    state.ai.autoApprove = !state.ai.autoApprove
  }
  if (k === 'openBotThread') {
    const idx = state.bots.findIndex((b) => b.id === v)
    if (idx >= 0) {
      recipients = [state.bots[idx].id]
      state.selected = idx
      save()
      render()
    }
    return
  }
  if (k === 'addMemory') {
    const text = $('#memInput')?.value?.trim() || ''
    if (!text) return
    if (bridge) {
      const tier = $('#memTier')?.value === 'core' ? 'core' : 'hot'
      post('addMemory', JSON.stringify({ botId: v, content: text, shared: $('#memScope').value==='shared', project: $('#memScope').value==='project', category: 'fact', tier }))
    }
    if ($('#memInput')) $('#memInput').value = ''
    return
  }
  if (k === 'setMemoryTier') {
    const parts = arg.split(':')
    const botId = parts[0] || ''
    const tier = parts.pop() || 'hot'
    const id = parts.slice(1).join(':')
    if (bridge && botId && id) {
      post('setMemoryTier', JSON.stringify({ botId, id, tier }))
    }
    return
  }
  if (k === 'runCurator') {
    const targetBot = byID(v)
    if (targetBot && typeof memoryCurator !== 'undefined') {
      memoryCurator.curateBot(targetBot, { manual: true })
    }
    return
  }
  if (k === 'runCuratorAll') {
    if (typeof isLiveAI === 'function' && !isLiveAI()) {
      toast(t('setupAIHint'))
      return
    }
    if (typeof memoryCurator !== 'undefined') {
      memoryCurator.curateAll({ force: true })
    }
    return
  }
  if (k === 'deleteMemory') {
    const sep2 = arg.indexOf(':')
    const botId = sep2 >= 0 ? arg.slice(0, sep2) : ''
    const id = sep2 >= 0 ? arg.slice(sep2 + 1) : ''
    if (bridge && id && botId) {excludeFactSource(id);save();post('deleteMemory', JSON.stringify({ botId, id }))}
    return
  }
  if (k === 'settingsTab') {
    settingsTab = v || 'general'
    if (settingsTab === 'ai' && typeof maybeDiscoverModels === 'function') {
      const ai = ensureAIConfig()
      maybeDiscoverModels(settingsProviderId || ai.defaultProvider || 'deepseek')
      if (ai.fallbackProvider) maybeDiscoverModels(ai.fallbackProvider)
    }
    render()
    return
  }
  if (k === 'newChat') {
    newChatPick = []
    menu = 'newChat'
    render()
    return
  }
  if (k === 'toggleNewChat') {
    if (newChatPick.includes(v)) newChatPick = newChatPick.filter((id) => id !== v)
    else newChatPick.push(v)
    render()
    return
  }
  if (k === 'startNewChat') {
    const valid = newChatPick.filter(byID)
    if (!valid.length) {
      toast(t('pickOneDood'))
      return
    }
    recipients = valid.slice()
    const key = threadId()
    const th = (state.threads[key] ??= { id: newID(), lines: [] })
    th.archived = false
    if (recipients.length === 1) state.selected = state.bots.indexOf(byID(recipients[0]))
    menu = ''
    showArchived = false
    save()
    render()
    return
  }
  if (k === 'archiveThread') {
    const key = arg || threadId()
    const th = (state.threads[key] ??= { id: newID(), lines: [] })
    th.archived = !th.archived
    if(th.archived)state.favorites=favoriteIds().filter(id=>id!==key)
    save()
    toast(t(th.archived ? 'threadArchived' : 'threadRestored'))
    render()
    return
  }
  if (k === 'deleteThread') {
    const key = arg || threadId()
    if (state.social?.key === key) delete state.social
    delete state.threads[key]
    state.favorites=favoriteIds().filter(id=>id!==key)
    if (threadId() === key && key.includes('_')) {
      recipients = [state.bots[0].id]
    }
    save()
    toast(t('threadDeleted'))
    render()
    return
  }
  if (k === 'toggleArchived') {
    showArchived = !showArchived
    render()
    return
  }
  if (k === 'toggleMeetInvite') {
    if (meetInvited.includes(v)) meetInvited = meetInvited.filter((id) => id !== v)
    else meetInvited.push(v)
    render()
    return
  }
  if (k === 'meetSelectAll') {
    meetInvited = state.bots.map((b) => b.id)
    render()
    return
  }
  if (k === 'meetSelectNone') {
    meetInvited = []
    render()
    return
  }
  if (k === 'startMeet') {
    const valid = meetInvited.filter(byID)
    if (!valid.length) {
      toast(t('pickOneDood'))
      return
    }
    meetInvited = valid
    for (const id of meetInvited) {
      const b = byID(id)
      if (b) b.sleep = false
    }
    audience = -1
    meetings.begin()
    meetActive = true
    save()
    render()
    return
  }
  if (k === 'editMeet') {
    meetActive = false
    render()
    return
  }
  if (k === 'endMeet') {
    meetings.end()
    meetActive = false
    meetTopic = ''
    render()
    return
  }
  if (k === 'setPermMode') {
    if (typeof setPermissionMode === 'function') {
      setPermissionMode(v)
      save()
      render()
    }
    return
  }
  if (k === 'approveTool' || k === 'denyTool' || k === 'approveAuto' || k === 'approveFull' || k === 'approveTurbo') {
    if (typeof resolveToolApproval === 'function') {
      const nextMode = k === 'approveAuto' ? 'auto' : k === 'approveFull' || k === 'approveTurbo' ? 'full' : ''
      resolveToolApproval(v, k !== 'denyTool', nextMode)
      if (nextMode) render()
    }
    return
  }
  if (k === 'undoCheckpoint') {
    if (bridge && arg) post('undoCheckpoint', arg)
    return
  }
  if (k === 'pickWorkspace') {
    if (!bridge) return
    workspaceTarget = arg
    const targetBot = arg === 'draft' ? draft : byID(arg)
    post('pickWorkspace', targetBot?.workspace || '')
    return
  }
  if (k === 'clearWorkspace') {
    const targetBot = arg === 'draft' ? draft : byID(arg)
    if (targetBot) {
      delete targetBot.workspace
      if (arg !== 'draft') save()
      if (page === 'chat') refreshInbox()
      else render()
    }
    return
  }
  if (k === 'toggleEdgeBot') {
    const targetBot = byID(arg)
    if (targetBot) {
      targetBot.onEdge = targetBot.onEdge === false
      save()
      if (page === 'chat' && !menu) refreshInbox()
      else render()
    }
    return
  }
  if (k === 'moveEdgeBot') {
    const sep = arg.lastIndexOf(':')
    const id = sep >= 0 ? arg.slice(0, sep) : ''
    const delta = Number(sep >= 0 ? arg.slice(sep + 1) : 0)
    const ids = orderedEdgeCandidates().map((b) => b.id)
    const i = ids.indexOf(id)
    const j = i + delta
    if (i >= 0 && j >= 0 && j < ids.length) {
      ;[ids[i], ids[j]] = [ids[j], ids[i]]
      state.edgeCustomOrder = ids
      state.edgeRecent = false
      save()
      render()
    }
    return
  }
  if (k === 'togglePack') {
    const idx = arg.lastIndexOf(':')
    const target = idx >= 0 ? arg.slice(0, idx) : ''
    const pack = idx >= 0 ? arg.slice(idx + 1) : ''
    const targetBot = target === 'draft' ? draft : byID(target)
    if (targetBot && PACK_ORDER.includes(pack)) {
      const next = new Set(botPacks(targetBot))
      if (next.has(pack)) next.delete(pack)
      else next.add(pack)
      targetBot.packs = PACK_ORDER.filter((p) => next.has(p))
      if (target !== 'draft') save()
      if (page === 'chat') refreshInbox()
      else render()
    }
    return
  }
  if (k === 'toggleSkill') {
    const idx = arg.lastIndexOf(':')
    const target = idx >= 0 ? arg.slice(0, idx) : ''
    const slug = idx >= 0 ? arg.slice(idx + 1) : ''
    const targetBot = target === 'draft' ? draft : byID(target)
    if (targetBot && slug) {
      const field=slug.startsWith('personal-')?'procedures':'disabledSkills'
      const disabled = new Set(targetBot[field]||[])
      if (disabled.has(slug)) disabled.delete(slug)
      else disabled.add(slug)
      targetBot[field] = [...disabled]
      if (target !== 'draft') save()
      if (page === 'chat') refreshInbox()
      else render()
    }
    return
  }
  if (k === 'openSkillsFolder') {
    if (bridge) post('openSkillsFolder')
    return
  }
  if (k === 'refreshSkills') {
    if (bridge) post('refreshSkills')
    return
  }
  if (k === 'addMCP') {
    const name = $('#mcpName')?.value?.trim() || ''
    const command = $('#mcpCmd')?.value?.trim() || ''
    const argsRaw = $('#mcpArgs')?.value?.trim() || ''
    if (!name || !command) return toast(t('mcpRequired'))
    const id = name.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-|-$/g, '') || 'mcp-' + Date.now()
    const next = [
      ...(mcpServersList || []).filter((s) => s.id !== id),
      { id, name, command, args: argsRaw ? argsRaw.split(/\s+/) : [], enabled: true },
    ]
    mcpServersList = next
    post('saveMCP', JSON.stringify(next))
    render()
    return
  }
  if (k === 'toggleMCP') {
    const next = (mcpServersList || []).map((s) => (s.id === v ? { ...s, enabled: !s.enabled } : s))
    mcpServersList = next
    post('saveMCP', JSON.stringify(next))
    render()
    return
  }
  if (k === 'deleteMCP') {
    const next = (mcpServersList || []).filter((s) => s.id !== v)
    mcpServersList = next
    post('saveMCP', JSON.stringify(next))
    render()
    return
  }
  if (k === 'testMCP') {
    mcpTestStatus = t('testingAI')
    post('testMCP', v)
    render()
    return
  }
  if (k === 'toggleBotMCP') {
    const idx = arg.lastIndexOf(':')
    const target = idx >= 0 ? arg.slice(0, idx) : ''
    const srv = idx >= 0 ? arg.slice(idx + 1) : ''
    const targetBot = target === 'draft' ? draft : byID(target)
    if (targetBot && srv) {
      const set = new Set(targetBot.mcpServers || [])
      if (set.has(srv)) set.delete(srv)
      else set.add(srv)
      targetBot.mcpServers = [...set]
      if (target !== 'draft') save()
      if (page === 'chat') refreshInbox()
      else render()
    }
    return
  }
  if (k === 'editMemory') {
    const idx = arg.indexOf(':')
    if (idx > 0 && typeof editMemorySheet === 'function') editMemorySheet(arg.slice(0, idx), arg.slice(idx + 1))
    return
  }
  if (k === 'openWorktrees') {
    if (typeof openWorktreeSheet === 'function') openWorktreeSheet(arg)
    return
  }
  if (k === 'saveSuggestedProc') {
    const parts = arg.split(':')
    if (parts.length >= 3 && typeof newProcedure === 'function') {
      newProcedure(
        decodeURIComponent(parts[0]),
        decodeURIComponent(parts[1]),
        decodeURIComponent(parts.slice(2).join(':')),
      )
    }
    return
  }
  if (k === 'dismissInterrupted') {
    interruptedRuns = []
    if (page === 'chat') refreshInbox()
    return
  }
  if (k === 'resumeInterrupted') {
    interruptedRuns = []
    const lastUser = (state.threads[threadId()]?.lines || []).findLast((l) => l.mine && !l.fiction && l.text)
    if (lastUser && typeof runLiveConversation === 'function') {
      runLiveConversation({ kind: 'conversation', members: recipients.slice(), text: lastUser.text }, threadId())
    } else if (page === 'chat') {
      refreshInbox()
    }
    return
  }
  if (k === 'saveApiKey') {
    const raw = $('#aiKey')?.value?.trim() || ''
    if (!raw) {
      toast(t('keyRequired'))
      return
    }
    const ai = ensureAIConfig()
    const pid = settingsProviderId || ai.defaultProvider || 'deepseek'
    post('saveKey', JSON.stringify({ providerId: pid, apiKey: raw }))
    if ($('#aiKey')) $('#aiKey').value = ''
    toast(t('keySavedToast'))
    return
  }
  if (k === 'clearApiKey') {
    const ai = ensureAIConfig()
    const pid = settingsProviderId || ai.defaultProvider || 'deepseek'
    post('clearKey', JSON.stringify({ providerId: pid }))
    aiTestMessage = ''
    toast(t('keyClearedToast'))
    return
  }
  if (k === 'setDefaultProvider') {
    const ai = ensureAIConfig()
    const cfg = getProviderConfig(v)
    ai.defaultProvider = v
    ai.preset = v
    ai.baseURL = cfg.baseURL
    ai.model = cfg.model
    save()
    render()
    return
  }
  if (k === 'oauthStart') {
    if (bridge) post('oauthStart', v)
    return
  }
  if (k === 'oauthCancel') {
    oauthFlow = null
    if (bridge) post('oauthCancel', v)
    render()
    return
  }
  if (k === 'oauthSignOut') {
    if (bridge) post('oauthSignOut', v)
    toast(t('oauthSignedOut'))
    return
  }
  if (k === 'refreshAuth') {
    if (bridge) post('refreshAuth', PROVIDER_ORDER.join(','))
    return
  }
  if (k === 'discoverModels') {
    const ai = ensureAIConfig()
    const pid = settingsProviderId || ai.defaultProvider || 'deepseek'
    const cfg = getProviderConfig(pid)
    const baseURL = $('#aiUrl')?.value?.trim() ?? cfg.baseURL
    const inlineKey = $('#aiKey')?.value?.trim() || ''
    updateProviderConfig(pid, { baseURL })
    save()
    if (typeof discoveredInSession !== 'undefined') discoveredInSession.delete(pid)
    aiTestMessage = t('loadingModels')
    if ($('#aiTestStatus')) $('#aiTestStatus').textContent = aiTestMessage
    post(
      'discoverModels',
      JSON.stringify({ providerId: pid, kind: cfg.kind, authMode: cfg.authMode, baseURL, apiKey: inlineKey }),
    )
    if (ai.fallbackProvider && ai.fallbackProvider !== pid && typeof maybeDiscoverModels === 'function') {
      maybeDiscoverModels(ai.fallbackProvider, true)
    }
    return
  }
  if (k === 'soulPreset') {
    applySoulPreset(draft, v)
    render()
    return
  }
  if (k === 'testApi') {
    const ai = ensureAIConfig()
    const pid = settingsProviderId || ai.defaultProvider || 'deepseek'
    const cfg = getProviderConfig(pid)
    const baseURL = $('#aiUrl')?.value?.trim() ?? cfg.baseURL
    const model = $('#aiModel')?.value?.trim() || cfg.model
    const inlineKey = $('#aiKey')?.value?.trim() || ''
    updateProviderConfig(pid, { baseURL, model })
    save()
    aiTestMessage = t('testingAI')
    if ($('#aiTestStatus')) $('#aiTestStatus').textContent = aiTestMessage
    post(
      'testAI',
      JSON.stringify({
        providerId: pid,
        kind: cfg.kind,
        authMode: cfg.authMode,
        baseURL,
        model,
        apiKey: inlineKey,
      }),
    )
    return
  }
  if (k === 'select') {
    state.selected = i
    if (acknowledge(i)) cueActivity()
    if (page === 'home') {
      controls()
      lens?.command('focus')
      save()
      return
    }
  }
  if (['pet', 'play', 'sleep', 'wake'].includes(k)) {
    const a = actors.find((a) => a.bot === current())
    if(!a?.el.isConnected)return
    if (k === 'sleep') {
      stop(a)
      a.nap = false
      current().sleep = true
      updateSleep(a)
      animate(a, 'sleep')
    } else {
      wake(a)
      if(k==='play' && duets.start(a,true)){
        save()
        controls()
        return
      }
      animate(a, k)
      express(a.el, k === 'play' ? 'laugh' : 'love')
      schedule(a)
    }
    save()
    controls()
    return
  }
  if (k === 'place') return furnishing.start(i)
  if (k === 'erase') {
    erase = !erase
    if (erase) toast(t('eraseHint'))
  }
  if (k === 'edit' || k === 'create') prepare(k === 'edit')
  if (k === 'preset') {
    const preset = starter(i)
    if (editing || draft.name.trim()) preset.name = draft.name
    const {items,room,sleep,...style}=preset
    delete draft.hairColor
    Object.assign(draft,style)
    delete draft.rig
  }
  if (k === 'hatch') {
    hatch(draft)
    return
  }
  if (k === 'random') {
    for (const [f, list] of Object.entries(fields)) draft[f] = Math.floor(Math.random() * list.length)
    draft.color = Math.floor(Math.random() * colors.length)
    draft.draw = []
    delete draft.rig?.bodyPiece
  }
  if (k === 'draw') {
    openVector('bodyPiece')
    return
  }
  if (k === 'color') draft.color = i
  if (k === 'prev' || k === 'next') {
    stepField(draft, v, k === 'next' ? 1 : -1)
  }
  if (k === 'save') {
    if (!editing && state.bots.length >= maxBotsLimit()) {
      toast(t('fullLimit').replace('{n}', maxBotsLimit()))
      return
    }
    draft.name = draft.name.trim() || t('starter0')
    draft.sleep ??= false
    if(editing){
      const target=state.bots.findIndex(b=>b.id===draft.id)
      if(target<0)return pageTo('forge')
      state.selected=target
    }else draft.id=newID()
    archive(draft)
    if (editing) state.bots[state.selected] = draft
    else state.selected = state.bots.push(draft) - 1
    save()
    pageTo('home')
    if (!editing) hatch(draft)
    return
  }
  if (k === 'remove' && state.bots.length > 1) {
    if(page==='forge'&&(!editing||current()?.id!==draft?.id))return pageTo('forge')
    if(state.social?.ids.includes(current().id))delete state.social
    stopJob()
    for (const task of state.tasks)
      if (!task.start && task.members.includes(current().id)) task.cancelled = true
    archive(current())
    const removedID=current().id
    state.scheduleHistory=(state.scheduleHistory||[]).filter(r=>!r.members.includes(current().id))
    state.bots.splice(state.selected, 1)
    state.selected = 0
    audience = -1
    save()
    if(bridge)post('retireDocuments',removedID)
    pageTo('home')
    return
  }
  if(k==='clear' && page==='meet'){
    const call=meetings.current
    const sheet=openSheet(t('clearChat'),`<p>${t('meetEraseHint')}</p><button class="danger">${t('meetRemove')}</button>`)
    sheet.querySelector('.danger').onclick=()=>{
      sheet.close()
      if(meetings.current===call){meetings.end(true);render()}
    }
    return
  }
  if (k === 'react') {
    respond(i)
    return
  }
  if (k === 'send') {
    submit()
    return
  }
  save()
  render()
}
app.onpointerdown = (e) => {
  if (!bridge || isEdge || isPet || isWidget || e.button !== 0) return
  const hd = e.target.closest('header')
  if (!hd || e.target.closest('button, a, input, select, textarea, [data-action]')) return
  if (e.detail === 2) {
    post('zoomMainWindow')
    return
  }
  post('dragMainWindow')
}
app.onclick = (e) => {
  const link = e.target.closest('a.mdLink[data-url]')
  if (link) {
    e.preventDefault()
    const url = link.dataset.url
    if (bridge) post('openURL', url)
    else window.open(url, '_blank', 'noopener,noreferrer')
    return
  }
  const thumbBtn = e.target.closest('[data-thumb-view]')
  if (thumbBtn) {
    const img = thumbBtn.querySelector('img')
    if (img?.src) {
      openSheet(
        thumbBtn.title || t('brand'),
        `<img class="thumbLightboxImg" src="${img.src}" alt="${esc(thumbBtn.title || '')}">`,
      )
    }
    return
  }
  const copyBubble = e.target.closest('[data-copy-bubble]')
  if (copyBubble) {
    const raw = copyBubble.dataset.copyText || copyBubble.closest('.line')?.querySelector('.mdBody')?.innerText || ''
    copyToClipboard(raw)
    copyBubble.classList.add('copied')
    copyBubble.innerHTML = icon('save')
    const doneLabel = t('copied')
    copyBubble.title = doneLabel
    copyBubble.setAttribute('aria-label', doneLabel)
    clearTimeout(copyBubble._copyTimer)
    copyBubble._copyTimer = setTimeout(() => {
      copyBubble.classList.remove('copied')
      copyBubble.innerHTML = icon('copy')
      const baseLabel = t('copyMessage')
      copyBubble.title = baseLabel
      copyBubble.setAttribute('aria-label', baseLabel)
    }, 1400)
    return
  }
  const codeAction = e.target.closest('[data-code-action]')
  if(codeAction)return showCodeAction(codeAction)
  const copyBtn = e.target.closest('[data-copy-code]')
  if (copyBtn) {
    const code = copyBtn.closest('.mdCode')?.querySelector('pre code')?.textContent || ''
    if (code) copyToClipboard(code)
    copyBtn.textContent = t('copied')
    setTimeout(() => (copyBtn.textContent = t('copy')), 1300)
    return
  }
  const el = e.target.closest('[data-action]')
  if (el) {
    if (el.closest('summary')) e.preventDefault()
    action(el.dataset.action)
  }
}
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && $('.petActions')) {
    $('.petActions [data-action="animal:close"]').click()
    return
  }
  if (e.key === 'Escape' && $('.petEditor')) {
    $('.petEditor').remove()
    return
  }
  if (e.key === 'Escape' && menu) action('dismiss')
  else if (e.key === 'Escape' && isEdge) post('hideEdge')
})
if (!bridge) document.addEventListener('visibilitychange', () => setVisible(!document.hidden))
window.syncStudio = (json,history) => {
  $('.petEditor')?.remove()
  const previous = state
  state = JSON.parse(json)
  state.threads=history?JSON.parse(history):state.threads??previous?.threads??{}
  if (typeof keepLiveThreads === 'function') keepLiveThreads(state)
  if (page === 'timeline' && $('.planDialog[open]')) return planNext()
  if (page === 'forge' && editing && !byID(draft.id))return pageTo('forge')
  if (page === 'forge' && editing && byID(draft.id)) {
    state.selected = state.bots.indexOf(byID(draft.id))
    draft.items = clone(current().items)
    draft.room = current().room
    draft.layouts = clone(current().layouts || {})
    draft.noScreen = current().noScreen
    draft.removedFixtures=clone(current().removedFixtures||{})
    draft.sleep = current().sleep
  }
  planNext()
  if (isEdge) {
    if (document.body.classList.contains('noticeMode')) refreshNotice(previous)
    else if (document.body.classList.contains('peekMode')) showPeek()
    else if (document.body.classList.contains('drawerMode')) render()
  } else if (page !== 'forge' || previous.bots.length !== state.bots.length) {
    const unsent = page === 'meet' ? $('#msg')?.value : ''
    render()
    if (unsent && $('#msg')) {
      $('#msg').value = unsent
      $('#msg').focus()
    }
  }
}
window.hideEdge = () => {
  window.edgeLook = null
  $('.petEditor')?.remove()
  clearLife()
  document.body.className = 'edgeOff'
  app.replaceChildren()
}
let edgeSenders = []
window.markAlerts = (senders) => {
  edgeSenders = senders
  document.querySelectorAll('.head').forEach((head, i) => {
    head.classList.toggle('hasNotice', senders.includes(head.dataset.botId || state.bots[i]?.id))
  })
}
function doodariumHandleArt() {
  return `<svg class="doodariumOrb" viewBox="0 0 76 70" aria-hidden="true">
   <defs>
    <linearGradient id="doodDomeGlass" x1="0" y1="0" x2="0" y2="1">
     <stop offset="0%" stop-color="#20394d"/>
     <stop offset="55%" stop-color="#142b33"/>
     <stop offset="100%" stop-color="#193b2f"/>
    </linearGradient>
    <clipPath id="doodDomeClip"><path d="M14 45 C14 20 22 10 38 10 C54 10 62 20 62 45 Z"/></clipPath>
   </defs>
   <g class="orbBody">
    <path d="M14 45 C14 20 22 10 38 10 C54 10 62 20 62 45 Z" fill="url(#doodDomeGlass)" stroke="#0b0c12" stroke-width="3.2" stroke-linejoin="round"/>
    <g clip-path="url(#doodDomeClip)">
     <circle class="orbStar s1" cx="27" cy="21" r="1.8" fill="#b7f55a"/>
     <circle class="orbStar s2" cx="49" cy="19" r="2.2" fill="#7be8ff"/>
     <circle class="orbStar s3" cx="41" cy="28" r="1.4" fill="#ffe680"/>
     <path d="M12 46 Q25 36 39 40 Q52 35 64 46 Z" fill="#2c9c5d" stroke="#0b0c12" stroke-width="2.2"/>
     <g class="orbPlant">
      <path d="M38 42 Q37 31 40 24" fill="none" stroke="#a8f542" stroke-width="2.8" stroke-linecap="round"/>
      <path d="M39 32 Q31 28 29 22 Q36 22 39 29 Z" fill="#b7f55a" stroke="#0b0c12" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M39 30 Q47 26 50 21 Q44 20 40 27 Z" fill="#92eb45" stroke="#0b0c12" stroke-width="1.8" stroke-linejoin="round"/>
      <circle cx="40.5" cy="22.5" r="3.4" fill="#ffe066" stroke="#0b0c12" stroke-width="1.7"/>
     </g>
     <g class="orbShroom">
      <path d="M25 42 L25 36" stroke="#f5ecd7" stroke-width="3" stroke-linecap="round"/>
      <path d="M20 37 Q25 30 30 37 Z" fill="#ff73b3" stroke="#0b0c12" stroke-width="1.7" stroke-linejoin="round"/>
     </g>
     <path d="M21 21 Q25 14 34 14" fill="none" stroke="#ffffff75" stroke-width="2.6" stroke-linecap="round"/>
     <circle cx="19" cy="26" r="1.5" fill="#ffffff65"/>
    </g>
    <rect x="10" y="44" width="56" height="14" rx="7" fill="#2a2d36" stroke="#0b0c12" stroke-width="3.2"/>
    <path d="M16 48 H60" stroke="#ffffff26" stroke-width="1.6" stroke-linecap="round"/>
    <circle class="orbLed l1" cx="23" cy="51.5" r="2.7" fill="#b7f55a" stroke="#0b0c12" stroke-width="1.4"/>
    <circle class="orbLed l2" cx="32" cy="51.5" r="2.2" fill="#7be8ff" stroke="#0b0c12" stroke-width="1.4"/>
    <rect x="44" y="49.5" width="13" height="4" rx="2" fill="#17191f" stroke="#0b0c12" stroke-width="1.2"/>
   </g>
  </svg>`
}
window.showPeek = (firstX, firstY, senders = edgeSenders) => {
  clearLife()
  document.documentElement.lang = state.lang
  document.body.className = 'peekMode' + (state.leftEdge ? ' onLeft' : '') + (state.reduce ? ' reduced' : '')
  const base = edgeRoster()
  const baseIds = new Set(base.map((b) => b.id))
  const ephemeral = (senders || [])
    .filter((id, i, arr) => id && !baseIds.has(id) && arr.indexOf(id) === i)
    .map(byID)
    .filter(Boolean)
  const roster = [...base, ...ephemeral]
  const slots = state.edgeSlots || 6
  const scrollable = roster.length > slots
  app.innerHTML = `<div class="heads${scrollable ? ' scrollable' : ''}">${roster
    .map((bot) => {
      const realIdx = state.bots.indexOf(bot)
      const extraClass = baseIds.has(bot.id) ? 'head' : 'head ephemeralHead'
      return btn(
        'expand:' + realIdx,
        `<span class="caption"><strong>${esc(bot.name)}</strong></span><span class="peeker ${bot.sleep ? 'asleep' : ''}">${creature(bot)}</span>`,
        '',
        extraClass,
      )
    })
    .join('')}</div>
 ${btn('expand:-1', `<span class="caption"><strong>${esc(t('home'))}</strong></span><span class="orbWrap">${doodariumHandleArt()}</span>`, 'home', 'pull')}`
  $('.heads').style.setProperty('--slots',slots)
  const heads = document.querySelectorAll('.head')
  heads.forEach((head, i) => {
    head.dataset.botId = roster[i].id
    head.style.setProperty('--delay', Math.min(i, 7) * 40 + 'ms')
    head.setAttribute('aria-label', roster[i].name)
  })
  markAlerts(senders)
  wireEdge(heads, firstX, firstY)
  if (scrollable && senders.length) {
    const alerted = Array.from(heads).find((h) => senders.includes(h.dataset.botId))
    alerted?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }
  cueActivity()
  const pull = $('.pull')
  pull.onpointerdown = (e) => {
    pull.setPointerCapture(e.pointerId)
    pull.onpointermove = (ev) => {
      if (Math.abs(ev.clientX - e.clientX) > 26) {
        pull.onpointermove = null
        post('expand', '-1')
      }
    }
    pull.onpointerup = pull.onpointercancel = () => (pull.onpointermove = null)
  }
}
window.showDrawer = (selection, fromMenuBar = false, threadKey = '') => {
  window.edgeLook = null
  document.body.className = 'drawerMode' + (fromMenuBar ? ' fromMenuBar' : '') + (typeof lowPowerMode !== 'undefined' && lowPowerMode ? ' lowPower' : '')
  if (selection >= 0) {
    acknowledge(selection)
    state.selected = selection
    save()
  }
  if (selection < 0) pageTo('home')
  else if (threadKey && state.threads[threadKey])
    openThread(JSON.stringify({ recipients: threadKey.split('_') }))
  else enterChat(selection)
  if(selection>=0)requestAnimationFrame(()=>$('#quick')?.focus({preventScroll:true}))
}

window.addEventListener('blur',()=>drag?.abort())

// Resolve hints on demand so live chat updates and world animations need no DOM observer.
const actionHints={
  'compose:mission':'tipMission','compose:conversation':'tipChat','tool:appearance':'tipStyle',
  'profile:activity':'tipActivity','profile:memory':'tipMemory','profile:library':'tipLibrary',
  pickFiles:'tipAttach', deliver:'tipDeliver', follow:'tipFollow', backHabitat:'tipReturn',
}
function controlHint(event) {
  if(!state)return
  const el=event.target.closest?.('button,summary,input,select,textarea,a[href],[role=button],[role=switch],[role=tab],[data-url],[data-rig],.timeGrid')
  if(!el)return
  if(el instanceof SVGElement){
    if(el.closest('.rigStage,.rigPreview,.partPreview') && !el.querySelector('title')){
      const title=document.createElementNS(el.namespaceURI,'title')
      title.textContent=t('tipMove')
      el.prepend(title)
    }
    return
  }
  const action=el.dataset.action || ''
  const specific=actionHints[action] || (action.startsWith('settingsTab:')?'settingsHelp_'+action.slice(12):
    el.classList.contains('timeGrid')?'tipZoom':el.id==='keepMeet'?'meetKeep':el.id==='memLimitSlider'?'memoryContextHint':'')
  if(!specific && el.title && !el.hasAttribute('data-auto-tip'))return
  const parent=el.labels?.[0]
  const label=parent && [...parent.childNodes].filter(n=>n!==el && (n.nodeType===3||n.matches('span,b'))).map(n=>n.textContent).join(' ').trim()
  const text=el.matches('button,summary,[role=button],[role=tab]') ? el.textContent.trim().replace(/\s+/g,' ').slice(0,100) : ''
  const tip=(specific && t(specific)) || el.getAttribute('aria-label') || label || el.placeholder ||
    el.dataset.url || el.href || text || el.querySelector('img')?.alt || t(el.type==='range'?'tipRange':'tipOpen')
  if(el.title!==tip)el.title=tip
  el.dataset.autoTip=''
  if(!text&&!label&&!el.getAttribute('aria-label'))el.setAttribute('aria-label',tip)
}
document.addEventListener('pointerover',controlHint,true)
document.addEventListener('focusin',controlHint,true)
