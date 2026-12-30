'use strict'
let lens = null,
  cameraObserver,
  shelf = 0,
  petDraft,
  petIndex = -1,
  contextOpen = false
const lenses = new WeakMap()
const categories = ['basics', 'kitchen', 'fitness', 'outdoor', 'animals', 'science', 'labGear', 'officeGear', 'forestGear']
const groups = [
  [40, 41, 42, 43, 44, 45, 69, 18, 30, 32, 36, 37, 35, 22, 6, 7, 8, 9, 10, 11],
  [23, 24, 34, 28, 29, 30, 12, 11],
  [25, 26, 39, 10, 14],
  [27, 28, 39, 12, 13, 14, 2, 3, 5],
  [15, 16, 29, 31, 33, 17, 19, 20, 21, 58, 59, 60, 61, 62, 63, 64, 65, 72,73,74,75,76,77,78,79],
  [0, 1, 38, 35, 2, 3, 4, 5, 18],
  [46,47,48,49,50,51,66,67],
  [52,53,54,55,56,57,68,32,1,18],
  [70,71,27,28,73,74,75,76,77,78,8,2],
]
const coats = [
  '#f7a353',
  '#f6e8d2',
  '#777992',
  '#38364d',
  '#a77257',
  '#b991fe',
  '#66e4ce',
  '#ff91b3',
  '#16161d',
  '#69db7c',
]
const patterns = ['solid', 'patch', 'stripe']
const collars = ['plain', 'scarf', 'bow', 'bell']
const isAnimal = (k) => (k >= 15 && k <= 17) || (k >= 19 && k <= 21) || (k >= 58 && k <= 65) || (k>=72 && k<=79)
function petEye(x, y, closed, ink = '#151328') {
  if (closed) return `<path d="M${x - 10} ${y + 5}q10 -16 20 0" fill="none" stroke="${ink}"/>`
  return point(x, y, 14, '#fff') +
    `<g stroke="none">${point(x - 1, y + 1, 7, '#151328')}${point(x - 3, y - 2, 2.3, '#fff')}</g>`
}
function coatSpot(k) {
  // Keep the marking above the eye line and clear of the bat's third eye.
  const y = k === 21 || k === 72 ? 33 : 40
  if (k === 65) return '<path class="coatPatch" d="M56 39q6-12 21-7t-6 10q-18 6-15-3" stroke="none" fill="#ae633c"/>'
  return `<path class="coatPatch" d="M48 ${y + 6}q1-6 13-6t5 8q-8 7-16 3z" fill="#26194150" stroke="none"/>`
}
function petLegs(kind, coat, pad = coat) {
  const quad = [15, 16, 19, 72, 74].includes(kind)
  const mechanical = kind === 72 || kind === 65
  const spread = kind === 19 ? 37 : kind === 74 ? 31 : 25
  const leg = (side, far) => {
    const x = 80 + side * (spread - (far ? 13 : 0))
    const y = far ? 134 : 139
    const width = kind === 74 ? 34 : kind === 19 ? 24 : 28
    const shank = `M${x - side * 4} 114Q${x + side * 6} 125 ${x} ${y}`
    const toes = kind === 19 ? `<path d="M${x-7} 142l-4 5m10-5-1 6m8-6 3 4" fill="none" stroke="${pad}"/>` : ''
    return `<g class="paw ${side < 0 ? 'fore' : 'hind'}${far ? ' far' : ''}">
      <path d="${shank}" stroke-width="${mechanical ? 16 : 21}" fill="none"/>
      <path d="${shank}" stroke="${mechanical ? '#71718a' : coat}" stroke-width="${mechanical ? 8 : 13}" fill="none"/>
      <g class="pad">${round(x-width/2-2,y-6,width,15,pad,mechanical ? 4 : 8)}${toes}</g></g>`
  }
  return (quad ? leg(-1,true) + leg(1,true) : '') + leg(-1,false) + leg(1,false)
}
function animalSVG(k, config = {}, active = false) {
  const cat = k === 15,
    dog = k === 16,
    ink = '#151328',
    white = '#ffefda'
  const c = coats[config.coat ?? (typeof petColors !== 'undefined' ? petColors[k] : 0) ?? 0]
  const p = config.pattern ?? 1
  const solid = p === 0
  const darkCoat = c === '#16161d' || c === '#38364d'
  const eye = (x) => petEye(x, 69, active, darkCoat ? '#d8d8e8' : ink)
  const accessory = [
    '',
    '<path d="M48 99L115 95L84 127Z" fill="#ff655e"/><path d="M54 102l56 -5" stroke="#ffb870"/>',
    '<path d="M79 107L52 94V122L79 112L105 122V95Z" fill="#fe6caf"/>' + point(79, 106, 7, '#ffadd0'),
    '<path d="M54 100H109" stroke="#66ceff" stroke-width="9"/>' + point(80, 113, 11, '#ffd869'),
  ][config.collar ?? 3]
  if(k>=72)return woodlandArt(k,c,p,accessory,active)
  if (k>=58) return visitorArt(k,c,p,eye,accessory)
  if (k >= 19 && k <= 21 && typeof companionArt === 'function') {
    return companionArt(k, c, p, eye, accessory)
  }
  const outline = darkCoat ? '#3b3b4e' : ink
  const belly = solid ? c : white
  const paw = solid ? c : white
  const earInner = solid ? (darkCoat ? '#2a2a38' : c) : '#ffb5af'
  const dogEar = solid ? c : '#693e42'
  const ears = cat
    ? `<path fill="${c}" stroke="${outline}" d="M37 67L36 16Q40 10 69 44M89 46L117 13Q124 6 120 70"/>${solid && !darkCoat ? '' : `<path d="M44 48L43 31L56 46M100 44L114 27L113 48" fill="${earInner}" stroke="none"/>`}`
    : dog
      ? `<path d="M70 45Q28 9 14 66Q6 110 43 90L72 55M94 41Q121 11 145 60C157 87 132 102 121 88L94 55" fill="${dogEar}" stroke="${outline}"/>`
      : `<path d="M60 47L43 18M93 48L112 16" stroke="${outline}" stroke-width="6"/>${point(43, 18, 10, c)}${point(112, 16, 10, c)}`
  const tail =
    k === 17
      ? point(116, 109, 32, solid ? c : '#9960e0') +
        `<path d="M97 122q32 12 35 -11q-5 -24 -20 -10q-8 9 4 11" fill="none" stroke="${outline}"/>`
      : `<g class="wag"><path d="M103 130 Q144 143 139 90" stroke="${outline}" stroke-width="20" fill="none"/><path d="M103 130 Q144 143 139 90" stroke="${c}" stroke-width="11" fill="none"/></g>`
  const muzzle = dog
    ? `${solid ? '' : '<ellipse cx="80" cy="87" rx="19" ry="12" fill="#fff1d2" stroke="none"/>'}<path d="M75 91q4 21 12 0" fill="#ff8daf"/>`
    : `<path d="M31 80L16 76M34 87L19 91M125 80L142 75M124 87L140 91" stroke="${outline}" stroke-width="3"/>`
  const nose = darkCoat ? '#5a5970' : '#1e1932'
  const feet = k === 17
    ? `<path class="glideFoot" d="M34 126Q41 110 74 119Q127 139 143 122Q158 150 107 148H43Q24 148 34 126Z" fill="${c}"/>`
    : petLegs(k,c,paw)
  return `${tail}${feet}<path d="M49 90Q27 123 55 131H103Q132 123 111 90Z" fill="${c}" stroke="${outline}"/>${solid ? '' : point(80, 114, 16, belly)}
 <g class="petHead"><g class="earTips">${ears}</g><path fill="${c}" stroke="${outline}" d="M33 73C29 20 126 21 126 71Q129 105 81 104Q32 109 33 73Z"/>
 ${p === 1 ? coatSpot(k) : p === 2 ? `<path d="M67 42l4 10m9-14v12m14-9-5 10" stroke="${darkCoat ? '#3c3c4f' : '#573d4c'}" stroke-width="6"/>` : ''}
 ${muzzle}
 <g class="petEyes">${eye(58)}${eye(101)}</g>
 <path d="M74 81H85L80 85Z" fill="${nose}" stroke="${outline}" stroke-width="1.5"/><path d="M68 90q6 6 12-3q4 8 12 2" fill="none" stroke="${outline}" stroke-width="3"/>
 </g>${accessory}`
}
function extras(n, on, config) {
  if(n===70 || n===71)return woodlandArt(n)
  if (n >= 58 && isAnimal(n))return animalSVG(n,config,on)
  if (n >= 40)return inventionArt(n,on)
  if (n >= 32 && typeof furnitureArt === 'function') return furnitureArt(n, on)
  if (n >= 27) return orchardArt(n,on,config)
  if (isAnimal(n)) return animalSVG(n, config, on)
  if (n >= 18 && typeof furnitureArt === 'function') return furnitureArt(n, on)
  if (n === 12)
    return `<path d="M60 92L38 145M95 92L120 145M81 91V139" stroke-width="9"/>${point(39, 143, 10, '#7c789c')}${point(120, 143, 10, '#7c789c')}
 <path fill="#fa664f" d="M19 62H141Q135 118 81 114Q22 110 19 62Z"/>
 <path stroke="#b8c2e6" stroke-width="9" d="M13 63H146"/>
 ${on ? '<path class="fire" fill="#ffc047" d="M46 59Q26 23 61 39L77 6L91 45Q116 18 115 59Z"/><path fill="#fff1a3" d="M60 58L75 32L96 58Z"/>' : round(43, 50, 73, 11, '#91596a')}
 ${seq(6, (i) => round(29 + i * 18, 59, 9, 9, '#292540'))}`
  if (n === 13)
    return `<path d="M82 75L45 147M82 79L118 147M82 86V148" stroke-width="9" stroke="#877da2"/>
 <g transform="rotate(${on ? -43 : -22} 80 67)">${round(9, 53, 71, 22, '#bbace6')}${round(49, 44, 86, 42, '#e5e2ff')}${round(117, 40, 22, 50, '#7564c8')}${round(135, 45, 10, 40, '#4deafa')}${round(8, 50, 14, 28, '#695195')}</g>
 ${point(81, 84, 14, '#8b7bda')}${point(81, 84, 6, '#fff291')}`
  return `<path d="M13 147L31 28M128 25L147 148" stroke="#79465d" stroke-width="10"/>
 <path d="M31 44 Q76 119 130 44 Q86 183 31 44Z" fill="${on ? '#64eeae' : '#ffb960'}"/><path d="M40 66Q80 136 120 66" fill="none" stroke="#fff4b7"/>`
}
function podContext(bot) {
  const things = new Map(),
    animals = []
  const inv = typeof podInventory === 'function' ? podInventory(bot) : bot.items
  for (const item of inv) {
    if (isAnimal(item.kind)) {
      animals.push({
        name: item.name,
        species: t(objects[item.kind]),
        coat: coats[item.coat],
        pattern: t(patterns[item.pattern]),
        accessory: t(collars[item.collar]),
        kind: item.kind,
        config: item,
      })
    } else {
      const key = item.kind===28?t('fruit'+(item.fruit||0)):t(objects[item.kind])
      const prev = things.get(key)
      things.set(key, { kind: item.kind, count: (prev?.count || 0) + 1 })
    }
  }
  return {
    name: bot.name,
    personality: t(moods[bot.mood]),
    habitat: t(worlds[bot.room]),
    animals,
    items: [...things].map(([name, info]) => ({ name, count: info.count, kind: info.kind })),
    active: inv.filter((item) => item.on && !isAnimal(item.kind)).map((item) => t(objects[item.kind])),
  }
}
function contextCard() {
  const c = podContext(current()),
    fmt = new Intl.ListFormat(state.lang)
  const animals = c.animals.map((a) => a.name + ' (' + a.species.toLowerCase() + ')')
  const furniture = c.items.map((o) =>
    o.count > 1 ? o.name + ' ×' + new Intl.NumberFormat(state.lang).format(o.count) : o.name,
  )
  const list = (key, items) => (items.length ? `<small>${t(key)}</small>${esc(fmt.format(items))}` : '')
  return `<strong>${esc(c.name)} · ${c.personality}</strong><p>${t('persona' + current().mood)}</p>
 <small>${t('roomLabel')}</small>${c.habitat}${list('animals', animals)}${list('basics', furniture)}${list('activeObjects', [...new Set(c.active)])}`
}
function refreshContext() {
  const card = $('.contextCard')
  if (!card) return
  card.hidden = !contextOpen
  if (contextOpen) card.innerHTML = contextCard() + btn('doodpedia', icon('nimbo')+t('doodpedia'),'doodpedia','nimboLink') + btn('oddAction',icon('play')+t('oddAction'),'oddAction','nimboLink') + btn('nimbo', icon('nimbo') + t('nimboTitle'), 'nimboTitle', 'nimboLink')
}
function podTools(pod = true) {
  return `<div class="camera">
 ${ib('left', 'panLeft') + btn('zoomOut', icon('minus'), 'zoomOut', 'square') + btn('resetZoom', '', 'resetZoom', 'zoomValue') + btn('zoomIn', icon('add'), 'zoomIn', 'square') + ib('right', 'panRight') + ib('fit') + ib('focus') + btn('follow', icon('follow'), 'follow', 'square')}
 </div>${pod ? `<div class="contextBox">${btn('context', icon('context') + '<span>' + t('context') + '</span>', 'context', 'glass')}<article hidden class="contextCard"></article></div>` : expressionBar()}`
}
function makeAnimal(kind, index = -1, spot = null) {
  petIndex = index
  petDraft =
    index < 0
      ? {
          kind,
          name: t('animal' + kind),
          coat: (typeof petColors !== 'undefined' ? petColors[kind] : 0) ?? 0,
          pattern: 1,
          collar: 3,
        }
      : { ...habitatStore().items[index] }
  const overlay = document.createElement('div')
  overlay.className = 'petEditor'
  overlay.innerHTML = `<div class="shade"></div><aside class="popup">
 <h3>${t(objects[kind])}</h3><div class="animalPreview"></div>
 <label>${t('name')}<input maxlength="18" value="${esc(petDraft.name)}"></label>
 <div class="colors">${coats.map((c, i) => `<button class="swatch" aria-label="${t('color')} ${i + 1}"></button>`).join('')}</div>
 ${[
   ['pattern', patterns],
   ['collar', collars],
   ['temper', ['temperAuto', ...daily.traits.map(x=>'temper_'+x)]],
 ]
   .map(
     ([key, values]) =>
       `<label>${t(key)}<select name="${key}">${values.map((v, i) => `<option value="${i}" ${i === (key==='temper'?(petDraft.temper??-1)+1:petDraft[key]) ? 'selected' : ''}>${t(v)}</option>`).join('')}</select></label>`,
   )
   .join('')}
 <div class="bottom"><button class="cancel">${t('cancel')}</button><button class="primary">${t(index < 0 ? 'adopt' : 'save')}</button></div></aside>`
  document.body.append(overlay)
  const swatches = overlay.querySelectorAll('.swatch')
  const preview = () => {
    $('.animalPreview').innerHTML = prop(kind, false, petDraft)
    swatches.forEach((v, i) => {
      v.style.background = coats[i]
      v.innerHTML = i === petDraft.coat ? icon('save') : ''
    })
  }
  swatches.forEach(
    (v, i) =>
      (v.onclick = () => {
        petDraft.coat = i
        preview()
      }),
  )
  overlay.querySelectorAll('select').forEach(
    (el) =>
      (el.onchange = () => {
        petDraft[el.name] = +el.value - (el.name==='temper'?1:0)
        preview()
      }),
  )
  preview()
  overlay.querySelector('.shade').onclick = overlay.querySelector('.cancel').onclick = () => overlay.remove()
  overlay.querySelector('.primary').onclick = () => {
    petDraft.name = overlay.querySelector('input').value.trim() || t('animal' + kind)
    overlay.remove()
    erase=false
    if(petIndex<0)placeObject(petDraft,spot)
    else {
      habitatStore().items[petIndex]=petDraft
      saveScene()
      render()
    }
  }
}
function setupCamera(stage) {
  const frame = stage.parentElement
  const owner = page === 'pods' ? current() : state
  lens = lenses.get(owner) || { x: 0.5, y: 0.5, zoom: 1, follow: state.follow }
  lenses.set(owner, lens)
  const cam = lens
  let origin = null,
    moved = false,
    previous = 1
  const metrics = () => {
    const w = frame.clientWidth || 360,
      h = frame.clientHeight || 210
    if (isWidget) {
      const base = Math.max(h / 560, w / 3000)
      return { w, h, base, min: Math.min(w / 3000, h / 560) / base }
    }
    const base = Math.min(h / 560, Math.max(w / 960, h / 740))
    return { w, h, base, min: Math.min(w / 3000, h / 560) / base }
  }
  const zoomEl=$('.zoomValue')
  const percent=new Intl.NumberFormat(state.lang,{style:'percent',maximumFractionDigits:0})
  let lastZoom
  // The scene and its sky share a single world transform, even at the overview limits.
  function apply() {
    const { w, h, base, min } = metrics()
    cam.zoom = isWidget ? 1 : cam.overview ? min : clamp(cam.zoom, min, 2.2)
    cam.scale = cam.zoom * base
    const width = 3000 * cam.scale,
      height = 560 * cam.scale
    cam.view = w / width
    const ox = Math.min(0.5, w / width / 2),
      oy = Math.min(0.5, h / height / 2)
    cam.x = clamp(cam.x, ox, 1 - ox)
    cam.y = clamp(cam.y, oy, 1 - oy)
    stage.style.transform = `translate3d(${w / 2 - cam.x * width}px,${h / 2 - cam.y * height}px,0) scale(${cam.scale})`
    positionSpeech()
    if(zoomEl&&lastZoom!==cam.zoom){
      zoomEl.textContent=percent.format(cam.zoom)
      lastZoom=cam.zoom
    }
  }
  function zoom(z, cx, cy) {
    const { w, h, base, min } = metrics()
    const next = clamp(z, min, 2.2)
    if (cx != null) {
      const f = 1 / cam.scale - 1 / (next * base)
      cam.x += ((cx - w / 2) * f) / 3000
      cam.y += ((cy - h / 2) * f) / 560
    }
    cam.overview = next <= min + 0.0001
    cam.zoom = next
    apply()
  }
  const followFlag = (value) => {
    cam.follow = value
    document.querySelector('[data-action="follow"]')?.classList.toggle('active', value)
  }
  followFlag(cam.follow)
  cam.centerGroup=()=>{cam.x=.5;cam.y=.5;apply()}
  cam.track = (x) => {
    if (cam.overview || !cam.follow || !stage.isConnected) return
    if (Math.abs(cam.x - x) > 0.12 * cam.view) {
      cam.x = x - Math.sign(x - cam.x) * cam.view * 0.12
      apply()
    }
  }
  cam.command = (key) => {
    if (key === 'follow') {
      followFlag(!cam.follow)
      state.follow = cam.follow
      save()
      if (!cam.follow) return
      key = 'focus'
    }
    if (['panLeft', 'panRight', 'fit'].includes(key)) followFlag(false)
    if (key === 'zoomOut' || key === 'zoomIn') zoom(cam.zoom * (key === 'zoomIn' ? 1.25 : 0.8))
    else if (key === 'fit') {
      if (cam.overview) {
        const previous = cam.beforeOverview
        if (previous) { cam.x = previous.x; cam.y = previous.y }
        zoom(previous?.zoom || 1)
      } else {
        cam.beforeOverview = { x: cam.x, y: cam.y, zoom: cam.zoom }
        zoom(0)
      }
    }
    else {
      if (key === 'resetZoom') {
        zoom(1)
        return
      }
      if (key === 'focus') {
        followFlag(true)
        const a = actors.find((a) => a.bot === current()) || actors[0]
        cam.x = a?.goal?.x ?? a?.x ?? 0.5
        cam.y = 0.5
        zoom(1)
      } else {
        if (cam.overview) zoom(1)
        cam.x += (key === 'panLeft' ? -1 : 1) * cam.view * 0.61
        apply()
      }
    }
  }
  cameraObserver = new ResizeObserver(apply)
  cameraObserver.observe(frame)
  apply()
  if (isWidget) {
    if (page === 'pods') {
      const a = actors.find((x) => x.bot === current()) || actors[0]
      cam.x = a?.x ?? 0.5
    } else {
      cam.x = 0.5
    }
    cam.y = 0.5
    apply()
    return
  }
  refreshContext()
  furnishing.wire(stage)
  stage.onpointerdown = (e) => {
    if (e.target !== stage || e.button !== 0) return
    origin = { x: cam.x, y: cam.y, px: e.clientX, py: e.clientY }
    moved = false
    stage.setPointerCapture(e.pointerId)
  }
  stage.addEventListener('pointermove', (e) => {
    if (!origin) return
    let dx = e.clientX - origin.px,
      dy = e.clientY - origin.py
    if (!moved && Math.hypot(dx, dy) < 5) return
    moved = true
    followFlag(false)
    cam.x = origin.x - dx / (3000 * cam.scale)
    cam.y = origin.y - dy / (560 * cam.scale)
    apply()
  })
  stage.onlostpointercapture = stage.onpointerup = stage.onpointercancel = (e) => {if(e.target===stage) origin=null}
  stage.addEventListener(
    'click',
    (e) => {
      if (moved && e.target === stage) {
        e.stopImmediatePropagation()
        moved = false
      }
    },
    true,
  )
  frame.addEventListener(
    'wheel',
    (e) => {
      if (e.target.closest('.contextCard,.camera,.furnishPanel,.dropActions')) return
      e.preventDefault()
      const rect = frame.getBoundingClientRect()
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        followFlag(false)
        cam.x += e.deltaX / (3000 * cam.scale)
        apply()
      } else
        zoom(
          cam.zoom * Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : 0.003)),
          e.clientX - rect.left,
          e.clientY - rect.top,
        )
    },
    { passive: false },
  )
  frame.addEventListener('gesturestart', (e) => {
    e.preventDefault()
    previous = cam.zoom
  })
  frame.addEventListener('gesturechange', (e) => {
    e.preventDefault()
    const box = frame.getBoundingClientRect()
    if (e.clientX || e.clientY) zoom(previous * e.scale, e.clientX - box.left, e.clientY - box.top)
    else zoom(previous * e.scale)
  })
}

