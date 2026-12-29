'use strict'

// Daily token-friendly LLM memory curator: distills durable facts into
// core (permanent), hot (active context) and archive (SQL on demand) tiers.
var memoryCurator = (() => {
  const DAY_MS = 24 * 3600 * 1000
  const ALLOWED_CATS = new Set(['preference', 'decision', 'project', 'habit', 'constraint', 'fact'])
  const ALLOWED_TIERS = new Set(['core', 'hot', 'archive'])
  const runningBots = new Set()
  let runningAll = false
  let batchStatus = ''
  let schedulerTimer = 0

  function isEnabledFor(bot, manual = false) {
    if (!bot || bot.autoRemember === false) return false
    if (!manual && state?.memoryCurator === false) return false
    return true
  }

  function isSafeLine(line) {
    if (!line || !line.text) return false
    if (line.activity || line.watchEvent || line.fiction || line.noRecall || line.transient) return false
    if (typeof continuity !== 'undefined') {
      if (!continuity.usable(line)) return false
      if (continuity.sensitive(line.text)) return false
    }
    return true
  }

  function collectDeltaLines(threadObj, sinceAt = 0, maxLines = 36) {
    if (!threadObj || !Array.isArray(threadObj.lines)) return []
    const out = []
    let budget = 5800
    const recent = threadObj.lines
      .filter((l) => (l.at || 0) > sinceAt && isSafeLine(l))
      .slice(-maxLines)
    for (const l of recent) {
      const compact = String(l.text || '')
        .replace(/```[\s\S]*?```/g, '[code]')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 320)
      if (!compact) continue
      if (budget - compact.length < 0 && out.length >= 4) break
      budget -= compact.length
      out.push({ role: l.mine ? 'User' : 'Dood', text: compact, at: l.at || 0 })
    }
    return out
  }

  function buildCuratorPrompt(bot, existingMemories, deltaLines, lang = 'fr') {
    const existingBlock = existingMemories.length
      ? existingMemories
          .slice(0, 120)
          .map((m) => {
            const scope = m.scope === 'shared' ? 'shared' : 'private'
            const tier = m.tier || 'hot'
            return `- [${m.id} | ${scope} | ${tier} | ${m.category || 'fact'}] ${m.content}`
          })
          .join('\n')
      : '(none yet)'

    const deltaBlock = deltaLines.map((l) => `${l.role}: ${l.text}`).join('\n')
    const botRole = bot.role?.trim() || (typeof defaultRole === 'function' ? defaultRole(bot) : '')
    const outLang = String(lang || 'fr').startsWith('fr') ? 'French' : 'English'

    const system = [
      'You are the Memory Curator for Dood, a personal multi-assistant workspace.',
      `Target Dood: ${bot.name}${botRole ? ` (${botRole})` : ''}.`,
      `Write every extracted memory in ${outLang}, as one crisp atomic fact (<= 150 characters), clear and directly reusable in future prompts.`,
      '',
      'GOAL: Build a real, high-signal long-term memory without bloat or noise.',
      'Only keep facts that pass the 30-day usefulness test: information that will still help answer better next month without asking again.',
      '',
      'TIERS (choose carefully):',
      '- "core" (PERMANENT, never auto-archived, never forgotten): fundamental identity about the user (name, city, work, main tech stack, lasting personal tastes, permanent rules/style constraints, core permanent mission/format of this Dood). Reserve "core" strictly for truly enduring essentials.',
      '- "hot" (ACTIVE in context): current projects, active decisions, tools/workflows in use, mid-term goals, recurring habits.',
      '- "archive" (SQL cold storage, recalled on demand): only use in "set_tier" to demote an existing "hot" memory that is completed, secondary or no longer needed in every prompt.',
      '',
      'SCOPE (choose carefully):',
      '- "shared": durable facts about the user, global preferences, general habits, cross-Dood rules or life/work context useful to ALL Doods.',
      '- "private": facts specific to this Dood\'s role, its dedicated project, editorial rules or specialized workflow.',
      '',
      'STRICT EXCLUSIONS (never store):',
      '- Passwords, API keys, tokens, secrets, private credentials, bank/medical data.',
      '- Ephemeral chatter: today\'s weather, one-off searches, already-fixed minor bugs, temporary errors, greetings, tool logs.',
      '- Redundant facts already covered in Existing Memories (use "supersede" if an existing fact changed or can be tightened, never duplicate).',
      '- Never use em dashes.',
      '',
      'OUTPUT FORMAT: Return ONLY a valid JSON object (no markdown commentary, no extra text):',
      '{"ops":[',
      '  {"action":"add","scope":"shared|private","tier":"core|hot","category":"preference|decision|project|habit|constraint|fact","content":"..."},',
      '  {"action":"supersede","id":"existing-id","scope":"shared|private","tier":"core|hot","category":"...","content":"updated concise fact"},',
      '  {"action":"set_tier","id":"existing-id","tier":"core|hot|archive"}',
      ']}',
      'Rules: maximum 6 operations. If nothing durable and new was learned, return {"ops":[]}.',
    ].join('\n')

    const user = [
      '=== EXISTING MEMORIES (core + hot) ===',
      existingBlock,
      '',
      '=== NEW CONVERSATION EXCERPTS SINCE LAST CONSOLIDATION ===',
      deltaBlock,
      '',
      'Return the JSON object with {"ops": [...]} now.',
    ].join('\n')

    return [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ]
  }

  function parseCuratorOps(rawText) {
    const src = String(rawText || '').trim()
    if (!src) return []
    let candidate = src
    const fenced = src.match(/```(?:json)?\s*([\s\S]*?)```/i)
    if (fenced) candidate = fenced[1].trim()
    const start = candidate.indexOf('{')
    const end = candidate.lastIndexOf('}')
    if (start < 0 || end <= start) return []
    let parsed
    try {
      parsed = JSON.parse(candidate.slice(start, end + 1))
    } catch {
      return []
    }
    if (!Array.isArray(parsed?.ops)) return []
    const out = []
    const seenContent = new Set()
    for (const raw of parsed.ops) {
      if (out.length >= 6 || !raw || typeof raw !== 'object') continue
      const action = String(raw.action || '').trim().toLowerCase()
      if (action === 'set_tier') {
        const id = String(raw.id || '').trim()
        const tier = String(raw.tier || '').trim().toLowerCase()
        if (id && ALLOWED_TIERS.has(tier)) out.push({ action: 'set_tier', id, tier })
        continue
      }
      if (action !== 'add' && action !== 'supersede') continue
      const content = String(raw.content || '')
        .replace(/\u2014/g, ', ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 180)
      if (content.length < 8) continue
      if (typeof continuity !== 'undefined' && continuity.sensitive(content)) continue
      const norm = content.toLowerCase()
      if (seenContent.has(norm)) continue
      seenContent.add(norm)
      const scope = String(raw.scope || '').trim().toLowerCase() === 'shared' ? 'shared' : 'private'
      const rawTier = String(raw.tier || 'hot').trim().toLowerCase()
      const tier = rawTier === 'core' ? 'core' : 'hot'
      const rawCat = String(raw.category || 'fact').trim().toLowerCase()
      const category = ALLOWED_CATS.has(rawCat) ? rawCat : 'fact'
      if (action === 'supersede') {
        const id = String(raw.id || '').trim()
        if (!id) continue
        out.push({ action: 'supersede', id, scope, tier, category, content })
      } else {
        out.push({ action: 'add', scope, tier, category, content })
      }
    }
    return out
  }

  async function curateBot(bot, { manual = false, force = false, silent = false } = {}) {
    if (!bot || runningBots.has(bot.id)) return { ok: false, skipped: 'busy' }
    if (!bridge || typeof callNativeLLM !== 'function' || typeof callNativeTool !== 'function') {
      return { ok: false, skipped: 'unavailable' }
    }
    if (!isEnabledFor(bot, manual)) return { ok: false, skipped: 'disabled' }
    if (typeof isLiveAI === 'function' && !isLiveAI(bot)) return { ok: false, skipped: 'no_ai' }
    if (typeof isGeneratingForThread === 'function' && isGeneratingForThread(bot.id)) {
      return { ok: false, skipped: 'generating' }
    }
    const now = Date.now()
    const sinceAt = Number(bot.lastCuratedAt || 0)
    if (!manual && now - sinceAt < DAY_MS) return { ok: false, skipped: 'cooldown' }
    const threadObj = state.threads?.[bot.id]
    let delta = collectDeltaLines(threadObj, sinceAt)
    if (!delta.length && force) delta = collectDeltaLines(threadObj, 0, 24)
    const minLines = manual ? 1 : 4
    if (delta.length < minLines) {
      if (manual && !silent && typeof toast === 'function') toast(t('curatorNothingNew'))
      return { ok: true, added: 0, updated: 0, archived: 0, skipped: 'no_delta' }
    }

    runningBots.add(bot.id)
    if (manual && page === 'chat' && typeof refreshProfile === 'function') refreshProfile(true)
    const run = { requestIds: new Set(), cancelled: false }
    try {
      const hotLimit = clamp(Number(state.memoryContextLimit) || 50, 10, 100)
      const ctxRes = await callNativeTool('context_memories', { bot_id: bot.id, limit: hotLimit }, '', bot.id)
      const existing = [
        ...(Array.isArray(ctxRes?.core) ? ctxRes.core : []),
        ...(Array.isArray(ctxRes?.hot) ? ctxRes.hot : []),
      ]
      const existingById = new Map(existing.map((m) => [m.id, m]))
      const messages = buildCuratorPrompt(bot, existing, delta, state.lang)
      const resolved = resolveProviderForBot(bot)
      const res = await callNativeLLM(
        {
          providerId: resolved.id,
          kind: resolved.kind,
          authMode: resolved.authMode,
          baseURL: resolved.baseURL,
          model: resolved.model,
          tools: [],
          messages,
          temperature: 0.2,
          maxTokens: 900,
        },
        null,
        run,
      )
      const ops = parseCuratorOps(res?.text || '')
      let added = 0
      let updated = 0
      let archived = 0
      for (const op of ops) {
        if (op.action === 'set_tier') {
          if (!existingById.has(op.id)) continue
          const r = await callNativeTool('set_memory_tier', { id: op.id, tier: op.tier }, '', bot.id)
          if (r?.ok) {
            if (op.tier === 'archive') archived++
            else updated++
          }
        } else if (op.action === 'supersede') {
          const prev = existingById.get(op.id)
          const shared = prev ? prev.scope === 'shared' : op.scope === 'shared'
          const r = await callNativeTool(
            'remember_fact',
            {
              content: op.content,
              category: op.category,
              shared,
              tier: op.tier,
              supersede_id: prev ? op.id : '',
              source: 'curator',
            },
            '',
            bot.id,
          )
          if (r?.ok) updated++
        } else if (op.action === 'add') {
          const r = await callNativeTool(
            'remember_fact',
            {
              content: op.content,
              category: op.category,
              shared: op.scope === 'shared',
              tier: op.tier,
              source: 'curator',
            },
            '',
            bot.id,
          )
          if (r?.ok) added++
        }
      }
      const newestAt = delta.reduce((m, l) => Math.max(m, l.at || 0), now)
      bot.lastCuratedAt = Math.max(now, newestAt)
      bot.lastCuratedSummary = { added, updated, archived, at: now }
      save()
      if (typeof post === 'function') {
        post('rebalanceMemories', JSON.stringify({ limit: hotLimit }))
      }
      if (typeof requestMemories === 'function') requestMemories(bot.id)
      if (manual && !silent && typeof toast === 'function') {
        const total = added + updated + archived
        toast(
          total
            ? t('curatorDoneSummary')
                .replace('{added}', String(added))
                .replace('{updated}', String(updated))
                .replace('{archived}', String(archived))
            : t('curatorNothingNew'),
        )
      }
      return { ok: true, added, updated, archived }
    } catch {
      if (manual && !silent && typeof toast === 'function') toast(t('runtimeError'))
      return { ok: false, error: 'failed' }
    } finally {
      runningBots.delete(bot.id)
      if (page === 'chat' && typeof refreshProfile === 'function') refreshProfile(true)
    }
  }

  async function curateAll({ force = true } = {}) {
    if (runningAll) return { ok: false, skipped: 'busy' }
    if (!bridge || typeof callNativeLLM !== 'function' || typeof callNativeTool !== 'function') {
      return { ok: false, skipped: 'unavailable' }
    }
    const bots = (state?.bots || []).filter(
      (b) =>
        isEnabledFor(b, true) &&
        (typeof isLiveAI !== 'function' || isLiveAI(b)) &&
        !(typeof isGeneratingForThread === 'function' && isGeneratingForThread(b.id)),
    )
    const withNew = bots.filter((b) => collectDeltaLines(state.threads?.[b.id], Number(b.lastCuratedAt || 0)).length > 0)
    const targets = withNew.length
      ? withNew
      : force
        ? bots.filter((b) => collectDeltaLines(state.threads?.[b.id], 0, 24).length > 0)
        : []
    if (!targets.length) {
      batchStatus = t('curatorNothingNew')
      if (typeof toast === 'function') toast(batchStatus)
      if (typeof menu !== 'undefined' && menu === 'settings' && typeof render === 'function') render()
      return { ok: true, processed: 0, added: 0, updated: 0, archived: 0 }
    }

    runningAll = true
    let processed = 0
    let added = 0
    let updated = 0
    let archived = 0
    const useForceReplay = !withNew.length && force
    try {
      for (let i = 0; i < targets.length; i++) {
        const bot = targets[i]
        batchStatus = t('curatorProgress')
          .replace('{i}', String(i + 1))
          .replace('{total}', String(targets.length))
          .replace('{name}', bot.name || bot.id)
        if (typeof menu !== 'undefined' && menu === 'settings' && typeof render === 'function') render()
        const r = await curateBot(bot, { manual: true, force: useForceReplay, silent: true })
        if (r?.ok) {
          processed++
          added += r.added || 0
          updated += r.updated || 0
          archived += r.archived || 0
        }
      }
      const total = added + updated + archived
      batchStatus = total
        ? t('curatorAllDone')
            .replace('{n}', String(processed))
            .replace('{added}', String(added))
            .replace('{updated}', String(updated))
            .replace('{archived}', String(archived))
        : t('curatorAllNothing').replace('{n}', String(processed))
      if (typeof toast === 'function') toast(batchStatus)
      return { ok: true, processed, added, updated, archived }
    } finally {
      runningAll = false
      if (typeof menu !== 'undefined' && menu === 'settings' && typeof render === 'function') render()
    }
  }

  async function runDailyPass() {
    if (!bridge || isPet || isEdge || isWidget) return
    if (state?.memoryCurator === false) return
    if (typeof inQuietHours === 'function' && inQuietHours()) return
    if (typeof isGenerating === 'function' && isGenerating()) return
    const now = Date.now()
    for (const bot of state?.bots || []) {
      if (!isEnabledFor(bot, false)) continue
      if (now - Number(bot.lastCuratedAt || 0) < DAY_MS) continue
      const delta = collectDeltaLines(state.threads?.[bot.id], Number(bot.lastCuratedAt || 0))
      if (delta.length < 4) continue
      await curateBot(bot, { manual: false })
      return
    }
  }

  function startScheduler() {
    clearTimeout(schedulerTimer)
    if (!bridge || isPet || isEdge || isWidget) return
    const tick = async () => {
      await runDailyPass()
      schedulerTimer = setTimeout(tick, 3600 * 1000)
    }
    schedulerTimer = setTimeout(tick, 25000)
  }

  function isRunning(botId) {
    return runningBots.has(botId)
  }

  function isRunningAll() {
    return runningAll
  }

  function isAnyRunning() {
    return runningAll || runningBots.size > 0
  }

  function getBatchStatus() {
    return batchStatus
  }

  return {
    collectDeltaLines,
    buildCuratorPrompt,
    parseCuratorOps,
    curateBot,
    curateAll,
    runDailyPass,
    startScheduler,
    isRunning,
    isRunningAll,
    isAnyRunning,
    getBatchStatus,
  }
})()
