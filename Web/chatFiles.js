'use strict'
// Files are local to the unsent draft. Only names are retained in the transcript.
const chatFiles = new Map()
let pendingFiles = null
function pickFiles() {
  if (pendingFiles || !bridge) return
  pendingFiles = draftKey()
  post('pickChatFiles', pendingFiles)
  renderFiles()
}
window.pickedFiles = (key, files, count) => {
  if (key !== pendingFiles) return
  pendingFiles = null
  const previous = chatFiles.get(key) || []
  if (files.length < count || files.length + previous.length > 3) toast(t('fileRejected'))
  if (files.length) {
    if (!chatFiles.has(key) && chatFiles.size >= 8) {
      toast(t('draftLimit'))
      renderFiles()
      return
    }
    chatFiles.set(key, [...previous, ...files].slice(0, 3))
  }
  renderFiles()
}
function renderFiles() {
  const target = $('#fileDraft')
  if (!target) return
  const key = draftKey()
  const items = chatFiles.get(key) || []
  target.replaceChildren()
  if (pendingFiles === key) target.textContent = t('readingFiles')
  for (const file of items) {
    const button = document.createElement('button')
    button.type = 'button'
    if (file.thumb || file.jpeg) {
      const image = document.createElement('img')
      image.alt = ''
      image.src = 'data:image/jpeg;base64,' + (file.thumb || file.jpeg)
      button.append(image)
    }
    const label = document.createElement('span')
    label.textContent = file.name + (file.partial ? ' · ' + t('partialFile') : '')
    button.append(label, ' ×')
    button.title = t('removeFile') + ' · ' + file.name
    button.onclick = () => {
      items.splice(items.indexOf(file), 1)
      if (!items.length) chatFiles.delete(key)
      renderFiles()
    }
    target.append(button)
  }
  if (items.length) {
    const note = document.createElement('small')
    note.textContent = t('fileNotice')
    target.append(note)
  }
}

let activeTerminal = null
function codeActions(lang, code) {
  if (!bridge || code.includes('--insecure-storage')) return ''
  const html = /^html?$/i.test(lang) || (!lang && /^\s*<(?:!doctype html|html[ >])/i.test(code))
  const shell = /^(?:sh|shell|zsh|bash|console|terminal)$/i.test(lang)
  if (!html && !shell) return ''
  const op = html ? 'previewHTML' : 'openTerminal'
  return `<button type="button" class="copyCode codeAction" data-code-action="${op}">${esc(t(op))}</button>`
}
function previewLink(bot, path) {
  if (!bridge || !/\.html?$/i.test(path)) return ''
  return btn(
    'previewFile:' + bot + ':' + encodeURIComponent(path),
    t('previewHTML'),
    'previewHTML',
    'chipBtn',
  )
}
function showCodeAction(button) {
  const block = button.closest('.mdCode')
  const code = block?.querySelector('pre code')?.textContent || ''
  if (!code.trim()) return
  if (button.dataset.codeAction === 'previewHTML') {
    if (new Blob([code]).size > 2097152) return toast(t('previewError'))
    return post('previewHTML', code)
  }
  if (activeTerminal) return
  const sender = block.closest('.answerRow')?.querySelector('.avatar')?.dataset.bot
  const bot = byID(sender || recipients[0])
  if (!bot?.workspace || !hasPack(bot, 'dev')) return toast(t('terminalWorkspace'))
  const workspace = bot.workspace
  const dialog = openSheet(
    t('openTerminal'),
    `
    <small>${esc(bot.name)} · zsh · ${esc(workspace)}</small>
    <small>${t('terminalNotice')}</small>
    <form class="terminalForm"><textarea spellcheck="false" aria-label="${t('commandText')}" maxlength="32768"></textarea>
      <pre tabindex="0" aria-live="off" hidden></pre>
      <div class="terminalOps"><output></output><button type="button" hidden>${t('stop')}</button><button type="submit">${t('commandRun')}</button></div>
    </form>`,
  )
  dialog.classList.add('terminalPanel')
  const form = dialog.querySelector('form'),
    field = form.querySelector('textarea')
  const result = form.querySelector('pre'),
    status = form.querySelector('output')
  const [stop, run] = form.querySelectorAll('button')
  field.value = code
    .replace(/^\s*\$ /gm, '')
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '')
  field.focus()
  const id = newID()
  const send = (op, text = '') => post('terminal', JSON.stringify({ op, text, bot: bot.id, id, workspace }))
  let busy = false,
    original = ''
  function end() {
    if (!busy) return
    busy = false
    field.value = original
    stop.hidden = true
    run.textContent = t('commandRun')
  }
  activeTerminal = {
    id,
    update(output, exit, clipped) {
      const following = result.scrollHeight - result.scrollTop - result.clientHeight <= 2
      result.hidden = false
      result.textContent = output.replace(/\x1b\[[0-9;]*m/g, '')
      if (following) result.scrollTop = result.scrollHeight
      if (exit === -1) return
      end()
      status.textContent =
        (exit === -2 ? t('terminalWorkspace') : t('commandExit').replace('{n}', exit)) +
        (clipped ? ' · ' + t('partialFile') : '')
    },
  }
  form.onsubmit = (e) => {
    e.preventDefault()
    if (busy) {
      send('input', field.value)
      field.value = ''
      return
    }
    if (!field.value.trim()) return
    original = field.value
    busy = true
    stop.hidden = false
    run.textContent = t('terminalInput')
    status.textContent = t('terminalRunning')
    field.value = ''
    result.textContent = ''
    result.hidden = false
    send('run', original)
  }
  stop.onclick = () => send('stop')
  dialog.addEventListener(
    'close',
    () => {
      if (busy) send('stop')
      activeTerminal = null
    },
    { once: true },
  )
}
window.terminalOutput = (id, ...args) => {
  if (id === activeTerminal?.id) activeTerminal.update(...args)
}

