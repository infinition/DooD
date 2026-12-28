'use strict'
const fieldToSlot = { form: 'bodyPiece', eyes: 'eyes', mouth: 'mouth', hair: 'hair', hat: 'hat', back: 'back' }
const slotToField = { bodyPiece: 'form', eyes: 'eyes', mouth: 'mouth', hair: 'hair', hat: 'hat', back: 'back' }
const extraSlots = ['antenna', 'tail', 'leftArm', 'rightArm', 'leftLeg', 'rightLeg', 'leftEye', 'middleEye', 'rightEye']
const libraryFilters = ['all', 'bodyPiece', 'eyes', 'mouth', 'hair', 'hat', 'back', 'extras']
let libFilter = 'all',
  libSource = 'all'

function builtinListFor(slot) {
  if (slot === 'bodyPiece') return forms.map((_, i) => 'shape' + i)
  if (slot === 'eyes') return eyeTypes
  if (slot === 'mouth') return mouths
  if (slot === 'hair') return hairStyles
  if (slot === 'hat') return hats
  if (slot === 'back') return backs
  return []
}
function pieceSignature(piece) {
  return JSON.stringify(legacyFrames(piece))
}
function samePiece(a, b) {
  if (!a || !b) return false
  if (a.id && b.id) return a.id === b.id
  return a.kind === b.kind && (a.name || '') === (b.name || '') && pieceSignature(a) === pieceSignature(b)
}
function catalogEntries(slot, bot = draft) {
  const builtins = builtinListFor(slot).map((key, index) => ({
    source: 'builtin',
    slot,
    index,
    label: t(key),
    preview: () => builtinGlyph(slot, index, bot),
  }))
  const customs = (state.library || [])
    .map((item, libIndex) => ({ item, libIndex }))
    .filter(({ item }) => item.kind === slot)
    .map(({ item, libIndex }) => ({
      source: 'custom',
      slot,
      libIndex,
      item,
      label: item.name || t(slot),
      preview: () => partPreview(item, bot),
    }))
  return [...builtins, ...customs]
}
function activeCatalogIndex(bot, slot, entries = catalogEntries(slot, bot)) {
  const piece = bot.rig?.[slot]?.piece
  if (piece) {
    const match = entries.findIndex((e) => e.source === 'custom' && samePiece(e.item, piece))
    if (match >= 0) return match
    return -1
  }
  if (slot === 'bodyPiece' && bot.draw?.length > 3) return -1
  const field = slotToField[slot]
  if (!field) return -1
  return clamp(bot[field] ?? 0, 0, Math.max(0, builtinListFor(slot).length - 1))
}
function applyCatalogEntry(bot, entry) {
  if (!entry) return
  if (entry.source === 'custom') {
    placePiece(bot, clone(entry.item), false)
    return
  }
  const field = slotToField[entry.slot]
  if (field) bot[field] = entry.index
  if (entry.slot === 'bodyPiece') bot.draw = []
  if (bot.rig?.[entry.slot]) {
    delete bot.rig[entry.slot].piece
    if (!Object.keys(bot.rig[entry.slot]).length) delete bot.rig[entry.slot]
  }
  if (entry.slot === 'eyes' && [2, 3].includes(entry.index)) {
    for (const k of ['leftEye', 'middleEye', 'rightEye']) delete bot.rig?.[k]
  }
}
function stepField(bot, field, delta) {
  const slot = fieldToSlot[field]
  if (!slot) {
    const len = fields[field].length
    bot[field] = (bot[field] + len + delta) % len
    return
  }
  const entries = catalogEntries(slot, bot)
  if (!entries.length) return
  const currentIdx = activeCatalogIndex(bot, slot, entries)
  const base = currentIdx < 0 ? (delta > 0 ? -1 : 0) : currentIdx
  const next = (base + entries.length + delta) % entries.length
  applyCatalogEntry(bot, entries[next])
}
function setFieldIndex(bot, field, index) {
  const slot = fieldToSlot[field]
  if (!slot) {
    bot[field] = clamp(index, 0, fields[field].length - 1)
    return
  }
  const entries = catalogEntries(slot, bot)
  applyCatalogEntry(bot, entries[clamp(index, 0, entries.length - 1)])
}
function styleFieldRow(field, bot) {
  const slot = fieldToSlot[field]
  if (!slot) {
    const list = fields[field]
    return `<div class="field"><span>${t(field)}</span>${ib('left', 'prev:' + field)}<b>${t(list[bot[field]])}</b>${ib('right', 'next:' + field)}</div>`
  }
  const entries = catalogEntries(slot, bot)
  const idx = activeCatalogIndex(bot, slot, entries)
  const active = idx >= 0 ? entries[idx] : null
  const customPiece = bot.rig?.[slot]?.piece
  const label = active ? active.label : customPiece?.name || t('bodyPiece')
  const preview = active
    ? active.preview()
    : customPiece
      ? partPreview(customPiece, bot)
      : builtinGlyph('bodyPiece', bot.form, bot)
  const isCustom = active?.source === 'custom' || !!customPiece || (slot === 'bodyPiece' && bot.draw?.length > 3)
  const count = `${(idx >= 0 ? idx + 1 : entries.length).toLocaleString(state.lang)}/${entries.length.toLocaleString(state.lang)}`
  return `<div class="pickerRow">
 <div class="pickerTop">
  <button type="button" class="pickerInfo" data-action="browseSlot:${slot}" title="${esc(t('openLibrary'))}" aria-label="${esc(t(field) + ': ' + label)}">
   <span class="pickerThumb">${preview}</span>
   <span class="pickerMeta"><strong>${t(field)}</strong><small>${esc(label)}${isCustom ? ` <em class="tagCustom">${t('custom')}</em>` : ''}</small></span>
  </button>
  <div class="pickerControls">
   ${ib('left', 'prev:' + field)}
   <span class="pickerCount">${count}</span>
   ${ib('right', 'next:' + field)}
  </div>
 </div>
 <input class="pickerSlider" type="range" min="0" max="${Math.max(0, entries.length - 1)}" value="${Math.max(0, idx)}" data-slider="${field}" aria-label="${esc(t(field))}">
</div>`
}
function visibleLibraryEntries(bot) {
  const slots =
    libFilter === 'all'
      ? ['bodyPiece', 'eyes', 'mouth', 'hair', 'hat', 'back', ...extraSlots]
      : libFilter === 'extras'
        ? extraSlots
        : [libFilter]
  const all = slots.flatMap((slot) => catalogEntries(slot, bot))
  return all.filter((e) => libSource === 'all' || e.source === libSource)
}
function unifiedLibraryHTML(bot) {
  const entries = visibleLibraryEntries(bot)
  const customCount = (state.library || []).length
  const filterChips = libraryFilters
    .map((k) => {
      const label = k === 'all' ? t('allParts') : k === 'extras' ? t('extras') : t(slotToField[k] || k)
      return btn('libFilter:' + k, label, '', 'chip ' + (libFilter === k ? 'active' : ''))
    })
    .join('')
  const sourcePills = [
    ['all', t('allParts')],
    ['builtin', t('builtin')],
    ['custom', `${t('custom')} (${customCount.toLocaleString(state.lang)})`],
  ]
    .map(([k, label]) => btn('libSource:' + k, label, '', libSource === k ? 'active' : ''))
    .join('')
  const cards = entries
    .map((entry) => {
      const activeIdx = activeCatalogIndex(bot, entry.slot)
      const slotList = catalogEntries(entry.slot, bot)
      const isEquipped =
        activeIdx >= 0 &&
        slotList[activeIdx] &&
        (entry.source === 'builtin'
          ? slotList[activeIdx].source === 'builtin' && slotList[activeIdx].index === entry.index
          : slotList[activeIdx].source === 'custom' && slotList[activeIdx].libIndex === entry.libIndex)
      const act =
        entry.source === 'builtin' ? `equipBuiltin:${entry.slot}:${entry.index}` : `pickPart:${entry.libIndex}`
      const slotTag =
        libFilter === 'all' || libFilter === 'extras'
          ? `<span class="partSlotTag">${esc(t(slotToField[entry.slot] || entry.slot))}</span>`
          : ''
      const customTools =
        entry.source === 'custom'
          ? `<span class="cardTools">${btn('editLibPart:' + entry.libIndex, icon('free'), 'vectorEdit', 'miniBtn')}${btn('deleteLibPart:' + entry.libIndex, icon('erase'), 'removeFromLibrary', 'miniBtn danger')}</span>`
          : ''
      return `<div class="partCard ${isEquipped ? 'equipped' : ''} ${entry.source === 'custom' ? 'isCustom' : ''}">
 <button type="button" class="partSelect" data-action="${act}" title="${esc(entry.label)}" aria-label="${esc(entry.label)}">
  <span class="partGlyph">${entry.preview()}</span>
  <span class="partName">${esc(entry.label)}</span>
  ${entry.source === 'custom' ? `<em class="tagCustom">${t('custom')}</em>` : slotTag}
 </button>${customTools}</div>`
    })
    .join('')
  return `<div class="libraryBar">
 <div class="partChips">${filterChips}</div>
 <div class="seg sourceTabs">${sourcePills}</div>
</div>
<div class="partsGrid">${cards || `<small class="emptyGrid">${t(libSource === 'custom' ? 'emptyCustom' : 'emptyParts')}</small>`}</div>`
}
function catalogAction(k, arg) {
  if (k === 'browseSlot') {
    partKey = arg
    libFilter = extraSlots.includes(arg) ? 'extras' : arg
    editorTab = 'rig'
    render()
    return true
  }
  if (k === 'libFilter') {
    libFilter = arg
    if (arg !== 'all' && arg !== 'extras') partKey = arg
    render()
    return true
  }
  if (k === 'libSource') {
    libSource = arg
    render()
    return true
  }
  if (k === 'equipBuiltin') {
    const [slot, idx] = arg.split(':')
    partKey = slot
    applyCatalogEntry(draft, { source: 'builtin', slot, index: +idx })
    render()
    return true
  }
  if (k === 'editLibPart') {
    const item = state.library[+arg]
    if (!item) return true
    partKey = item.kind
    placePiece(draft, clone(item), false)
    openVector(item.kind, false, +arg)
    return true
  }
  if (k === 'deleteLibPart') {
    const idx = +arg
    if (idx >= 0 && idx < state.library.length) {
      state.library.splice(idx, 1)
      save()
      toast(t('deletedPart'))
      render()
    }
    return true
  }
  return false
}
