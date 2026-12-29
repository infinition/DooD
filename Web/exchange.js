'use strict'
// Build a new record from the display fields only. Never merge an imported object into a bot.
function portableBot(source, personality = false) {
  const requireValue = (v) => {
    if (!v) throw new TypeError('format')
  }
  const num = (n, lo, hi) => {
    requireValue(Number.isFinite(n) && n >= lo && n <= hi)
    return n
  }
  const index = (n, options) => {
    requireValue(Number.isInteger(n))
    return num(n, 0, options.length - 1)
  }
  const word = (s, n) => {
    requireValue(typeof s === 'string' && s.length <= n)
    return s
  }
  const point = (p) => {
    requireValue(Array.isArray(p) && p.length === 2)
    return p.map((n) => num(n, -2000, 2000))
  }
  const list = (a, n) => {
    requireValue(Array.isArray(a) && a.length <= n)
    return a
  }
  const color = (s) => {
    requireValue(typeof s === 'string' && /^#[a-f0-9]{6}$/i.test(s))
    return s
  }
  const bot = {
    name: word(source.name, 64),
    color: index(source.color, colors),
    room: index(source.room, worlds),
    draw: list(source.draw, 8000).map(point),
    sleep: false,
    packs: [],
    rig: {},
  }
  requireValue(bot.name.trim())
  if (source.iris) bot.iris = color(source.iris)
  if (source.hairColor) bot.hairColor = color(source.hairColor)
  if (source.noScreen === true) bot.noScreen = true
  for (const [key, options] of Object.entries(fields)) {
    const rawVal = key === 'hair' && source[key] === undefined ? 0 : source[key]
    bot[key] = index(rawVal, options)
  }
  const readItem = (it) => {
    const item = { kind: index(it.kind, objects), x: num(it.x, 0, 1), y: num(it.y, 0, 1), on: it.on === true }
    if([27,70].includes(item.kind)&&item.on)item.bloomAt=Number.isFinite(it.bloomAt)?Math.min(it.bloomAt,Date.now()+180000):Date.now()
    if([27,28].includes(item.kind)&&Number.isInteger(it.fruit)&&it.fruit>=0&&it.fruit<12)item.fruit=it.fruit
    if (isAnimal(item.kind)) {
      if(Number.isInteger(it.temper)&&it.temper>=0&&it.temper<7)item.temper=it.temper
      if(it.spots){
        item.spots={}
        worlds.forEach((_,i)=>{
          const spot=it.spots[i]
          if(spot && i!==bot.room)item.spots[i]={x:num(spot.x,0,1),y:num(spot.y,0,1)}
        })
      }
      item.name = word(it.name || '', 64)
      item.coat = index(it.coat ?? 0, coats)
      item.pattern = index(it.pattern ?? 1, patterns)
      item.collar = index(it.collar ?? 3, collars)
    }
    return item
  }
  bot.items=list(source.items,48).map(readItem)
  if(source.removedFixtures){
    bot.removedFixtures={}
    worlds.forEach((_,i)=>{
      const hidden=source.removedFixtures[i]
      if(Array.isArray(hidden))bot.removedFixtures[i]=podFixtures[i].filter(k=>hidden.includes(k))
    })
  }
  if(source.layouts){
    bot.layouts={}
    const pets=bot.items.filter(o=>isAnimal(o.kind)).length
    worlds.forEach((_,i)=>{
      const layout=source.layouts[i]
      if (!layout || i===bot.room)return
      const items=list(layout.items,48-pets).map(readItem)
      requireValue(!items.some(o=>isAnimal(o.kind)))
      bot.layouts[i]={items,noScreen:layout.noScreen===true}
    })
  }
  let budget = 40000
  for (const key of Object.keys(pivots)) {
    const slot = source.rig?.[key]
    if (!slot) continue
    const copy = (bot.rig[key] = {
      x: num(slot.x ?? 0, -2000, 2000),
      y: num(slot.y ?? 0, -2000, 2000),
      r: num(slot.r ?? 0, -360, 360),
      s: num(slot.s ?? 1, 0.05, 5),
    })
    if (!slot.piece) continue
    const frames = legacyFrames(slot.piece)
    const piece = (copy.piece = { kind: key, name: word(slot.piece.name || key, 128), frames: {} })
    for (const pose of poseKeys) {
      if (pose !== 'basePose' && !frames[pose]) continue
      piece.frames[pose] = list(frames[pose], 256).map((s) => {
        requireValue(vectorTools.slice(1).includes(s.kind))
        const pts = list(s.pts, 8000).map(point)
        budget -= pts.length
        requireValue(budget >= 0 && pts.length >= (s.kind === 'curve' ? 3 : 1))
        return {
          kind: s.kind,
          pts,
          w: num(s.w, 0, 64),
          c: color(s.c),
          fill: s.fill && s.fill !== 'none' ? color(s.fill) : 'none',
          skin: s.skin === true,
          smooth: s.smooth === true,
          closed: s.closed === true,
          gaze: s.gaze === true,
        }
      })
    }
  }
  if (personality) {
    bot.role = word(source.role || '', 100)
    const soul = source.soul || {}
    bot.soul = { identity: word(soul.identity || '', 1000), style: word(soul.style || '', 700) }
  }
  return bot
}
function exportDood() {
  const dialog = openSheet(
    t('doodExport'),
    `<p>${esc(draft.name)}</p><small>${t('doodPrivacy')}</small>
    <p><label><input type="checkbox"> ${t('doodPersona')}</label></p>
    <small></small><form><button type="submit" class="chipBtn">${t('doodExport')}</button></form>`,
  )
  const check = dialog.querySelector('input')
  check.onchange = () => {
    dialog.querySelectorAll('small')[1].textContent = check.checked
      ? [draft.role, draft.soul?.identity, draft.soul?.style].filter(Boolean).join(' · ')
      : ''
  }
  dialog.querySelector('form').onsubmit = (e) => {
    e.preventDefault()
    try {
      const data = JSON.stringify({ format: 'dood', version: 1, bot: portableBot(draft, check.checked) })
      if (new Blob([data]).size > 2097152) throw new RangeError()
      post('exportDood', data)
    } catch {
      toast(t('doodInvalid'))
    }
    dialog.close()
  }
}
window.onDoodFile = (raw) => {
  try {
    const data = JSON.parse(raw)
    if (data.format !== 'dood' || data.version !== 1) throw new TypeError()
    const preview = portableBot(data.bot, true)
    const traits = [preview.role, preview.soul.identity, preview.soul.style].filter(Boolean).join(' · ')
    const dialog = openSheet(
      t('doodImport'),
      `<div class="doodSample">${creature(preview)}</div>
      <p>${esc(preview.name)} · ${t(worlds[preview.room])} · ${t(moods[preview.mood])}</p>
      <small>${t('doodPreview')}</small>${traits ? `<p>${esc(traits)}</p><label><input type="checkbox"> ${t('doodPersona')}</label>` : ''}
      <form><button type="submit" class="chipBtn">${t('doodLoad')}</button></form>`,
    )
    dialog.querySelector('form').onsubmit = (e) => {
      e.preventDefault()
      draft = portableBot(data.bot, !!dialog.querySelector('input')?.checked)
      for (const slot of Object.values(draft.rig)) if (slot.piece) slot.piece.id = newID()
      editing = false
      editorTab = 'appearance'
      dialog.close()
      render()
    }
  } catch {
    toast(t('doodInvalid'))
  }
}