// The active room stays compatible with existing saves. Inactive layouts only store furniture.
// A companion has one identity and a separate starting point in each room.
function switchBiome(bot, room) {
  if (!Number.isInteger(room) || !worlds[room] || room === bot.room) return
  const previous = bot.room
  const layouts = (bot.layouts ??= {})
  const next = layouts[room] || { items: [] }
  const pets = bot.items.filter(o => isAnimal(o.kind))
  layouts[previous] = { items: bot.items.filter(o => !isAnimal(o.kind)), noScreen: !!bot.noScreen }
  delete layouts[room]
  bot.room = room
  bot.noScreen = !!next.noScreen
  bot.items = [...next.items]
  pets.forEach((pet,i) => {
    const spots = (pet.spots ??= {})
    spots[previous] = { x:pet.x, y:pet.y }
    const row = Math.floor(i / 12)
    const side = (room+i)%2 ? 1 : -1
    const start = spots[room] || {
      x: .5 + side*(.067 + Math.floor((i%12)/2)*.061 + (room%4)*.009),
      y: .94 - row*.063
    }
    delete spots[room]
    Object.assign(pet,start)
    bot.items.push(pet)
  })
}
function hasPetSpace(bot){
  const count=bot.items.filter(o=>isAnimal(o.kind)).length
  return Object.values(bot.layouts||{}).every(layout=>layout.items.length+count<48)
}
