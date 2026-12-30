'use strict'
const clone = (value) => JSON.parse(JSON.stringify(value))
const newID = () => crypto.randomUUID()
let recipients = [],
  compose = 'conversation',
  taskAlarm,
  agendaOpen = false
const drafts = new Map()
function migrate() {
  state.gallery ??= []
  state.library ??= []
  state.tasks ??= []
  state.watchers ??= []
  state.threads ??= {}
  state.tribes ??= []
  state.chatOrder ??= []
  state.follow ??= true
  state.common ??= 0
  state.ai ??= typeof defaultAI === 'function'
    ? defaultAI()
    : { enabled: true, preset: 'deepseek', baseURL: 'https://api.deepseek.com', model: 'deepseek-v4-flash' }
  state.bots.forEach((bot, i) => {
    if (!bot.id) {
      bot.id = 'original-' + i
      archive(bot)
    }
  })
  state.version = 2
}
function archive(bot) {
  const copy = clone(bot)
  delete copy.id
  delete copy.libraryRoot
  delete copy.shortcuts
  if (!state.gallery.some((g) => JSON.stringify(g) === JSON.stringify(copy))) state.gallery.unshift(copy)
}
const threadId = () => recipients.slice().sort().join('_')
const byID = (id) => state.bots.find((b) => b.id === id)
const stamp = (date) =>
  new Intl.DateTimeFormat(state.lang, { dateStyle: 'short', timeStyle: 'short' }).format(date)
function summaryTaskFor(bot) {
  const tasks = state.tasks.filter((m) => m.members.includes(bot.id) && !m.cancelled)
  const active = tasks.find((m) => ['working', 'collab'].includes(taskPhase(m)))
  const future = tasks.filter((m) => !m.start).sort((a, b) => a.due - b.due)[0]
  return active || future || tasks.at(-1) || null
}
function summaryFor(bot) {
  const m = summaryTaskFor(bot)
  if (m) return [t(taskPhase(m)), m.text, stamp(m.start || m.due)]
  if (state.job && [state.job.lead, state.job.peer].includes(state.bots.indexOf(bot)))
    return [t(phase()), t('previewLabel'), '']
  return [bot.name, t('noSchedule'), t(moods[bot.mood])]
}
function openScreenThread(bot) {
  if (!bot) return enterChat()
  const task = summaryTaskFor(bot)
  const validMembers = (task?.members || []).filter(byID)
  if (validMembers.length > 1) {
    recipients = validMembers.slice()
    agendaOpen = false
    searchText = ''
    compose = 'conversation'
    pageTo('chat')
    return
  }
  const idx = state.bots.indexOf(bot)
  enterChat(idx >= 0 ? idx : state.selected)
}
function screenHTML(bot) {
  const [status, title, when] = summaryFor(bot)
  return `<strong>${esc(status)}</strong><span>${esc(title)}</span><small>${esc(when)}</small>`
}
function refreshActivity() {
  if ($('main.inbox')) refreshInbox()
  document.querySelectorAll('[data-screen]').forEach((node) => {
    const bot = byID(node.dataset.screen)
    if (bot) node.innerHTML = screenHTML(bot)
  })
  if (page === 'meet' && $('.cards')) updateVisitors()
  if (page === 'pods' && $('#stage')) visitPod()
}
function thread() {
  return (state.threads[threadId()] ??= { id: newID(), lines: [] })
}
// A provider may translate the single local envelope to its own session protocol.
function envelope(text, due) {
  return {
    id: newID(),
    session: thread().id,
    kind: compose,
    text,
    due,
    repeat: $('#missionRepeat')?.value || 'once',
    members: recipients.slice(),
    context: recipients.map((id) => ({ id, ...podContext(byID(id)) })),
    created: Date.now(),
  }
}
function enterChat(i = state.selected) {
  recipients = [state.bots[i].id]
  agendaOpen = false
  searchText = ''
  compose = 'conversation'
  pageTo('chat')
}
let detailView = 'activity',
  searchText = '',
  showArchived = false
