'use strict'

// A session owns only its current messages. No studio history, recall, delegation or tools.
async function sessionReply(bot, messages, run, onText) {
  const resolved = resolveProviderForBot(bot)
  const soul = botSoul(bot)
  const identity = [bot.name, bot.role, soul.identity, soul.style, soul.rules, nimbo.context(bot,nimbo.aboutNimbo(messages.at(-1)?.content),false), t('sessionSystem')]
    .filter(Boolean)
    .join('\n')
  let text = ''
  const result = await callNativeLLM(
    {
      providerId: resolved.id,
      kind: resolved.kind,
      authMode: resolved.authMode,
      baseURL: resolved.baseURL,
      model: resolved.model,
      messages: [{ role: 'system', content: identity }, ...messages.slice(-15)],
      tools: [],
      temperature: soul.temperature,
      reasoning: soul.reasoning,
      maxTokens: resolved.authMode === 'local' ? 4096 : 6144,
    },
    (chunk) => {
      if (!run.cancelled) onText((text += chunk))
    },
    run,
  )
  if (run.cancelled) return ''
  text = (result.text || text).trim()
  if (!text) throw new Error()
  onText(text)
  return text
}

async function compareReplies(bots, question, run, line) {
  const ask = (bot, goal, text) => sessionReply(bot, [{ role: 'user', content: text }], run, line(bot, goal))
  const replies = await Promise.all(bots.map((b) => ask(b, 'sessionOpinion', question)))
  if (run.cancelled) return
  const notes = [question, ...replies.map((s, i) => bots[i].name + '\n' + s)].join('\n\n')
  const critique = await ask(bots[1], 'sessionReview', t('sessionCritique') + '\n' + notes)
  if (run.cancelled) return
  return ask(bots[0], 'sessionResult', t('sessionCombine') + '\n' + notes + '\n' + critique)
}

function openSheet(title, html, modal = true) {
  const dialog = document.createElement('dialog')
  dialog.className = 'sessionSheet'
  dialog.setAttribute('aria-label', title)
  dialog.innerHTML = `<header><strong>${esc(title)}</strong><button class="square" type="button" aria-label="${t('close')}">${icon('close')}</button></header>${html}`
  document.body.append(dialog)
  dialog.querySelector('header button').onclick = () => dialog.close()
  dialog.addEventListener('close', () => dialog.remove(), { once: true })
  if (modal) dialog.showModal()
  else dialog.show()
  return dialog
}

