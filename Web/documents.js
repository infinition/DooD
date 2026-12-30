function documentRequest(bot, operation, root = 0, text = '', recipients = []) {
  if (!bridge) return Promise.resolve({ ok: false })
  return new Promise((resolve) => {
    const id = newID()
    pendingTools.set(id, (result) => {
      pendingTools.delete(id)
      resolve(result)
    })
    post('documents', JSON.stringify({ id, bot: bot.id, operation, root, text, recipients }))
  })
}

function documentProvider(bot) {
  const cfg = resolveProviderForBot(bot)
  const key = JSON.stringify([cfg.id, cfg.baseURL, cfg.model])
  let local = false,
    host = ''
  try {
    host = new URL(cfg.baseURL).host
    local =
      cfg.authMode === 'local' && ['localhost', '127.0.0.1', '[::1]'].includes(new URL(cfg.baseURL).hostname)
  } catch {}
  const label = [cfg.label, cfg.model].filter(Boolean).join(' · ')
  const allowed = local || bot.documentConsent === key
  const mode = allowed ? 'always' : bot.documentConsent === 'deny:' + key ? 'never' : 'ask'
  return { local, key, label, host, allowed, mode }
}

function documentIntent(text) {
  return /\b(?:pdf|docs?|documents?|factures?|devis|tutos?|tutoriels?|archives?|contrats?|re[cç]us?|tickets?|dossiers?|livres?|bouquins?|guides?|manuels?|cours|fiches?|rapports?|invoices?|receipts?|agreements?|manuals?|tutorials?|library|transcript|files?|videos?|notes?)\b|biblioth[eè]que|vidéo|dans mes|d.après mes|my (?:records|papers)|\b[A-Z]{2,6}[-_]?\d{3,}/i.test(
    text,
  )
}

function personalDocumentRequest(text) {
  return (
    /^\s*\/docs?\b/i.test(text) ||
    /\b(?:mes|ma|mon|nos|notre|my|our)\s+(?:propres?\s+|own\s+)?(?:pdfs?|docs?|documents?|archives?|notes?|factures?|devis|contrats?|fichiers?|tutos?|dossiers?|livres?|bouquins?|guides?|manuels?|cours|fiches?|rapports?|biblioth[eè]que|vid[eé]os?|invoices?|receipts?|library|files?|contracts?|folder|records?|papers?)\b/i.test(
      text,
    ) ||
    /\b(?:dans|in|via|search|cherche|fouille)\s+(?:(?:les?|la|the)\s+)?(?:biblioth[eè]que|library|rag|pdfs?|docs?)\b/i.test(
      text,
    )
  )
}
function localDocumentRoute(request) {
  if (!bridge || request.kind === 'mission' || !personalDocumentRequest(request.text)) return false
  const bot = byID(request.members[0])
  return (
    request.members.length !== 1 ||
    !bot?.libraryRoot ||
    !documentProvider(bot).allowed ||
    !isLiveAI(bot) ||
    bot.documentAuto === false ||
    /^\s*\/docs?\b/i.test(request.text) ||
    continuity.sensitive(request.text)
  )
}

