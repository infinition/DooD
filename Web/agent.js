'use strict'
const AI_PRESETS = {
  deepseek: { baseURL: 'https://api.deepseek.com', model: 'deepseek-v4-flash' },
  openai: { baseURL: 'https://api.openai.com/v1', model: 'gpt-4.1-mini' },
  ollama: { baseURL: 'http://127.0.0.1:11434/v1', model: 'llama3.2' },
  custom: { baseURL: '', model: '' },
}

const MUTATING_TOOLS = new Set(['write_file', 'run_shell', 'open_mac'])
const NATIVE_TOOLS = new Set([
  'web_search',
  'web_fetch',
  'list_files',
  'read_file',
  'search_files',
  'write_file',
  'run_shell',
  'open_mac',
])

let hasApiKey = false
let aiTestMessage = ''
let activeRun = null
let pendingApproval = null
const pendingLLM = new Map()
const pendingTools = new Map()

function defaultAI() {
  return {
    enabled: true,
    preset: 'deepseek',
    baseURL: 'https://api.deepseek.com',
    model: 'deepseek-v4-flash',
    autoApprove: false,
  }
}

function isLocalAI(url = '') {
  return /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?(\/|$)/i.test(String(url).trim())
}

function isLiveAI() {
  const ai = state?.ai
  if (!bridge || !ai?.enabled) return false
  return hasApiKey || isLocalAI(ai.baseURL)
}

function isGenerating() {
  return !!activeRun
}

function syncWatchersNative() {
  if (!bridge || isPet || isEdge || !state?.watchers) return
  post('syncWatchers', JSON.stringify(state.watchers))
}

function defaultRole(bot) {
  if (bot.role?.trim()) return bot.role.trim()
  const idx = state.bots.indexOf(bot)
  const key = 'role' + (idx >= 0 ? idx % 8 : 0)
  return locales?.[state.lang]?.[key] ? t(key) : t(moods[bot.mood])
}

function modelForBot(bot) {
  return bot?.model?.trim() || state.ai?.model?.trim() || 'deepseek-v4-flash'
}