function openSession() {
  const bots = recipients.map(byID).filter(Boolean)
  if (!bots.length) return
  const team = bots.length > 1
  const ready = bots.every((b) => isLiveAI(b))
  const summary = team
    ? t('sessionCost').replace('{n}', new Intl.NumberFormat(state.lang).format(bots.length + 2))
    : t('sessionPrivate')
  const dialog = openSheet(
    t(team ? 'sessionTeam' : 'sessionTemp'),
    `
    <small>${summary} ${t('sessionHint')}</small>
    <div class="sessionNames">${bots.map((b) => `<span>${thumbnail(b)} ${esc(b.name)} · ${esc(resolveProviderForBot(b).model)}</span>`).join('')}</div>
    <div class="sessionLog" role="log"></div>
    <form><textarea rows="2" maxlength="4000" required aria-label="${t('conversation')}" placeholder="${t('sessionAsk')}"></textarea>
    <button class="chipBtn" type="submit">${t(ready ? 'sessionSend' : 'openAISettings')}</button></form>`,
  )
  const input = dialog.querySelector('textarea'),
    form = dialog.querySelector('form'),
    submit = form.querySelector('button'),
    log = dialog.querySelector('.sessionLog')
  let messages = [],
    running
  const line = (bot, label) => {
    const row = document.createElement('article')
    row.innerHTML = `<b>${bot ? thumbnail(bot) + esc(bot.name) : ''} ${label ? t(label) : ''}</b><p></p>`
    log.append(row)
    const p = row.querySelector('p')
    p.textContent = '…'
    return (text) => {
      if (!dialog.open) return
      const end = log.scrollHeight - log.scrollTop - log.clientHeight < 70
      p.textContent = text
      if (end) log.scrollTop = log.scrollHeight
    }
  }
  const stop = () => {
    if (!running) return
    running.cancelled = true
    for (const id of running.requestIds) post('llmCancel', id)
  }
  dialog.onclose = () => {
    stop()
    messages.length = 0
    dialog.replaceChildren()
  }
  input.disabled = !ready
  input.onkeydown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault()
      form.requestSubmit()
    }
  }
  form.onsubmit = async (e) => {
    e.preventDefault()
    if (!ready) {
      dialog.close()
      action('settings')
      return
    }
    if (running) {
      stop()
      return
    }
    const question = input.value.trim()
    if (!question) return
    input.value = ''
    input.disabled = true
    submit.textContent = t('stop')
    const run = (running = { requestIds: new Set(), cancelled: false })
    line(null, '')(question)
    try {
      if (team) await compareReplies(bots, question, run, line)
      else {
        const next = [...messages, { role: 'user', content: question }]
        const text = await sessionReply(bots[0], next, run, line(bots[0], ''))
        if (!run.cancelled) messages = [...next, { role: 'assistant', content: text }].slice(-14)
      }
    } catch {
      if (!run.cancelled) {
        line(null, '')(t('runtimeError'))
        stop()
      }
    } finally {
      running = null
      input.disabled = false
      submit.textContent = t('sessionSend')
      input.focus()
    }
  }
  input.focus()
}