// Raw passages and pending choices stay in this view. A choice never holds the chat queue open.
const localExcerpts = new Map()
const documentOffers = new Map()
function documentChoice(bot, provider, mode, applyAll = false) {
  const targets = applyAll
    ? (state.bots || []).filter((b) => b.libraryRoot && documentProvider(b).key === provider.key)
    : [bot]
  for (const target of targets) {
    if (mode === 'ask') delete target.documentConsent
    else target.documentConsent = mode === 'always' ? provider.key : 'deny:' + provider.key
    documentOffers.delete(target.id)
  }
  save()
}
function canOfferDocuments(bot, request) {
  return (
    bot?.libraryRoot &&
    request.members.length === 1 &&
    request.members[0] === bot.id &&
    isLiveAI(bot) &&
    bot.documentAuto !== false &&
    !/^\s*\/docs?\b/i.test(request.text) &&
    !continuity.sensitive(request.text) &&
    documentProvider(bot).mode === 'ask'
  )
}
function currentDocumentOffer(threadKey, id) {
  const offer = documentOffers.get(threadKey)
  const bot = byID(threadKey)
  const lines = state.threads[threadKey]?.lines
  if (
    !offer ||
    offer.id !== id ||
    !localExcerpts.has(id) ||
    !canOfferDocuments(bot, offer.request) ||
    documentProvider(bot).key !== offer.key ||
    !lines?.some((l) => l.resultID === id) ||
    lines.findLast((l) => l.mine)?.at !== offer.request.created
  )
    return null
  return offer
}
function documentOfferHTML(line, hits) {
  const offer = currentDocumentOffer(threadId(), line.resultID)
  if (!offer) return ''
  const bot = byID(threadId())
  const provider = documentProvider(bot)
  const multiLibrary = (state.bots || []).filter((b) => b.libraryRoot && documentProvider(b).key === provider.key).length > 1
  const options = multiLibrary ? ['once', 'always', 'alwaysAll', 'never'] : ['once', 'always', 'never']
  return `<section class="docPrompt" aria-label="${esc(t('docPromptTitle'))}">
    <div class="docPromptHead">${thumbnail(bot)}<strong>${esc(t('docPromptTitle'))}</strong>${ib('close', 'docDismiss:' + offer.id)}</div>
    <div class="docDestination">${esc(provider.label)}<small>${esc(provider.host)}</small></div>
    <p>${esc(t('docPromptBody').replace('{name}', () => bot.name))}</p>
    <details><summary>${t('docPreview')}</summary>${hits.map((h) => `<div><b>${esc(h.name + ' · ' + h.locator)}</b><p>${esc((h.before || '') + h.text + (h.after || ''))}</p></div>`).join('')}</details>
    <div class="docPromptOps">${options
      .map((mode) => {
        const key = 'doc' + mode[0].toUpperCase() + mode.slice(1)
        return btn('docDecision:' + mode + ':' + offer.id, t(key), key, mode === 'once' ? 'primary' : '')
      })
      .join('')}</div>
  </section>`
}
async function resolveDocumentChoice(threadKey, id, mode) {
  if (!['once', 'always', 'alwaysAll', 'never', 'dismiss'].includes(mode)) return
  const offer = currentDocumentOffer(threadKey, id)
  if (!offer) return
  documentOffers.delete(threadKey)
  const bot = byID(threadKey)
  if (mode === 'always' || mode === 'never') documentChoice(bot, documentProvider(bot), mode)
  else if (mode === 'alwaysAll') documentChoice(bot, documentProvider(bot), 'always', true)
  if (page === 'chat' && threadId() === threadKey) refreshInbox()
  if (mode === 'never' || mode === 'dismiss') return
  await runLiveConversation(offer.request, threadKey, { ...offer, mode: mode === 'alwaysAll' ? 'always' : mode })
}
function documentGrantValid(grant, bot) {
  if (
    !bot?.libraryRoot ||
    bot.id !== grant.request.members[0] ||
    !isLiveAI(bot) ||
    bot.documentAuto === false
  )
    return false
  const provider = documentProvider(bot)
  return provider.key === grant.key && provider.mode === (grant.mode === 'always' ? 'always' : 'ask')
}
async function approvedDocumentHits(grant, bot, th, run) {
  const cached = localExcerpts.get(grant.id)
  const prompt = th.lines.find((l) => l.resultID === grant.id)
  if (!cached || !prompt || !documentGrantValid(grant, bot)) return null
  // Recheck the index because files or folder rights can change while the card is visible.
  const result = await documentRequest(bot, 'search', 0, grant.request.text, grant.request.members)
  const hits = result.hits?.slice(0, 3)
  if (
    run.cancelled ||
    !result.ok ||
    !hits?.length ||
    hits.length !== cached.length ||
    !documentGrantValid(grant, byID(bot.id)) ||
    !localExcerpts.has(grant.id) ||
    hits.some((h, i) =>
      ['doc', 'locator', 'name', 'text', 'before', 'after'].some((k) => h[k] !== cached[i][k]),
    )
  )
    return null
  localExcerpts.delete(grant.id)
  Object.assign(prompt, {
    kind: 'sources',
    text: t('docSources'),
    sources: hits.map(({ doc, name, locator }) => ({ doc, name, locator })),
  })
  delete prompt.resultID
  save()
  return hits.map(({ name, locator, text, before, after, doc }) => ({
    name,
    locator,
    text,
    before,
    after,
    doc,
  }))
}
async function localDocumentReply(request, threadObj, run) {
  const members = request.members
  const bot = byID(members[0])
  const text = request.text.replace(/^\s*\/docs?\s*/i, '').trim()
  const mine = threadObj.lines.findLast(
    (l) => l.mine && l.text === request.text && (!request.created || l.at === request.created),
  )
  if (mine) mine.noRecall = true
  const destination = canOfferDocuments(bot, request) ? documentProvider(bot).key : null
  const result = bot && text ? await documentRequest(bot, 'search', 0, text, members) : { ok: false }
  if (run.cancelled) return
  const id = newID()
  const hits = result.hits?.slice(0, 3) || []
  if (hits.length) {
    localExcerpts.set(id, hits)
    if (
      destination &&
      mine &&
      canOfferDocuments(byID(bot.id), request) &&
      documentProvider(byID(bot.id)).key === destination
    ) {
      documentOffers.set(bot.id, {
        id,
        key: destination,
        request: { kind: 'conversation', text, members: [bot.id], created: mine.at },
      })
    }
    if (localExcerpts.size > 24) localExcerpts.delete(localExcerpts.keys().next().value)
  }
  const status = !result.ok
    ? 'docError'
    : hits.length
      ? 'docOnDevice'
      : members.length > 1
        ? 'docGroupEmpty'
        : 'docEmpty'
  threadObj.lines.push({
    activity: true,
    kind: 'localLibrary',
    resultID: id,
    text: t(status),
    at: Date.now(),
    noRecall: true,
  })
  save()
}
function localDocumentHTML(line) {
  const hits = localExcerpts.get(line.resultID) || []
  const offer = documentOfferHTML(line, hits)
  if (offer) return offer
  return `<section class="localDocs"><strong>${esc(line.text)}</strong>${hits
    .map(
      (h) =>
        `<div>${btn('source:' + Number(h.doc) + '~' + encodeURIComponent(h.locator||''), esc(h.name + ' · ' + h.locator), 'docReveal', 'chipBtn')}<p>${esc(h.text)}</p></div>`,
    )
    .join(
      '',
    )}${!hits.length && line.text === t('docOnDevice') ? `<small>${t('docTransient')}</small>` : ''}</section>`
}