function showVoice() {
  const button = document.querySelector('[data-action="voiceDraft"]')
  if (!button) return
  const label = t(window.dictating ? 'voiceStop' : 'voiceDraft')
  button.title = label
  button.setAttribute('aria-label',label)
  button.setAttribute('aria-pressed',String(!!window.dictating))
  button.innerHTML = icon(window.dictating ? 'stop' : 'mic')
}
function stopVoice() {
  if (!window.dictating) return
  window.dictating = null
  post('voiceDraft','')
  showVoice()
}
function toggleVoice() {
  if (window.dictating) return stopVoice()
  const field = $('#quick')
  if (!field) return
  const start = field.selectionStart
  const id = newID()
  window.dictating = { id, key:draftKey(), before:field.value.slice(0,start), after:field.value.slice(start), last:field.value }
  showVoice()
  post('voiceDraft',JSON.stringify({id,lang:state.lang}))
}
window.voiceResult = (id,status,text)=>{
  const session = window.dictating
  if (session?.id !== id) return
  const field = $('#quick')
  if (!field || draftKey()!==session.key || session.last!==field.value) return stopVoice()
  if (status==='listening') return toast(t('voiceListening'))
  if (status!=='text') {
    window.dictating=null
    showVoice()
    if (status!=='done')toast(t(status))
    return
  }
  const insert = (/\S$/.test(session.before)?' ':'')+text+(/^\S/.test(session.after)?' ':'')
  const prefix=session.before+insert.slice(0,field.maxLength-session.before.length-session.after.length)
  session.last=field.value=prefix+session.after
  field.setSelectionRange(prefix.length,prefix.length)
  field.dispatchEvent(new Event('input',{bubbles:true}))
  if (field.value.length>=field.maxLength)stopVoice()
}
document.addEventListener('input',e=>{
  if(e.target.id==='quick'&&e.isTrusted&&window.dictating)stopVoice()
},true)
window.addEventListener('pagehide',stopVoice)
