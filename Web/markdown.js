'use strict'

function escapeHTML(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function safeURL(raw) {
  const s = String(raw || '').trim()
  if (/^(https?:\/\/|mailto:)/i.test(s)) return s
  return ''
}

function renderInlineMarkdown(raw) {
  const placeholders = []
  const hold = (html) => {
    const token = `\u0000M${placeholders.length}\u0000`
    placeholders.push(html)
    return token
  }

  let text = escapeHTML(raw)

  // Inline code first so contents are never parsed as markdown or URLs
  text = text.replace(/`([^`\n]+)`/g, (_, code) => hold(`<code>${code}</code>`))

  // Markdown links [label](url)
  text = text.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, url) => {
    const clean = safeURL(url.replaceAll('&amp;', '&'))
    if (!clean) return label
    return hold(
      `<a class="mdLink" href="${escapeHTML(clean)}" data-url="${escapeHTML(clean)}" target="_blank" rel="noopener noreferrer">${label}</a>`,
    )
  })

  // Auto-link bare http/https URLs
  text = text.replace(/(^|[\s(>])(https?:\/\/[^\s<)\]]+)/g, (m, pre, url) => {
    let trimmed = url
    let trail = ''
    while (/[.,;:!?)]$/.test(trimmed)) {
      if (trimmed.endsWith(')') && (trimmed.match(/\(/g) || []).length >= (trimmed.match(/\)/g) || []).length) {
        break
      }
      trail = trimmed.slice(-1) + trail
      trimmed = trimmed.slice(0, -1)
    }
    const clean = safeURL(trimmed.replaceAll('&amp;', '&'))
    if (!clean) return m
    return (
      pre +
      hold(
        `<a class="mdLink" href="${escapeHTML(clean)}" data-url="${escapeHTML(clean)}" target="_blank" rel="noopener noreferrer">${escapeHTML(trimmed)}</a>`,
      ) +
      trail
    )
  })

  // Bold, italic, strikethrough
  text = text.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
  text = text.replace(/__([^_\n]+)__/g, '<strong>$1</strong>')
  text = text.replace(/~~([^~\n]+)~~/g, '<del>$1</del>')
  text = text.replace(/(^|[^\w*])\*([^*\n]+)\*(?!\*)/g, '$1<em>$2</em>')

  // Restore placeholders
  text = text.replace(/\u0000M(\d+)\u0000/g, (_, idx) => placeholders[Number(idx)] || '')
  return text
}

function renderTableBlock(lines) {
  const splitRow = (line) =>
    line
      .trim()
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map((c) => c.trim())
  const header = splitRow(lines[0])
  const bodyRows = lines.slice(2).map(splitRow)
  const thead = `<thead><tr>${header.map((c) => `<th>${renderInlineMarkdown(c)}</th>`).join('')}</tr></thead>`
  const tbody = `<tbody>${bodyRows
    .map((row) => `<tr>${header.map((_, i) => `<td>${renderInlineMarkdown(row[i] || '')}</td>`).join('')}</tr>`)
    .join('')}</tbody>`
  return `<div class="mdTableWrap"><table class="mdTable">${thead}${tbody}</table></div>`
}

function renderMarkdown(source) {
  const input = String(source ?? '').replace(/\r\n?/g, '\n')
  if (!input.trim()) return ''

  const codeBlocks = []
  const withPlaceholders = input.replace(/```([a-zA-Z0-9_+-]*)\n([\s\S]*?)```/g, (_, lang, code) => {
    const idx = codeBlocks.length
    const cleanCode = code.replace(/\n$/, '')
    const langTag = lang ? `<span class="codeLang">${escapeHTML(lang)}</span>` : ''
    const copyLabel = typeof t === 'function' ? t('copy') : 'Copy'
    codeBlocks.push(
      `<div class="mdCode"><div class="codeHead">${langTag}${typeof codeActions==='function'?codeActions(lang,cleanCode):''}<button type="button" class="copyCode"  data-copy-code="1">${escapeHTML(copyLabel)}</button></div><pre><code>${escapeHTML(cleanCode)}</code></pre></div>`,
    )
    return `\n\u0000B${idx}\u0000\n`
  })

  const lines = withPlaceholders.split('\n')
  const out = []
  let i = 0

  while (i < lines.length) {
    const line = lines[i]
    const trimmed = line.trim()

    if (!trimmed) {
      i++
      continue
    }

    const blockMatch = trimmed.match(/^\u0000B(\d+)\u0000$/)
    if (blockMatch) {
      out.push(codeBlocks[Number(blockMatch[1])])
      i++
      continue
    }

    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      out.push('<hr class="mdHr">')
      i++
      continue
    }

    const heading = trimmed.match(/^(#{1,4})\s+(.+)$/)
    if (heading) {
      const level = Math.min(4, heading[1].length + 2)
      out.push(`<h${level} class="mdH">${renderInlineMarkdown(heading[2])}</h${level}>`)
      i++
      continue
    }

    // Markdown table
    if (
      trimmed.includes('|') &&
      i + 1 < lines.length &&
      /^\s*\|?(\s*:?-{3,}:?\s*\|)+\s*:?-{3,}:?\s*\|?\s*$/.test(lines[i + 1])
    ) {
      const tbl = [lines[i], lines[i + 1]]
      i += 2
      while (i < lines.length && lines[i].trim().includes('|') && lines[i].trim()) {
        tbl.push(lines[i])
        i++
      }
      out.push(renderTableBlock(tbl))
      continue
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines = []
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''))
        i++
      }
      out.push(`<blockquote class="mdQuote">${quoteLines.map(renderInlineMarkdown).join('<br>')}</blockquote>`)
      continue
    }

    // Unordered list
    if (/^[-*+]\s+/.test(trimmed)) {
      const items = []
      while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
        items.push(`<li>${renderInlineMarkdown(lines[i].trim().replace(/^[-*+]\s+/, ''))}</li>`)
        i++
      }
      out.push(`<ul class="mdList">${items.join('')}</ul>`)
      continue
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items = []
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(`<li>${renderInlineMarkdown(lines[i].trim().replace(/^\d+\.\s+/, ''))}</li>`)
        i++
      }
      out.push(`<ol class="mdList">${items.join('')}</ol>`)
      continue
    }

    // Paragraph (collect consecutive plain lines)
    const para = []
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^\u0000B\d+\u0000$/.test(lines[i].trim()) &&
      !/^(#{1,4}\s+|[-*+]\s+|\d+\.\s+|>|(-{3,}|\*{3,}|_{3,})$)/.test(lines[i].trim())
    ) {
      para.push(renderInlineMarkdown(lines[i]))
      i++
    }
    out.push(`<p>${para.join('<br>')}</p>`)
  }

  return out.join('')
}

function formatMessageTime(ts, lang = state?.lang || 'en') {
  if (!ts) return ''
  const date = new Date(ts)
  const now = new Date()
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  return new Intl.DateTimeFormat(
    lang,
    sameDay ? { timeStyle: 'short' } : { dateStyle: 'short', timeStyle: 'short' },
  ).format(date)
}

function formatMessageMeta(line, lang = state?.lang || 'en') {
  const parts = []
  const u = line?.usage
  const total = u?.total_tokens || (u ? (u.prompt_tokens || 0) + (u.completion_tokens || 0) : 0)
  if (total > 0) {
    parts.push(`${new Intl.NumberFormat(lang).format(total)} tok`)
  }
  if (line?.durationMs > 0) {
    const secs = (line.durationMs / 1000).toFixed(1)
    parts.push(`${secs}s`)
  }
  if (!parts.length) return ''
  const tipParts = []
  if (u?.prompt_tokens) tipParts.push(`in: ${u.prompt_tokens}`)
  if (u?.completion_tokens) tipParts.push(`out: ${u.completion_tokens}`)
  if (line.model) tipParts.push(line.model)
  const tip = tipParts.length ? ` title="${escapeHTML(tipParts.join(' · '))}"` : ''
  return `<span class="metaBadge"${tip}>${escapeHTML(parts.join(' · '))}</span>`
}