function compactName(ids) {
  return ids
    .map((id) => byID(id)?.name)
    .filter(Boolean)
    .join(', ')
}
function favoriteIds(){
  return [...new Set(state.favorites||[])].filter(id=>byID(id)&&!state.threads[id]?.archived).slice(0,3)
}
function markThreadUnread(key) {
  const th = state.threads?.[key]
  if (!th || th.unread) return
  th.unread = true
  save()
  if (typeof refreshPortraits === 'function') refreshPortraits()
}
function clearThreadUnread(key = threadId()) {
  const th = state.threads?.[key]
  if (!th?.unread) return
  delete th.unread
  save()
  if (bridge) post('readEdge', key)
  if (typeof refreshPortraits === 'function') refreshPortraits()
}
function botRow(ids, action, idx, pinned=false) {
  const key = ids.slice().sort().join('_')
  const selected = key === threadId()
  const archived = !!state.threads[key]?.archived
  const unread = Boolean(state.threads[key]?.unread)
  const names = compactName(ids)
  const avatars = ids
    .slice(0, 2)
    .map((id) => thumbnail(byID(id)))
    .join('')
  const pin = idx==null||archived?'':btn('pinChat:'+idx,icon('pin'),pinned?'unpinChat':'pinChat','rowMiniBtn pinChat')
  const rowOps = pinned?pin:`<span class="rowHoverOps">${pin}${btn('archiveThread:' + key, icon('archive'), archived ? 'unarchiveThread' : 'archiveThread', 'rowMiniBtn')}${btn('deleteThread:' + key, icon('erase'), 'deleteThread', 'rowMiniBtn danger')}</span>`
  const toggle =
    idx == null
      ? ''
      : btn('recipient:' + idx, icon(recipients.includes(ids[0]) ? 'save' : 'add'), 'addToChat', 'include')
  return `<div class="personRow ${pinned?'pinned':''} ${selected ? 'chosen' : ''} ${unread ? 'hasUnread' : ''}" data-thread="${key}">
 ${btn(action, `<span data-id="${ids[0]}" class="portrait ${ids.length > 1 ? 'stacked' : ''}">${avatars}<span class="unreadDot" aria-hidden="true"></span></span><span class="personCopy"><span class="personName">${esc(names)}</span>${pinned?'':'<time hidden></time>'}<small data-preview="${key}"></small></span>`, 'openChat', 'person')}
 ${rowOps}${toggle}</div>`
}
const TRIBE_PALETTES = [
  { bg: '#bcfb66', tab: '#8ad93b', rim: '#ecffc9', text: '#ffffff' },
  { bg: '#ff7b6b', tab: '#e45243', rim: '#ffd1cb', text: '#ffffff' },
  { bg: '#6cd4ff', tab: '#3aa8e8', rim: '#d0f2ff', text: '#ffffff' },
  { bg: '#c08bff', tab: '#925be8', rim: '#ead8ff', text: '#ffffff' },
  { bg: '#ffd25a', tab: '#e6a825', rim: '#fff0bf', text: '#ffffff' },
  { bg: '#ff85c8', tab: '#df55a5', rim: '#ffd6ee', text: '#ffffff' },
]
const TRIBE_EMBLEMS = [
  'M12 4l1.8 4.4L18.5 10l-4.7 1.6L12 16l-1.8-4.4L5.5 10l4.7-1.6Z',
  'M13 3L5.5 13h5.2L9.5 21l8.5-10h-5.2Z',
  'M12 5a7 7 0 1 0 0 14a7 7 0 1 0 0-14M3 13c3 2.5 15-2 18-5',
  'M12 3l7 3v5c0 4.5-3 7.8-7 9.5C8 18.8 5 15.5 5 11V6Z',
  'M4 17l2-9 4 4 2-6 2 6 4-4 2 9Z',
  'M6 19c1-7 5-12 13-13-1 8-6 12-13 13ZM6 19l6-6',
]
function tribeMonogram(name) {
  const clean = String(name || '')
    .trim()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
  if (!clean) return 'TR'
  const words = clean.split(/[\s-]+/).filter(Boolean)
  if (words.length >= 2) {
    return (words[0][0] + words[1][0] + (words[2]?.[0] || '')).toUpperCase().slice(0, 3)
  }
  return clean.slice(0, 3).toUpperCase()
}
function tribeArt(tribe) {
  const pal = TRIBE_PALETTES[Number(tribe?.color) || 0] || TRIBE_PALETTES[0]
  const emb = TRIBE_EMBLEMS[Number(tribe?.icon) || 0] || TRIBE_EMBLEMS[0]
  const tag = esc(tribeMonogram(tribe?.name))
  const fontSize = tag.length >= 3 ? 17 : tag.length === 2 ? 21 : 24
  return `<svg class="tribeSvg" viewBox="0 0 64 64" aria-hidden="true">
   <path d="M8 19a6 6 0 0 1 6-6h13l5 5h18a6 6 0 0 1 6 6v24a7 7 0 0 1-7 7H15a7 7 0 0 1-7-7Z" fill="${pal.tab}" stroke="#101122" stroke-width="4" stroke-linejoin="round"/>
   <path d="M7 24a6 6 0 0 1 6-6h38a6 6 0 0 1 6 6v23a8 8 0 0 1-8 8H15a8 8 0 0 1-8-8Z" fill="${pal.bg}" stroke="#101122" stroke-width="4" stroke-linejoin="round"/>
   <path d="M13 23.5h36" stroke="${pal.rim}" stroke-width="3" stroke-linecap="round" opacity=".82"/>
   <g transform="translate(41 8) scale(.62)">
    <circle cx="12" cy="12" r="11" fill="#18192b" stroke="#101122" stroke-width="3.2"/>
    <path d="${emb}" fill="none" stroke="${pal.bg}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
   </g>
   <g transform="translate(32 41) rotate(-4)">
    <text x="0" y="0" text-anchor="middle" dominant-baseline="central" font-family="'Arial Rounded MT Bold','Helvetica Neue',sans-serif" font-weight="900" font-size="${fontSize}" letter-spacing="-0.6" fill="#101122" stroke="#101122" stroke-width="6" stroke-linejoin="round">${tag}</text>
    <text x="0" y="0" text-anchor="middle" dominant-baseline="central" font-family="'Arial Rounded MT Bold','Helvetica Neue',sans-serif" font-weight="900" font-size="${fontSize}" letter-spacing="-0.6" fill="${pal.text}">${tag}</text>
   </g>
  </svg>`
}
function tribeCountLabel(n) {
  if (!n) return t('tribeEmpty')
  if (n === 1) return t('tribeOneDood')
  return t('tribeManyDoods').replace('{n}', n.toLocaleString(state.lang))
}
function botTribe(botId) {
  return (state.tribes || []).find((tr) => Array.isArray(tr.members) && tr.members.includes(botId)) || null
}
function reorderList(list, fromId, toId, after = false) {
  const arr = list.filter((x) => x !== fromId)
  const idx = arr.indexOf(toId)
  if (idx < 0) {
    arr.push(fromId)
    return arr
  }
  arr.splice(idx + (after ? 1 : 0), 0, fromId)
  return arr
}
function orderedUngroupedRows(rows) {
  const order = Array.isArray(state.chatOrder) ? state.chatOrder : []
  if (!order.length) return rows
  const rank = new Map(order.map((k, i) => [k, i]))
  return rows.slice().sort((a, b) => {
    const ra = rank.has(a.key) ? rank.get(a.key) : Infinity
    const rb = rank.has(b.key) ? rank.get(b.key) : Infinity
    return ra - rb
  })
}
function reorderFavorite(fromId, toId, after = false) {
  if (!fromId || !toId || fromId === toId) return false
  const pins = favoriteIds()
  if (!pins.includes(fromId) || !pins.includes(toId)) return false
  state.favorites = reorderList(pins, fromId, toId, after)
  return true
}
function reorderTribe(fromId, toId, after = false) {
  if (!fromId || !toId || fromId === toId) return false
  const tribes = Array.isArray(state.tribes) ? state.tribes : []
  const byId = new Map(tribes.map((tr) => [tr.id, tr]))
  if (!byId.has(fromId) || !byId.has(toId)) return false
  const nextIds = reorderList(tribes.map((tr) => tr.id), fromId, toId, after)
  state.tribes = nextIds.map((id) => byId.get(id)).filter(Boolean)
  return true
}
function currentUngroupedKeys() {
  const groupKeys = Object.keys(state.threads || {}).filter((k) => k.includes('_') && k.split('_').every(byID))
  const allKeys = [...state.bots.map((b) => b.id), ...groupKeys].filter((k) => !state.threads[k]?.archived)
  const assigned = new Set((state.tribes || []).flatMap((tr) => tr.members || []))
  const pins = new Set(favoriteIds())
  const base = allKeys.filter((k) => !assigned.has(k) && !pins.has(k))
  const order = Array.isArray(state.chatOrder) ? state.chatOrder : []
  const rank = new Map(order.map((k, i) => [k, i]))
  return base.sort((a, b) => (rank.has(a) ? rank.get(a) : Infinity) - (rank.has(b) ? rank.get(b) : Infinity))
}
function moveChatItem(key, target) {
  if (!key || !target) return false
  const isSolo = !key.includes('_') && Boolean(byID(key))
  state.tribes ??= []
  if (target.kind === 'tribe') {
    if (!isSolo) return false
    const dest = state.tribes.find((tr) => tr.id === target.tribeId)
    if (!dest) return false
    for (const tr of state.tribes) {
      if (tr.id !== dest.id && Array.isArray(tr.members)) {
        tr.members = tr.members.filter((m) => m !== key)
      }
    }
    const existing = [...new Set(dest.members || [])].filter(byID)
    if (target.beforeId && target.beforeId !== key && existing.includes(target.beforeId)) {
      dest.members = reorderList(existing, key, target.beforeId, Boolean(target.after))
    } else if (!existing.includes(key)) {
      dest.members = [...existing, key]
    }
    dest.collapsed = false
    return true
  }
  if (target.kind === 'ungrouped') {
    for (const tr of state.tribes) {
      if (Array.isArray(tr.members)) {
        tr.members = tr.members.filter((m) => m !== key)
      }
    }
    const base = currentUngroupedKeys()
    if (!base.includes(key)) base.push(key)
    if (target.beforeKey && target.beforeKey !== key && base.includes(target.beforeKey)) {
      state.chatOrder = reorderList(base, key, target.beforeKey, Boolean(target.after))
    } else {
      state.chatOrder = [...base.filter((k) => k !== key), key]
    }
    return true
  }
  return false
}
function renderPeopleStripHTML() {
  const groupKeys = Object.keys(state.threads || {}).filter((k) => k.includes('_') && k.split('_').every(byID))
  const allRows = [
    ...state.bots.map((bot, i) => ({ key: bot.id, ids: [bot.id], action: 'solo:' + i, idx: i })),
    ...groupKeys.map((k) => ({ key: k, ids: k.split('_'), action: 'reopen:' + k, idx: null })),
  ]
  const archivedCount = allRows.filter((r) => state.threads[r.key]?.archived).length
  if (!archivedCount && showArchived) showArchived = false
  const visibleRows = allRows.filter((r) => Boolean(state.threads[r.key]?.archived) === showArchived)
  const pins=showArchived?[]:favoriteIds()
  const top=pins.length?`<div class="favorites" aria-label="${t('favorites')}">${pins.map(id=>{const i=state.bots.indexOf(byID(id));return botRow([id],'solo:'+i,i,true)}).join('')}</div>`:''
  if (showArchived) {
    const html = visibleRows.length
      ? visibleRows.map((r) => botRow(r.ids, r.action, r.idx)).join('')
      : `<small class="emptyListNote">${t('noArchivedChats')}</small>`
    return { html, archivedCount }
  }
  const rowByKey = new Map(visibleRows.map((r) => [r.key, r]))
  const assigned = new Set()
  const tribes = Array.isArray(state.tribes) ? state.tribes : []
  const tribesHTML = tribes
    .map((tr) => {
      const members = [...new Set(tr.members || [])]
        .filter((id) => rowByKey.has(id) && !assigned.has(id))
      for (const id of members) assigned.add(id)
      const hasUnread = members.some((id) => Boolean(state.threads[id]?.unread))
      const hasSelected = members.includes(threadId())
      const colorIdx = clamp(Number(tr.color) || 0, 0, TRIBE_PALETTES.length - 1)
      const memberRows = members
        .map((id) => {
          const r = rowByKey.get(id)
          return botRow(r.ids, r.action, r.idx)
        })
        .join('')
      return `<section class="tribeGroup tribeColor_${colorIdx} ${tr.collapsed ? 'collapsed' : ''} ${hasUnread ? 'hasUnread' : ''} ${hasSelected ? 'hasSelected' : ''}" data-tribe="${esc(tr.id)}">
       <div class="tribeHead">
        <button type="button" class="tribeToggle" data-action="toggleTribe:${esc(tr.id)}" aria-expanded="${!tr.collapsed}">
         <span class="tribeThumb">${tribeArt(tr)}<span class="unreadDot" aria-hidden="true"></span></span>
         <span class="tribeMeta"><span class="tribeName">${esc(tr.name)}</span><small class="tribeCount">${esc(tribeCountLabel(members.length))}</small></span>
         <span class="tribeChevron" aria-hidden="true">${icon('down')}</span>
        </button>
        ${btn('editTribe:' + tr.id, icon('change'), 'tribeEdit', 'rowMiniBtn tribeEditBtn')}
       </div>
       <div class="tribeMembers"${tr.collapsed ? ' hidden' : ''}>${memberRows || `<small class="tribeEmptyNote">${esc(t('tribeEmpty'))}</small>`}</div>
      </section>`
    })
    .join('')
  const ungroupedRows = orderedUngroupedRows(
    visibleRows.filter((r) => !assigned.has(r.key) && !pins.includes(r.key)),
  )
  const ungrouped = `<div class="ungroupedList">${ungroupedRows.map((r) => botRow(r.ids, r.action, r.idx)).join('')}</div>${tribes.length ? `<div class="ungroupedDropZone">${esc(t('tribeDropOut'))}</div>` : ''}`
  const html = visibleRows.length || tribes.length
    ? top + tribesHTML + ungrouped
    : `<small class="emptyListNote">${t('noActiveChats')}</small>`
  return { html, archivedCount }
}
function inbox() {
  recipients = recipients.filter(byID)
  if (!recipients.length) recipients = [current().id]
  const names = compactName(recipients)
  const { html: people, archivedCount } = renderPeopleStripHTML()
  reading.people = people
  const primaryBot = byID(recipients[0])
  const hint =
    compose === 'mission'
      ? t('promptMission')
      : (typeof isGeneratingForThread === 'function' && isGeneratingForThread() ? t('steerHint') : t('chatHint')).replace('{name}', names)
  const permMode = typeof currentPermissionMode === 'function' ? currentPermissionMode() : 'auto'
  const permHTML = `<select id="permSelect" class="permSelect ${permMode}" title="${esc(t('permTip_' + permMode))}" aria-label="${esc(t('permMode'))}">${['ask', 'auto', 'full']
    .map((m) => `<option value="${m}" ${permMode === m ? 'selected' : ''}>${esc(t('perm_' + m))}</option>`)
    .join('')}</select>`
  const compactOps = `<span class="compactThreadOps">${btn('visit', icon('pods'), recipients.length > 1 ? 'gather' : 'visit', 'square')}${ib('info', 'plan')}</span>`
  return `<main class="inbox ${agendaOpen ? 'details' : ''}">
 <section class="people"><div class="peopleTitle"><span>${t('botList')}</span><span class="peopleTitleOps">${btn('newTribe', icon('folder'), 'newTribe', 'square')}${btn('newChat', icon('add'), 'newConversation', 'square')}</span></div>
 <label class="findChat">${icon('search')}<input type="search" id="searchBot" placeholder="${t('findChat')}" value="${esc(searchText)}"></label>
 ${archivedCount ? `<div class="archiveBar">${btn('toggleArchived', icon('archive') + `<span>${t(showArchived ? 'backToActive' : 'archivedChats')} (${archivedCount})</span>`, 'archivedChats', 'archiveToggle ' + (showArchived ? 'active' : ''))}</div>` : ''}
 <div class="peopleStrip">${people}</div>
 <div class="sidebarFoot">${isEdge?'':ownerButton()}${btn('team', icon('group'), 'group', 'square')}${compactOps}${btn('settings', icon('settings'), 'settings', 'square sidebarSettings')}</div></section>
 <section class="thread">
 <div class="threadHead">${btn('plan', thumbnail(primaryBot) + '<span>' + esc(names) + '</span>' + icon('down'), 'openProfile', 'identity')}
 <div>${(recipients.length>1?btn('visit',icon('group')+'<span>'+t('seeGroup')+'</span>','gather','joinGroup'):ib('pods','visit')) + ib('info', 'plan')}</div></div>
 <div class="logWrap"><div class="scrollLog"></div><button type="button" class="jumpBottom" data-action="jumpBottom" title="${esc(t('jumpBottom'))}" aria-label="${esc(t('jumpBottom'))}" hidden>${icon('down')}</button></div>
 <div class="composer"><div class="liveStatus" ${typeof isGeneratingForThread === 'function' && isGeneratingForThread() ? '' : 'hidden'}><span>${esc(typeof liveStatusForThread === 'function' ? liveStatusForThread() : '')}</span>${btn('stopStream', t('stop'), 'stop', 'danger')}</div><div class="composeModes">${['conversation', 'mission'].map((k) => btn('compose:' + k, (k === 'mission' ? icon('plan') : '') + t(k), k, k === compose ? 'active' : '')).join('')}${compose==='conversation'?btn('session', icon(recipients.length>1?'group':'ephemeral'),recipients.length>1?'sessionTeam':'sessionTemp','tempSession'):''}${permHTML}
 ${compose === 'mission' ? `<select id="missionRepeat" aria-label="${t('timeRepeat')}">${repeatOptions('once')}</select><input type="datetime-local" id="due" aria-label="${t('planTime')}" title="${t('planTime')}">` : typeof isLiveAI === 'function' && isLiveAI(primaryBot) ? '' : `<button type="button" class="setupLink" data-action="settings">${t('openAISettings')}</button>`}</div>
 ${compose==='conversation'?'<div id="fileDraft"></div>':''}
 <div class="textRow">${compose==='conversation'&&bridge?btn('pickFiles',icon('add'),'pickFiles','attachFile'):''}<textarea id="quick"  rows="1" maxlength="4000" aria-label="${esc(hint)}" placeholder="${esc(hint)}"></textarea>${bridge&&!isEdge?btn('voiceDraft',icon('mic'),'voiceDraft','attachFile'):''}${ib('up', 'deliver', 'primary')}</div></div></section>
 <section class="agenda"></section>
 </main>`
}
function engineSelectorHTML(bot, targetKey) {
  const ai = typeof ensureAIConfig === 'function' ? ensureAIConfig() : state.ai
  const defaultPid = ai?.defaultProvider || ai?.preset || 'deepseek'
  const selectedPid = bot?.providerId || ''
  const resolved = typeof resolveProviderForBot === 'function' ? resolveProviderForBot(bot) : { id: defaultPid, model: '', models: [] }
  const providerList = typeof PROVIDER_ORDER !== 'undefined' ? PROVIDER_ORDER : ['deepseek', 'openai', 'ollama', 'custom']
  const listId = targetKey === 'draft' ? 'doodModelList' : 'profileModelList'
  const pickId = targetKey === 'draft' ? 'doodModelPick' : 'profileModelPick'
  const modelChoices = [...new Set([bot?.model, ...(resolved.models || [])].filter(Boolean))]
  const models = modelChoices.map((m) => `<option value="${esc(m)}"></option>`).join('')
  const selectId = targetKey === 'draft' ? 'doodProvider' : 'profileProvider'
  const inputId = targetKey === 'draft' ? 'doodModel' : 'profileModel'
  return `<div class="engineRow">
   <label>${t('providerOverride')}<select id="${selectId}" data-bot="${esc(targetKey)}">
    <option value="" ${!selectedPid ? 'selected' : ''}>${esc(t('useDefaultProvider').replace('{name}', t('preset_' + defaultPid)))}</option>
    ${providerList
      .map((pid) => {
        const cfg = getProviderConfig(pid)
        const dot = isProviderReady(cfg) ? '● ' : '○ '
        return `<option value="${pid}" ${selectedPid === pid ? 'selected' : ''}>${dot}${esc(t('preset_' + pid))}</option>`
      })
      .join('')}
   </select></label>
   ${
     modelChoices.length
       ? `<label>${t('modelOverride')}<select id="${pickId}" data-bot="${esc(targetKey)}"><option value="" ${!bot?.model ? 'selected' : ''}>${esc(resolved.model || '')}</option>${modelChoices
           .map((m) => `<option value="${esc(m)}" ${bot?.model === m ? 'selected' : ''}>${esc(m)}</option>`)
           .join('')}</select></label>`
       : ''
   }
   <label>${t('modelOverride')}<input id="${inputId}" data-bot="${esc(targetKey)}" list="${listId}" maxlength="80" value="${esc(bot?.model || '')}" placeholder="${esc(resolved.model || '')}"></label>
   <datalist id="${listId}">${models}</datalist>
  </div>`
}
function capabilityControls(bot, targetKey) {
  const packs = typeof botPacks === 'function' ? botPacks(bot) : ['dev', 'web']
  const skills = typeof installedSkills !== 'undefined' && Array.isArray(installedSkills) ? installedSkills : []
  const ws = bot?.workspace?.trim() || ''
  const wsShort = ws ? ws.replace(/^\/Users\/[^/]+/, '~') : t('noWorkspace')
  return `<div class="capBlock">
   <div class="capRow">
    <span class="capLabel">${t('workspace')}</span>
    <div class="capOps">
     <code class="wsPath" title="${esc(ws)}">${esc(wsShort)}</code>
     ${bridge ? btn('pickWorkspace:' + targetKey, t('chooseFolder'), 'chooseFolder', 'chipBtn') : ''}
     ${bridge && ws && targetKey !== 'draft' ? btn('openWorktrees:' + targetKey, t('worktreesBtn'), 'worktreesBtn', 'chipBtn') : ''}
     ${ws ? btn('clearWorkspace:' + targetKey, t('clearKey'), 'clearKey', 'chipBtn danger') : ''}
    </div>
   </div>
   <div class="capRow">
    <span class="capLabel">${t('toolPacks')}</span>
    <div class="chipGroup">${(typeof PACK_ORDER !== 'undefined' ? PACK_ORDER : ['dev', 'web', 'mac'])
      .map((p) => btn('togglePack:' + targetKey + ':' + p, t('pack_' + p), 'pack_' + p, 'chipToggle ' + (packs.includes(p) ? 'on' : '')))
      .join('')}${bridge && targetKey !== 'draft' ? btn('toggleEdgeBot:' + bot.id, t('showOnEdge'), 'showOnEdge', 'chipToggle ' + (bot.onEdge !== false ? 'on' : '')) : ''}</div>
   </div>
   <div class="capRow">
    <div class="capHead">
     <span class="capLabel">${t('skills')}</span>
     ${bot.shortcuts?.length && targetKey!=='draft'?btn('shortcuts:'+bot.id,t('shortcuts'),'shortcuts','chipBtn'):''}
     ${bridge&&targetKey!=='draft'?btn('newProcedure:'+targetKey,icon('add'), 'skillNew','chipBtn'):''}
     ${bridge ? `<div class="capMiniOps">${btn('refreshSkills', t('refreshSkills'), 'refreshSkills', 'chipBtn')}${btn('openSkillsFolder', t('openSkills'), 'openSkills', 'chipBtn')}</div>` : ''}
    </div>
    ${
      skills.length
        ? `<div class="chipGroup">${skills
            .map((s) =>
              btn(
                'toggleSkill:' + targetKey + ':' + s.slug,
                esc(s.name || s.slug),
                'skills',
                'chipToggle ' + (skillEnabled(bot,s.slug) ? 'on' : ''),
              ),
            )
            .join('')}</div>`
        : `<small class="capEmpty">${t('noSkills')}</small>`
    }
   </div>
   ${
     typeof mcpServersList !== 'undefined' && mcpServersList.filter((s) => s.enabled).length
       ? `<div class="capRow">
          <span class="capLabel">${t('mcpServers')}</span>
          <div class="chipGroup">${mcpServersList
            .filter((s) => s.enabled)
            .map((s) => {
              const on = Array.isArray(bot?.mcpServers) && bot.mcpServers.includes(s.id)
              return btn('toggleBotMCP:' + targetKey + ':' + s.id, esc(s.name || s.id), 'mcpServers', 'chipToggle ' + (on ? 'on' : ''))
            })
            .join('')}</div>
         </div>`
       : ''
   }
  </div>`
}
let expandedBotOptions = null
let editingAboutBotId = ''
function groupBotCreations(bot) {
  const list = Array.isArray(bot?.creations) ? bot.creations.filter((c) => c?.path) : []
  if (!list.length) return []
  const byFolder = new Map()
  const singles = []
  for (const item of list) {
    const slash = item.path.indexOf('/')
    if (slash > 0) {
      const folder = item.path.slice(0, slash)
      if (!byFolder.has(folder)) byFolder.set(folder, [])
      byFolder.get(folder).push(item)
    } else {
      singles.push(item)
    }
  }
  const out = []
  for (const [folder, items] of byFolder.entries()) {
    if (items.length >= 3) {
      const rank = (p) =>
        /(?:^|\/)(?:readme|index|main|app)\./i.test(p) ? 0 : /\.(?:html|md|py|js|ts|swift|rs)$/i.test(p) ? 1 : 2
      const keyFiles = items
        .slice()
        .sort((a, b) => rank(a.path) - rank(b.path) || (b.at || 0) - (a.at || 0))
        .slice(0, 6)
      out.push({ kind: 'project', folder, count: items.length, at: items[0]?.at || 0, keyFiles })
    } else {
      for (const it of items) singles.push(it)
    }
  }
  for (const it of singles) out.push({ kind: 'file', path: it.path, at: it.at || 0 })
  return out.sort((a, b) => (b.at || 0) - (a.at || 0))
}
function renderCreationsSection(bot) {
  const grouped = groupBotCreations(bot)
  if (!grouped.length) return ''
  const rows = grouped
    .map((entry) => {
      if (entry.kind === 'project') {
        const sub = entry.keyFiles
          .map(
            (f) =>
              `<li><span title="${esc(f.path)}">${esc(f.path.slice(entry.folder.length + 1))}</span>${previewLink(bot.id,f.path)}${bridge ? btn('revealFile:' + bot.id + ':' + encodeURIComponent(f.path), t('open'), 'open', 'chipBtn') : ''}</li>`,
          )
          .join('')
        return `<details class="creationProject"><summary><span class="creationProjHead"><strong>${esc(entry.folder)}/</strong><small>${esc(t('filesCount').replace('{n}', entry.count.toLocaleString(state.lang)))}</small></span>${bridge ? btn('revealFile:' + bot.id + ':' + encodeURIComponent(entry.folder), t('openFolder'), 'openFolder', 'chipBtn') : ''}</summary><ul class="creationSubList">${sub}</ul></details>`
      }
      return `<div class="creationItem"><span title="${esc(entry.path)}">${esc(entry.path)}</span>${previewLink(bot.id,entry.path)}${bridge ? btn('revealFile:' + bot.id + ':' + encodeURIComponent(entry.path), t('open'), 'open', 'chipBtn') : ''}</div>`
    })
    .join('')
  return `<h4>${t('creationsTitle')} ${btn('clearCreations:' + bot.id, t('clearKey'), 'clearKey', 'chipBtn')}</h4><div class="creationsList">${rows}</div>`
}
function renderPodThumbList(c) {
  const rows = []
  for (const a of c.animals) {
    const thumb = typeof prop === 'function' && a.kind !== undefined ? prop(a.kind, false, a.config) : ''
    rows.push(
      `<li><span class="podMiniThumb">${thumb}</span><span class="podMiniLabel"><strong>${esc(a.name)}</strong><small>${esc(a.species)}</small></span></li>`,
    )
  }
  for (const it of c.items) {
    const thumb = typeof prop === 'function' && it.kind !== undefined ? prop(it.kind, false) : ''
    rows.push(
      `<li><span class="podMiniThumb">${thumb}</span><span class="podMiniLabel"><span>${esc(it.name)}</span><small class="podMiniCount">× ${it.count.toLocaleString(state.lang)}</small></span></li>`,
    )
  }
  return rows.length ? `<ul class="podThumbList">${rows.join('')}</ul>` : `<p>${esc(t('emptyRoom'))}</p>`
}
function profile(tasks, watchersHTML = '', contentOnly = false) {
  const bots = recipients.map(byID)
  const contexts = detailView === 'memory' ? [] : bots.map(podContext)
  const singleBot = bots.length === 1 ? bots[0] : null
  const isEditingAbout = Boolean(singleBot && editingAboutBotId === singleBot.id)
  const list = contexts
    .map((c, i) => {
      const bot = bots[i]
      if (detailView === 'library') {
        if(state.chatOnly)return ''
        return `<article class="about">${bots.length > 1 ? '<strong>' + esc(c.name) + '</strong>' : ''}${renderPodThumbList(c)}</article>`
      }
      if (isEditingAbout && i === 0) {
        return `<div class="aboutEditCard" data-bot="${esc(bot.id)}">
         <label>${t('name')}<input id="inlineBotName" maxlength="24" value="${esc(bot.name)}"></label>
         <label>${t('doodRole')}<input id="inlineBotRole" maxlength="60" value="${esc(bot.role || '')}" placeholder="${esc(typeof defaultRole === 'function' ? defaultRole(bot) : '')}"></label>
         <label>${t('doodPrompt')}<textarea id="inlineBotPrompt" rows="4" maxlength="2000" placeholder="${esc(t('promptPlaceholder'))}">${esc(bot.prompt || bot.soul?.identity || '')}</textarea></label>
         <div class="aiActions">${btn('saveAbout:' + bot.id, t('save'), 'save', 'primary')}${btn('cancelAbout', t('cancel'), 'cancel')}</div>
        </div>`
      }
      const role = typeof defaultRole === 'function' ? defaultRole(bot) : ''
      const items = (state.chatOnly?[role,c.personality]:[role, c.personality, c.habitat, ...c.animals.map((a) => a.name)]).filter(Boolean).join(' · ')
      const soul = typeof botSoul === 'function' ? botSoul(bot) : null
      const soulPieces = [...new Set([soul?.identity, soul?.style, soul?.rules, bot.prompt].map(v=>v?.trim()).filter(Boolean))]
      const promptNote = soulPieces.length ? `<details class="profileFold" data-section="instructions-${i}"><summary>${icon('context')}${t('readInstructions')}${icon('down')}</summary><small class="promptSnippet">${esc(soulPieces.join('\n\n'))}</small></details>` : ''
      return `<article class="about briefAbout">${bots.length > 1 ? '<strong>' + esc(c.name) + '</strong>' : ''}<p>${esc(items)}</p>${promptNote}</article>`
    })
    .join('')
  const singleCaps =
    detailView === 'activity' && bots.length === 1
      ? `<details class="botOptions" data-bot="${esc(bots[0].id)}" ${expandedBotOptions === bots[0].id ? 'open' : ''}>
          <summary>${icon('settings')}${t('botOptions')}${icon('down')}</summary>
          <article class="capCard">${engineSelectorHTML(bots[0], bots[0].id)}${capabilityControls(bots[0], bots[0].id)}</article></details>`
      : ''
  const memorySection =
    detailView === 'memory' && bots.length === 1
      ? (() => {
          const b = bots[0]
          const rows = typeof memoriesByBot !== 'undefined' ? memoriesByBot.get(b.id) || [] : []
          const hotLimit = clamp(Number(state.memoryContextLimit) || 50, 10, 100)
          const coreRows = rows.filter((m) => m.tier === 'core')
          const hotRows = rows.filter((m) => (m.tier || 'hot') === 'hot')
          const archiveRows = rows.filter((m) => m.tier === 'archive')
          const renderMemCard = (m) => {
            const tier = m.tier || 'hot'
            const src =
              m.source === 'user'
                ? t('memSrcUser')
                : m.source === 'curator'
                  ? t('memSrcCurator')
                  : t('memSrcAgent')
            const when = m.updatedAt
              ? new Intl.DateTimeFormat(state.lang, { day: 'numeric', month: 'short' }).format(new Date(m.updatedAt))
              : ''
            const pinNext = tier === 'core' ? 'hot' : 'core'
            const pinTip = tier === 'core' ? 'memUnpinCore' : 'memPinCore'
            const archNext = tier === 'archive' ? 'hot' : 'archive'
            const archTip = tier === 'archive' ? 'memActivate' : 'memArchive'
            return `<article class="memItem memTier_${esc(tier)}"><div class="memHead"><span class="memBadge ${m.scope === 'shared' ? 'shared' : ''}">${t(m.scope === 'shared' ? 'memShared' : m.scope.startsWith('project:') ? 'memProject' : 'memPrivate')} · ${esc(m.category)}</span>${tier === 'core' ? `<span class="memBadge core">${esc(t('memTierCore'))}</span>` : ''}<span class="memStrength">×${Number(m.strength || 1).toFixed(1)}</span>${bridge ? btn(`setMemoryTier:${b.id}:${m.id}:${pinNext}`, icon('pin'), pinTip, `miniDel miniPin ${tier === 'core' ? 'active' : ''}`) : ''}${bridge && tier !== 'core' ? btn(`setMemoryTier:${b.id}:${m.id}:${archNext}`, icon('archive'), archTip, 'miniDel') : ''}${bridge ? btn('editMemory:' + b.id + ':' + m.id, icon('change'), 'editMemory', 'miniDel') : ''}${bridge && m.scope !== 'shared' && state.bots.length > 1 ? btn('shareFact:' + b.id + ':' + m.id, icon('group'), 'shareFact', 'miniDel') : ''}${btn('deleteMemory:' + b.id + ':' + m.id, icon('close'), 'delete', 'miniDel')}</div><p>${esc(m.content)}</p><small class="memMeta">${esc([src, when].filter(Boolean).join(' · '))}</small></article>`
          }
          const curatorBusy = typeof memoryCurator !== 'undefined' && memoryCurator.isRunning(b.id)
          const lastAt = b.lastCuratedSummary?.at || b.lastCuratedAt || 0
          const lastWhen = lastAt
            ? new Intl.DateTimeFormat(state.lang, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(lastAt))
            : ''
          const sum = b.lastCuratedSummary
          const sumStats =
            sum && (sum.added || sum.updated || sum.archived)
              ? ' · '+t('memStats').replace('{add}',sum.added||0).replace('{change}',sum.updated||0).replace('{archive}',sum.archived||0)
              : ''
          const curatorBar = bridge
            ? `<div class="memCuratorBar"><small>${esc(lastWhen ? t('curatorLastRun').replace('{when}', lastWhen) + sumStats : t('curatorNeverRun'))}</small>${typeof isLiveAI === 'function' && isLiveAI(b) ? btn('runCurator:' + b.id, esc(curatorBusy ? t('curatorRunning') : t('curatorRunNow')), 'curatorRunNow', 'chipBtn') : ''}</div>`
            : ''
          const blocks = [
            ['Core', coreRows], ['Hot', hotRows], ['Archive', archiveRows],
          ].map(([kind, items]) => `<details class="profileFold" data-section="tier${kind}">
            <summary>${icon(kind === 'Archive' ? 'archive' : kind === 'Core' ? 'focus' : 'chat')}${t('memSection'+kind)}
              <small>${items.length}${kind==='Hot'?'/'+hotLimit:''}</small>${icon('down')}</summary>
            <p>${esc(t('tier'+kind+'Help'))}</p>${items.map(renderMemCard).join('') || `<small>${t('noMemories')}</small>`}</details>`)
          const itemsHTML = blocks.length ? blocks.join('') : `<small class="capEmpty">${t('noMemories')}</small>`
          return `<h4>${t('memSee')}</h4>${itemsHTML}${memoryOffsets.get(b.id) ? btn('memoryMore',t('memoryMore'),'memoryMore','chipBtn') : ''}
          <details class="profileFold" data-section="addMemory"><summary>${icon('add')}${t('memAddTitle')}${icon('down')}</summary><p>${t('memScopeHint')}</p><div class="memAddBox"><textarea id="memInput" rows="2" maxlength="500" placeholder="${esc(t('addMemoryHint'))}"></textarea><div class="memAddOps"><select id="memScope" aria-label="${t('memScope')}" class="chipToggle"><option value="private">${t('memPrivate')}</option>${b.workspace?`<option value="project">${t('memProject')}</option>`:''}<option value="shared">${t('memShared')}</option></select><select id="memTier" aria-label="${t('memTierCore')}" class="chipToggle"><option value="hot">${t('memTierHot')}</option><option value="core">${t('memTierCore')}</option></select>${btn('addMemory:' + b.id, t('save'), 'save', 'chipBtn')}</div></div></details>
          ${curatorBar?`<details class="profileFold" data-section="curator"><summary>${icon('settings')}${t('memManage')}${icon('down')}</summary>${curatorBar}</details>`:''}`
        })()
      : ''
  const creationsHTML = detailView === 'library' && singleBot ? renderCreationsSection(singleBot) : ''
  const isArchived = !!state.threads[threadId()]?.archived
  const link = (action, symbol, title, hint) => btn(action,icon(symbol)+`<span>${esc(t(title))}<small>${esc(t(hint))}</small></span>`,title,'profileLink')
  let content
  if (detailView === 'memory') {
    content = `${memorySection}<h4>${t('memOther')}</h4>
      ${link('threadMemory','chat','threadMemory','memThreadHelp')}
      ${singleBot && !isEdge ? link('shareOwner:'+singleBot.id,'person','ownerAccess','memOwnerHelp') : ''}
      ${singleBot ? link('commonRules','context','commonRules','memRuleHelp') : ''}`
  } else if (detailView === 'library') {
    content = `${!state.chatOnly && singleBot && !isEdge ? btn('nimboBook',icon('nimbo')+t('nimboTitle'),'nimboTitle','roomLink'):''}
      ${singleBot && bridge && !isEdge ? btn('documents',icon('plan')+t('docTitle'),'docTitle','roomLink')+btn('documentCenter',icon('library')+t('docCenter'),'docCenter','roomLink'):''}
      ${creationsHTML}${state.chatOnly?'':`<h4>${t('pods')}</h4>${list}`}`
  } else {
    content = `${list}
      <h4>${t('scheduleBrief')} ${btn('page:timeline',icon('timeline')+t('timeline'),'timeOpen','chipBtn')}</h4>
      ${tasks || btn('compose:mission', icon('add') + t('sendMission'), 'sendMission', 'createTask')}
      <h4>${t('watchers')} ${btn('watchEdit',icon('add'),'watchNew','chipBtn')}</h4>${watchersHTML}
      ${singleCaps}`
  }
  if (!state.chatOnly && detailView !== 'memory') content += btn('visit',icon('pods')+t(recipients.length>1?'gather':'visit'),'visit','roomLink')
  if (contentOnly) return content
  return `<div class="detailTop"><div class="detailLeftOps">${btn('archiveThread:' + threadId(), icon('archive'), isArchived ? 'unarchiveThread' : 'archiveThread', 'square')}${ib('erase', 'clearThread')}</div>${ib('close', 'plan')}</div>
 <div class="profilePic">${bots.slice(0, 3).map(thumbnail).join('')}</div>
 <div class="profileNameRow"><h3>${esc(compactName(recipients))}</h3>${singleBot ? btn('editAbout:' + singleBot.id, icon('change'), 'editAbout', 'miniDel') : ''}${singleBot && !isEdge ? btn('styleBot:'+singleBot.id,icon('forge'),'editAppearance','miniDel'):''}</div>
 <div class="detailTabs">${['activity', 'memory', 'library'].map((k) => btn('profile:' + k, t(k), k, k === detailView ? 'active' : '')).join('')}</div>
 <div class="profileContent">${content}</div>`
}
function filterRows() {
  const q = searchText.trim().toLocaleLowerCase(state.lang)
  for (const row of document.querySelectorAll('.personRow')) {
    row.hidden = Boolean(q) && !row.textContent.toLocaleLowerCase(state.lang).includes(q)
  }
  for (const group of document.querySelectorAll('.tribeGroup')) {
    const membersWrap = group.querySelector('.tribeMembers')
    const nameMatch = Boolean(q) && (group.querySelector('.tribeName')?.textContent || '').toLocaleLowerCase(state.lang).includes(q)
    const rows = Array.from(group.querySelectorAll('.tribeMembers .personRow'))
    if (nameMatch) {
      for (const r of rows) r.hidden = false
    }
    const anyVisible = rows.some((r) => !r.hidden)
    group.hidden = Boolean(q) && !nameMatch && !anyVisible
    if (membersWrap) {
      if (q && (nameMatch || anyVisible)) membersWrap.hidden = false
      else membersWrap.hidden = group.classList.contains('collapsed')
    }
  }
}

