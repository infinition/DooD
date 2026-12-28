'use strict'
let lens = null,
  cameraObserver,
  shelf = 0,
  petDraft,
  petIndex = -1,
  contextOpen = false
const lenses = new WeakMap()
const categories = ['basics', 'kitchen', 'fitness', 'outdoor', 'animals', 'science']
const groups = [
  [18, 22, 6, 7, 8, 9, 10, 11],
  [23, 24, 12, 11],
  [25, 26, 10, 14],
  [12, 13, 14, 2, 3, 5],
  [15, 16, 17, 19, 20, 21],
  [0, 1, 2, 3, 4, 5, 18],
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
const isAnimal = (k) => (k >= 15 && k <= 17) || (k >= 19 && k <= 21)
function animalSVG(k, config = {}, active = false) {
  const cat = k === 15,
    dog = k === 16,
    ink = '#151328',
    white = '#ffefda'
  const c = coats[config.coat ?? (typeof petColors !== 'undefined' ? petColors[k] : 0) ?? 0]
  const p = config.pattern ?? 1
  const solid = p === 0
  const darkCoat = c === '#16161d' || c === '#38364d'
  const eye = (x) =>
    active
      ? `<path d="M${x - 10} 74q10 -16 20 0" fill="none" stroke="${darkCoat ? '#d8d8e8' : ink}"/>`
      : point(x, 69, 14, '#fff') + point(x + 2, 70, 5, ink)
  const accessory = [
    '',
    '<path d="M48 99L115 95L84 127Z" fill="#ff655e"/><path d="M54 102l56 -5" stroke="#ffb870"/>',
    '<path d="M79 107L52 94V122L79 112L105 122V95Z" fill="#fe6caf"/>' + point(79, 106, 7, '#ffadd0'),
    '<path d="M54 100H109" stroke="#66ceff" stroke-width="9"/>' + point(80, 113, 11, '#ffd869'),
  ][config.collar ?? 3]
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
  return `${tail}<path d="M49 90Q24 133 55 142H103Q132 132 111 90Z" fill="${c}" stroke="${outline}"/>${solid ? '' : point(80, 120, 21, belly)}
 ${round(43, 132, 34, 15, paw, 9)}${round(85, 132, 34, 15, paw, 9)}
 <g class="petHead">${ears}<path fill="${c}" stroke="${outline}" d="M33 73C29 20 126 21 126 71Q129 105 81 104Q32 109 33 73Z"/>
 ${p === 1 ? point(57, 66, 21, darkCoat ? '#2c2c3c' : '#8e625d') : p === 2 ? `<path d="M67 42l4 10m9-14v12m14-9-5 10" stroke="${darkCoat ? '#3c3c4f' : '#573d4c'}" stroke-width="6"/>` : ''}
 ${eye(58)}${eye(101)}
 ${muzzle}
 <path d="M74 81H85L80 85Z" fill="${nose}" stroke="${outline}" stroke-width="1.5"/><path d="M68 90q6 6 12-3q4 8 12 2" fill="none" stroke="${outline}" stroke-width="3"/>
 </g>${accessory}`
}
function extras(n, on, config) {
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
function wing(n, right) {
  n = n === 3 || n === 5 ? 0 : n === 4 ? 1 : n
  let seed = right ? 573 : 141
  const rand = (m) => ((seed = (seed * 16807) % 2147483647) / 2147483647) * m
  const lights = seq(120, () => point(rand(898), rand(335), rand(2.2) + 0.4, '#c7feff'))
  let art = round(0, 0, 900, 450, 'url(#sky)', 0) + lights
  if (n === 0) {
    const inner = right
      ? `${point(426, 175, 145, '#161937')}${point(426, 175, 119, '#8861dc')}${point(426, 175, 104, '#331f70')}<g class="drift">${seq(8, (i) => `<ellipse cx="426" cy="175" rx="${92 - i * 10}" ry="${90 - i * 10}" fill="none" stroke="#ba8dff" stroke-width="3"/>`)}</g>`
      : `${round(172, 60, 546, 249, '#1c2945', 22)}
  ${seq(3, (j) => group(200, 88 + j * 71, round(0, 45, 483, 12, '#655886') + seq(10, (i) => group(i * 48, 0, round(9, 0, 18, 18, '#b3babc') + round(2, 10, 34, 35, ['#6cd9ce', '#f7a163', '#b490fa', '#ec7895'][Math.floor(rand(4))], 9) + point(19, 28, 8, '#f8ffcb') + point(19, 28, 4, '#2d2850')))))}`
    art +=
      round(0, 0, 900, 400, '#292e4b', 0) +
      round(64, 14, 761, 336, '#131d37', 45) +
      inner +
      seq(2, (j) =>
        group(
          46 + j * 739,
          0,
          round(0, -12, 78, 384, '#4c5076', 16) +
            seq(9, (i) => round(12, 21 + i * 36, 55, 18, i % 5 ? '#272f50' : '#96f597')),
        ),
      ) +
      round(0, 350, 900, 60, '#19223a', 0) +
      round(0, 362, 900, 26, '#474e6e', 0) +
      seq(6, (i) => round(i * 150 + 32, 370, 75, 5, '#71e4ef'))
  } else {
    art += seq(16, (i) =>
      group(55 * i, 425, sprig(n === 1 ? ['#216463', '#213d57'] : ['#174867', '#283161'], rand(193) + 75)),
    )
    if (n === 1) {
      art += seq(6, (i) =>
        group(
          i * 179,
          0,
          `<path d="M-41 -8Q38 239 -36 415H40Q1 183 44 0" fill="#1a233b"/>${point(5, 16, 94, '#17243a')}${point(13, 52, 54, '#214450')}`,
        ),
      )
      art += group(
        right ? 325 : 528,
        0,
        `<path d="M-91 0L-123 412H97L73 0" fill="#239bba"/>${seq(10, (i) => round(-85 + i * 16, -24, rand(14) + 3, 411, '#69ecd5', 8))}`,
      )
    } else {
      art += group(
        right ? 405 : 262,
        203,
        `<path fill="#393b66" d="M-146 237V0Q-12 -232 137 0V237H69V24Q0 -88 -62 24V237Z"/><path d="M-124 0Q-14 -204 113 0" fill="none" stroke="#7067ac" stroke-width="7"/>`,
      )
      art += seq(10, (i) => group(rand(900), 424, sprig(['#358c91', '#4a4887'], rand(164) + 82)))
    }
  }
  art += round(0, 400, 900, 161, 'url(#floor)', 0)
  if (n === 0)
    art +=
      '<g stroke="#191d35" stroke-width="3" fill="none">' +
      seq(7, (i) => `<path d="M${i * 125} 400l${(i - 3) * 34} 160"/>`) +
      '<path d="M0 427H900M0 484H900M0 557H900"/></g>'
  else
    art += seq(
      60,
      () =>
        `<ellipse cx="${rand(900)}" cy="${402 + rand(158)}" rx="${rand(44)}" ry="${rand(9)}" fill="${n === 1 ? '#236367' : '#433660'}"/>`,
    )
  return `<svg class="scenery wing ${right ? 'east' : 'west'}" viewBox="0 0 900 560">${art}</svg>`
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
      })
    } else {
      const key = t(objects[item.kind])
      things.set(key, (things.get(key) || 0) + 1)
    }
  }
  return {
    name: bot.name,
    personality: t(moods[bot.mood]),
    habitat: t(worlds[bot.room]),
    animals,
    items: [...things].map(([name, count]) => ({ name, count })),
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
  if (contextOpen) card.innerHTML = contextCard() + btn('nimbo', icon('nimbo') + t('nimboTitle'), 'nimboTitle', 'nimboLink')
}
function podTools(pod = true) {
  return `<div class="camera">
 ${ib('left', 'panLeft') + btn('zoomOut', icon('minus'), 'zoomOut', 'square') + btn('resetZoom', '', 'resetZoom', 'zoomValue') + btn('zoomIn', icon('add'), 'zoomIn', 'square') + ib('right', 'panRight') + ib('fit') + ib('focus') + btn('follow', icon('follow'), 'follow', 'square')}
 </div>${pod ? `<div class="contextBox">${btn('context', icon('context') + '<span>' + t('context') + '</span>', 'context', 'glass')}<article hidden class="contextCard"></article></div>` : expressionBar()}`
}
function furnitureBar() {
  return `<select id="category" aria-label="${t('category')}">${categories.map((k, i) => `<option value="${i}" ${shelf === i ? 'selected' : ''}>${t(k)}</option>`).join('')}</select>
 <div class="catalog">${groups[shelf].map((i) => btn('place:' + i, prop(i) + '<span>' + t(objects[i]) + '</span>', objects[i])).join('')}</div>
 ${ib('erase', 'erase', erase ? 'active' : '')}`
}
function wireShelf() {
  $('#category').onchange = (e) => {
    shelf = +e.target.value
    $('.furniture').innerHTML = furnitureBar()
    wireShelf()
  }
}
function makeAnimal(kind, index = -1) {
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
      : { ...current().items[index] }
  const overlay = document.createElement('div')
  overlay.className = 'petEditor'
  overlay.innerHTML = `<div class="shade"></div><aside class="popup">
 <h3>${t(objects[kind])}</h3><div class="animalPreview"></div>
 <label>${t('name')}<input maxlength="18" value="${esc(petDraft.name)}"></label>
 <div class="colors">${coats.map((c, i) => `<button class="swatch" aria-label="${t('color')} ${i + 1}"></button>`).join('')}</div>
 ${[
   ['pattern', patterns],
   ['collar', collars],
 ]
   .map(
     ([key, values]) =>
       `<label>${t(key)}<select name="${key}">${values.map((v, i) => `<option value="${i}" ${i === petDraft[key] ? 'selected' : ''}>${t(v)}</option>`).join('')}</select></label>`,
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
        petDraft[el.name] = +el.value
        preview()
      }),
  )
  preview()
  overlay.querySelector('.shade').onclick = overlay.querySelector('.cancel').onclick = () => overlay.remove()
  overlay.querySelector('.primary').onclick = () => {
    petDraft.name = overlay.querySelector('input').value.trim() || t('animal' + kind)
    if (petIndex < 0) placeObject(petDraft)
    else current().items[petIndex] = petDraft
    overlay.remove()
    erase = false
    save()
    render()
  }
}
function placeObject(item) {
  const bag = current().items
  if (item.kind === CRT) delete current().noScreen
  const x = lens?.x ?? 0.5
  const spread = Math.min(0.09, 0.28 * (lens?.view ?? 0.32))
  let spot
  const rows = item.kind === RUG || item.kind === MAT ? [0.9, 0.82, 0.74] : [0.88, 0.69, 0.49, 0.34]
  for (const y of rows) {
    for (const delta of [-1, 1, -1.7, 1.7, 0, -2.5, 2.5]) {
      spot = { x: clamp(x + spread * delta, 0.036, 0.964), y }
      if (
        ![...bag, ...staged.filter((p) => !p.item)].some(
          (p) => Math.abs(p.x - spot.x) < 0.049 && Math.abs(p.y - y) < 0.17,
        )
      ) {
        bag.push({ ...item, ...spot, on: item.kind === CRT })
        return
      }
    }
  }
  bag.push({ ...item, ...spot, on: item.kind === CRT })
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
    const w = frame.clientWidth,
      h = frame.clientHeight
    const base = Math.min(h / 560, Math.max(w / 960, h / 740))
    return { w, h, base, min: Math.min(w / 3000, h / 560) / base }
  }
  function apply() {
    const { w, h, base, min } = metrics()
    cam.zoom = cam.overview ? min : clamp(cam.zoom, min, 2.2)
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
    $('.zoomValue').textContent = new Intl.NumberFormat(state.lang, {
      style: 'percent',
      maximumFractionDigits: 0,
    }).format(cam.zoom)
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
    else if (key === 'fit') zoom(cam.overview ? 1 : 0)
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
  refreshContext()
  if (page === 'pods') wireShelf()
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
  stage.onpointerup = stage.onpointercancel = () => (origin = null)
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
      if (e.target.closest('.contextCard,.camera')) return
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
    zoom(previous * e.scale)
  })
}
