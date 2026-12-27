const assert = require('node:assert/strict')
const test = require('node:test')
const { runInNewContext } = require('node:vm')
const { readFileSync } = require('node:fs')
const { resolve } = require('node:path')

function loadMarkdown() {
  const ctx = { state: { lang: 'en' }, t: (k) => k }
  runInNewContext(readFileSync(resolve(__dirname, '../Web/markdown.js'), 'utf8'), ctx)
  return ctx
}

test('renderMarkdown formats headings, lists, links, code blocks and escapes HTML safely', () => {
  const { renderMarkdown } = loadMarkdown()
  const input = [
    '# Title',
    '',
    'Hello **world** with `code` and [Swift](https://swift.org) plus https://example.com/path.',
    '',
    '<script>alert(1)</script>',
    '[bad](javascript:alert(1))',
    '',
    '- first item',
    '- second item',
    '',
    '```js',
    'const x = 1 < 2',
    '```',
  ].join('\n')
  const html = renderMarkdown(input)
  assert.match(html, /<h3 class="mdH">Title<\/h3>/)
  assert.match(html, /<strong>world<\/strong>/)
  assert.match(html, /<code>code<\/code>/)
  assert.match(html, /data-url="https:\/\/swift\.org"/)
  assert.match(html, /data-url="https:\/\/example\.com\/path"/)
  assert(!html.includes('<script>'))
  assert(!html.includes('javascript:'))
  assert.match(html, /<ul class="mdList"><li>first item<\/li><li>second item<\/li><\/ul>/)
  assert.match(html, /<span class="codeLang">js<\/span>/)
  assert.match(html, /const x = 1 &lt; 2/)
})

test('renderMarkdown renders tables cleanly', () => {
  const { renderMarkdown } = loadMarkdown()
  const html = renderMarkdown('| Col A | Col B |\n| --- | --- |\n| 1 | **two** |')
  assert.match(html, /<table class="mdTable">/)
  assert.match(html, /<th>Col A<\/th>/)
  assert.match(html, /<td><strong>two<\/strong><\/td>/)
})

test('formatMessageMeta displays token counts and duration cleanly', () => {
  const { formatMessageMeta } = loadMarkdown()
  const html = formatMessageMeta({
    usage: { prompt_tokens: 200, completion_tokens: 45, total_tokens: 245 },
    durationMs: 1350,
    model: 'deepseek-v4-flash',
  })
  assert.match(html, /245 tok · 1\.4s/)
  assert.match(html, /in: 200 · out: 45 · deepseek-v4-flash/)
})