function mergeTurnSources(threadObj, hits) {
  const lines = threadObj.lines || []
  const lastMineIdx = lines.findLastIndex((l) => l.mine)
  const incoming = hits.map(({ doc, name, locator }) => ({ doc, name, locator }))
  let existing = null
  for (let i = lines.length - 1; i > lastMineIdx; i--) {
    if (lines[i].activity && lines[i].kind === 'sources') {
      existing = lines[i]
      break
    }
  }
  const seen = new Set()
  const merged = []
  for (const s of [...(existing?.sources || []), ...incoming]) {
    const k = `${Number(s.doc)}:${s.locator || ''}`
    if (seen.has(k)) continue
    seen.add(k)
    merged.push(s)
  }
  if (existing) {
    existing.sources = merged
    existing.at = Date.now()
  } else if (merged.length) {
    lines.push({
      activity: true,
      kind: 'sources',
      at: Date.now(),
      text: t('docSources'),
      sources: merged,
    })
  }
}

function moveTurnSourcesAfterReply(threadObj) {
  const lines = threadObj?.lines
  if (!Array.isArray(lines) || !lines.length) return
  const lastMineIdx = lines.findLastIndex((l) => l.mine)
  const idx = lines.findIndex((l, i) => i > lastMineIdx && l.activity && l.kind === 'sources')
  if (idx < 0 || idx === lines.length - 1) return
  const [srcLine] = lines.splice(idx, 1)
  lines.push(srcLine)
}

