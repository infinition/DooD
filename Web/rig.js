'use strict'
let editorTab = 'appearance',
  partKey = 'eyes'
const pivots = {
  bodyPiece: [100, 100],
  eyes: [100, 98],
  leftEye: [73, 98],
  rightEye: [127, 96],
  middleEye: [100, 87],
  mouth: [100, 140],
  hair: [100, 44],
  hat: [100, 50],
  antenna: [100, 35],
  back: [100, 105],
  tail: [100, 151],
  leftArm: [36, 125],
  rightArm: [164, 125],
  leftLeg: [68, 171],
  rightLeg: [132, 171],
}
const inkColor = (s, fallback) => (/^#[0-9a-f]{6}$/i.test(s) ? s : fallback)
function rigTransform(b, k) {
  const obj = b.rig?.[k] || {},
    [x, y] = pivots[k]
  return `translate(${obj.x || 0} ${obj.y || 0}) translate(${x} ${y}) rotate(${obj.r || 0}) scale(${obj.s || 1}) translate(${-x} ${-y})`
}
function rigPart(b, k, base = '', fallback = '') {
  const piece = b.rig?.[k]?.piece
  const content = piece
    ? `<g class="handmade ${k === 'mouth' || k === 'eyes' ? 'customFace' : k} ${k.endsWith('Arm') ? 'arm' : k.endsWith('Leg') ? 'foot' : k === 'antenna' ? 'hat' : ''}">${pieceArt(piece, b, fallback)}</g>`
    : base + fallback
  return `<g data-rig="${k}" transform="${rigTransform(b, k)}">${content}</g>`
}
function faceArt(b, eyes, mouth) {
  const human = b.form >= 7 && !b.draw.length && !b.rig?.bodyPiece?.piece
  const pose = human ? 'translate(22 -4) scale(.78)' : ''
  const lid = '<path d="M51 106q21 -22 40 0m18 0q20 -22 40 0" fill="none"/>'
  const tears =
    '<g fill="#70eaff" stroke-width="2"><path class="tear" d="M63 113q-16 23 0 23q16 0 0 -23"/><path class="tear" d="M139 113q-16 23 0 23q16 0 0 -23"/></g>'
  const love = seq(2, (i) =>
    group(
      73 + 54 * i,
      97,
      '<path fill="#fa4e85" d="M0 21Q-37 -6 -16 -18Q-6 -23 0 -10Q12 -29 23 -10Q29 0 0 21"/>',
    ),
  )
  const normal = `<g class="eyes">${eyes}</g>`
  const sleepy = `<g class="snooze" fill="none"><path d="M53 103q19 17 37 0M110 103q19 17 37 0"/></g>`
  return `<g transform="${pose}"><g class="face"><g class="fluster" stroke="none" fill="#ff7688"><ellipse cx="57" cy="122" rx="14" ry="6"/><ellipse cx="143" cy="122" rx="14" ry="6"/></g>${rigPart(b, 'eyes', normal, sleepy + '<g class="emotion laughEyes">' + lid + '<path class="giggleDrop" fill="#81dbff" stroke-width="2" d="M47 103q-17 10-7 14q10 2 7-14Z"/></g><g class="emotion cryEyes">' + tears + '</g><g class="emotion loveEyes">' + love + '</g>')}
 ${human ? '<path d="M101 106l9 9 -10 3" fill="none" stroke-width="4"/>' : ''}
 ${rigPart(
   b,
   'mouth',
   `<g class="mouth">${mouth}</g>`,
   `<g class="emotion laughMouth"><path d="M73 130 Q100 135 128 130Q100 182 73 130Z"/><path d="M90 148q10 -9 19 1" stroke="#ff8098"/></g>
 <path class="emotion cryMouth" d="M80 149Q101 123 120 149" fill="none"/>
 <ellipse class="emotion gasp" cx="100" cy="142" rx="14" ry="17"/>`,
 )}</g></g>`
}
function bodyArt(b, c, shape, id, wing, hat, eyes, mouth, hairLayer = '') {
  const human = b.form >= 7 && !b.draw.length && !b.rig?.bodyPiece?.piece
  const hasCustomHair = Boolean(hairLayer || b.rig?.hair?.piece)
  const suit = ['#548aff','#f25e61','#ef754d','#30a686','#8251cc','#2d80b4'][b.form-7]
  const sides = (part, art) =>
    rigPart(b, 'left' + part, art) +
    rigPart(b, 'right' + part, `<g transform="translate(200 0) scale(-1 1)">${art}</g>`)
  const arm = human
    ? `<path d="M78 132Q54 130 58 154" stroke="${suit}" stroke-width="14" fill="none"/>${point(58, 157, 8, c)}`
    : `<path d="M49 122 Q16 124 22 145" fill="none" stroke-width="7"/><path fill="${c}" d="M32 143Q30 131 21 138 Q11 134 12 147 Q19 160 23 149 Q34 156 32 143Z"/>`
  const leg = human
    ? `<path d="M86 154V184" stroke-width="14" stroke="#282443"/><path d="M91 188H69Q66 174 91 179Z" fill="#ecefff"/>`
    : `<path d="M70 154v23" stroke-width="8"/><path d="M77 184Q74 166 56 173Q41 188 77 184Z" fill="${c}"/>`
  const hair =
    b.form === 7
      ? '<path fill="#473a6e" d="M51 69L38 53L54 53L34 31L74 40L68 16L100 28Q149 7 162 47L143 68L129 43L97 53L84 41L61 53Z"/>'
      : '<path d="M69 42Q58 8 118 9Q85 22 149 18L118 41L91 36Z" fill="#ffb452"/>'
  const uniforms = [
    '<path d="M75 122L56 132L71 143L68 164H132L128 140L145 131L120 119Z"/><path fill="#fff" d="M77 119L102 142L122 119Z"/><path stroke="#ffe073" d="M112 149h9"/>',
    '<path d="M76 118Q51 128 73 143L60 165Q100 177 140 165L126 143Q149 128 120 118Z"/><path d="M100 121Q61 112 99 143Q139 110 100 121Z" fill="#abe85a"/><path d="M73 149h54"/>',
    '<path d="M74 116L52 125L72 140L65 166L99 156L135 166L128 140L149 125L123 117Z"/><path d="M70 120L107 158L117 156L91 120Z" fill="#ffe479"/><circle cx="119" cy="135" r="6" fill="#fff"/>',
    '<path d="M72 120L60 130L72 143L68 164H132L128 143L140 130L128 120Z"/><path d="M81 120V150H118V120" fill="#ffa94e"/><path d="M71 155H129"/>',
  ]
  const humanBody = b.form >= 9
    ? `<g fill="${suit}" stroke-width="4">${uniforms[b.form-9]}${point(50,82,10,c)}${point(150,82,10,c)}</g>`
    : `<path d="M85 107v16l-13 9L68 158Q102 167 133 158L126 130L111 122V105Z" fill="${suit}"/><path d="M84 118L100 142L116 119Z" fill="#fff"/><path d="M76 148h47" stroke-width="3"/>${point(48, 81, 12, c)}${point(151, 81, 12, c)}`
  return `<g class="tailFlip">${rigPart(b, 'tail')}</g><g class="legs">${sides('Leg', `<g class="foot">${leg}</g>`)}</g>
 <g class="torso">${rigPart(b, 'back', `<g class="wings">${wing}</g>`)}
 ${sides('Arm', `<g class="arm">${arm}</g>`)}
 <g class="bodyShell">${human ? humanBody : ''}
 ${b.rig?.bodyPiece?.piece ? rigPart(b, 'bodyPiece') : `<path d="${shape}" fill="${c}"/><path d="${shape}" stroke="none" fill="url(#${id})"/>`}</g>
 ${b.rig?.bodyPiece?.piece ? '' : human && !hasCustomHair ? hair : '<g stroke="none" fill="#fff" opacity=".37"><ellipse cx="68" cy="69" rx="10" ry="5" transform="rotate(-30 68 69)"/><circle cx="83" cy="62" r="3"/></g>'}
 ${rigPart(b, 'hair', `<g transform="${human ? 'translate(8 -10) scale(.9)' : ''}"><g class="hair">${hairLayer}</g></g>`)}
 ${rigPart(b, 'hat', `<g transform="${human ? 'translate(8 -7) scale(.92)' : ''}"><g class="hat">${hat}</g></g>`)}
 ${rigPart(b, 'antenna')}
 ${faceArt(b, eyes, mouth)}</g>`
}
function express(el, code) {
  if (!el) return
  clearTimeout(el.endExpression)
  el.dataset.emotion = code
  el.endExpression = setTimeout(() => delete el.dataset.emotion, 2900)
}
const feelings = ['laugh', 'cry', 'surprised', 'love']
function expressionBar() {
  return `<div class="expressions">${feelings.map((k) => btn('feel:' + k, t(k), k)).join('')}</div>`
}
function rigOptions() {
  const config = draft.rig?.[partKey] || {}
  const scale = config.s || 1
  const angle = config.r || 0
  const select = `<select id="partKey">${Object.keys(pivots)
    .map((k) => `<option value="${k}" ${partKey === k ? 'selected' : ''}>${t(k)}</option>`)
    .join('')}</select>`
  return `<div class="rigBox"><label>${t('rig')}${select}</label><small>${t('moveHint')}</small>
 <label class="rangeField"><span>${t('size')}</span><input id="partSize" type="range" min=".25" max="2.1" step=".025" value="${scale}"><output id="partSizeOut">${Math.round(scale * 100)}%</output></label>
 <label class="rangeField"><span>${t('rotation')}</span><input id="partAngle" type="range" min="-180" max="180" value="${angle}"><output id="partAngleOut">${angle}°</output></label>
 <label>${t('iris')}<input type="color" id="iris" value="${draft.iris || '#141329'}"></label>
 <label>${t('hairColor')}<input type="color" id="hairColor" value="${draft.hairColor || '#3a2d6b'}"></label>
 <div class="toolRow">${btn('paintPart', icon('add') + t('vectorNew'), 'vectorNew', 'active')}${config.piece ? btn('editVector', t('vectorEdit'), 'vectorEdit') : ''}${btn('resetPart', t('reset'), 'reset')}${btn('clearPart', t('clearPart'), 'clearPart')}</div></div>
 <div class="overline">${t('library')}</div>
 ${typeof unifiedLibraryHTML === 'function' ? unifiedLibraryHTML(draft) : ''}`
}
function vault() {
  return `<small>${t('vaultInfo')}</small>${btn('archive', icon('add') + t('saveModel'), 'saveModel')}
 ${bridge?`<div class="toolRow">${btn('doodImport',t('doodImport'),'doodImport')}${btn('doodExport',t('doodExport'),'doodExport')}</div>`:''}
 <div class="vaultGrid">${state.gallery.map((b, i) => btn('restore:' + i, creature(b) + `<b>${esc(b.name)}</b><small>${t('restore')}</small>`, 'restore')).join('')}</div>`
}
function configurePart() {
  draft.rig ??= {}
  return (draft.rig[partKey] ??= {})
}
function bindRig() {
  const zone = $('.preview .model')
  if (editorTab === 'gallery') return
  const svg = zone.querySelector('.toon')
  function update() {
    const target = svg.querySelector(`[data-rig="${partKey}"]`)
    if (target) target.setAttribute('transform', rigTransform(draft, partKey))
  }
  if (editorTab === 'rig') {
    $('#partKey').onchange = (e) => {
      partKey = e.target.value
      if (typeof libFilter !== 'undefined') {
        libFilter = extraSlots.includes(partKey) ? 'extras' : partKey
      }
      render()
    }
    $('#partSize').oninput = (e) => {
      const val = +e.target.value
      configurePart().s = val
      if ($('#partSizeOut')) $('#partSizeOut').textContent = Math.round(val * 100) + '%'
      update()
    }
    $('#partAngle').oninput = (e) => {
      const val = +e.target.value
      configurePart().r = val
      if ($('#partAngleOut')) $('#partAngleOut').textContent = val + '°'
      update()
    }
    $('#iris').oninput = (e) => {
      draft.iris = e.target.value
      svg
        .querySelectorAll('circle.pupil,.pupil path:first-child,.pupil ellipse:first-child')
        .forEach((p) => p.setAttribute('fill', draft.iris))
      svg.querySelectorAll('g.pupil[stroke-width]').forEach((p) => p.setAttribute('stroke', draft.iris))
    }
    if ($('#hairColor'))
      $('#hairColor').oninput = (e) => {
        draft.hairColor = e.target.value
        render()
      }
  }
  zone.onpointerdown = (e) => {
    const target = e.target.closest('[data-rig]')
    if (!target) return
    e.preventDefault()
    let key = target.dataset.rig
    if (key.endsWith('Eye') && partKey === 'eyes' && editorTab === 'rig') key = 'eyes'
    const changed = partKey !== key || editorTab !== 'rig'
    partKey = key
    const obj = configurePart(),
      x = obj.x || 0,
      y = obj.y || 0
    const mat = svg.querySelector(`[data-rig="${key}"]`).parentNode.getScreenCTM().inverse()
    const origin = new DOMPoint(e.clientX, e.clientY).matrixTransform(mat)
    zone.setPointerCapture(e.pointerId)
    zone.onpointermove = (ev) => {
      const pt = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(mat)
      obj.x = Math.round(clamp(x + pt.x - origin.x, -190, 190))
      obj.y = Math.round(clamp(y + pt.y - origin.y, -190, 190))
      update()
    }
    zone.onpointerup = zone.onpointercancel = () => {
      zone.onpointermove = null
      if (changed) {
        editorTab = 'rig'
        render()
      }
    }
  }
}
function rigAction(k, v) {
  switch (k) {
    case 'tool':
      editorTab = v
      break
    case 'archive':
      archive(draft)
      save()
      toast(t('archived'))
      break
    case 'restore':
      draft = clone(state.gallery[+v])
      editing = false
      editorTab = 'appearance'
      break
    case 'paintPart':
    case 'editVector':
      openVector(partKey, k === 'paintPart')
      return true
    case 'pickPart': {
      const item = state.library[+v]
      if (!item) break
      partKey = item.kind
      placePiece(draft, clone(item), false)
      break
    }
    case 'resetPart': {
      const { piece } = configurePart()
      draft.rig[partKey] = piece ? { piece } : {}
      break
    }
    case 'clearPart': {
      configurePart()
      delete draft.rig[partKey]
      break
    }
    case 'feel':
      express(page === 'forge' ? $('.model') : actors.find((a) => a.bot === current())?.el, v)
      return true
    default:
      return false
  }
  render()
  return true
}