const openActivityGroups = new Set()
const openActivitySteps = new Set()
const lastGroupTicker = new Map()

// Keep the reading position through streaming, tool activity and full thread redraws.
const reading = {
  log: null, key: null, pinned: true, top: 0, first: 0, people: null,
  batch(lines, end) {
    let count = 0, i = end
    while (i > 0 && end-i < 48 && count < 18) {
      if (!lines[--i].activity) count++
    }
    return i
  },
  earlier() {
    if (!this.first || !this.log?.isConnected) return
    this.pinned = false
    refreshInbox(true)
  },
  syncJump() {
    const btnEl = $('.jumpBottom')
    const log = this.log
    if (!btnEl || !log || !log.isConnected) return
    const gap = log.scrollHeight - log.scrollTop - log.clientHeight
    btnEl.hidden = this.pinned || gap <= 40
  },
  jumpBottom() {
    const log = this.log
    if (!log || !log.isConnected) return
    this.pinned = true
    this.top = Math.max(0, log.scrollTop)
    this.syncJump()
    if (typeof log.scrollTo === 'function' && !state.reduce) {
      log.scrollTo({ top: log.scrollHeight, behavior: 'smooth' })
    } else {
      log.scrollTop = log.scrollHeight
      this.top = Math.max(0, log.scrollTop)
    }
  },
  follow(log) {
    if (log && log === this.log && this.pinned && log.isConnected) {
      log.scrollTop = log.scrollHeight
      this.top = log.scrollTop
    }
    if (log && log === this.log) this.syncJump()
  },
  attach(log, key) {
    if (this.log === log && this.key === key) return
    this.size?.disconnect()
    if (this.key !== key) {
      this.key = key
      this.pinned = true
      this.top = 0
      this.first = 0
    }
    this.log = log
    log.onwheel = e => {
      if (e.deltaY < 0 && log.scrollTop > 0) {
        this.pinned = false
        this.syncJump()
      }
    }
    log.onscroll = () => {
      if (this.log !== log) return
      const top = Math.max(0, log.scrollTop)
      if (top < this.top || !this.pinned)
        this.pinned = log.scrollHeight - top - log.clientHeight <= 4
      const rising = top < this.top
      this.top = top
      this.syncJump()
      if (rising && !this.pinned && top < 110 && this.first) this.earlier()
    }
    this.size = new ResizeObserver(() => this.follow(log))
    this.size.observe(log)
  },
  restore(log) {
    if (this.pinned) this.follow(log)
    else {
      log.scrollTop = this.top
      this.syncJump()
    }
  },
  detach() {
    this.size?.disconnect()
    this.log = null
  },
}
function refreshInbox(older = false) {
  if (!$('.scrollLog')) return
  if (page === 'chat' && !menu && $('main.inbox')) clearThreadUnread(threadId())
  const lines = state.threads[threadId()]?.lines || []
  const log = $('.scrollLog')
  reading.attach(log, threadId())
  const prepend = older === true && reading.first > 0
  const originalHeight = prepend ? log.scrollHeight : 0
  const end = prepend ? Math.min(reading.first,lines.length) : lines.length
  if (prepend || reading.pinned || reading.first >= lines.length)
    reading.first = reading.batch(lines,end)
  const more = reading.first ? btn('older',t('olderMessages'),'olderMessages','olderMessages') : ''
  const formatTime = (ts) => (typeof formatMessageTime === 'function' ? formatMessageTime(ts) : stamp(ts))
  const formatMeta = (l) => (typeof formatMessageMeta === 'function' ? formatMessageMeta(l) : '')
  const formatBody = (txt) => (typeof renderMarkdown === 'function' ? renderMarkdown(txt) : `<p>${esc(txt)}</p>`)
  const currentApproval = typeof approvalForThread === 'function'
    ? approvalForThread(threadId())
    : (typeof pendingApproval !== 'undefined' && pendingApproval && pendingApproval.threadKey === threadId() ? pendingApproval : null)
  const approvalHTML =
    currentApproval
      ? `<div class="approvalCard"><strong>${esc(t('approvalPrompt').replace('{name}', currentApproval.botName).replace('{tool}', currentApproval.tool))}</strong><pre>${esc(currentApproval.preview)}</pre><div class="approvalOps">${btn('denyTool:' + currentApproval.id, t('deny'), 'deny', 'danger')}${currentPermissionMode() === 'ask' ? btn('approveAuto:' + currentApproval.id, t('approveAndAuto'), 'approveAndAuto') : btn('approveFull:' + currentApproval.id, t('approveAndFull'), 'approveAndFull')}${btn('approveTool:' + currentApproval.id, t('approve'), 'approve', 'primary')}</div></div>`
      : ''
  const activeBot = byID(recipients[0])
  const aiReady = typeof isLiveAI === 'function' && isLiveAI(activeBot)
  const hasFolder = Boolean(activeBot?.workspace || activeBot?.libraryRoot)
  const hasAnyChat = Object.values(state.threads || {}).some((th) => (th?.lines || []).some((l) => l.mine))
  const quickstartHTML =
    !state.quickstartDismissed && (!aiReady || !hasAnyChat)
      ? `<section class="quickstartCard">
          <div class="quickstartHead"><strong>${esc(t('quickstartTitle'))}</strong>${btn('dismissQuickstart', t('hide'), 'hide', 'chipBtn')}</div>
          <ol class="quickstartSteps">
            <li class="${aiReady ? 'done' : ''}"><span class="quickstartStepLabel"><span class="quickstartNum">${aiReady ? '✓' : '1'}</span><span>${esc(t('quickstartStep1'))}</span></span>${!aiReady ? btn('openAISettings', t('openAISettings'), 'openAISettings', 'chipBtn') : ''}</li>
            <li class="${hasFolder ? 'done' : ''}"><span class="quickstartStepLabel"><span class="quickstartNum">${hasFolder ? '✓' : '2'}</span><span>${esc(t('quickstartStep2'))}</span></span>${bridge && activeBot ? btn('pickWorkspace:' + activeBot.id, t('chooseFolder'), 'chooseFolder', 'chipBtn') : ''}</li>
            <li class="${hasAnyChat ? 'done' : ''}"><span class="quickstartStepLabel"><span class="quickstartNum">${hasAnyChat ? '✓' : '3'}</span><span>${esc(t('quickstartStep3'))}</span></span></li>
          </ol>
        </section>`
      : ''
  const emptyHTML =
    !aiReady
      ? `<div class="chatStart">${thumbnail(activeBot)}<div class="setupNotice"><p>${t('setupAIHint')}</p>${btn('openAISettings', t('openAISettings'), 'openAISettings', 'primary')}</div>${quickstartHTML}</div>`
      : `<div class="chatStart">${thumbnail(activeBot)}<p>${t('readyToTalk')}</p>${quickstartHTML}</div>`
  const formatDayDivider = (ts) => {
    const d = new Date(ts)
    const now = new Date()
    const time = new Intl.DateTimeFormat(state.lang, { hour: '2-digit', minute: '2-digit' }).format(d)
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
    const startOfMsg = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
    const diffDays = Math.round((startOfToday - startOfMsg) / 86400000)
    if (diffDays === 0) return `${t('today')} ${time}`
    if (diffDays === 1) return `${t('yesterday')} ${time}`
    const dayStr = new Intl.DateTimeFormat(state.lang, { day: 'numeric', month: 'short' }).format(d)
    return `${dayStr} ${time}`
  }
  const interruptedHTML =
    typeof interruptedRuns !== 'undefined' && interruptedRuns.length
      ? (() => {
          const latest = interruptedRuns[0]
          const msg = t(latest.safeToResume ? 'interruptedSafe' : 'interruptedCheck')
          return `<div class="approvalCard"><strong>${esc(msg)}</strong><div class="approvalOps">${btn('dismissInterrupted', t('close'), 'close')}${latest.safeToResume ? btn('resumeInterrupted', t('resume'), 'resume', 'primary') : ''}</div></div>`
        })()
      : ''
  const isGroupableActivity = (l) => Boolean(l && l.activity && !l.kind)
  const changes = items => {
    const edits = items.filter(item=>item.delta && !item.undone)
    if (!edits.length) return ''
    const sum = key => edits.reduce((n,item)=>n + Number(item.delta[key]),0).toLocaleString(state.lang)
    return `<span class="delta"><b>+${sum('added')}</b> <b>-${sum('removed')}</b></span>`
  }
  const renderActivityItem = (line, stepKey) => {
    const undoAction = line.checkpointId
      ? line.undone
        ? `<span class="undoDone">${t('reverted')}</span>`
        : btn('undoCheckpoint:' + line.checkpointId, t('undoEdit'), 'undoEdit', 'undoPillBtn')
      : ''
    if (line.detail) {
      const isOpen = stepKey && openActivitySteps.has(stepKey) ? ' open' : ''
      const attr = stepKey ? ` data-step-key="${esc(stepKey)}"` : ''
      return `<details class="activityPill expandable"${attr}${isOpen}><summary><span>${esc(line.text)}</span><span class="pillRight">${changes([line])}${line.filePath?previewLink(line.fileBot||recipients[0],line.filePath):''}${undoAction}${icon('down')}</span></summary><div class="activityDetail mdBody">${formatBody(line.detail)}</div></details>`
    }
    return `<div class="activityPill"><span>${esc(line.text)}</span>${changes([line])}${line.filePath?previewLink(line.fileBot||recipients[0],line.filePath):''}${undoAction}</div>`
  }
  const blocks = []
  for (let idx = reading.first; idx < end; idx++) {
    const line = lines[idx]
    const prev = blocks[blocks.length - 1]
    if (
      isGroupableActivity(line) &&
      prev?.group &&
      (!line.at || !prev.lastAt || line.at - prev.lastAt <= 15 * 60 * 1000)
    ) {
      prev.items.push(line)
      if (line.at) prev.lastAt = line.at
    } else if (isGroupableActivity(line)) {
      blocks.push({ group: true, items: [line], startIndex: idx, at: line.at || 0, lastAt: line.at || 0 })
    } else {
      blocks.push({ group: false, line, startIndex: idx, at: line.at || 0 })
    }
  }
  const generatingNow = !prepend && typeof isGeneratingForThread === 'function' && isGeneratingForThread()
  let prevAt = 0
  const markup = (prepend ? '' : interruptedHTML) + more +
    (blocks.length
      ? blocks
          .map((block, bIdx) => {
            const stampAt = block.at
            const divider =
              stampAt && (!prevAt || stampAt - prevAt > 15 * 60 * 1000)
                ? `<div class="timeDivider">${esc(formatDayDivider(stampAt))}</div>`
                : ''
            if (block.group) {
              if (block.lastAt) prevAt = block.lastAt
              if (block.items.length === 1) {
                const only = block.items[0]
                return divider + renderActivityItem(only, `${threadId()}:s:${only.at || block.startIndex}`)
              }
              const groupKey = `${threadId()}:g:${block.items[0].at || block.startIndex}`
              const latest = block.items[block.items.length - 1]
              const isLive = generatingNow && bIdx === blocks.length - 1
              const changed = lastGroupTicker.get(groupKey) !== latest.text
              lastGroupTicker.set(groupKey, latest.text)
              const latestUndo = block.items.findLast((it) => it.checkpointId && !it.undone)
              const quickUndo = latestUndo
                ? btn('undoCheckpoint:' + latestUndo.checkpointId, t('undoEdit'), 'undoEdit', 'undoPillBtn')
                : ''
              const inner = block.items
                .map((it, j) => renderActivityItem(it, `${groupKey}:${j}`))
                .join('')
              const isOpen = openActivityGroups.has(groupKey) ? ' open' : ''
              return `${divider}<details class="activityGroup${isLive ? ' live' : ''}" data-group-key="${esc(groupKey)}"${isOpen}><summary><span class="agLeft"><span class="agDot"></span><span class="agCount">${esc(t('stepsCount').replace('{n}', String(block.items.length)))}</span><span class="agTicker${changed && !state.reduce ? ' tickerIn' : ''}">${esc(latest.text)}</span></span><span class="pillRight">${changes(block.items)}${quickUndo}${icon('down')}</span></summary><div class="activityGroupBody">${inner}</div></details>`
            }
            const line = block.line
            if (line.at) prevAt = line.at
            if (line.activity) {
              if (line.kind==='localLibrary') return divider + localDocumentHTML(line)
              if (line.kind==='sources' && Array.isArray(line.sources)) {
                const seen = new Set()
                const unique = line.sources.filter((h) => {
                  const k = `${Number(h.doc)}:${h.locator || ''}`
                  if (seen.has(k)) return false
                  seen.add(k)
                  return true
                })
                const chips = unique.map((h) => btn('source:' + Number(h.doc) + '~' + encodeURIComponent(h.locator||''), esc(h.name + ' ' + h.locator), 'docReveal', 'chipBtn')).join('')
                if (unique.length > 4) {
                  return divider + `<details class="docSourcesFold"><summary><span>${esc(t('docSourcesCount').replace('{n}', String(unique.length)))}</span>${icon('down')}</summary><div class="docSources">${chips}</div></details>`
                }
                return divider + `<div class="docSources alignedSources">${chips}</div>`
              }
              if (line.kind === 'todo' && Array.isArray(line.items)) {
                const marks = { done: '✓', in_progress: '◔', pending: '○' }
                const itemsHTML = line.items
                  .map(
                    (it) =>
                      `<li class="todo_${esc(it.status)}"><span>${marks[it.status] || '○'}</span>${esc(it.title)}</li>`,
                  )
                  .join('')
                return `${divider}<div class="todoCard">${line.title ? `<strong>${esc(line.title)}</strong>` : ''}<ul>${itemsHTML}</ul></div>`
              }
              if (line.kind === 'screenshot' && line.preview && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(line.preview)) {
                const cap = line.url && /^https?:\/\//i.test(line.url)
                  ? `<a class="mdLink" href="${esc(line.url)}" data-url="${esc(line.url)}">${esc(line.title || line.url)}</a>`
                  : `<span>${esc(line.title || '')}</span>`
                return `${divider}<div class="mediaCard"><img src="${line.preview}" alt="${esc(line.title || 'Screenshot')}" loading="lazy">${cap}</div>`
              }
              if (line.kind === 'media' && line.url && /^https:\/\//i.test(line.url)) {
                const isImg = /\.(png|jpe?g|gif|webp|svg)(\?|$)/i.test(line.url) || line.url.includes('wikimedia.org')
                const preview = isImg ? `<img src="${esc(line.url)}" alt="${esc(line.title || '')}" loading="lazy">` : ''
                return `${divider}<div class="mediaCard">${preview}<a class="mdLink" href="${esc(line.url)}" data-url="${esc(line.url)}">${esc(line.title || line.url)}</a></div>`
              }
              if (line.kind==='reviewTool' && byID(line.botId)) {
                return `${divider}<div class="activityPill"><span>${esc(line.text)}</span>${btn('shortcuts:'+line.botId,t('shortcuts'),'shortcuts','chipBtn')}</div>`
              }
              if (line.kind === 'suggestProcedure' && line.botId) {
                return `${divider}<div class="activityPill"><span>${esc(line.text)}</span>${btn('saveSuggestedProc:' + encodeURIComponent(line.botId) + ':' + encodeURIComponent(line.procTitle || '') + ':' + encodeURIComponent(line.procSteps || ''), t('saveAsProc'), 'saveAsProc', 'chipBtn')}</div>`
              }
              if ((line.kind === 'handoff' || line.kind === 'solicited' || line.kind === 'replySent') && line.targetBotId) {
                const target = byID(line.targetBotId)
                const mini = target ? `<span class="miniAvatar">${thumbnail(target)}</span>` : ''
                const targetName = target ? `<b>${esc(target.name)}</b>` : ''
                if (!line.detail) {
                  return `${divider}<div class="activityPill handoffStatic"><button type="button" class="handoffJumpInline" data-action="openBotThread:${target?.id || ''}"><span class="handoffLead">${esc(line.text)} ${mini} ${targetName}</span></button></div>`
                }
                const jump = target
                  ? `<div class="handoffJump">${btn('openBotThread:' + target.id, t('openBotThread').replace('{name}', target.name), 'openChat', 'chipBtn')}</div>`
                  : ''
                return `${divider}<details class="activityPill expandable handoffLine"><summary><span class="handoffLead">${esc(line.text)} ${mini} ${targetName}</span>${icon('down')}</summary><div class="activityDetail mdBody">${formatBody(line.detail || '')}${jump}</div></details>`
              }
              return divider + renderActivityItem(line, `${threadId()}:s:${line.at || block.startIndex}`)
            }
            const m = state.tasks.find((m) => m.id === line.task)
            const sender = byID(line.from)
            const streamAttr = line.stream ? ` data-stream="${esc(line.stream)}"` : ''
            const who = line.mine ? (state.owner?.name||t('me')) : sender?.name || t('brand')
            const peerCls = line.peerIncoming ? ' peerIncoming' : ''
            const taleLabel = line.tale ? btn('nimboBook:'+line.tale,icon('nimbo')+t('nimboTale'),'nimboTitle','taleLabel') : ''
            const displayText = line.tale ? nimbo.replyText(sender,line.tale,line.taleTopic) : line.text
            const sentThumbs = Array.isArray(line.thumbs) && line.thumbs.length
              ? `<div class="sentThumbs">${line.thumbs.map((im) => `<button type="button" class="sentThumbBtn" data-thumb-view="1" title="${esc(im.name || '')}"><img src="data:image/jpeg;base64,${im.jpeg}" alt="${esc(im.name || '')}" loading="lazy"></button>`).join('')}</div>`
              : ''
            const nonImgFiles = Array.isArray(line.files)
              ? line.files.filter((n) => !Array.isArray(line.thumbs) || !line.thumbs.some((im) => im.name === n))
              : []
            const bubble = `<div class="line ${line.mine ? 'mine' : ''}${peerCls}"${streamAttr}><div class="lineHead"><small>${esc(who)} · ${esc(formatTime(line.at))}</small><span class="lineHeadRight">${formatMeta(line)}${copyBubbleButton(displayText)}</span></div>${taleLabel}${sentThumbs}${nonImgFiles.length?`<small class="sentFiles">${nonImgFiles.map(esc).join(' · ')}</small>`:''}<div class="mdBody">${formatBody(displayText)}</div>${line.mine && line.reactions ? `<span class="reactions">${Object.entries(line.reactions).map(([id,r])=>`<span title="${esc(byID(id)?.name||'')}">${esc(r)}</span>`).join('')}</span>` : ''}${m ? `<small>${t(taskPhase(m))} · ${stamp(m.due)}</small>` : ''}</div>`
            return (
              divider +
              (line.mine ? ownerRow(bubble,line.at) : sender
                ? `<div class="answerRow" data-at="${line.at}">${thumbnail(sender)}${bubble}</div>`
                : bubble)
            )
          })
          .join('')
      : emptyHTML)
  let root = log
  if (prepend) {
    const button = log.querySelector('.olderMessages')
    if (!button) return
    const template = document.createElement('template')
    template.innerHTML = markup
    root = template.content
  } else log.innerHTML = markup + approvalHTML
  for (const el of root.querySelectorAll('details.activityGroup[data-group-key]')) {
    el.addEventListener('toggle', () => {
      const k = el.dataset.groupKey
      if (el.open) openActivityGroups.add(k)
      else openActivityGroups.delete(k)
    })
  }
  for (const el of root.querySelectorAll('details.activityPill[data-step-key]')) {
    el.addEventListener('toggle', () => {
      const k = el.dataset.stepKey
      if (el.open) openActivitySteps.add(k)
      else openActivitySteps.delete(k)
    })
  }
  if (prepend) {
    for (const row of root.querySelectorAll('.answerRow')) portraitObserver?.observe(row)
    for (const avatar of root.querySelectorAll('.avatar[data-bot]')) {
      const bot = byID(avatar.dataset.bot)
      if (bot) avatar.dataset.status = portraitActivity(bot)
    }
    log.querySelector('.olderMessages').replaceWith(root)
    reading.top += log.scrollHeight - originalHeight
    reading.restore(log)
    if (log.scrollHeight <= log.clientHeight) reading.pinned=true
    return
  }
  for (const row of log.querySelectorAll('.answerRow')) {
    const remaining = 1450 - (Date.now() - Number(row.dataset.at))
    if (remaining > 0 && !state.reduce) {
      const face = row.querySelector('.avatar')
      face.classList.add('talk')
      setTimeout(() => face.classList.remove('talk'), remaining)
    }
  }
  reading.restore(log)
  observeReplies()
  refreshProfile()
  const strip = $('.peopleStrip')
  if (strip && reading.people != null) {
    strip._rows = reading.people
    reading.people = null
  } else if (strip) {
    const prevScroll = strip.scrollTop
    const markup=renderPeopleStripHTML().html
    if(strip._rows!==markup){
      strip.innerHTML=markup
      strip._rows=markup
    }
    strip.scrollTop = prevScroll
  }
  refreshPortraits()
  filterRows()
  if (typeof syncLiveStatusBar === 'function') syncLiveStatusBar()
}
function refreshProfile(tabOnly = false) {
  const agenda = $('.agenda')
  if (!agenda || !agendaOpen) return
  const phases = { working: 0, collab: 0, queued: 1, timeWait: 1, planned: 1 }
  const tasks = (detailView === 'activity' ? state.tasks : [])
    .filter((m) => m.members.some((id) => recipients.includes(id)))
    .map((m) => {
      const status = taskPhase(m)
      return { m, status, rank: phases[status] ?? 2 }
    })
    .sort((a, b) => a.rank - b.rank || (a.rank === 1 ? a.m.due - b.m.due : b.m.due - a.m.due))
    .slice(0, 3)
  const watchers = (detailView === 'activity' && state.watchers || [])
    .filter((w) => recipients.includes(w.botId))
    .slice()
    .reverse()
    .map(
      (w) =>
        `<article class="watcherCard"><strong>${esc(w.name)}</strong><p>${esc(w.kind + ' · ' + w.target)}</p><small>${esc(w.lastSummary || t('everyMins').replace('{n}', w.intervalMinutes.toLocaleString(state.lang)))}${w.lastCheck ? ' · ' + stamp(w.lastCheck) : ''} · ${esc(t(w.autoReact === false ? 'watchModeSilent' : 'watchModeAuto'))}</small>${w.instructions ? `<small class="watchInstr">${esc(shortSpeech(w.instructions, 90))}</small>` : ''}<div class="watcherOps">${btn('watchEdit:'+w.id,t('watchEdit'),'watchEdit')}${w.active ? btn('checkWatcher:' + w.id, t('checkNow'), 'checkNow'):''}${btn('toggleWatcher:' + w.id, t(w.active ? 'pause' : 'resume'), w.active ? 'pause' : 'resume')}${btn('delWatcher:' + w.id, t('delete'), 'delete', 'danger')}</div></article>`,
    )
    .join('')

  const taskDate = new Intl.DateTimeFormat(state.lang, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
  const viewer = detailView === 'memory' && recipients.length === 1 ? recipients[0] : null
  const keepDraft = viewer && memoryViewer === viewer && agenda.querySelector('#memInput')
  const openSections = Array.from(agenda.querySelectorAll('details[data-section][open]'),el=>el.dataset.section)
  const tier = agenda.querySelector('#memTier')?.value
  const scope = agenda.querySelector('#memScope')?.value
  const top = agenda.scrollTop
  if (viewer !== memoryViewer && viewer) requestMemories(viewer)
  memoryViewer = viewer
  const target = agenda.querySelector('.profileContent')
  const reuse = tabOnly && target
  if (reuse) {
    for (const tab of agenda.querySelectorAll('.detailTabs button')) {
      const current = tab.dataset.action === 'profile:' + detailView
      tab.classList.toggle('active',current)
      tab.setAttribute('aria-pressed',String(current))
    }
    if (!keepDraft) agenda.scrollTop = 0
  }
  const content = reuse ? target : agenda
  content.innerHTML = profile(
    tasks.map(({ m, status, rank }) => {
      const names = m.members.length > 1 || recipients.length > 1
        ? m.members.map((id) => byID(id)?.name || t('noAgent')).join(', ') : ''
      return `<article class="taskBrief ${status}">
        <div><strong>${t(status)}</strong><small>${taskDate.format(m.due)}</small></div>
        <p title="${esc(m.text)}">${esc(m.text)}</p>
        ${names ? '<small>' + esc(names) + '</small>' : ''}
        ${rank < 2 ? btn('abort:' + m.id, t('stop'), 'stop', 'danger') : ''}</article>`
    }).join(''),
    watchers, reuse,
  )
  for(const el of agenda.querySelectorAll('details[data-section]')) {
    if(openSections.includes(el.dataset.section)) el.open = true
  }
  if (keepDraft && agenda.querySelector('#memInput')) {
    if(tier) agenda.querySelector('#memTier').value = tier
    agenda.querySelector('#memInput').value = keepDraft.value
    if (scope) agenda.querySelector('#memScope').value = scope
    agenda.scrollTop = top
  }
  const options = agenda.querySelector('.botOptions')
  if (options) {
    options.ontoggle = () => {
      if (options.isConnected) expandedBotOptions = options.open ? options.dataset.bot : null
    }
    for (const toggle of options.querySelectorAll('button.chipToggle'))
      toggle.setAttribute('aria-pressed', String(toggle.classList.contains('on')))
  }
  const pProv = $('#profileProvider')
  if (pProv) {
    pProv.onchange = (e) => {
      const bot = byID(pProv.dataset.bot)
      if (!bot) return
      bot.providerId = e.target.value
      const targetPid = bot.providerId || ensureAIConfig().defaultProvider || 'deepseek'
      if (typeof maybeDiscoverModels === 'function') maybeDiscoverModels(targetPid)
      save()
      render()
    }
  }
  const pPick = $('#profileModelPick')
  if (pPick) {
    pPick.onchange = (e) => {
      const bot = byID(pPick.dataset.bot)
      if (!bot) return
      bot.model = e.target.value.trim()
      if ($('#profileModel')) $('#profileModel').value = bot.model
      save()
      render()
    }
  }
  const pMod = $('#profileModel')
  if (pMod) {
    pMod.onchange = (e) => {
      const bot = byID(pMod.dataset.bot)
      if (!bot) return
      bot.model = e.target.value.trim()
      save()
      render()
    }
  }
}
function draftKey() {
  return threadId() + compose
}
function mountChatPod() {
  const button = $('header .podToggle')
  const thread = $('.thread')
  const host = byID(recipients[0])
  if (!thread) return
  thread.querySelector('.chatPod')?.remove()
  if (!button || !host || isEdge || state.chatOnly) return
  const on = !!state.chatPod
  button.classList.toggle('active', on)
  button.setAttribute('aria-pressed', String(on))
  button.title = t(on ? 'hideChatPod' : 'showChatPod')
  button.setAttribute('aria-label', button.title)
  if (!on) return

  // Reuse the meeting view without starting another world simulation.
  const panel = document.createElement('div')
  panel.className = 'chatPod'
  const title = esc(t(recipients.length > 1 ? 'gather' : 'visit'))
  panel.innerHTML = `<button type="button" class="podWindow" data-action="visit" title="${title}" aria-label="${title}">
    ${miniRoom(host)}<span class="podExpand">${icon('float')}</span></button>
    <div role="separator" aria-orientation="horizontal" tabindex="0" aria-valuemin="15" aria-valuemax="60"
     class="podDivider" aria-label="${esc(t('sizeChatPod'))}" title="${esc(t('sizeChatPod'))}"></div>`
  thread.querySelector('.threadHead').after(panel)
  updateVisitors()
  const divider = panel.querySelector('.podDivider')
  const resize = value => {
    const height = clamp(Math.round(value), 15, 60)
    panel.style.setProperty('--podHeight', height + '%')
    divider.setAttribute('aria-valuenow', height)
    divider.setAttribute('aria-valuetext', height + '%')
  }
  const commit = () => {
    state.chatPodHeight = Number(divider.getAttribute('aria-valuenow'))
    saveScene()
  }
  resize(Number(state.chatPodHeight) || 30)
  divider.onpointerdown = e => {
    if (e.button !== 0 || !e.isPrimary) return
    const top = panel.getBoundingClientRect().top
    const height = thread.clientHeight
    divider.setPointerCapture(e.pointerId)
    divider.onpointermove = move => {
      if (move.pointerId === e.pointerId) resize((move.clientY - top + 6) * 100 / height)
    }
    divider.onlostpointercapture = () => {
      divider.onpointermove = null
      commit()
    }
  }
  divider.ondblclick = () => { resize(30); commit() }
  divider.onkeydown = e => {
    const value = Number(divider.getAttribute('aria-valuenow'))
    const next = { ArrowUp: value - 3, ArrowDown: value + 3, Home: 15, End: 60 }[e.key]
    if (next === undefined) return
    e.preventDefault()
    resize(next)
    commit()
  }
}
function wireInbox() {
  mountChatPod()
  refreshInbox()
  renderFiles()
  $('#searchBot').oninput = (e) => {
    searchText = e.target.value
    filterRows()
  }
  if ($('#permSelect')) {
    $('#permSelect').onchange = (e) => {
      if (typeof setPermissionMode === 'function') {
        setPermissionMode(e.target.value)
        save()
        render()
      }
    }
  }
  wirePortraits()
  wireSidebarDrag($('.peopleStrip'))
  const field = $('#quick'),
    key = draftKey()
  field.value = drafts.get(key)?.text || ''
  if(window.dictating)showVoice()
  const keepPinned = () => {
    const log = $('.scrollLog')
    if (log && reading.pinned) {
      log.scrollTop = log.scrollHeight
    }
  }
  const size = () => {
    const log = $('.scrollLog')
    const wasPinned = log ? reading.pinned || log.scrollHeight - log.scrollTop - log.clientHeight <= 24 : false
    field.style.height = 'auto'
    field.style.height = Math.min(138, field.scrollHeight) + 'px'
    if (wasPinned && log) {
      reading.pinned = true
      log.scrollTop = log.scrollHeight
      requestAnimationFrame(() => {
        if (reading.pinned && log.isConnected) log.scrollTop = log.scrollHeight
      })
    }
  }
  size()
  const composerEl = $('.composer')
  if (composerEl && typeof ResizeObserver === 'function') {
    if (window._composerResizeObserver) window._composerResizeObserver.disconnect()
    window._composerResizeObserver = new ResizeObserver(() => keepPinned())
    window._composerResizeObserver.observe(composerEl)
  }
  const capture = () => {
    size()
    drafts.set(key, { text: field.value, due: $('#due')?.value, repeat: $('#missionRepeat')?.value })
  }
  field.oninput = capture
  if ($('#due')) {
    $('#due').value = drafts.get(key)?.due || ''
    $('#due').oninput = capture
    $('#missionRepeat').value = drafts.get(key)?.repeat || 'once'
    $('#missionRepeat').onchange = capture
  }
  field.onkeydown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault()
      deliver()
    }
  }
  field.focus()
  cueActivity()
}
function deliver() {
  if(window.dictating)stopVoice()
  const files = chatFiles.get(draftKey()) || []
  if (pendingFiles === draftKey()) return toast(t('readingFiles'))
  const message = $('#quick').value.trim() || (files.length ? t('analyzeFiles') : '')
  if (!message) return
  const date = $('#due')?.value,
    due = date ? new Date(date).getTime() : Date.now()
  if (date && (!Number.isFinite(due) || due <= Date.now())) return toast(t('invalidTime'))
  const request = envelope(message, due)
  const lines = thread().lines
  if(files.length) request.files=files
  if(!files.length && nimbo.localReply(byID(recipients[0]),thread(),request)){
    drafts.delete(draftKey())
    $('#quick').value=''
    $('#quick').style.height='auto'
    save()
    refreshInbox()
    return
  }
  const thumbs = files
    .filter((f) => f.thumb || f.jpeg)
    .slice(0, 3)
    .map((f) => ({ name: f.name, jpeg: f.thumb || f.jpeg }))
  lines.push({
    mine: true,
    text: message,
    at: request.created,
    ...(files.length ? { files: files.map((f) => f.name) } : {}),
    ...(thumbs.length ? { thumbs } : {}),
    task: compose === 'mission' ? request.id : null,
  })
  const key = threadId()
  const useLive = typeof isLiveAI === 'function' && isLiveAI()
  if (!useLive && (files.length || !localDocumentRoute(request))) {
    lines.pop()
    toast(t('setupAIHint'))
    if (bridge) {
      menu = 'settings'
      render()
    }
    return
  }
  drafts.delete(draftKey())
  chatFiles.delete(draftKey())
  renderFiles()
  $('#quick').value = ''
  $('#quick').style.height = 'auto'
  if ($('#due')) $('#due').value = ''
  save()
  reading.pinned = true
  if (recipients.length > 1 && !document.querySelector('[data-action="reopen:' + threadId() + '"]')) render()
  else refreshInbox()
  runLiveConversation(request, key)
  $('#quick').focus()
}
function inboxAction(k, v) {
  switch (k) {
    case 'chatPod':
      state.chatPod = !state.chatPod
      mountChatPod()
      saveScene()
      return true
    case 'pinChat': {
      const id=state.bots[+v]?.id
      const pins=favoriteIds()
      if(!id)return true
      if(pins.includes(id))state.favorites=pins.filter(key=>key!==id)
      else if(pins.length>=3){toast(t('pinLimit'));return true}
      else state.favorites=[...pins,id]
      save()
      break
    }
    case 'solo':
      recipients = [state.bots[+v].id]
      state.selected = +v
      save()
      break
    case 'reopen':
      recipients = v.split('_').filter(byID)
      break
    case 'older': reading.earlier(); return true
    case 'jumpBottom': reading.jumpBottom(); return true
    case 'profile':
      if (detailView !== v) {
        detailView = v
        refreshProfile(true)
      }
      return true
    case 'recipient': {
      const id = state.bots[+v].id
      if (recipients.includes(id)) {
        if (recipients.length > 1) recipients = recipients.filter((x) => x !== id)
      } else recipients.push(id)
      break
    }
    case 'team':
      recipients = recipients.length === state.bots.length ? [current().id] : state.bots.map((b) => b.id)
      break
    case 'compose':
      if (matchMedia('(max-width:1050px)').matches) agendaOpen = false
      compose = v
      break
    case 'deliver':
      deliver()
      return true
    case 'plan':
      agendaOpen = !agendaOpen
      break
    case 'visit':
      if(compose==='conversation')startVisit(recipients)
      state.selected = state.bots.indexOf(byID(recipients[0]))
      save()
      pageTo('pods')
      return true
    case 'clearThread':
      menu = 'clearThread'
      break
    case 'confirmClear':
      if(state.social?.key===threadId())delete state.social
      delete state.threads[threadId()]
      menu = ''
      save()
      break
    case 'stopStream':
      if (typeof stopActiveTurn === 'function') stopActiveTurn(threadId())
      return true
    case 'nimboBook': nimbo.open(byID(recipients[0]),v); return true
    case 'documents': openDocuments(byID(recipients[0])); return true
    case 'source':
      documentRequest(byID(recipients[0]),'reveal',parseInt(v,10),decodeURIComponent(v.slice(v.indexOf('~')+1))).then(r=>{if(!r.ok)toast(t('docError'))})
      return true
    case 'watchEdit': openWatchForm(v); return true
    case 'newTribe': openTribeForm(); return true
    case 'editTribe': openTribeForm(v); return true
    case 'toggleTribe': {
      const tr = (state.tribes || []).find((x) => x.id === v)
      if (!tr) return true
      tr.collapsed = !tr.collapsed
      save()
      const group = document.querySelector(`.tribeGroup[data-tribe="${CSS.escape(tr.id)}"]`)
      if (group) {
        group.classList.toggle('collapsed', tr.collapsed)
        group.querySelector('.tribeToggle')?.setAttribute('aria-expanded', String(!tr.collapsed))
        const body = group.querySelector('.tribeMembers')
        if (body) body.hidden = tr.collapsed
      } else {
        refreshInbox()
      }
      return true
    }
    case 'checkWatcher':
      post('checkWatcher', v)
      toast(t('checkingWatcher'))
      return true
    case 'toggleWatcher': {
      const w = (state.watchers || []).find((x) => x.id === v)
      if (w) {
        w.active = !w.active
        save()
      }
      break
    }
    case 'delWatcher':
      state.watchers = (state.watchers || []).filter((x) => x.id !== v)
      save()
      break
    case 'abort': {
      const m = state.tasks.find((m) => m.id === v)
      if (m) m.cancelled = true
      if (state.job?.task === v) stopJob()
      save()
      toast(t('stopped'))
      break
    }
    default:
      return false
  }
  render()
  return true
}