function newProcedure(id, initialTitle = '', initialSteps = '') {
  const bot = byID(id)
  if (!bot) return
  const dialog = openSheet(
    t('skillNew'),
    `<small>${esc(t('skillHint').replace('{name}', bot.name))}</small>
    <form class="stack"><input maxlength="64" required aria-label="${t('skillTitle')}" placeholder="${t('skillTitle')}" value="${esc(initialTitle)}">
    <textarea maxlength="12000" required rows="10" aria-label="${t('skillSteps')}" placeholder="${t('skillSteps')}">${esc(initialSteps)}</textarea>
    <button class="chipBtn" type="submit">${t('skillActivate')}</button></form>`,
  )
  dialog.querySelector('form').onsubmit = (e) => {
    e.preventDefault()
    const name = dialog.querySelector('input').value.trim(),
      steps = dialog.querySelector('textarea').value.trim()
    if (!name || !steps) return
    post('saveProcedure', JSON.stringify({ name, steps, id }))
    dialog.close()
  }
}
window.onProcedureSaved = (raw) => {
  const { slug, id } = JSON.parse(raw)
  const bot = byID(id)
  if (!slug || !bot) return toast(t('failed'))
  bot.procedures = [...new Set([...(bot.procedures || []), slug])]
  save()
  post('refreshSkills')
  toast(t('skillSaved'))
}
function shareFact(id, factId) {
  const fact = memoriesByBot.get(id)?.find((m) => m.id === factId && m.scope !== 'shared')
  if (!fact) return
  const dialog = openSheet(
    t('shareFact'),
    `<p>${esc(fact.content)}</p><small>${t('shareFactHint')}</small>
    <form><select aria-label="${t('timeWho')}">${state.bots
      .filter((b) => b.id !== id)
      .map((b) => `<option value="${esc(b.id)}">${esc(b.name)}</option>`)
      .join('')}<option value="">${t('memoryEveryone')}</option></select>
    <button type="submit" class="chipBtn">${t('shareFact')}</button></form>`,
  )
  dialog.querySelector('form').onsubmit = (e) => {
    e.preventDefault()
    const target = dialog.querySelector('select').value
    if (target && (!byID(target) || target === id)) return
    post(
      'addMemory',
      JSON.stringify({ botId: target || id, content: fact.content, category: byID(id).name, shared: !target }),
    )
    dialog.close()
  }
}
function editMemorySheet(botId, factId) {
  const fact = memoriesByBot.get(botId)?.find((m) => m.id === factId)
  if (!fact) return
  const dialog = openSheet(
    t('editMemory'),
    `<form class="stack"><textarea maxlength="500" rows="4" required>${esc(fact.content)}</textarea>
    <button type="submit" class="chipBtn">${t('save')}</button></form>`,
  )
  dialog.querySelector('form').onsubmit = (e) => {
    e.preventDefault()
    const content = dialog.querySelector('textarea').value.trim()
    if (!content) return
    post('updateMemory', JSON.stringify({ id: factId, botId, content }))
    dialog.close()
  }
}
let activeWorktreeDialog = null
function openWorktreeSheet(botId) {
  const bot = byID(botId)
  if (!bot || !bot.workspace) return
  const dialog = openSheet(
    t('worktreesTitle') + ' · ' + bot.name,
    `<small>${esc(t('worktreesHint'))}</small>
    <div class="wtBody"><small>${t('loadingModels')}</small></div>
    <form class="wtForm">
      <input name="branch" maxlength="64" placeholder="${esc(t('wtBranchPlaceholder'))}">
      <input name="target" maxlength="64" placeholder="${esc(t('wtTargetPlaceholder'))}">
      <button type="submit" class="chipBtn">${t('wtCreate')}</button>
    </form>`,
  )
  activeWorktreeDialog = { dialog, botId }
  dialog.addEventListener('close', () => {
    if (activeWorktreeDialog?.dialog === dialog) activeWorktreeDialog = null
  })
  dialog.querySelector('.wtForm').onsubmit = (e) => {
    e.preventDefault()
    const branch = e.target.branch.value.trim()
    const target = e.target.target.value.trim()
    if (!branch || !target) return
    post('worktreeOp', JSON.stringify({ botId, args: { action: 'create', branch, target } }))
    e.target.reset()
  }
  post('worktreeOp', JSON.stringify({ botId, args: { action: 'list' } }))
}
function renderWorktreeSheet(botId, actionName, result) {
  if (!activeWorktreeDialog || activeWorktreeDialog.botId !== botId) return
  const body = activeWorktreeDialog.dialog.querySelector('.wtBody')
  if (!body) return
  if (actionName === 'review') {
    const dirtyWarn = result.mainDirty ? `<p class="wtWarn">${esc(t('wtMainDirty'))}</p>` : ''
    body.innerHTML = `${dirtyWarn}<pre class="wtPre">${esc([result.status, result.diffStat, result.commits].filter(Boolean).join('\n\n') || t('wtClean'))}</pre>
      <button type="button" class="chipBtn" data-wt-back="1">${t('backToActive')}</button>`
    body.querySelector('[data-wt-back]').onclick = () =>
      post('worktreeOp', JSON.stringify({ botId, args: { action: 'list' } }))
    return
  }
  if (actionName !== 'list') {
    toast(result.ok ? t('wtActionOk') : result.error || t('failed'))
    post('worktreeOp', JSON.stringify({ botId, args: { action: 'list' } }))
    return
  }
  const lines = String(result.stdout || '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
  if (!lines.length) {
    body.innerHTML = `<small>${esc(t('wtEmpty'))}</small>`
    return
  }
  body.innerHTML = lines
    .map((line, idx) => {
      const m = line.match(/^(\S+)\s+[0-9a-f]+\s+\[([^\]]+)\]/)
      const fullPath = m ? m[1] : line.split(/\s+/)[0]
      const branch = m ? m[2] : ''
      const ws = byID(botId)?.workspace || ''
      const rel = ws && fullPath.startsWith(ws + '/') ? fullPath.slice(ws.length + 1) : ''
      const ops =
        idx > 0 && rel && branch
          ? `<div class="wtOps">
              <button type="button" class="chipBtn" data-wt-act="review" data-wt-target="${esc(rel)}">${t('wtReview')}</button>
              <button type="button" class="chipBtn" data-wt-act="merge" data-wt-branch="${esc(branch)}">${t('wtMerge')}</button>
              <button type="button" class="chipBtn danger" data-wt-act="remove" data-wt-target="${esc(rel)}" data-wt-branch="${esc(branch)}">${t('delete')}</button>
            </div>`
          : ''
      return `<div class="wtRow"><code>${esc(branch || fullPath)}</code><small>${esc(rel || fullPath)}</small>${ops}</div>`
    })
    .join('')
  body.querySelectorAll('[data-wt-act]').forEach((b) => {
    b.onclick = () => {
      const act = b.dataset.wtAct
      const args = { action: act }
      if (b.dataset.wtTarget) args.target = b.dataset.wtTarget
      if (b.dataset.wtBranch) args.branch = b.dataset.wtBranch
      if (act === 'remove') args.delete_branch = true
      post('worktreeOp', JSON.stringify({ botId, args }))
    }
  })
}

