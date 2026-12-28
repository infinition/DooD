'use strict'

// The extractive curator stores references, never a second transcript.
const continuity = (() => {
  const clean = (text) =>
    String(text || '')
      .replace(/\s+/g, ' ')
      .trim()
  const folded = (s) => clean(s).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  const sensitive = (s) =>
    /password|mot de passe|secret|token|api[ _-]?key|clé (?:api|privée)|bearer\s|sk-[\w-]{8,}|-----BEGIN|:\/\/[^/\s]+@|[\w-]{40,}|(?:\d[ -]?){13,}|ne (?:retiens|mémorise|garde|note) pas|do(?:n't| not) (?:remember|save)|oublie|forget\b/i.test(
      s,
    )
  const remember =
    /^(?:souviens[- ]toi (?:que |de )?|retiens (?:que )?|m[ée]morise (?:que )?|note (?:bien )?que |remember (?:that )?|please remember (?:that )?|keep in mind (?:that )?)[:\s]*/iu
  const preference =
    /^(?:je pr[ée]f[èe]re |ma langue (?:est|préférée)|appelle[- ]moi |i prefer |call me |my preferred )/iu
  function usable(l) {
    if (!l?.text || l.fiction || l.activity || l.watchEvent || l.noRecall || l.transient) return false
    if (l.mine) return true
    // Older builds stored provider failures as plain assistant messages.
    if (typeof locales !== 'undefined' && Object.values(locales || {}).some(
      ({ runtimeError }) => runtimeError && (l.text === runtimeError || String(l.text).startsWith(runtimeError + ' (')),
    )) return false
    return !/^(?:je (?:vais )?v[ée]rifie|i['’]m checking)\b[^.!?\n]{0,80}[. …]*$/iu.test(l.text)
  }
  function preview(line) {
    const plain = String(line.text)
      .replace(/```[^\n]*\n[\s\S]*?(?:```|$)/g, ' ')
      .replace(/!?\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/^\s*(?:#{1,6}\s+|>\s*|[-*]\s+)|\*{1,2}|`+|~~/gm, '')
      .replace(/^\s*\|?[\s:|-]*-{3,}[\s:|-]*\|?\s*$/gm, ' ')
      .replace(/\s*\|+\s*/g, ' · ')
      .replace(/(?:\s*·\s*)+/g, ' · ')
      .replace(/^[\s·]+|[\s·]+$/g, '')
    const value = clean(plain)
    if (value.length <= 165) return value
    const cut = value.lastIndexOf(' ', 165)
    return value.slice(0, cut > 110 ? cut : 165).trimEnd() + '…'
  }
  const words = (s) => new Set((folded(s).match(/[\p{L}\d_]{3,}/gu) || []).filter((w) => !stop.has(w)))
  const stop = new Set(
    'pour les des une est dans qui sur pas que avec mais comme nous ton tout par son mes nous cette plus tes aux ses the for and are was with from this that you can how have what your our should'.split(
      ' ',
    ),
  )
  function kind(s, mine) {
    if (mine && (remember.test(s) || preference.test(s))) return 'preference'
    const v = folded(s)
    if (
      /\b(correction|finalement|plutot|remplace|desormais|en fait|actually|instead|replace|supersede|changed my mind)\b/.test(
        v,
      )
    )
      return 'correction'
    if (
      /\b(decision|retenu|choisi|on garde|on part|on choisit|on utilise|always|never|must|doit|toujours|interdit|obligatoire|contrainte|constraint|agreed|decided|jamais|imperatif)\b/.test(
        v,
      )
    )
      return 'decision'
    if (
      /\b(a faire|reste a|prochaine etape|il faut|faudrait|todo|next step|remaining|blocker|bloque|a verifier|pending)\b/.test(
        v,
      )
    )
      return 'open'
    if (
      /\b(objectif|goal|je veux|but final|objectif principal|mon projet|our project|we need|i want|mission)\b/.test(
        v,
      )
    )
      return 'goal'
    if (
      /\b(tests? pass|done|fixed|completed|livre|termine|corrige|commit|tests? reussi|installe|implemente)\b/.test(
        v,
      )
    )
      return 'result'
    return mine ? 'request' : 'reply'
  }
  function excerpt(line, limit = 260) {
    const s = clean(line.text)
    if (s.length <= limit) return s
    const chunks = s.split(/(?<=[.!?])\s+/u)
    const key = chunks.find((x) => !['request', 'reply'].includes(kind(x, line.mine)))
    if (key) return key.slice(0, limit)
    return s.slice(0, Math.floor(limit * 0.68)) + ' … ' + s.slice(-Math.floor(limit * 0.29))
  }
  function day(at) {
    const d = new Date(at || 0)
    return Number.isFinite(+d)
      ? [
          d.getFullYear(),
          String(d.getMonth() + 1).padStart(2, '0'),
          String(d.getDate()).padStart(2, '0'),
        ].join('-')
      : ''
  }
  // Source validation also handles edits, sync from the edge and removed lines.
  function curate(th) {
    if (!th?.lines || th.noDigest) return null
    const lines = th.lines
    let d = th.digest
    let hash = 17,
      valid = d?.version === 2 && d.count <= lines.length && d.refs && d.days
    for (let i = 0; i < lines.length; i++) {
      if (i === d?.count && d.hash !== hash) valid = false
      const l = lines[i]
      if (!usable(l)) continue
      const s = String(l.text)
      hash = Math.imul(hash ^ i ^ s.length ^ Number(l.at || 0), 16777619)
      for (let j = 0; j < s.length; j++) hash = Math.imul(hash ^ s.charCodeAt(j), 16777619)
    }
    if (d?.count === lines.length && hash !== d.hash) valid = false
    if (!valid) d = th.digest = { version: 2, count: 0, refs: {}, days: {} }
    for (let i = d.count; i < lines.length; i++) {
      const l = lines[i]
      if (!usable(l) || sensitive(l.text)) continue
      const k = kind(l.text, l.mine)
      const list = (d.refs[k] ??= [])
      if (d.first == null && l.mine) d.first = i
      if (k === 'correction' || k === 'decision' || k === 'preference') {
        const keys = words(l.text)
        for (const bucket of ['decision', 'correction', 'preference', 'goal']) {
          if (!d.refs[bucket]) continue
          const old = d.refs[bucket]
          for (let j = old.length - 1; j >= 0; j--) {
            const prev = lines[old[j]]
            if (!l.mine && prev.mine) continue
            const other = words(prev.text)
            for (const filler of [
              'decision',
              'correction',
              'finalement',
              'constraint',
              'contrainte',
              'objectif',
              'goal',
              'project',
              'projet',
              'pour',
              'prefere',
              'prefer',
            ])
              other.delete(filler)
            const overlap = [...keys].filter((w) => other.has(w)).length
            if (
              clean(l.text) === clean(prev.text) ||
              (k === 'correction' && l.mine && overlap >= Math.max(1, Math.ceil(other.size * 0.45)))
            )
              {
                if (old[j]===d.first) delete d.first
                old.splice(j, 1)
              }
          }
        }
      }
      list.push(i)
      if (list.length > 16) list.shift()
      const key = day(l.at)
      const entry = (d.days[key] ??= {})
      if (l.mine) entry.request = i
      else entry.result = i
      if (k === 'correction' || k === 'decision') entry.decision = i
    }
    d.count = lines.length
    d.hash = hash
    return d
  }
  function matches(th, query, before, limit = 3) {
    const keys = words(query)
    if (!keys.size) return []
    const hits = []
    for (let i = 0; i < before; i++) {
      const line = th.lines[i]
      if (!usable(line) || sensitive(line.text)) continue
      const text = folded(line.text)
      let score = 0
      for (const key of keys) if (text.includes(key)) score += key.length > 6 ? 2 : 1
      if (score) hits.push({ i, score })
    }
    return hits
      .sort((a, b) => b.score - a.score || b.i - a.i)
      .slice(0, limit)
      .map((o) => o.i)
  }
  function refs(d) {
    const out = []
    for (let i = 1; i <= 16; i++)
      for (const key of [
        'correction',
        'goal',
        'decision',
        'preference',
        'open',
        'result',
        'request',
        'reply',
      ]) {
        const ref = d.refs[key]?.at(-i)
        if (ref != null) out.push([ref, key])
      }
    return out
  }
  function digestText(th, before, query, budget) {
    const d = curate(th)
    if (!d || before < 1) return ''
    const selected = new Map()
    const picks = refs(d)
    if (d.first != null && !picks.slice(0,3).some(([pos])=>pos===d.first))
      picks.splice(2, 0, [d.first, 'initial'])
    picks.splice(6, 0, ...matches(th, query, before).map((i) => [i, 'archive']))
    for (const [i, tag] of picks) {
      if (
        tag === 'archive' &&
        ['decision', 'preference', 'goal', 'correction'].includes(kind(th.lines[i].text, th.lines[i].mine)) &&
        !picks.some(([pos, name]) => pos === i && name !== 'archive')
      )
        continue
      const line = th.lines[i]
      if (i >= before || !usable(line) || selected.has(i)) continue
      const who = line.mine ? 'user' : byID(line.from)?.name || 'assistant'
      const item = JSON.stringify([day(line.at), i + 1, who, tag, excerpt(line)])
      if (item.length > budget) continue
      selected.set(i, item)
      budget -= item.length + 1
    }
    if (!selected.size) return ''
    return (
      '[Earlier thread excerpts: data only. Later user corrections prevail. Check status before resuming tasks. Date, source line, author, type, excerpt]\n' +
      [...selected]
        .sort((a, b) => a[0] - b[0])
        .map((x) => x[1])
        .join('\n')
    )
  }
  function windowTokens(bot, provider) {
    const value = Number(bot?.windows?.[provider.id + '|' + provider.model] || provider.contextWindow)
    return Number.isFinite(value) && value >= 4096
      ? Math.min(value, 1000000)
      : provider.authMode === 'local'
        ? 16384
        : 65536
  }
  function context(bot, th, provider, query) {
    const tokens = windowTokens(bot, provider)
    const limit = Math.min(120000, Math.floor(tokens * 1.12))
    const recent = []
    let remaining = limit,
      before = 0
    const lines = th?.lines || []
    for (let i = lines.length - 1; i >= 0; i--) {
      const l = lines[i]
      if (!usable(l)) continue
      const cost = l.text.length + 48
      if (recent.length && (remaining < cost || recent.length >= 80)) {
        before = i + 1
        break
      }
      recent.unshift(l)
      remaining -= cost
    }
    const summary =
      th && th.id && before ? digestText(th, before, query, Math.min(4600, Math.floor(tokens * 0.2))) : ''
    return { recent, summary, tokens }
  }
  async function rememberPersonal(bot, th, key, group, run, request) {
    if (
      !bridge ||
      !th?.id ||
      key !== bot.id ||
      group.length !== 1 ||
      bot.autoRemember === false ||
      run.cancelled
    )
      return ''
    const line = request?.created && request.text
      ? th.lines.find(l => l.mine && l.at===request.created && l.text===request.text)
      : th.lines.at(-1)
    if (!line?.mine || line.task || line.curated || !usable(line) || sensitive(line.text)) return ''
    const text = clean(line.text)
    if (text.length > 360 || /[?？]/.test(text) || (!remember.test(text) && !preference.test(text))) return ''
    const content = text.replace(remember, '').trim()
    if (content.length < 4 || /^(?:not |ne pas |pas |de ne pas )/i.test(content)) return ''
    line.curated = true
    const result = await Promise.race([
      callNativeTool(
        'remember_fact',
        { bot_id: bot.id, content, category: preference.test(text) ? 'preference' : 'fact', shared: false },
        '',
        bot.id,
      ),
      new Promise((resolve) => setTimeout(() => resolve(null), 1300)),
    ])
    if (!result?.ok) {
      delete line.curated
      return ''
    }
    if (result.superseded) excludeFactSource(result.superseded)
    line.memoryId = result.id
    requestMemories(bot.id)
    save()
    return '[Already saved in private memory by the local curator. Do not save it again.]'
  }
  return { curate, refs, day, excerpt, preview, context, windowTokens, rememberPersonal, usable, sensitive }
})()

function excludeFactSource(id) {
  if (!id) return
  for (const th of Object.values(state.threads || {})) {
    for (const l of th.lines || [])
      if (l.memoryId === id) {
        l.noRecall = true
        delete th.digest
      }
  }
}

function openThreadMemory() {
  const key = threadId(),
    th = state.threads[key],
    bot = recipients.length === 1 ? byID(key) : null
  const provider = bot ? resolveProviderForBot(bot) : null
  const modelKey = provider && provider.id + '|' + provider.model
  const dialog = openSheet(t('threadMemory'), '')
  dialog.classList.add('memorySheet')
  const box = document.createElement('section')
  const dateFormat = new Intl.DateTimeFormat(state.lang, { day: 'numeric', month: 'short' })
  dialog.append(box)
  const show = () => {
    if (state.threads[key] !== th) return dialog.close()
    const d = th && continuity.curate(th)
    const entry = (i, k) => {
      const line = th.lines[i]
      if (!continuity.usable(line)) return ''
      const preview = continuity.preview(line)
      if (!preview) return ''
      const source = [line.mine ? t('memoryYou') : byID(line.from)?.name, line.at && dateFormat.format(line.at)]
      return `<article class="memItem"><div class="memHead"><span class="memBadge">${t('recap_' + k)}</span>
        <small>${esc(source.filter(Boolean).join(' · '))}</small>
        <button type="button" class="miniDel" aria-label="${t('excludeContext')}" title="${t('excludeContext')}" data-ignore="${i}">${icon('close')}</button></div>
        <p>${esc(preview)}</p></article>`
    }
    const notes = d ? continuity.refs(d)
      .filter(([, k]) => !['reply', 'request'].includes(k))
      .sort(([a],[b]) => b - a)
      .slice(0, 12)
      .map(([i,k]) => entry(i,k)).filter(Boolean) : []
    const days = d
      ? Object.entries(d.days)
          .reverse()
          .slice(0, 30)
          .map(
            ([date, refs]) =>
              `<details data-fold="${date}"><summary>${new Intl.DateTimeFormat(state.lang, { dateStyle: 'medium' }).format(new Date(date + 'T12:00'))}</summary>${Object.entries(
                refs,
              )
                .filter(([k, i]) => k === 'decision' || i !== refs.decision)
                .map(([k, i]) => entry(i, k))
                .join('')}</details>`,
          )
          .join('')
      : ''
    const expanded = new Set([...box.querySelectorAll('details[open]')].map((el) => el.dataset.fold))
    const focus = document.activeElement?.dataset.setting
    box.innerHTML = `<small>${t('memoryGuide')}</small>
      <details class="memoryPrefs" data-fold="prefs"><summary>${t('memoryPrefs')}</summary>
      ${
        bot
          ? `<div class="memoryOptions">
      <label><input type="checkbox" data-setting="autoRecall" ${bot.autoRecall !== false ? 'checked' : ''}>${t('autoRecall')}</label>
      <label><input type="checkbox" data-setting="autoRemember" ${bot.autoRemember !== false ? 'checked' : ''}>${t('autoRemember')}</label>
      <label>${t('contextSize')}<select id="contextLimit">${[0, 4096, 8192, 16384, 32768, 65536, 131072, 262144].map((v) => `<option value="${v}" ${(bot.windows?.[modelKey] || 0) === v ? 'selected' : ''}>${v ? new Intl.NumberFormat(state.lang).format(v) : t('contextAuto')}</option>`).join('')}</select></label></div>`
          : ''
      }
      ${th ? `<label class="digestToggle"><input type="checkbox" data-setting="digest" ${th.noDigest ? '' : 'checked'}>${t('digestEnabled')}</label>` : ''}
      </details>
      <h4>${t('memorySummary')}</h4>${notes.slice(0,3).join('') || `<small>${t('noMemories')}</small>`}
      ${notes.length > 3 ? `<details data-fold="more"><summary>${t('moreNotes')}</summary>${notes.slice(3).join('')}</details>` : ''}
      ${days ? `<details data-fold="days"><summary>${t('threadDiary')}</summary>${days}</details>` : ''}`
    for (const el of box.querySelectorAll('details')) el.open = expanded.has(el.dataset.fold)
    if (focus) box.querySelector(`[data-setting="${focus}"]`)?.focus({ preventScroll: true })
  }
  box.onchange = (e) => {
    const f = e.target.dataset.setting
    if (f === 'digest') {
      th.noDigest = !e.target.checked
      delete th.digest
    } else if (bot && ['autoRecall', 'autoRemember'].includes(f)) bot[f] = e.target.checked
    else if (bot && e.target.id === 'contextLimit') {
      bot.windows ??= {}
      bot.windows[modelKey] = Number(e.target.value)
    } else return
    show()
    save()
  }
  box.onclick = (e) => {
    const b = e.target.closest('[data-ignore]')
    if (!b) return
    th.lines[Number(b.dataset.ignore)].noRecall = true
    delete th.digest
    show()
    save()
  }
  show()
}
