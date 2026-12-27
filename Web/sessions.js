'use strict'

// A session owns only its current messages. No studio history, recall, delegation or tools.
async function sessionReply(bot, messages, run, onText) {
  const resolved = resolveProviderForBot(bot)
  const soul = botSoul(bot)
  const identity = [bot.name, bot.role, soul.identity, soul.style, soul.rules, t('sessionSystem')]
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
      maxTokens: 2048,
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

function openSheet(title, html) {
  const dialog = document.createElement('dialog')
  dialog.className = 'sessionSheet'
  dialog.setAttribute('aria-label', title)
  dialog.innerHTML = `<header><strong>${esc(title)}</strong><button class="square" type="button" aria-label="${t('close')}">${icon('close')}</button></header>${html}`
  document.body.append(dialog)
  dialog.querySelector('header button').onclick = () => dialog.close()
  dialog.addEventListener('close', () => dialog.remove(), { once: true })
  dialog.showModal()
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

function newProcedure(id) {
  const bot = byID(id)
  if (!bot) return
  const dialog = openSheet(
    t('skillNew'),
    `<small>${esc(t('skillHint').replace('{name}', bot.name))}</small>
    <form class="stack"><input maxlength="64" required aria-label="${t('skillTitle')}" placeholder="${t('skillTitle')}">
    <textarea maxlength="12000" required rows="10" aria-label="${t('skillSteps')}" placeholder="${t('skillSteps')}"></textarea>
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
      .join('')}</select>
    <button type="submit" class="chipBtn">${t('shareFact')}</button></form>`,
  )
  dialog.querySelector('form').onsubmit = (e) => {
    e.preventDefault()
    const target = dialog.querySelector('select').value
    if (!byID(target) || target === id) return
    post(
      'addMemory',
      JSON.stringify({ botId: target, content: fact.content, category: byID(id).name, shared: false }),
    )
    dialog.close()
  }
}