function editCommonRules() {
  const dialog = openSheet(t('commonRules'), `<form class="stack">
    <small>${t('commonRulesHint')}</small>
    <textarea maxlength="4000" rows="10" aria-label="${t('commonRules')}">${esc(state.commonPrompt || '')}</textarea>
    <button class="chipBtn" type="submit">${t('save')}</button></form>`)
  dialog.querySelector('form').onsubmit = e => {
    e.preventDefault()
    state.commonPrompt = dialog.querySelector('textarea').value.trim().slice(0,4000)
    save()
    dialog.close()
  }
}

function validRepo(value) {
  return /^[a-z0-9][a-z0-9-]{0,38}\/(?!\.{1,2}$)[a-z0-9_.-]{1,100}$/i.test(value)
}
window.showApprovals = items => {
  const panel = document.querySelector('.repositoryRules') || openSheet(t('ghTrust'),'<div class="repositoryRules"></div>').querySelector('.repositoryRules')
  panel.replaceChildren()
  const listWrap = document.createElement('div')
  listWrap.className = 'ghRulesList'
  const itemSet = new Set(items || [])
  if (!items.length) {
    const empty = document.createElement('p')
    empty.className = 'permHint'
    empty.textContent = t('ghEmpty')
    listWrap.append(empty)
  }
  for (const key of items) {
    const [id, repo, level] = key.split('|')
    const row = document.createElement('div')
    row.className = 'ghRuleRow'
    const label = document.createElement('span')
    const who = id === '*' ? t('ghAllDoods') : byID(id)?.name || id
    label.textContent = [who, repo, t('gh_' + level)].join(' · ')
    const ops = document.createElement('span')
    ops.className = 'ghRuleOps'
    if (id !== '*' && !itemSet.has('*|' + repo + '|' + level)) {
      const promote = document.createElement('button')
      promote.type = 'button'
      promote.className = 'chipBtn'
      promote.textContent = '+ ' + t('ghPromoteAll')
      promote.onclick = () => post('repositoryApprovals', '+*|' + repo + '|' + level)
      ops.append(promote)
    }
    const remove = document.createElement('button')
    remove.type = 'button'
    remove.className = 'chipBtn'
    remove.textContent = t('ghRevoke')
    remove.onclick = () => post('repositoryApprovals', key)
    ops.append(remove)
    row.append(label, ops)
    listWrap.append(row)
  }
  panel.append(listWrap)

  const form = document.createElement('form')
  form.className = 'ghAddRepoForm'
  const heading = document.createElement('strong')
  heading.textContent = t('ghAddRepoTitle')
  const repoInput = document.createElement('input')
  repoInput.type = 'text'
  repoInput.placeholder = t('ghAddRepoPlaceholder')
  repoInput.autocomplete = 'off'
  repoInput.spellcheck = false
  const knownRepos = [...new Set([
    ...(items || []).map(k => k.split('|')[1]),
    ...((state?.watchers || []).filter(w => w.kind === 'github').map(w => w.target)),
  ].filter(Boolean))]
  if (knownRepos.length) {
    const dl = document.createElement('datalist')
    dl.id = 'ghKnownReposList'
    for (const r of knownRepos) {
      const opt = document.createElement('option')
      opt.value = r
      dl.append(opt)
    }
    repoInput.setAttribute('list', dl.id)
    form.append(dl)
  }

  const scopesWrap = document.createElement('div')
  scopesWrap.className = 'ghScopesChecks'
  const mkCheck = (scope, labelKey, checked) => {
    const lb = document.createElement('label')
    const cb = document.createElement('input')
    cb.type = 'checkbox'
    cb.value = scope
    cb.checked = checked
    const sp = document.createElement('span')
    sp.textContent = t(labelKey)
    lb.append(cb, sp)
    return { lb, cb }
  }
  const cWrite = mkCheck('write', 'ghScopeWrite', true)
  const cMain = mkCheck('push_main', 'ghScopePushMain', false)
  const cMerge = mkCheck('merge', 'ghScopeMerge', false)
  scopesWrap.append(cWrite.lb, cMain.lb, cMerge.lb)

  const submit = document.createElement('button')
  submit.type = 'submit'
  submit.className = 'chipBtn'
  submit.textContent = t('ghAddRule')

  form.onsubmit = (e) => {
    e.preventDefault()
    const repo = repoInput.value.trim().toLowerCase()
    if (!validRepo(repo)) {
      if (typeof toast === 'function') toast(t('watchInvalid'))
      return
    }
    const chosen = [cWrite, cMain, cMerge].filter(x => x.cb.checked).map(x => x.cb.value)
    if (!chosen.length) return
    for (const level of chosen) {
      post('repositoryApprovals', '+*|' + repo + '|' + level)
    }
    repoInput.value = ''
  }

  form.append(heading, repoInput, scopesWrap, submit)
  panel.append(form)
}

