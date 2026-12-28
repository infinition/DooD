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
  let local = false
  try {
    local =
      cfg.authMode === 'local' && ['localhost', '127.0.0.1', '[::1]'].includes(new URL(cfg.baseURL).hostname)
  } catch {}
  return { local, key, label: cfg.model, allowed: local || bot.documentConsent === key }
}

function documentIntent(text) {
  return /\b(?:pdf|documents?|factures?|devis|tutos?|tutoriels?|archives?|contrats?|re[cç]us?|tickets?|dossiers?|invoices?|receipts?|agreements?|manuals?|tutorials?|library|transcript|files?|videos?|notes?)\b|biblioth[eè]que|vidéo|dans mes|d.après mes|my (?:records|papers)|\b[A-Z]{2,6}[-_]?\d{3,}/i.test(
    text,
  )
}

function personalDocumentRequest(text) {
  return /^\s*\/docs?\b/i.test(text) ||
    /\b(?:mes|ma|mon|nos|notre|my|our)\s+(?:propres?\s+|own\s+)?(?:pdfs?|documents?|archives?|notes?|factures?|devis|contrats?|fichiers?|tutos?|dossiers?|biblioth[eè]que|vid[eé]os?|invoices?|receipts?|library|files?|contracts?|folder|records?|papers?)\b/i.test(text) ||
    /\b(?:dans|in|via|search|cherche|fouille)\s+(?:(?:les?|la|the)\s+)?(?:biblioth[eè]que|library|rag|pdfs?)\b/i.test(text)
}
function localDocumentRoute(request) {
  if (!bridge || request.kind === 'mission' || !personalDocumentRequest(request.text)) return false
  const bot = byID(request.members[0])
  return request.members.length !== 1 || !bot?.libraryRoot || !documentProvider(bot).allowed ||
    !isLiveAI(bot) || bot.documentAuto === false || /^\s*\/docs?\b/i.test(request.text) ||
    continuity.sensitive(request.text)
}

// Excerpts are view-only. A later model turn never sees the local result.
const localExcerpts = new Map()
async function localDocumentReply(request, threadObj, run) {
  const members = request.members
  const bot = byID(members[0])
  const text = request.text.replace(/^\s*\/docs?\s*/i, '').trim()
  const mine = threadObj.lines.findLast(l => l.mine && l.text===request.text && (!request.created || l.at===request.created))
  if (mine) mine.noRecall = true
  const result = bot && text ? await documentRequest(bot,'search',0,text,members) : {ok:false}
  if (run.cancelled) return
  const id = newID()
  const hits = result.hits?.slice(0,3) || []
  if (hits.length) {
    localExcerpts.set(id,hits)
    if (localExcerpts.size > 24) localExcerpts.delete(localExcerpts.keys().next().value)
  }
  const status = !result.ok ? 'docError' : hits.length ? 'docOnDevice' : members.length > 1 ? 'docGroupEmpty' : 'docEmpty'
  threadObj.lines.push({activity:true,kind:'localLibrary',resultID:id,text:t(status),at:Date.now(),noRecall:true})
  save()
}
function localDocumentHTML(line) {
  const hits = localExcerpts.get(line.resultID) || []
  return `<section class="localDocs"><strong>${esc(line.text)}</strong>${hits.map(h =>
    `<div>${btn('source:'+Number(h.doc),esc(h.name+' · '+h.locator),'docReveal','chipBtn')}<p>${esc(h.text)}</p></div>`
  ).join('')}${!hits.length && line.text===t('docOnDevice')?`<small>${t('docTransient')}</small>`:''}</section>`
}

async function retrieveDocuments(bot, query, threadObj, threadKey) {
  if (!bot.libraryRoot || threadKey !== bot.id || !documentProvider(bot).allowed) return { ok: false }
  const result = await documentRequest(bot, 'search', 0, query)
  if (!result.ok || !result.hits?.length) return result
  const hits = result.hits
    .slice(0, 3)
    .map(({ name, locator, text, before, after, doc }) => ({ name, locator, text, before, after, doc }))
  if (!byID(bot.id)?.libraryRoot || !documentProvider(byID(bot.id)).allowed) return { ok: false }
  threadObj.lines.push({
    activity: true,
    kind: 'sources',
    at: Date.now(),
    text: t('docSources'),
    sources: hits.map(({ doc, name, locator }) => ({ doc, name, locator })),
  })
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
  const el = (k) => dialog.querySelector(k)
  const provider = documentProvider(bot)
  el('.docOptions').innerHTML =
    `<label><input type="checkbox" class="docAuto" ${bot.documentAuto !== false ? 'checked' : ''}>${t('docAuto')}</label>${provider.local ? `<small>${t('docLocal')}</small>` : `<label><input type="checkbox" class="docConsent" ${provider.allowed ? 'checked' : ''}>${esc(t('docConsent').replace('{model}', provider.label))}</label>`}<small>${t('docPrivacy')}</small>`
  el('.docAuto').onchange = (e) => {
    bot.documentAuto = e.target.checked
    save()
  }
  if (el('.docConsent'))
    el('.docConsent').onchange = (e) => {
      bot.documentConsent = e.target.checked ? provider.key : ''
      save()
    }
  let timer,
    seq = 0
  const onChange = () => {
    if (dialog.open && !dialog.querySelector('[data-sync]:disabled')) update()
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
    if (Boolean(bot.libraryRoot) !== Boolean(folders.length)) {
      bot.libraryRoot = folders.length > 0
      if (!folders.length) delete bot.documentConsent
      save()
    }
    if (!dialog.open) return
    const n = (x) => Number(x || 0).toLocaleString(state.lang)
    el('.docModel').textContent = result.model || t('docModel')
    el('.docList').innerHTML = folders
      .map((f) => {
        const stats = f.running
          ? t('docRunning').replace('{n}', n(f.read)) +
            (f.total ? ' · ' + t('docProcessing').replace('{current}', n(f.processed)).replace('{total}', n(f.total)) : '')
          : t('docStats')
              .replace('{files}', n(f.counts.files))
              .replace('{parts}', n(f.counts.parts))
              .replace('{vectors}', n(f.counts.vectors))
        return `<article><strong>${esc(f.name)}</strong><small>${stats}${f.skipped ? ' · ' + t('docSkipped').replace('{n}', n(f.skipped)) : ''}${f.failed ? ' · ' + t('docError') : ''}</small>
      <label class="docSync"><input type="checkbox" data-sync="${f.id}" ${f.automatic?'checked':''}>${t('docSync')}</label>
      <div>${f.running ? '' : `<button data-update="${f.id}">${t('docUpdate')}</button>`}<button data-remove="${f.id}">${t('docRemove')}</button></div></article>`
      })
      .join('')
    for(const input of dialog.querySelectorAll('[data-sync]'))input.onchange=async()=>{
      input.disabled=true
      await update(input.checked?'enable':'disable',Number(input.dataset.sync))
      if(input.isConnected){input.disabled=false;input.checked=!input.checked}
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
              `<article><button data-source="${h.doc}">${esc(h.name + ' ' + h.locator)}</button><small>${esc(h.text.slice(0, 320))}</small></article>`,
          )
          .join('')
      : `<small>${t(result.ok ? 'docEmpty' : 'docError')}</small>`
    for (const b of dialog.querySelectorAll('[data-source]'))
      b.onclick = () => documentRequest(bot, 'reveal', Number(b.dataset.source))
  }
  await update()
}