function agentTools(allowAskDood = true) {
  const list = [
    {
      type: 'function',
      function: {
        name: 'web_search',
        description:
          'Search the live web for current facts, documentation, news, products or links. Always use this when you need up-to-date online information.',
        parameters: {
          type: 'object',
          properties: {
            query: { type: 'string', description: 'Search query string.' },
            max_results: { type: 'integer', description: 'Number of results (1-10, default 5).' },
          },
          required: ['query'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'web_fetch',
        description:
          'Fetch and extract readable text from a public http/https webpage URL (for reading an article, docs page or search result).',
        parameters: {
          type: 'object',
          properties: {
            url: { type: 'string', description: 'Full http:// or https:// URL to fetch.' },
            max_chars: { type: 'integer', description: 'Max characters to return (default 9000).' },
          },
          required: ['url'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'list_files',
        description: 'List files and folders inside a local macOS directory path (supports ~).',
        parameters: {
          type: 'object',
          properties: {
            path: { type: 'string', description: 'Directory path, e.g. ~/Desktop or ~/Coding.' },
          },
          required: ['path'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'read_file',
        description: 'Read UTF-8 text lines from a local file on the Mac (supports ~).',
        parameters: {
          type: 'object',
          properties: {
            path: { type: 'string', description: 'File path.' },
            start_line: { type: 'integer', description: 'First line number (1-based).' },
            end_line: { type: 'integer', description: 'Last line number (optional).' },
          },
          required: ['path'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'search_files',
        description: 'Search filenames and text content recursively inside a local folder (supports ~).',
        parameters: {
          type: 'object',
          properties: {
            path: { type: 'string', description: 'Root directory to search.' },
            query: { type: 'string', description: 'Case-insensitive text or filename fragment.' },
          },
          required: ['path', 'query'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'write_file',
        description: 'Create or overwrite a local text file on the Mac (asks user approval first unless auto-approve is enabled).',
        parameters: {
          type: 'object',
          properties: {
            path: { type: 'string', description: 'Destination file path (supports ~).' },
            content: { type: 'string', description: 'Full UTF-8 text content to write.' },
          },
          required: ['path', 'content'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'run_shell',
        description: 'Execute a macOS zsh shell command (asks user approval first unless auto-approve is enabled).',
        parameters: {
          type: 'object',
          properties: {
            command: { type: 'string', description: 'Shell command to execute.' },
            cwd: { type: 'string', description: 'Optional working directory (supports ~).' },
          },
          required: ['command'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'open_mac',
        description: 'Open a URL in the default browser, a local file/folder in Finder, or a macOS app.',
        parameters: {
          type: 'object',
          properties: {
            target: { type: 'string', description: 'URL, file path, or app name (e.g. Safari, Notes).' },
          },
          required: ['target'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'schedule_mission',
        description:
          'Plan a real future or immediate mission/reminder for one or more Doods. When due, the assigned Dood executes it and notifies the user.',
        parameters: {
          type: 'object',
          properties: {
            title: { type: 'string', description: 'Concrete mission description or reminder.' },
            delay_minutes: {
              type: 'number',
              description: 'Minutes from now before starting (use 0 or omit if due_iso is provided).',
            },
            due_iso: {
              type: 'string',
              description: 'Optional ISO-8601 timestamp (e.g. 2026-12-27T15:00:00).',
            },
            assignees: {
              type: 'array',
              items: { type: 'string' },
              description: 'Optional list of Dood names to assign. Defaults to yourself.',
            },
          },
          required: ['title'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'create_watcher',
        description:
          'Create a persistent background watcher that monitors a web URL, a local file/folder, or runs a periodic check-in reminder, and alerts the user when triggered.',
        parameters: {
          type: 'object',
          properties: {
            name: { type: 'string', description: 'Short descriptive label for this watcher.' },
            kind: {
              type: 'string',
              enum: ['url', 'file', 'timer'],
              description: 'Type of monitor: url (HTTP/keyword/content change), file (local path), or timer (periodic reminder).',
            },
            target: {
              type: 'string',
              description: 'URL (https://...), local file path (~/...), or reminder note for timer.',
            },
            keyword: {
              type: 'string',
              description: 'Optional keyword to match in a URL or text file.',
            },
            interval_minutes: {
              type: 'number',
              description: 'Check interval in minutes (minimum 0.5, default 5).',
            },
          },
          required: ['name', 'kind', 'target'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'list_schedule',
        description: 'Inspect all planned/active missions and active background watchers.',
        parameters: { type: 'object', properties: {} },
      },
    },
  ]
  if (allowAskDood && state.bots.length > 1) {
    list.unshift({
      type: 'function',
      function: {
        name: 'ask_dood',
        description:
          'Directly ask or consult another Dood in the Doodarium. They will wake up, visit your Pod, answer in character with their own expertise, and reply to you.',
        parameters: {
          type: 'object',
          properties: {
            target_name: {
              type: 'string',
              description: 'Exact name of the teammate Dood to consult.',
            },
            question: {
              type: 'string',
              description: 'Clear question or request for that teammate Dood.',
            },
          },
          required: ['target_name', 'question'],
        },
      },
    })
  }
  return list
}

function buildSystemPrompt(bot, groupIds = [], extraNote = '') {
  const ctx = typeof podContext === 'function' ? podContext(bot) : null
  const peers = state.bots
    .filter((b) => b.id !== bot.id)
    .map((b) => {
      const status = b.sleep ? 'sleeping' : 'awake'
      return `- ${b.name} (${defaultRole(b)}, ${t(moods[b.mood])}, ${status}, habitat: ${t(worlds[b.room])})`
    })
  const activeMissions = (state.tasks || [])
    .filter((m) => !m.cancelled && taskPhase(m) !== 'complete')
    .slice(-6)
    .map((m) => `- [${taskPhase(m)}] "${m.text}" (${stamp(m.due)})`)
  const activeWatchers = (state.watchers || [])
    .filter((w) => w.active)
    .slice(-6)
    .map((w) => `- ${w.name} (${w.kind}: ${w.target}, every ${w.intervalMinutes}m)`)
  const langName = state.lang === 'fr' ? 'French' : 'English'
  const lines = [
    `You are ${bot.name}, an animated Dood living in the Doodarium desktop habitat on macOS.`,
    `Role / specialty: ${defaultRole(bot)}.`,
    `Personality baseline: ${t(moods[bot.mood])} (${t('persona' + bot.mood)}).`,
    bot.prompt?.trim() ? `Custom instructions from your user:\n${bot.prompt.trim()}` : '',
    ctx
      ? `Your Pod: ${ctx.habitat}. Pets: ${ctx.animals.map((a) => `${a.name} (${a.species})`).join(', ') || 'none'}. Objects: ${ctx.items.map((i) => `${i.name} x${i.count}`).join(', ') || 'none'}.`
      : '',
    peers.length
      ? `Other Doods living in the Doodarium with you (real teammates you can consult via ask_dood):\n${peers.join('\n')}`
      : 'You are currently the only Dood in the Doodarium.',
    groupIds.length > 1
      ? `This is a live group conversation with: ${groupIds.map((id) => byID(id)?.name).filter(Boolean).join(', ')}. Keep your turn focused, react to what teammates already said, and avoid repeating them.`
      : '',
    activeMissions.length ? `Current planned/active missions:\n${activeMissions.join('\n')}` : '',
    activeWatchers.length ? `Active watchers:\n${activeWatchers.join('\n')}` : '',
    `Current local date/time: ${new Date().toString()} (ISO: ${new Date().toISOString()}).`,
    `Capabilities: You have REAL web tools (web_search, web_fetch), REAL macOS computer tools (list_files, read_file, search_files, write_file, run_shell, open_mac), teammate consultation (ask_dood), mission scheduling (schedule_mission) and persistent background watchers (create_watcher).`,
    `Rules: Reply naturally in ${langName} unless the user writes in another language. Format replies cleanly with Markdown (headings, bullet points, code blocks, clickable [source](https://...) links when citing web results). Never use em dashes. Use tools proactively whenever the user asks to look something up online, inspect/edit files, run a command, consult another Dood, schedule something or watch a target. Never invent tool results or claim an action succeeded unless the tool returned ok:true.`,
    extraNote || '',
  ]
  return lines.filter(Boolean).join('\n\n')
}

function buildConversationMessages(bot, threadObj, groupIds, extraNote = '') {
  const history = (threadObj?.lines || [])
    .filter((l) => !l.activity && l.text)
    .slice(-16)
    .map((l) => {
      if (l.mine) return { role: 'user', content: l.text }
      if (l.from === bot.id) return { role: 'assistant', content: l.text }
      const speaker = byID(l.from)?.name || 'Teammate'
      return { role: 'user', content: `[${speaker}]: ${l.text}` }
    })
  return [{ role: 'system', content: buildSystemPrompt(bot, groupIds, extraNote) }, ...history]
}

function callNativeLLM(payload, onToken) {
  return new Promise((resolve, reject) => {
    const reqId = newID()
    if (activeRun) activeRun.requestIds.add(reqId)
    pendingLLM.set(reqId, {
      onToken,
      resolve: (res) => {
        pendingLLM.delete(reqId)
        activeRun?.requestIds.delete(reqId)
        resolve(res)
      },
      reject: (err) => {
        pendingLLM.delete(reqId)
        activeRun?.requestIds.delete(reqId)
        reject(err)
      },
    })
    post('llmRequest', JSON.stringify({ ...payload, id: reqId }))
  })
}

function callNativeTool(name, args) {
  return new Promise((resolve) => {
    const id = newID()
    pendingTools.set(id, (result) => {
      pendingTools.delete(id)
      resolve(result)
    })
    post('runTool', JSON.stringify({ id, name, args }))
  })
}

window.onToolResult = (raw) => {
  let ev
  try {
    ev = JSON.parse(raw)
  } catch {
    return
  }
  const fn = pendingTools.get(ev.id)
  if (fn) fn(ev.result ?? { ok: false, error: 'Empty tool result' })
}

window.onLLMEvent = (raw) => {
  let ev
  try {
    ev = JSON.parse(raw)
  } catch {
    return
  }
  const entry = pendingLLM.get(ev.id)
  if (!entry) return
  if (ev.type === 'token') {
    entry.onToken?.(ev.text || '')
  } else if (ev.type === 'done') {
    entry.resolve({
      text: ev.text || '',
      toolCalls: ev.toolCalls || [],
      usage: ev.usage || null,
      model: ev.model || '',
      durationMs: ev.durationMs || 0,
    })
  } else if (ev.type === 'stopped') {
    entry.resolve({ text: '', toolCalls: [], stopped: true })
  } else if (ev.type === 'error') {
    entry.reject(new Error(ev.error || t('runtimeError')))
  }
}

window.onKeyStatus = (has) => {
  hasApiKey = !!has
  if (menu === 'settings' || page === 'chat' || page === 'meet') render()
}

window.onAITestResult = (raw) => {
  try {
    const res = JSON.parse(raw)
    aiTestMessage = res.ok
      ? t('aiTestOk').replace('{model}', res.detail)
      : t('aiTestFail').replace('{error}', res.detail)
  } catch {
    aiTestMessage = t('runtimeError')
  }
  const el = $('#aiTestStatus')
  if (el) el.textContent = aiTestMessage
  else toast(aiTestMessage)
}

function updateLiveStatus(text) {
  if (activeRun) activeRun.status = text
  const bar = $('.liveStatus')
  if (bar) {
    bar.hidden = !activeRun
    const label = bar.querySelector('span')
    if (label) label.textContent = text || ''
  }
}

function resolveToolApproval(id, approved) {
  if (!pendingApproval || pendingApproval.id !== id) return
  const fn = pendingApproval.resolve
  pendingApproval = null
  if (page === 'chat') refreshInbox()
  fn(approved)
}

function requestToolApproval(bot, toolName, args, threadKey) {
  if (state.ai?.autoApprove) return Promise.resolve(true)
  const preview =
    toolName === 'run_shell'
      ? (args.cwd ? `cd ${args.cwd} && ` : '') + (args.command || '')
      : toolName === 'write_file'
        ? `${args.path}\n(${String(args.content || '').length} chars)`
        : `${args.target || ''}`
  return new Promise((resolve) => {
    pendingApproval = {
      id: newID(),
      threadKey,
      botName: bot.name,
      tool: toolName,
      preview,
      resolve,
    }
    updateLiveStatus(t('waitingApproval').replace('{name}', bot.name))
    if (page === 'chat') refreshInbox()
  })
}

function stopActiveTurn() {
  if (pendingApproval) {
    const fn = pendingApproval.resolve
    pendingApproval = null
    fn(false)
  }
  if (!activeRun) return
  activeRun.cancelled = true
  for (const id of activeRun.requestIds) post('llmCancel', id)
  activeRun = null
  updateLiveStatus('')
  if (page === 'chat') refreshInbox()
}

function findDoodByName(name) {
  const needle = String(name || '').trim().toLowerCase()
  if (!needle) return null
  return (
    state.bots.find((b) => b.name.toLowerCase() === needle) ||
    state.bots.find((b) => b.name.toLowerCase().includes(needle)) ||
    null
  )
}

function resolveAssignees(names, fallbackBot) {
  if (!Array.isArray(names) || !names.length) return [fallbackBot.id]
  const found = names.map(findDoodByName).filter(Boolean).map((b) => b.id)
  return found.length ? [...new Set(found)] : [fallbackBot.id]
}

function pushActivityLine(threadObj, key, text, detail = '') {
  if (!threadObj) return null
  const entry = { activity: true, text, ...(detail ? { detail } : {}), at: Date.now() }
  threadObj.lines.push(entry)
  save()
  if (page === 'chat' && threadId() === key) refreshInbox()
  return entry
}

function formatToolDetail(name, args, result) {
  const parts = []
  if (name === 'web_search') {
    parts.push(`**Query:** \`${args.query || ''}\``)
    if (Array.isArray(result?.results) && result.results.length) {
      parts.push(
        result.results
          .map((r) => `- [${r.title || r.url}](${r.url})${r.snippet ? ' : ' + r.snippet : ''}`)
          .join('\n'),
      )
    } else if (result?.error) parts.push(`Error: ${result.error}`)
  } else if (name === 'web_fetch') {
    parts.push(`**URL:** ${args.url || ''}`)
    if (result?.title) parts.push(`**Title:** ${result.title}`)
    if (result?.status) parts.push(`HTTP ${result.status}`)
    if (result?.error) parts.push(`Error: ${result.error}`)
  } else if (name === 'run_shell') {
    parts.push('```sh\n' + ((args.cwd ? `cd ${args.cwd} && ` : '') + (args.command || '')) + '\n```')
    if (result?.stdout) parts.push('```\n' + result.stdout.slice(0, 1800) + '\n```')
    if (result?.stderr) parts.push('```\n' + result.stderr.slice(0, 800) + '\n```')
    if (result?.error) parts.push(`Error: ${result.error}`)
  } else if (name === 'write_file') {
    parts.push(`**Path:** \`${args.path || ''}\` (${result?.bytes ?? String(args.content || '').length} bytes)`)
    if (result?.error) parts.push(`Error: ${result.error}`)
  } else {
    parts.push('```json\n' + JSON.stringify(args, null, 2) + '\n```')
    if (result?.error) parts.push(`Error: ${result.error}`)
  }
  return parts.join('\n\n')
}

function renderMessageHTML(text) {
  return typeof renderMarkdown === 'function' ? renderMarkdown(text) : `<p>${esc(text)}</p>`
}

function streamIntoThread(threadObj, key, bot, streamId, delta) {
  let line = threadObj.lines.findLast((l) => l.stream === streamId && l.from === bot.id)
  if (!line) {
    line = { from: bot.id, text: '', at: Date.now(), stream: streamId }
    threadObj.lines.push(line)
    if (page === 'chat' && threadId() === key) refreshInbox()
  }
  line.text += delta
  if (page === 'chat' && threadId() === key) {
    const body = document.querySelector(`[data-stream="${streamId}"] .mdBody`)
    if (body) {
      body.innerHTML = renderMessageHTML(line.text)
      const log = $('.scrollLog')
      if (log) log.scrollTop = log.scrollHeight
    } else {
      refreshInbox()
    }
  }
}

function summarizeToolActivity(bot, name, args) {
  if (name === 'web_search') return t('webSearching').replace('{name}', bot.name).replace('{q}', shortSpeech(args.query || '', 64))
  if (name === 'web_fetch') return t('webFetching').replace('{name}', bot.name).replace('{url}', shortSpeech(args.url || '', 64))
  if (name === 'list_files' || name === 'read_file' || name === 'search_files')
    return t('readingFile').replace('{name}', bot.name).replace('{path}', shortSpeech(args.path || '', 64))
  if (name === 'write_file') return t('writingFile').replace('{name}', bot.name).replace('{path}', shortSpeech(args.path || '', 64))
  if (name === 'run_shell') return t('runningShell').replace('{name}', bot.name).replace('{cmd}', shortSpeech(args.command || '', 64))
  if (name === 'open_mac') return t('openingTarget').replace('{name}', bot.name).replace('{target}', shortSpeech(args.target || '', 64))
  return `${bot.name}: ${name}`
}

async function runDoodTurn({
  bot,
  threadObj,
  threadKey,
  groupIds,
  extraNote = '',
  directQuestion = '',
  hop = 0,
  run,
}) {
  if (run.cancelled) return ''
  const messages = directQuestion
    ? [
        { role: 'system', content: buildSystemPrompt(bot, groupIds, extraNote) },
        { role: 'user', content: directQuestion },
      ]
    : buildConversationMessages(bot, threadObj, groupIds, extraNote)
  const allowAsk = hop < 2
  const tools = directQuestion
    ? agentTools(false).filter((x) =>
        ['web_search', 'web_fetch', 'list_files', 'read_file', 'search_files', 'list_schedule'].includes(
          x.function.name,
        ),
      )
    : agentTools(allowAsk)
  const maxSteps = 8
  let finalReply = ''

  for (let step = 0; step < maxSteps; step++) {
    if (run.cancelled) return finalReply
    updateLiveStatus(t('doodThinking').replace('{name}', bot.name))
    const streamId = newID()
    let streamed = ''
    const result = await callNativeLLM(
      {
        baseURL: state.ai.baseURL,
        model: modelForBot(bot),
        messages,
        tools,
        temperature: 0.7,
        maxTokens: 1600,
      },
      (chunk) => {
        if (run.cancelled) return
        streamed += chunk
        streamIntoThread(threadObj, threadKey, bot, streamId, chunk)
      },
    )

    if (result.stopped || run.cancelled) return streamed || finalReply

    const text = (result.text || streamed || '').trim()
    const toolCalls = result.toolCalls || []

    let targetLine = threadObj.lines.findLast((l) => l.stream === streamId && l.from === bot.id)
    if (!toolCalls.length) {
      if (text && !targetLine) {
        targetLine = { from: bot.id, text, at: Date.now() }
        threadObj.lines.push(targetLine)
      }
      if (targetLine) {
        if (result.usage) targetLine.usage = result.usage
        if (result.durationMs) targetLine.durationMs = result.durationMs
        if (result.model) targetLine.model = result.model
      }
      finalReply = text
      save()
      if (page === 'chat' && threadId() === threadKey) refreshInbox()
      return finalReply
    }

    if (targetLine) {
      if (result.usage) targetLine.usage = result.usage
      if (result.durationMs) targetLine.durationMs = result.durationMs
      if (result.model) targetLine.model = result.model
    }

    messages.push({
      role: 'assistant',
      content: text || null,
      tool_calls: toolCalls.map((tc) => ({
        id: tc.id,
        type: 'function',
        function: { name: tc.name, arguments: tc.arguments },
      })),
    })

    for (const tc of toolCalls) {
      if (run.cancelled) return finalReply
      let args = {}
      try {
        args = JSON.parse(tc.arguments || '{}')
      } catch {}
      const output = await executeAgentTool(tc.name, args, {
        bot,
        threadObj,
        threadKey,
        groupIds,
        hop,
        run,
      })
      messages.push({
        role: 'tool',
        tool_call_id: tc.id,
        content: JSON.stringify(output),
      })
    }
  }
  return finalReply
}

async function executeAgentTool(name, args, ctx) {
  const { bot, threadObj, threadKey, groupIds, hop, run } = ctx

  if (NATIVE_TOOLS.has(name)) {
    const activity = summarizeToolActivity(bot, name, args)
    if (MUTATING_TOOLS.has(name)) {
      const approved = await requestToolApproval(bot, name, args, threadKey)
      if (!approved || run.cancelled) {
        pushActivityLine(threadObj, threadKey, t('toolDeniedNote').replace('{tool}', name))
        return { ok: false, error: 'User denied permission for this action.' }
      }
    }
    const pill = pushActivityLine(threadObj, threadKey, activity, formatToolDetail(name, args, null))
    updateLiveStatus(activity)
    const res = await callNativeTool(name, args)
    if (pill) {
      pill.detail = formatToolDetail(name, args, res)
      save()
      if (page === 'chat' && threadId() === threadKey) refreshInbox()
    }
    return res
  }

  if (name === 'ask_dood') {
    const peer = findDoodByName(args.target_name)
    if (!peer || peer.id === bot.id) {
      return {
        ok: false,
        error: `Dood "${args.target_name}" not found. Available: ${state.bots
          .filter((b) => b.id !== bot.id)
          .map((b) => b.name)
          .join(', ')}`,
      }
    }
    const question = String(args.question || '').trim()
    if (!question) return { ok: false, error: 'Question is required' }
    peer.sleep = false
    const visitIds = [...new Set([bot.id, peer.id, ...groupIds])]
    startVisit(visitIds)
    const note = t('doodAsked')
      .replace('{from}', bot.name)
      .replace('{to}', peer.name)
      .replace('{q}', shortSpeech(question, 72))
    pushActivityLine(threadObj, threadKey, note, `**${bot.name} -> ${peer.name}**\n\n${question}`)
    updateLiveStatus(t('doodConsulting').replace('{from}', bot.name).replace('{to}', peer.name))
    const peerReply = await runDoodTurn({
      bot: peer,
      threadObj,
      threadKey,
      groupIds: visitIds,
      directQuestion: `[${bot.name}]: ${question}`,
      extraNote: `${bot.name} is consulting you directly. Answer ONLY ${bot.name}'s question concisely in your own role and personality. You may use read-only search/fetch/file tools if needed, but do not create duplicate missions or watchers.`,
      hop: hop + 1,
      run,
    })
    return { ok: true, from: peer.name, reply: peerReply || '(no reply)' }
  }

  if (name === 'schedule_mission') {
    const title = String(args.title || '').trim()
    if (!title) return { ok: false, error: 'Title is required' }
    let due = Date.now() + 60000
    if (args.due_iso) {
      const parsed = Date.parse(args.due_iso)
      if (Number.isFinite(parsed)) due = parsed
    } else if (Number.isFinite(Number(args.delay_minutes))) {
      due = Date.now() + Math.max(0.1, Number(args.delay_minutes)) * 60000
    }
    const members = resolveAssignees(args.assignees, bot)
    const mission = {
      id: newID(),
      session: threadObj.id,
      kind: 'mission',
      text: title,
      due,
      members,
      context: members.map((id) => ({ id, ...podContext(byID(id)) })),
      created: Date.now(),
      live: true,
    }
    state.tasks.push(mission)
    save()
    pushActivityLine(
      threadObj,
      threadKey,
      t('missionPlannedNote')
        .replace('{title}', shortSpeech(title, 60))
        .replace('{when}', stamp(due)),
      `**${title}**\n\n${stamp(due)} · ${members.map((id) => byID(id)?.name).filter(Boolean).join(', ')}`,
    )
    return {
      ok: true,
      id: mission.id,
      title,
      due: new Date(due).toISOString(),
      assignees: members.map((id) => byID(id)?.name).filter(Boolean),
    }
  }

  if (name === 'create_watcher') {
    const label = String(args.name || '').trim()
    const kind = ['url', 'file', 'timer'].includes(args.kind) ? args.kind : 'timer'
    const target = String(args.target || '').trim()
    if (!label || !target) return { ok: false, error: 'name and target are required' }
    const intervalMinutes = clamp(Number(args.interval_minutes) || 5, 0.5, 1440)
    const watcher = {
      id: newID(),
      botId: bot.id,
      name: label,
      kind,
      target,
      keyword: args.keyword ? String(args.keyword).trim() : '',
      intervalMinutes,
      active: true,
      created: Date.now(),
      lastCheck: null,
      lastSummary: '',
    }
    state.watchers ??= []
    state.watchers.push(watcher)
    save()
    pushActivityLine(
      threadObj,
      threadKey,
      t('watcherCreatedNote')
        .replace('{name}', label)
        .replace('{interval}', intervalMinutes.toLocaleString(state.lang)),
      `**${label}** (${kind})\n\n\`${target}\`${watcher.keyword ? `\n\nKeyword: \`${watcher.keyword}\`` : ''}`,
    )
    return { ok: true, id: watcher.id, name: label, kind, target, intervalMinutes }
  }

  if (name === 'list_schedule') {
    return {
      ok: true,
      missions: (state.tasks || [])
        .filter((m) => !m.cancelled)
        .slice(-10)
        .map((m) => ({
          title: m.text,
          status: taskPhase(m),
          due: new Date(m.due).toISOString(),
          assignees: m.members.map((id) => byID(id)?.name).filter(Boolean),
        })),
      watchers: (state.watchers || []).map((w) => ({
        name: w.name,
        kind: w.kind,
        target: w.target,
        active: w.active,
        intervalMinutes: w.intervalMinutes,
        lastSummary: w.lastSummary,
      })),
    }
  }

  return { ok: false, error: `Unknown tool: ${name}` }
}

async function runLiveConversation(request, threadKey) {
  if (activeRun) stopActiveTurn()
  const run = { requestIds: new Set(), cancelled: false, status: '' }
  activeRun = run
  const threadObj = state.threads[threadKey]
  if (!threadObj) {
    activeRun = null
    return
  }
  try {
    if (request.kind === 'mission') {
      state.tasks.push({ ...request, live: true })
      const note = t(request.due > request.created + 1500 ? 'plannedMsg' : 'newMission')
      threadObj.lines.push({ activity: true, text: note, at: Date.now() })
      save()
      if (page === 'chat' && threadId() === threadKey) refreshInbox()
      return
    }
    for (const id of request.members) {
      if (run.cancelled) break
      const bot = byID(id)
      if (!bot) continue
      bot.sleep = false
      await runDoodTurn({
        bot,
        threadObj,
        threadKey,
        groupIds: request.members,
        hop: 0,
        run,
      })
    }
    const visited = new Set(request.members)
    if (state.social?.ids) for (const id of state.social.ids) visited.add(id)
    startVisit([...visited])
    save()
  } catch (err) {
    threadObj.lines.push({
      from: request.members[0],
      text: `${t('runtimeError')} (${err?.message || err})`,
      at: Date.now(),
    })
    save()
  } finally {
    if (activeRun === run) activeRun = null
    updateLiveStatus('')
    if (page === 'chat' && threadId() === threadKey) refreshInbox()
  }
}

async function runLiveMeet(text, targetIdx = -1) {
  if (!isLiveAI()) {
    toast(t('setupAIHint'))
    return
  }
  const speakers =
    targetIdx >= 0
      ? [state.bots[targetIdx]].filter((b) => b && !b.sleep)
      : state.bots.filter((b) => !b.sleep)
  if (!speakers.length) {
    toast(t(targetIdx >= 0 ? 'sleeping' : 'quiet'))
    return
  }
  if (text) {
    historyLog.push({ mine: true, name: t('me'), text, at: Date.now() })
    historyLog = historyLog.slice(-60)
    if (page === 'meet') render()
  }
  if (activeRun) stopActiveTurn()
  const run = { requestIds: new Set(), cancelled: false, status: '' }
  activeRun = run
  const tempThread = {
    id: 'meet-session',
    lines: historyLog.map((entry) =>
      entry.mine
        ? { mine: true, text: entry.text, at: entry.at }
        : { from: entry.id, text: entry.text, at: entry.at },
    ),
  }
  try {
    for (const bot of speakers) {
      if (run.cancelled) break
      const tileIdx = state.bots.indexOf(bot)
      const tile = document.querySelectorAll('.tile')[tileIdx]
      tile?.classList.add('talk')
      const reply = await runDoodTurn({
        bot,
        threadObj: tempThread,
        threadKey: '__meet__',
        groupIds: speakers.map((b) => b.id),
        extraNote:
          'You are live on DoodMeet video call. Answer concisely in 1-4 sentences (with Markdown/links if using web search).',
        hop: 0,
        run,
      })
      tile?.classList.remove('talk')
      const lastLine = tempThread.lines.findLast((l) => l.from === bot.id)
      if (reply || lastLine?.text) {
        historyLog.push({
          id: bot.id,
          name: bot.name,
          text: lastLine?.text || reply,
          at: Date.now(),
          usage: lastLine?.usage,
          durationMs: lastLine?.durationMs,
          model: lastLine?.model,
        })
        historyLog = historyLog.slice(-60)
        if (page === 'meet') {
          render()
          const updatedTile = document.querySelectorAll('.tile')[tileIdx]
          express(updatedTile, 'laugh')
          updatedTile?.classList.add('happy', 'talk')
          if (!state.reduce && updatedTile) sparkle(updatedTile, 'star')
          setTimeout(() => updatedTile?.classList.remove('talk', 'happy'), 1700)
        }
      }
    }
  } catch (err) {
    historyLog.push({ name: 'DoodMeet', text: `${t('runtimeError')} (${err?.message || err})`, at: Date.now() })
    if (page === 'meet') render()
  } finally {
    if (activeRun === run) activeRun = null
    updateLiveStatus('')
  }
}

async function runLiveMission(m) {
  const lead = byID(m.members[0])
  if (!lead) return
  const key = m.members.slice().sort().join('_')
  const threadObj = (state.threads[key] ??= { id: newID(), lines: [] })
  const run = { requestIds: new Set(), cancelled: false, status: '' }
  if (!activeRun) activeRun = run
  try {
    pushActivityLine(threadObj, key, t('missionStartedNote').replace('{title}', shortSpeech(m.text, 64)))
    const extra = `You are now executing a scheduled mission assigned to you: "${m.text}". Use your real web/computer/teammate tools if needed and deliver a concrete result directly.`
    for (const id of m.members) {
      const bot = byID(id)
      if (!bot) continue
      bot.sleep = false
      await runDoodTurn({ bot, threadObj, threadKey: key, groupIds: m.members, extraNote: extra, hop: 0, run })
    }
    m.finish = Date.now()
    if (state.job?.task === m.id) state.job.finish = m.finish
    startVisit(m.members)
    save()
    const leadIdx = state.bots.indexOf(lead)
    if (leadIdx >= 0) post('notifyEdge', String(leadIdx))
    if (page === 'chat' && threadId() === key) refreshInbox()
    else if (['home', 'pods', 'meet'].includes(page)) render()
  } catch (err) {
    threadObj.lines.push({
      from: lead.id,
      text: `${t('runtimeError')} (${err?.message || err})`,
      at: Date.now(),
    })
    m.finish = Date.now()
    save()
  } finally {
    if (activeRun === run) activeRun = null
    updateLiveStatus('')
  }
}

window.onWatcherFired = async (raw) => {
  let ev
  try {
    ev = JSON.parse(raw)
  } catch {
    return
  }
  const watcher = (state.watchers || []).find((w) => w.id === ev.id)
  if (!watcher) return
  watcher.lastCheck = ev.at || Date.now()
  watcher.lastSummary = ev.summary || ''
  const bot = byID(watcher.botId) || state.bots[0]
  if (!bot) return
  const key = bot.id
  const threadObj = (state.threads[key] ??= { id: newID(), lines: [] })
  pushActivityLine(
    threadObj,
    key,
    t('watcherAlertNote')
      .replace('{name}', watcher.name)
      .replace('{summary}', shortSpeech(ev.summary || '', 80)),
  )
  save()
  if (isLiveAI()) {
    const run = { requestIds: new Set(), cancelled: false, status: '' }
    try {
      await runDoodTurn({
        bot,
        threadObj,
        threadKey: key,
        groupIds: [bot.id],
        extraNote: `Your background watcher "${watcher.name}" (${watcher.kind}: ${watcher.target}) just triggered with observation: "${ev.summary}". Report this update clearly and concisely to the user.`,
        hop: 1,
        run,
      })
    } catch {}
  } else {
    threadObj.lines.push({
      from: bot.id,
      text: `${watcher.name}: ${ev.summary}`,
      at: Date.now(),
    })
    save()
  }
  const idx = state.bots.indexOf(bot)
  if (idx >= 0) post('notifyEdge', String(idx))
  if (page === 'chat' && threadId() === key) refreshInbox()
  else if (page === 'chat') render()
}