window.openThread = (value) => {
  const data = JSON.parse(value)
  recipients = data.recipients.filter(byID)
  if (!recipients.length) return enterChat()
  compose = data.compose === 'mission' ? 'mission' : 'conversation'
  if (data.text || data.due) drafts.set(draftKey(), { text: data.text, due: data.due })
  agendaOpen = false
  pageTo('chat')
}

function openWatchForm(id) {
  const w = state.watchers.find(item => item.id === id) || {}
  const opts = (entries,value) => entries.map(([k,label]) => `<option value="${esc(k)}" ${value===k?'selected':''}>${esc(label)}</option>`).join('')
  const dialog = openSheet(t(id?'watchEdit':'watchNew'), `<small>${t('watchHelp')}</small>
    <form class="stack watchForm">
    <select name="owner" aria-label="Dood">${opts(recipients.map(k=>[k,byID(k).name]),w.botId)}</select>
    <input required maxlength="100" name="label" placeholder="${t('name')}" value="${esc(w.name||'')}">
    <select name="kind">${opts([['url',t('watchUrl')],...(state.githubAccess==='off'?[]:[['github',t('githubTools')]]),['file',t('watchFile')],['timer',t('watchTimer')]],w.kind)}</select>
    <input required name="target" value="${esc(w.target||'')}">
    <select name="rule">${opts(['change','appears','vanishes','health','down','up'].map(k=>[k,t('watchRule'+k)]),w.rule||(w.keyword?'appears':'change'))}</select>
    <input name="word" maxlength="160" placeholder="${t('watchWord')}" value="${esc(w.keyword||'')}">
    <label>${t('watchMinutes')} <input type="number" step="0.5" min="0.5" max="1440" name="mins" required value="${w.intervalMinutes||5}"></label>
    <label>${t('watchPriority')} <select name="threshold">${opts([1,2,3].map(n=>[n,t('watchLevel'+n)]),w.threshold||1)}</select></label>
    <small>${t('watchLevels')}</small>
    <label class="watchToggle"><input name="reviews" type="checkbox" ${w.reviews?'checked':''}>${t('watchReviews')}</label>
    <label class="watchToggle"><input type="checkbox" name="autoReact" ${w.autoReact===false?'':'checked'}><span>${t('watchAutoReact')}</span></label>
    <input name="instructions" maxlength="400" placeholder="${t('watchInstructions')}" value="${esc(w.instructions||'')}">
    <small role="alert"></small><button>${t('save')}</button></form>`)
  const form=dialog.querySelector('form')
  const {kind,target,rule,word,label,owner,mins,autoReact,instructions,threshold,reviews}=form.elements
  form.onchange=()=>{
    target.type=kind.value==='url'?'url':'text'
    target.placeholder=t('watchHint'+kind.value)
    reviews.parentElement.hidden=kind.value!=='github'
    rule.hidden=kind.value==='timer'
    word.required=!rule.hidden && ['appears','vanishes'].includes(rule.value)
    word.hidden=!word.required
    instructions.hidden=!autoReact.checked
  }
  form.onchange()
  form.onsubmit=async e=>{
    e.preventDefault()
    if(!label.value.trim()||!target.value.trim()||(word.required&&!word.value.trim())||
      (kind.value==='url'&&!/^https?:\/\//i.test(target.value))||
      (kind.value==='github'&&!validRepo(target.value.trim()))||
      (kind.value==='file'&&(!byID(owner.value).workspace || target.value.split('/').includes('..') || target.value.startsWith('/')))){
      form.querySelector('small[role=alert]').textContent=t('watchInvalid')
      return
    }
    const targetChanged = w.id && (w.kind !== kind.value || w.target !== target.value.trim() || w.rule !== rule.value || (w.keyword || '') !== (word.hidden ? '' : word.value.trim()))
    const spec={id:w.id||newID(),name:label.value.trim(),botId:owner.value,kind:kind.value,target:target.value.trim(),
      keyword:word.hidden?'':word.value.trim(),rule:rule.value,intervalMinutes:Number(mins.value),
      threshold:Number(threshold.value),reviews:kind.value==='github'&&reviews.checked,
      autoReact:Boolean(autoReact.checked),instructions:autoReact.checked?instructions.value.trim().slice(0,400):'',
      active:w.active!==false,created:w.created||Date.now(),
      lastSummary:targetChanged?'':(w.lastSummary||''),lastCheck:targetChanged?null:(w.lastCheck||null)}
    if(spec.kind==='github' && spec.active){
      const status=form.querySelector('small[role=alert]'), submit=form.querySelector('button')
      if(submit.disabled)return
      submit.disabled=true
      status.textContent=t('gh_repository')
      const check=await callNativeTool('github',{action:'repository',repo:spec.target},'',spec.botId)
      submit.disabled=false
      if(!dialog.open || target.value.trim()!==spec.target || kind.value!==spec.kind || owner.value!==spec.botId)return
      if(!check?.ok){
        status.textContent=check?.verifiedAlternative
          ? t('ghAlternative').replace('{repo}',check.verifiedAlternative).replace('{login}',check.authenticatedAs)
          : t(check?.error||'githubUnavailable')
        if(check?.verifiedAlternative)target.value=check.verifiedAlternative
        return
      }
    }
    if(w.id)Object.assign(w,spec)
    else state.watchers.push(spec)
    save()
    dialog.close()
    refreshInbox()
  }
}
function openTribeForm(id) {
  state.tribes ??= []
  const existing = id ? state.tribes.find((tr) => tr.id === id) : null
  let color = clamp(Number(existing?.color) || 0, 0, TRIBE_PALETTES.length - 1)
  let emblem = clamp(Number(existing?.icon) || 0, 0, TRIBE_EMBLEMS.length - 1)
  const picked = new Set(existing?.members || [])
  const swatches = TRIBE_PALETTES.map(
    (_, i) => `<button type="button" class="tribeSwatch c${i} ${i === color ? 'active' : ''}" data-color="${i}" aria-label="${esc(t('tribeColor'))} ${i + 1}"></button>`,
  ).join('')
  const emblems = TRIBE_EMBLEMS.map(
    (d, i) => `<button type="button" class="tribeEmblemBtn ${i === emblem ? 'active' : ''}" data-emblem="${i}" aria-label="${esc(t('tribeColor'))} ${i + 1}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg></button>`,
  ).join('')
  const membersHTML = state.bots
    .map((b) => {
      const other = botTribe(b.id)
      const note = other && other.id !== existing?.id ? `<small>${esc(t('tribeOther').replace('{name}', other.name))}</small>` : ''
      const on = picked.has(b.id)
      return `<label class="tribePickRow ${on ? 'on' : ''}">
       <input type="checkbox" name="member" value="${esc(b.id)}" ${on ? 'checked' : ''}>
       ${thumbnail(b)}
       <span class="tribePickMeta"><strong>${esc(b.name)}</strong>${note}</span>
      </label>`
    })
    .join('')
  const dialog = openSheet(
    t(existing ? 'tribeEdit' : 'tribeNew'),
    `<form class="stack tribeForm">
     <div class="tribePreviewBox">
      <div id="tribePreviewThumb" class="tribePreviewThumb"></div>
      <div class="tribePreviewCopy"><strong id="tribePreviewName"></strong><small id="tribePreviewCount"></small></div>
     </div>
     <input required maxlength="28" name="name" placeholder="${esc(t('tribeNameHint'))}" value="${esc(existing?.name || '')}">
     <div class="tribeStyleBlock">
      <span class="capLabel">${esc(t('tribeColor'))}</span>
      <div class="tribeSwatchRow">${swatches}</div>
      <div class="tribeEmblemRow">${emblems}</div>
     </div>
     <div class="tribeMembersBlock">
      <span class="capLabel">${esc(t('tribeMembers'))}</span>
      <div class="tribePickList">${membersHTML}</div>
     </div>
     <div class="tribeFormFoot">
      ${existing ? `<button type="button" class="danger tribeDelBtn">${esc(t('deleteTribe'))}</button>` : '<span></span>'}
      <button type="submit" class="primary">${esc(t('save'))}</button>
     </div>
    </form>`,
  )
  const form = dialog.querySelector('form')
  const nameInput = form.elements.name
  const previewThumb = dialog.querySelector('#tribePreviewThumb')
  const previewName = dialog.querySelector('#tribePreviewName')
  const previewCount = dialog.querySelector('#tribePreviewCount')
  const syncPreview = () => {
    const label = nameInput.value.trim() || t('tribeNew')
    const count = form.querySelectorAll('input[name="member"]:checked').length
    previewThumb.innerHTML = tribeArt({ name: label, color, icon: emblem })
    previewName.textContent = label
    previewName.className = `tribePreviewTitle tribeColor_${color}`
    previewCount.textContent = tribeCountLabel(count)
  }
  syncPreview()
  nameInput.oninput = syncPreview
  form.addEventListener('click', (e) => {
    const sw = e.target.closest('[data-color]')
    if (sw) {
      color = Number(sw.dataset.color) || 0
      form.querySelectorAll('[data-color]').forEach((el) => el.classList.toggle('active', el === sw))
      syncPreview()
      return
    }
    const em = e.target.closest('[data-emblem]')
    if (em) {
      emblem = Number(em.dataset.emblem) || 0
      form.querySelectorAll('[data-emblem]').forEach((el) => el.classList.toggle('active', el === em))
      syncPreview()
      return
    }
    if (e.target.closest('.tribeDelBtn') && existing) {
      state.tribes = state.tribes.filter((tr) => tr.id !== existing.id)
      save()
      dialog.close()
      refreshInbox()
    }
  })
  form.addEventListener('change', (e) => {
    if (e.target.name === 'member') {
      e.target.closest('.tribePickRow')?.classList.toggle('on', e.target.checked)
      syncPreview()
    }
  })
  form.onsubmit = (e) => {
    e.preventDefault()
    const cleanName = nameInput.value.trim().slice(0, 28)
    if (!cleanName) return
    const members = Array.from(form.querySelectorAll('input[name="member"]:checked')).map((el) => el.value)
    const memberSet = new Set(members)
    const tribeId = existing?.id || newID()
    for (const tr of state.tribes) {
      if (tr.id !== tribeId && Array.isArray(tr.members)) {
        tr.members = tr.members.filter((m) => !memberSet.has(m))
      }
    }
    const spec = {
      id: tribeId,
      name: cleanName,
      color,
      icon: emblem,
      members,
      collapsed: existing ? Boolean(existing.collapsed) : false,
    }
    if (existing) Object.assign(existing, spec)
    else state.tribes.push(spec)
    save()
    dialog.close()
    refreshInbox()
  }
}
function wireSidebarDrag(strip) {
  if (!strip || strip._dragWired) return
  strip._dragWired = true
  let dragState = null

  const clearIndicators = () => {
    strip.classList.remove('isDragging', 'draggingFromTribe')
    strip.querySelectorAll('.draggingItem,.dropBefore,.dropAfter,.dropInto,.activeDrop').forEach((el) => {
      el.classList.remove('draggingItem', 'dropBefore', 'dropAfter', 'dropInto', 'activeDrop')
    })
  }

  const resolveDrop = (clientX, clientY) => {
    if (!dragState) return null
    const draggedId = dragState.id
    const hit = document.elementFromPoint(clientX, clientY)
    if (!hit || !strip.contains(hit)) return null
    if (dragState.kind === 'favorite') {
      const targetRow = hit.closest('.favorites .personRow.pinned')
      if (!targetRow || targetRow.dataset.thread === draggedId) return null
      const targetId = targetRow.dataset.thread
      const rect = targetRow.getBoundingClientRect()
      const after = clientX > rect.left + rect.width / 2
      return { el: targetRow, mode: after ? 'dropAfter' : 'dropBefore', apply: () => reorderFavorite(draggedId, targetId, after) }
    }
    if (dragState.kind === 'tribe') {
      const targetGroup = hit.closest('.tribeGroup')
      if (!targetGroup || targetGroup.dataset.tribe === draggedId) return null
      const targetId = targetGroup.dataset.tribe
      const rect = targetGroup.getBoundingClientRect()
      const compact = matchMedia('(max-width:760px)').matches
      const after = compact ? clientX > rect.left + rect.width / 2 : clientY > rect.top + rect.height / 2
      return { el: targetGroup, mode: after ? 'dropAfter' : 'dropBefore', apply: () => reorderTribe(draggedId, targetId, after) }
    }
    if (dragState.kind === 'row') {
      const isSolo = !draggedId.includes('_')
      if (isSolo) {
        const memberRow = hit.closest('.tribeMembers .personRow')
        if (memberRow && memberRow.dataset.thread !== draggedId) {
          const group = memberRow.closest('.tribeGroup')
          const tribeId = group.dataset.tribe
          const beforeId = memberRow.dataset.thread
          const rect = memberRow.getBoundingClientRect()
          const after = clientY > rect.top + rect.height / 2
          return {
            el: memberRow,
            mode: after ? 'dropAfter' : 'dropBefore',
            group,
            apply: () => moveChatItem(draggedId, { kind: 'tribe', tribeId, beforeId, after }),
          }
        }
        const tribeHead = hit.closest('.tribeHead')
        const tribeBody = hit.closest('.tribeMembers')
        const group = (tribeHead || tribeBody)?.closest('.tribeGroup')
        if (group) {
          const tribeId = group.dataset.tribe
          return {
            el: group,
            mode: 'dropInto',
            apply: () => moveChatItem(draggedId, { kind: 'tribe', tribeId }),
          }
        }
      }
      const ungroupedRow = hit.closest('.ungroupedList .personRow')
      if (ungroupedRow && ungroupedRow.dataset.thread !== draggedId) {
        const beforeKey = ungroupedRow.dataset.thread
        const rect = ungroupedRow.getBoundingClientRect()
        const compact = matchMedia('(max-width:760px)').matches
        const after = compact ? clientX > rect.left + rect.width / 2 : clientY > rect.top + rect.height / 2
        return {
          el: ungroupedRow,
          mode: after ? 'dropAfter' : 'dropBefore',
          apply: () => moveChatItem(draggedId, { kind: 'ungrouped', beforeKey, after }),
        }
      }
      const dropZone = hit.closest('.ungroupedDropZone')
      if (dropZone || (dragState.fromTribe && !hit.closest('.tribeGroup') && !hit.closest('.favorites'))) {
        const zone = strip.querySelector('.ungroupedDropZone')
        return {
          el: zone || strip,
          mode: zone ? 'activeDrop' : null,
          apply: () => moveChatItem(draggedId, { kind: 'ungrouped' }),
        }
      }
    }
    return null
  }

  const onMove = (e) => {
    if (!dragState) return
    const dist = Math.hypot(e.clientX - dragState.startX, e.clientY - dragState.startY)
    if (!dragState.active) {
      if (dist < 6) return
      dragState.active = true
      dragState.sourceEl.classList.add('draggingItem')
      strip.classList.add('isDragging')
      if (dragState.fromTribe) strip.classList.add('draggingFromTribe')
      const ghost = document.createElement('div')
      ghost.className = 'sidebarDragGhost'
      ghost.textContent = dragState.label
      document.body.append(ghost)
      dragState.ghost = ghost
    }
    if (dragState.ghost) {
      dragState.ghost.style.transform = `translate(${Math.round(e.clientX + 12)}px, ${Math.round(e.clientY - 14)}px)`
    }
    clearIndicators()
    dragState.sourceEl.classList.add('draggingItem')
    strip.classList.add('isDragging')
    if (dragState.fromTribe) strip.classList.add('draggingFromTribe')
    const drop = resolveDrop(e.clientX, e.clientY)
    dragState.drop = drop
    if (drop) {
      if (drop.mode) drop.el.classList.add(drop.mode)
      if (drop.group) drop.group.classList.add('dropInto')
    }
  }

  const finish = (commit) => {
    if (!dragState) return
    const current = dragState
    dragState = null
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerup', onUp)
    window.removeEventListener('pointercancel', onCancel)
    current.ghost?.remove()
    clearIndicators()
    if (!current.active) return
    const swallowClick = (ev) => {
      ev.preventDefault()
      ev.stopPropagation()
    }
    window.addEventListener('click', swallowClick, { capture: true, once: true })
    setTimeout(() => window.removeEventListener('click', swallowClick, { capture: true }), 80)
    if (commit && current.drop?.apply()) {
      save()
      refreshInbox()
    }
  }

  const onUp = () => finish(true)
  const onCancel = () => finish(false)

  strip.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || showArchived || searchText.trim()) return
    if (e.target.closest('.rowMiniBtn, .include, .tribeEditBtn')) return
    const pinnedRow = e.target.closest('.favorites .personRow.pinned')
    const tribeHead = e.target.closest('.tribeHead')
    const normalRow = e.target.closest('.personRow:not(.pinned)')
    if (pinnedRow) {
      dragState = {
        kind: 'favorite',
        id: pinnedRow.dataset.thread,
        sourceEl: pinnedRow,
        label: pinnedRow.querySelector('.personCopy')?.firstChild?.textContent || '',
        fromTribe: false,
        startX: e.clientX,
        startY: e.clientY,
        active: false,
        drop: null,
        ghost: null,
      }
    } else if (tribeHead) {
      const group = tribeHead.closest('.tribeGroup')
      if (!group) return
      dragState = {
        kind: 'tribe',
        id: group.dataset.tribe,
        sourceEl: group,
        label: group.querySelector('.tribeName')?.textContent || '',
        fromTribe: false,
        startX: e.clientX,
        startY: e.clientY,
        active: false,
        drop: null,
        ghost: null,
      }
    } else if (normalRow) {
      dragState = {
        kind: 'row',
        id: normalRow.dataset.thread,
        sourceEl: normalRow,
        label: normalRow.querySelector('.personCopy')?.firstChild?.textContent || '',
        fromTribe: Boolean(normalRow.closest('.tribeMembers')),
        startX: e.clientX,
        startY: e.clientY,
        active: false,
        drop: null,
        ghost: null,
      }
    } else {
      return
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onCancel)
  })
}
