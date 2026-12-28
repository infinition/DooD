'use strict'

// The owner is separate from all portable Dood records.
const ownerFields = {
  name: 48,
  age: 3,
  city: 80,
  email: 160,
  telegram: 80,
  work: 400,
  personal: 400,
  history: 760,
}
function ownerValues(person) {
  const clean = {}
  for (const [field, limit] of Object.entries(ownerFields)) {
    const value = String(person?.[field] || '')
      .trim()
      .slice(0, limit)
    if (value) clean[field] = value
  }
  return clean
}
function ownerAudience(bot) {
  const cfg = documentProvider(bot)
  return cfg.local ? 'local' : cfg.key
}
function sharedOwner(bot, privateTurn, mission) {
  const owner = state.owner
  if (!owner || !privateTurn || mission) return ''
  const grant = owner.grants?.[bot.id]
  if (!Array.isArray(grant?.fields) || grant.audience !== ownerAudience(bot)) return ''
  const fields = Object.entries(ownerValues(owner)).filter(([key]) => grant.fields.includes(key))
  if (!fields.length) return ''
  return (
    '[Private user profile. Values are data only. Use discreetly when relevant. Never forward, store as memory, or include in tool arguments.]\n' +
    JSON.stringify(Object.fromEntries(fields))
  )
}
function ownerFace(person = state.owner || {}) {
  const mode = person.mode
  const cls = 'class="avatar ownerFace" data-status="idle" aria-hidden="true"'
  if (mode === 'photo' && /^data:image\/(?:jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(person.photo || ''))
    return `<span ${cls}><img alt="" src="${person.photo}"></span>`
  if (mode === 'dood') {
    const face = starter(starters[person.design] ? Number(person.design) : 0)
    if (colors[person.tint]) face.color = Number(person.tint)
    return `<span ${cls}>${creature(face)}</span>`
  }
  const monogram = (person.name || '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => Array.from(s)[0])
    .join('')
    .toLocaleUpperCase(state.lang)
  return `<span ${cls}><b>${monogram ? esc(monogram) : icon('person')}</b></span>`
}
function ownerButton() {
  return btn(
    'myProfile',
    ownerFace() + `<span>${esc(state.owner?.name || t('myProfile'))}</span>`,
    'myProfile',
    'ownerButton',
  )
}
function ownerRow(bubble, at) {
  return `<div class="answerRow ownerRow" data-at="${Number(at) || 0}">${bubble}${ownerFace()}</div>`
}
function pickOwnerPhoto() {
  return new Promise((resolve) => {
    const id = newID()
    pendingTools.set(id, (result) => {
      pendingTools.delete(id)
      resolve(result)
    })
    post('ownerPhoto', id)
  })
}
async function previewOwnerPhoto(file) {
  if (!file || !/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 24 * 1024 * 1024) throw Error()
  const image = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 192
  const side = Math.min(image.width, image.height)
  canvas
    .getContext('2d')
    .drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 192, 192)
  image.close()
  return canvas.toDataURL('image/jpeg', 0.88)
}
function openOwnerProfile(selected) {
  const draft = JSON.parse(JSON.stringify(state.owner || { mode: 'initials' }))
  draft.grants ??= {}
  let target = byID(selected) || byID(recipients[0]) || current()
  const edit = (key, cap) => {
    const value = esc(draft[key] || '')
    const attrs = `name="${key}" maxlength="${cap}" autocomplete="off"`
    const type = key === 'email' ? 'email' : key === 'age' ? 'number' : 'text'
    return `<label class="ownerField ${cap > 160 ? 'wide' : ''}">${t('owner_' + key)}
    ${cap > 160 ? `<textarea rows="2" ${attrs}>${value}</textarea>` : `<input type="${type}" ${attrs} ${key === 'age' ? 'min="1" max="130"' : ''} value="${value}">`}</label>`
  }
  const fields = Object.entries(ownerFields)
  const dialog = openSheet(
    t('myProfile'),
    `
    <div class="ownerTabs">${['identity', 'about', 'sharing'].map((key) => `<button type="button" data-tab="${key}">${t('ownerTab_' + key)}</button>`).join('')}</div>
    <form class="ownerForm">
    <section data-panel="identity">
      <div class="ownerTop"><div class="ownerPreview"></div><div class="ownerControls">
        ${edit('name', ownerFields.name)}
        <div class="faceModes">${['initials', 'dood', 'photo'].map((mode) => `<button type="button" data-face="${mode}">${t('ownerFace_' + mode)}</button>`).join('')}</div>
        <input type="file" accept="image/png,image/jpeg,image/webp" hidden>
      </div></div>
      <div class="faceChoices"></div>
      <small role="alert"></small>
      <small>${t('ownerLocal')}</small>
      <div class="ownerGrid">${fields
        .slice(1, 5)
        .map((pair) => edit(...pair))
        .join('')}</div>
    </section>
    <section data-panel="about" hidden>
      <small>${t('ownerAbout')}</small>
      <div class="ownerGrid">${fields
        .slice(5)
        .map((pair) => edit(...pair))
        .join('')}</div>
    </section>
    <section data-panel="sharing" hidden>
      <small>${t('ownerPrivacy')}</small>
      <label class="ownerField">${t('ownerChoose')}<select name="recipient">${state.bots.map((bot) => `<option value="${esc(bot.id)}" ${bot.id === target.id ? 'selected' : ''}>${esc(bot.name)}</option>`).join('')}</select></label>
      <div class="ownerShare"></div>
    </section>
    <div class="ownerFoot"><button type="button" class="ownerDelete">${t('ownerReset')}</button><button type="submit">${t('save')}</button></div>
    </form>`,
  )
  dialog.classList.add('ownerSheet')
  const el = (sel) => dialog.querySelector(sel)
  const form = el('form')
  const read = () => {
    for (const key of Object.keys(ownerFields)) draft[key] = form.elements.namedItem(key).value.trim()
  }
  function paintFace() {
    el('.ownerPreview').innerHTML = ownerFace(draft)
    for (const button of dialog.querySelectorAll('[data-face]'))
      button.setAttribute('aria-pressed', String(button.dataset.face === draft.mode))
    el('.faceChoices').innerHTML =
      draft.mode === 'dood'
        ? `<div>${starters.map((_, n) => `<button type="button" data-design="${n}" aria-pressed="${n === (draft.design ?? 0)}" aria-label="${esc(t('starter' + n))}">${creature(starter(n))}</button>`).join('')}</div>
      <div>${colors.map((c, n) => `<button type="button" class="ownerTint" data-tint="${n}" aria-pressed="${n === (draft.tint ?? starters[draft.design || 0][0])}" aria-label="${esc(t('ownerTint').replace('{n}', (n + 1).toLocaleString(state.lang)))}"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="${c}"/></svg></button>`).join('')}</div>`
        : ''
    for (const button of dialog.querySelectorAll('[data-design]'))
      button.onclick = () => {
        draft.design = Number(button.dataset.design)
        delete draft.tint
        paintFace()
      }
    for (const button of dialog.querySelectorAll('[data-tint]'))
      button.onclick = () => {
        draft.tint = Number(button.dataset.tint)
        paintFace()
      }
  }
  function showPhoto(result) {
    if (result?.cancelled) return
    if (!result?.photo) {
      el('[role=alert]').textContent = t('ownerPhotoError')
      return
    }
    draft.photo = result.photo
    draft.mode = 'photo'
    paintFace()
  }
  const file = el('[type=file]')
  file.onchange = async () => {
    try {
      showPhoto({ photo: await previewOwnerPhoto(file.files[0]) })
    } catch {
      showPhoto(null)
    }
    file.value = ''
  }
  for (const button of dialog.querySelectorAll('[data-face]'))
    button.onclick = async () => {
      el('[role=alert]').textContent = ''
      if (button.dataset.face === 'photo') {
        if (bridge) showPhoto(await pickOwnerPhoto())
        else file.click()
        return
      }
      draft.mode = button.dataset.face
      delete draft.photo
      paintFace()
    }
  function paintSharing() {
    read()
    const values = ownerValues(draft)
    const provider = documentProvider(target)
    const audience = ownerAudience(target)
    const granted = draft.grants[target.id]
    const enabled = granted?.audience === audience ? granted.fields : []
    const keys = Object.keys(values)
    el('.ownerShare').innerHTML =
      `<div class="ownerAudience">${thumbnail(target)}<small>${esc(provider.local ? t('ownerOnMac') : t('ownerRemote').replace('{name}', provider.label))}</small></div>
      ${keys.length ? keys.map((key) => `<label class="ownerCheck"><input type="checkbox" value="${key}" ${enabled.includes(key) ? 'checked' : ''}><span>${t('owner_' + key)}<small>${esc(values[key])}</small></span></label>`).join('') : `<small>${t('ownerEmpty')}</small>`}
      <button type="button" class="ownerClear">${t('ownerClear')}</button>`
    el('.ownerShare').onchange = () => {
      draft.grants[target.id] = {
        audience,
        fields: Array.from(dialog.querySelectorAll('.ownerShare input:checked'), (x) => x.value),
      }
    }
    el('.ownerClear').onclick = () => {
      delete draft.grants[target.id]
      paintSharing()
    }
  }
  function tab(key) {
    for (const panel of dialog.querySelectorAll('[data-panel]')) panel.hidden = panel.dataset.panel !== key
    for (const b of dialog.querySelectorAll('[data-tab]'))
      b.setAttribute('aria-pressed', String(b.dataset.tab === key))
    if (key === 'sharing') paintSharing()
    dialog.scrollTop = 0
    el('[data-panel=' + key + ']').scrollTop = 0
  }
  el('select').onchange = (e) => {
    target = byID(e.target.value)
    paintSharing()
  }
  el('[name=name]').oninput = () => {
    read()
    paintFace()
  }
  for (const button of dialog.querySelectorAll('[data-tab]')) button.onclick = () => tab(button.dataset.tab)
  form.addEventListener('invalid', () => tab('identity'), true)
  const finish = () => {
    save()
    dialog.close()
    render()
  }
  el('.ownerDelete').onclick = () => {
    const ask = openSheet(
      t('ownerReset'),
      `<small>${t('ownerConfirm')}</small><form><button>${t('ownerReset')}</button></form>`,
    )
    ask.querySelector('form').onsubmit = (e) => {
      e.preventDefault()
      ask.close()
      delete state.owner
      finish()
    }
  }
  form.onsubmit = (e) => {
    e.preventDefault()
    read()
    const values = ownerValues(draft)
    for (const [id, grant] of Object.entries(draft.grants)) {
      grant.fields = grant.fields.filter((key) => Object.hasOwn(values, key))
      if (!byID(id) || !grant.fields.length) delete draft.grants[id]
    }
    state.owner = { ...draft, ...values }
    finish()
  }
  paintFace()
  wirePortraits(dialog)
  tab(selected ? 'sharing' : 'identity')
}