async function retrieveDocuments(bot, query, threadObj, threadKey, opts = {}) {
  if (!bot.libraryRoot || threadKey !== bot.id || !documentProvider(bot).allowed) return { ok: false }
  const maxHits = clamp(Number(opts.limit) || 3, 1, 5)
  const fileFilter = String(opts.file || '').trim()
  const payload =
    fileFilter || opts.limit
      ? JSON.stringify({ query, ...(fileFilter ? { file: fileFilter } : {}), limit: maxHits })
      : query
  const result = await documentRequest(bot, 'search', 0, payload)
  if (!result.ok || !result.hits?.length) return result
  const hits = result.hits
    .slice(0, maxHits)
    .map(({ name, locator, text, before, after, doc }) => ({ name, locator, text, before, after, doc }))
  if (!byID(bot.id)?.libraryRoot || !documentProvider(byID(bot.id)).allowed) return { ok: false }
  mergeTurnSources(threadObj, hits)
  save()
  if (page === 'chat' && threadId() === threadKey) refreshInbox()
  return { ok: true, hits }
}

async function openDocuments(bot) {
  if (!bot) return
  const dialog = openSheet(
    t('docTitle') + ' · ' + bot.name,
    `<div class="docBody">
    <small>${t('docIntro')}</small>
    <div class="docList"></div>
    <button class="docAdd" type="button">${icon('add')}${t('docAdd')}</button>
    <form><input type="search" required maxlength="600" placeholder="${t('docSearch')}"><button>${t('docFind')}</button></form>
    <div class="docResults" aria-live="polite"></div>
    <div class="docOptions"></div>
    <details><summary>${t('docMedia')}</summary><small>${t('docMediaHelp')}</small><button type="button" class="docModel"></button></details>
    <small role="alert"></small>
  </div>`,
  )
  dialog.classList.add('docSheet')
  const el = (k) => dialog.querySelector(k)
  const provider = documentProvider(bot)
  const multiLibrary = (state.bots || []).filter((b) => b.libraryRoot && documentProvider(b).key === provider.key).length > 1
  const access = provider.local
    ? `<small>${t('docLocal')}</small>`
    : `<label class="docPolicy"><span>${t('docPolicy')}<small>${esc(provider.label)} · ${esc(provider.host)}</small></span>
    <select class="docConsent">${['ask', 'always', 'never'].map((m, i) => `<option value="${m}" ${m === provider.mode ? 'selected' : ''}>${t(['docAsk', 'docAlways', 'docNever'][i])}</option>`).join('')}</select></label>${multiLibrary ? `<button type="button" class="docApplyAll chipBtn">${t('docApplyAll')}</button>` : ''}`
  el('.docOptions').innerHTML =
    `<label><input type="checkbox" class="docAuto" ${bot.documentAuto !== false ? 'checked' : ''}>${t('docAuto')}</label>${access}<small>${t('docPrivacy')}</small>`
  el('.docAuto').onchange = (e) => {
    bot.documentAuto = e.target.checked
    save()
  }
  if (el('.docConsent'))
    el('.docConsent').onchange = (e) => {
      const target = byID(bot.id)
      if (!target || documentProvider(target).key !== provider.key) return dialog.close()
      documentChoice(target, provider, e.target.value)
      if (page === 'chat') refreshInbox()
    }
  if (el('.docApplyAll'))
    el('.docApplyAll').onclick = () => {
      const target = byID(bot.id)
      const mode = el('.docConsent')?.value || provider.mode
      if (!target || documentProvider(target).key !== provider.key) return dialog.close()
      documentChoice(target, provider, mode, true)
      if (typeof toast === 'function') toast(t('docAppliedAll'))
      if (page === 'chat') refreshInbox()
    }
  let timer,
    seq = 0
  const onChange = () => {
    if (dialog.open && !dialog.querySelector('[data-sync]:disabled')) {
      el('.docResults').innerHTML = ''
      update()
    }
  }
  window.addEventListener('documentsChanged', onChange)
  dialog.addEventListener('close', () => {
    clearTimeout(timer)
    window.removeEventListener('documentsChanged', onChange)
  })
  async function update(operation = 'status', id = 0) {
    clearTimeout(timer)
    const ticket = ++seq
    el('[role=alert]').textContent = ''
    const result = await documentRequest(bot, operation, id)
    if (ticket !== seq) return
    if (result.cancelled) return update()
    if (!result.ok) {
      el('[role=alert]').textContent = t('docError')
      return
    }
    const folders = result.folders || []
    if (Array.isArray(result.topics)) {
      window.libraryTopicsByBot ??= {}
      window.libraryTopicsByBot[bot.id] = result.topics
    }
    if (Boolean(bot.libraryRoot) !== Boolean(folders.length)) {
      bot.libraryRoot = folders.length > 0
      if (!folders.length) delete bot.documentConsent
      save()
    }
    if (!dialog.open) return
    el('.docModel').textContent = result.model || t('docModel')
    el('.docList').innerHTML = folders
      .map((f) => {
        return `<article>${folderProgress(f)}
      ${fileControls(f)}
      <label class="docSync"><input type="checkbox" data-sync="${f.id}" ${f.automatic ? 'checked' : ''}>${t('docSync')}</label>
      <div>${f.running ? '' : `<button data-update="${f.id}">${t('docUpdate')}</button>`}<button data-remove="${f.id}">${t('docRemove')}</button></div></article>`
      })
      .join('')
    wireFiles(
      dialog,
      folders.map((f) => [bot, f]),
    )
    for (const input of dialog.querySelectorAll('[data-sync]'))
      input.onchange = async () => {
        input.disabled = true
        await update(input.checked ? 'enable' : 'disable', Number(input.dataset.sync))
        if (input.isConnected) {
          input.disabled = false
          input.checked = !input.checked
        }
      }
    for (const button of dialog.querySelectorAll('[data-update]'))
      button.onclick = () => update('refresh', Number(button.dataset.update))
    for (const button of dialog.querySelectorAll('[data-remove]'))
      button.onclick = () => {
        clearTimeout(timer)
        const ask = openSheet(
          t('docRemove'),
          `<small>${t('docRemoveHelp')}</small><form><button>${t('docRemove')}</button></form>`,
        )
        ask.querySelector('form').onsubmit = (e) => {
          e.preventDefault()
          ask.close('ok')
        }
        ask.onclose = () => {
          localExcerpts.clear()
          el('.docResults').innerHTML = ''
          update(ask.returnValue === 'ok' ? 'remove' : 'status', Number(button.dataset.remove))
        }
      }
    if (folders.some((f) => f.running)) timer = setTimeout(() => update(), 1400)
  }
  el('.docAdd').onclick = () => update('add')
  el('.docModel').onclick = () => update('model')
  el('form').onsubmit = async (e) => {
    e.preventDefault()
    const result = await documentRequest(bot, 'search', 0, el('input[type=search]').value)
    el('.docResults').innerHTML = result.hits?.length
      ? result.hits
          .map(
            (h) =>
              `<article><button data-source="${h.doc}" data-location="${esc(h.locator)}">${esc(h.name + ' ' + h.locator)}</button><small>${esc(h.text.slice(0, 320))}</small></article>`,
          )
          .join('')
      : `<small>${t(result.ok ? 'docEmpty' : 'docError')}</small>`
    for (const b of dialog.querySelectorAll('[data-source]'))
      b.onclick = () => documentRequest(bot, 'reveal', Number(b.dataset.source), b.dataset.location)
  }
  await update()
}