function reviewShortcuts(id) {
  const bot=byID(id)
  if (!bot) return
  const sheet=openSheet(t('shortcuts'),`<div class="stack"><small>${t('shortcutHint')}</small><div class="shortcutRows"></div></div>`)
  const rows=sheet.querySelector('.shortcutRows')
  function refresh() {
    rows.replaceChildren()
    if(!bot.shortcuts?.length)rows.textContent=t('shortcutEmpty')
    for (const item of bot.shortcuts||[]) {
      const row=document.createElement('section')
      row.className='stack'
      row.innerHTML=`<b>${esc(item.name)} · ${t('base_'+item.base)}</b><code>${esc(item.pattern)}</code>
        <input maxlength="160" placeholder="${t('shortcutTry')}"><output></output>
        <div><button class="chipBtn" ${item.enabled?'hidden':'disabled'}>${t('shortcutAccept')}</button>
        <button class="chipBtn danger">${t(item.enabled?'shortcutRevoke':'shortcutDecline')}</button></div>`
      const input=row.querySelector('input'),[accept,remove]=row.querySelectorAll('button')
      input.oninput=()=>{
        row.querySelector('output').textContent=item.pattern.replace('{input}',()=>input.value)
        accept.disabled=!input.value.trim()||!validShortcut(item)||!allowedToolNames(bot).includes(item.base)
      }
      accept.onclick=()=>{
        if(accept.disabled || byID(id)!==bot)return
        item.enabled=true
        save()
        refresh()
      }
      remove.onclick=()=>{
        bot.shortcuts=bot.shortcuts.filter(x=>x!==item)
        save()
        refresh()
      }
      rows.append(row)
    }
  }
  refresh()
  sheet.addEventListener('close',()=>render(),{once:true})
}