function docNumbers(key, values) {
  return t(key).replace(/\{(\w+)\}/g, (_, k) => Number(values[k] || 0).toLocaleString(state.lang))
}
function folderProgress(f) {
  const title = f.failed ? 'docReview' : f.running ? 'docActive' : f.automatic ? 'docSyncOn' : 'docSyncOff'
  const stage = f.total
    ? docNumbers(f.transcribing?'docTranscribing':'docProcessing', { current: f.processed, total: f.total })
    : f.current
      ? t('docReading')
      : t('docScanning')
  return `<div class="docHeading"><strong>${esc(f.name)}</strong><span>${t(title)}</span></div>
    <small>${docNumbers('docStats', f.counts)}${f.skipped ? ' · ' + docNumbers('docSkipped', { n: f.skipped }) : ''}</small>
    ${
      f.running
        ? `<section class="docWorking"><small>${esc(f.current || '')}</small>
      <progress aria-label="${t('docActive')}" ${f.total ? `max="${f.total}" value="${f.processed}"` : ''}></progress>
      <small>${stage}</small></section>`
        : ''
    }
    ${f.failed ? `<small role="alert">${t('docError')}</small>` : ''}`
}
function docPerson(bot) {
  return `${thumbnail(bot)}<span>${esc(bot.name)}</span>`
}
function fileControls(f) {
  return `<div class="docActions"><button type="button" data-files="${f.id}">${t('docFiles')}</button>
    <button type="button" data-share="${f.id}">${t('docAccessBtn')}</button></div>`
}
function wireFiles(dialog, entries) {
  for (const [bot, folder] of entries) {
    const files = dialog.querySelector(`[data-files="${folder.id}"]`)
    const share = dialog.querySelector(`[data-share="${folder.id}"]`)
    files.onclick = () => openInventory(bot, folder)
    share.onclick = () => chooseDocumentMembers(bot, folder)
  }
}
function chooseDocumentMembers(bot, folder) {
  const chosen = new Set(folder?.members || (bot ? [bot.id] : []))
  const bots = state.bots.slice()
  const dialog = openSheet(
    folder ? t('docAudience') + ' · ' + folder.name : t('docAdd'),
    `<section class="docBody docPick">
    <small>${t('docChoose')}</small>
    <label class="docAll"><input type="checkbox" aria-label="${t('docEvery')}">${t('docAll')}</label>
    <div class="docPeople">${bots.map((b) => `<label class="docPerson"><input type="checkbox" ${chosen.has(b.id) ? 'checked' : ''}>${docPerson(b)}</label>`).join('')}</div>
    <small role="alert"></small><button type="button" class="docAccept">${t(folder ? 'save' : 'docPick')}</button>
    </section>`,
  )
  dialog.classList.add('docSheet')
  const all = dialog.querySelector('.docAll input')
  const boxes = [...dialog.querySelectorAll('.docPeople input')]
  const accept = dialog.querySelector('.docAccept')
  const error = dialog.querySelector('[role=alert]')
  const selected = () => bots.filter((_, i) => boxes[i].checked)
  function change() {
    const n = selected().length
    all.checked = n === bots.length
    all.indeterminate = n > 0 && n < bots.length
    accept.disabled = !n
    error.textContent = !n && folder ? t('docOne') : ''
  }
  all.onchange = () => {
    boxes.forEach((b) => (b.checked = all.checked))
    change()
  }
  boxes.forEach((b) => (b.onchange = change))
  change()
  accept.onclick = async () => {
    const targets = selected()
    if (!targets.length) return
    accept.disabled = true
    const result = await documentRequest(
      folder ? bot : targets[0],
      folder ? 'share' : 'add',
      folder?.id || 0,
      '',
      targets.map((b) => b.id),
    )
    if (!result.ok) {
      change()
      if (!result.cancelled) error.textContent = t('docError')
      return
    }
    const ids = new Set(result.granted || targets.map((b) => b.id))
    for (const b of state.bots) {
      if (!result.granted && !ids.has(b.id)) continue
      if (Boolean(b.libraryRoot) !== ids.has(b.id)) {
        b.libraryRoot = ids.has(b.id)
        delete b.documentConsent
      }
    }
    localExcerpts.clear()
    save()
    dialog.close()
    window.dispatchEvent(new Event('documentsChanged'))
  }
}
function watchDocumentSheet(dialog, update) {
  let timer,
    ticket = 0
  async function refresh() {
    clearTimeout(timer)
    const current = ++ticket
    const valid = () => dialog.open && current === ticket
    if ((await update(valid)) && valid()) timer = setTimeout(refresh, 1400)
  }
  window.addEventListener('documentsChanged', refresh)
  dialog.addEventListener('close', () => {
    clearTimeout(timer)
    window.removeEventListener('documentsChanged', refresh)
  })
  refresh()
  return refresh
}
function openDocumentCenter() {
  const dialog = openSheet(
    t('docCenter'),
    `<div class="docBody">
    <strong>${t('knowledge')}</strong>
    <div class="docMembers">${state.bots.map((bot,i)=>`<button class="docPerson" data-know="${i}">${docPerson(bot)}</button>`).join('')}</div>
    <strong>${t('docTitle')}</strong><small>${t('docSharedInfo')}</small>
    <button class="docAdd" type="button">${icon('add')}${t('docAdd')}</button>
    <div class="docList"></div><small role="alert"></small></div>`,
  )
  dialog.classList.add('docSheet')
  for(const node of dialog.querySelectorAll('[data-know]'))node.onclick=()=>openKnowledge(state.bots[+node.dataset.know])
  dialog.querySelector('.docAdd').onclick = () => chooseDocumentMembers(null, null)
  watchDocumentSheet(dialog, async (valid) => {
    const bots = state.bots.slice()
    const result = await Promise.all(bots.map((b) => documentRequest(b, 'status')))
    if (!valid()) return
    const unique = new Map()
    result.forEach((r, i) => r.folders?.forEach((f) => unique.set(f.id, [bots[i], f])))
    const entries = [...unique.values()]
    dialog.querySelector('[role=alert]').textContent = result.some((r) => !r.ok) ? t('docError') : ''
    dialog.querySelector('.docList').innerHTML =
      entries
        .map(
          ([, f]) => `<article>
      ${folderProgress(f)}
      <div class="docMembers">${bots
        .filter((b) => f.members?.includes(b.id))
        .map((b) => `<span class="docPerson">${docPerson(b)}</span>`)
        .join('')}</div>
      ${fileControls(f)}
      <label class="docSync"><input type="checkbox" data-sync="${f.id}" ${f.automatic ? 'checked' : ''}>${t('docSync')}</label>
      </article>`,
        )
        .join('') || `<small>${t('docSharedEmpty')}</small>`
    wireFiles(dialog, entries)
    for (const [bot, f] of entries) {
      const input = dialog.querySelector(`[data-sync="${f.id}"]`)
      input.onchange = async () => {
        input.disabled = true
        const res = await documentRequest(bot, input.checked ? 'enable' : 'disable', f.id)
        if (res.ok) window.dispatchEvent(new Event('documentsChanged'))
        else {
          input.checked = !input.checked
          input.disabled = false
          dialog.querySelector('[role=alert]').textContent = t('docError')
        }
      }
    }
    return entries.some(([, f]) => f.running)
  })
}
function openInventory(bot, folder) {
  const dialog = openSheet(
    t('docFiles'),
    `<div class="docBody">
    <div class="docDetail"></div>
    <input type="search" aria-label="${t('docByName')}" placeholder="${t('docByName')}" maxlength="180">
    <label><input type="checkbox">${t('docOnlySkipped')}</label>
    <div class="docRows"></div>
    <div class="docPager"><button type="button">${t('docPrev')}</button><small></small><button type="button">${t('docNext')}</button></div>
    <small>${t('docScope')}</small></div>`,
  )
  dialog.classList.add('docSheet')
  const el = (k) => dialog.querySelector(k)
  const rows = el('.docRows'),
    query = el('[type=search]'),
    skipped = el('[type=checkbox]')
  const [prev, next] = dialog.querySelectorAll('.docPager button')
  let offset = 0,
    size = 25,
    debounce
  const refresh = watchDocumentSheet(dialog, async (valid) => {
    const status = await documentRequest(bot, 'status')
    if (!valid()) return
    const f = status.folders?.find((v) => v.id === folder.id)
    if (!f) {
      dialog.close()
      return
    }
    el('.docDetail').innerHTML = folderProgress(f)
    const r = await documentRequest(
      bot,
      'inventory',
      folder.id,
      JSON.stringify({ filter: query.value, skipped: skipped.checked, offset }),
    )
    if (!valid()) return
    if (!r.ok) {
      rows.textContent = t('docError')
      return
    }
    const scroll = rows.scrollTop
    rows.innerHTML =
      r.items
        .map(
          (
            h,
          ) => `<section>${h.skipped ? `<span>${esc(h.path)}</span>` : `<button type="button" title="${t('docReveal')}" data-file="${h.id}">${esc(h.path)}</button>`}
      <small>${h.skipped ? t('docNoText') : docNumbers('docFileStats', h)}</small></section>`,
        )
        .join('') || `<small>${t('docNoFiles')}</small>`
    rows.scrollTop = scroll
    for (const b of rows.querySelectorAll('button'))
      b.onclick = async () => {
        const reply = await documentRequest(bot, 'reveal', Number(b.dataset.file))
        if (!reply.ok) toast(t('docError'))
      }
    offset = r.offset
    size = r.size
    el('.docPager').hidden = !r.total
    prev.disabled = !offset
    next.disabled = offset + r.items.length >= r.total
    el('.docPager small').textContent = docNumbers('docPage', {
      start: offset + 1,
      end: offset + r.items.length,
      total: r.total,
    })
    return f.running
  })
  const go = (n) => {
    offset = n
    rows.scrollTop = 0
    refresh()
  }
  prev.onclick = () => go(offset - size)
  next.onclick = () => go(offset + size)
  query.oninput = () => {
    clearTimeout(debounce)
    debounce = setTimeout(() => go(0), 200)
  }
  skipped.onchange = () => go(0)
  dialog.addEventListener('close', () => clearTimeout(debounce))
}

function openKnowledge(bot) {
  const d=openSheet(t('memory')+' · '+bot.name,`<div class="docBody"><button type="button" class="chipBtn">${t('docTitle')}</button><section class="known"></section></div>`)
  d.classList.add('docSheet')
  d.querySelector('.docBody button').onclick=()=>openDocuments(bot)
  const list=d.querySelector('.known')
  async function load(offset){
    const res=await documentRequest(bot,'knowledge',offset)
    if(!d.open)return
    list.querySelector('button')?.remove()
    if(!res.ok||!res.rows?.length){list.textContent=t(res.ok?'noMemories':'docError');return}
    const date=new Intl.DateTimeFormat(state.lang,{dateStyle:'medium'})
    for(const row of res.rows){
      const item=document.createElement('article')
      const scope=row.scope==='shared'?'memShared':row.scope.startsWith('project:')?'memProject':'memPrivate'
      item.innerHTML=`<small>${esc(t(scope))} · ${esc(date.format(row.updatedAt))}</small><p>${esc(row.content)}</p>`
      list.append(item)
    }
    if(res.more){
      const more=document.createElement('button')
      more.className='chipBtn'
      more.textContent=t('meetMore')
      more.onclick=()=>{more.disabled=true;load(offset+40)}
      list.append(more)
    }
  }
  load(0)
}
