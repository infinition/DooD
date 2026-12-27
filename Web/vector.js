'use strict'
const vectorTools = ['selectShape', 'free', 'stick', 'curve', 'oval', 'boxShape', 'triangle']
const poseKeys = ['basePose', 'speaking', 'sleep', 'laugh', 'cry', 'surprised', 'love']
const faceKey = (k) => k === 'eyes' || k === 'mouth' || k.endsWith('Eye')
const legacyFrames = (piece) =>
  piece?.frames || { basePose: (piece?.lines || []).map((l) => ({ ...l, kind: 'free' })) }
function shapePath(s) {
  const [[x, y], [u, v] = [x, y]] = s.pts
  if (s.kind === 'oval') {
    const a = Math.abs(u - x) / 2,
      b = Math.abs(v - y) / 2,
      m = (y + v) / 2
    return `M${x} ${m} A${a} ${b} 0 1 1 ${u} ${m} A${a} ${b} 0 1 1 ${x} ${m}Z`
  }
  if (s.kind === 'boxShape') return `M${x} ${y}H${u}V${v}H${x}Z`
  if (s.kind === 'curve') return `M${x} ${y} Q${u} ${v} ${s.pts[2]}${s.closed ? 'Z' : ''}`
  return 'M' + s.pts.join(' L') + (s.closed || s.kind === 'triangle' ? 'Z' : '')
}
function vectorPaths(layers, bot, edit = false) {
  return layers
    .map((s, i) => {
      const paint = s.skin ? colors[bot.color] : inkColor(s.fill, 'none')
      const fill = s.gaze ? inkColor(bot.iris, paint) : paint
      const path = `<path data-layer="${i}" stroke="${inkColor(s.c, '#151326')}" stroke-width="${s.w}" d="${shapePath(s)}" stroke-linecap="round" stroke-linejoin="round" fill="${fill}"/>`
      return s.gaze && !edit ? `<g class="pupil vectorPupil">${path}</g>` : path
    })
    .join('')
}
function pieceArt(piece, b, extra = '') {
  const frames = legacyFrames(piece)
  const custom = poseKeys.filter((k) => k !== 'basePose' && frames[k]?.length)
  const eye = piece.kind === 'eyes'
  const mouth = piece.kind === 'mouth'
  const main = vectorPaths(frames.basePose, b)
  const base = eye || mouth ? `<g class="${eye ? 'eyes' : 'mouth'}">${main}</g>${extra}` : main
  const variants = custom.map((k) => `<g class="pose pose-${k}">${vectorPaths(frames[k], b)}</g>`).join('')
  return `<g class="variants ${custom.map((k) => 'has-' + k).join(' ')}"><g class="rest">${base}</g>${variants}</g>`
}
function simplifyStroke(points, tolerance = 1.1) {
  if (points.length <= 2) return points
  const a = points[0],
    b = points.at(-1),
    dx = b[0] - a[0],
    dy = b[1] - a[1]
  let best = 0,
    index = 0
  for (let i = 1; i < points.length - 1; i++) {
    const x = points[i][0] - a[0],
      y = points[i][1] - a[1]
    const u = clamp((dx * x + dy * y) / (dx * dx + dy * dy || 1), 0, 1)
    const d = Math.hypot(x - u * dx, y - u * dy)
    if (d > best) {
      best = d
      index = i
    }
  }
  if (best <= tolerance) return [a, b]
  return [
    ...simplifyStroke(points.slice(0, index + 1), tolerance).slice(0, -1),
    ...simplifyStroke(points.slice(index), tolerance),
  ]
}
function makePoints(tool, a, b) {
  if (tool === 'triangle')
    return [
      [(a[0] + b[0]) / 2, a[1]],
      [b[0], b[1]],
      [a[0], b[1]],
    ]
  if (tool === 'curve')
    return [a, [(a[0] + b[0]) / 2, Math.min(a[1], b[1]) - Math.abs(b[0] - a[0]) * 0.25], b]
  return [a, b]
}
function placePiece(bot, piece, reset = false) {
  bot.rig ??= {}
  if (piece.kind === 'bodyPiece') bot.draw = []
  if (piece.kind === 'eyes') for (const k of ['leftEye', 'middleEye', 'rightEye']) delete bot.rig[k]
  if (piece.kind.endsWith('Eye')) {
    delete bot.rig.eyes?.piece
    if (piece.kind === 'middleEye') bot.eyes = 4
    else if ([2, 3].includes(bot.eyes)) bot.eyes = 0
  }
  bot.rig[piece.kind] = { ...(reset ? {} : bot.rig[piece.kind]), piece }
}

function openVector(kind, fresh = false, editLibIndex = -1) {
  const dialog = document.createElement('dialog')
  dialog.className = 'vectorLab'
  const original = fresh ? null : editLibIndex >= 0 ? state.library[editLibIndex] : draft.rig?.[kind]?.piece
  const frames = clone(legacyFrames(original))
  if (!fresh && !original && kind === 'bodyPiece' && draft.draw.length > 3) {
    frames.basePose.push({
      kind: 'free',
      pts: simplifyStroke(draft.draw),
      c: '#121128',
      w: 5,
      skin: true,
      closed: true,
    })
  }
  const poseMenu = faceKey(kind) || kind === 'antenna'
  const button = (key, label = key, html = t(label)) =>
    `<button type="button" data-op="${key}" title="${esc(t(label))}" aria-label="${esc(t(label))}">${html}</button>`
  const check = (k) => `<label class="vCheck"><input type="checkbox" id="${k}">${t(k)}</label>`
  const tools = vectorTools.map((k) => button(k, k, icon(k) + '<span>' + t(k) + '</span>')).join('')
  dialog.innerHTML = `<div class="vHead"><strong>${t('draw')}</strong><span>${t(kind)}</span>
 <div>${button('undo', 'undo', icon('undo')) + button('redo', 'redo', icon('redo'))}</div>
 ${button('cancel')}${button('keepInk', 'savePart')}</div>
 <div class="vBody"><section class="vArt">
 <div class="vTools">${tools}</div>
 <div class="vSurface"><svg id="inkPad" viewBox="0 0 200 200" tabindex="0" aria-label="${t(kind)}"></svg></div>
 <div class="vZoom">${check('gridSnap')}${check('templateGuide')}${button('zoomOut', 'zoomOut', icon('minus'))}${button('resetZoom', 'resetZoom')}${button('zoomIn', 'zoomIn', icon('add'))}</div>
 <small id="vHint" role="status"></small></section>
 <section class="vPanel"><div class="vTank"></div>
 <input id="partName" placeholder="${t('partName')}" maxlength="24" value="${esc(original?.name || '')}" aria-label="${t('partName')}">
 ${poseMenu ? `<div class="poseRow"><select id="vPose" aria-label="${t('poses')}"></select>${button('cloneBase')}</div><small>${t('stateHint')}</small>` : ''}
 <div class="vColors"><label>${t('outline')}<input type="color" id="pen"></label>
 <label><input id="vFilled" type="checkbox">${t('fillShape')}<input type="color" id="vFill"></label></div>
 <label class="vWeight">${t('weight')}<input id="nib" type="range" min="0" max="22" step=".5"><output></output></label>
 <div class="vFlags">${check('closed') + (kind === 'bodyPiece' ? check('guideColor') : '') + (kind === 'eyes' || kind.endsWith('Eye') ? check('pupil') : '')}</div>
 <div class="vEdits">${['duplicateShape', 'mirrorShape', 'moveDown', 'moveUp', 'deleteShape'].map((k) => button(k, k, icon(k))).join('')}</div>
 <div class="coords"><span>${t('pointLabel')}</span>${['axisX', 'axisY'].map((k) => `<label>${t(k)}<input type="number" step=".25" min="-200" max="400" id="${k}"></label>`).join('')}</div>
 <div class="vPoints">${button('addPoint') + button('removePoint')}</div>
 <div class="overline">${t('layerList')}</div><div class="layers"></div>
 </section></div>`
  document.body.append(dialog)
  const get = (s) => dialog.querySelector(s),
    pad = get('#inkPad'),
    tank = get('.vTank')
  const op = (k) => get(`[data-op="${k}"]`)
  let pose = 'basePose',
    tool = frames.basePose.length ? 'selectShape' : 'free',
    index = frames.basePose.length - 1,
    vertex = 0
  let zoom = 1,
    center = [100, 100],
    dragging = null,
    paintFrame
  const past = [],
    future = []
  const settings = {
    w: 4,
    c: '#14142b',
    fill: kind === 'bodyPiece' ? colors[draft.color] : null,
    skin: kind === 'bodyPiece',
    closed: kind === 'bodyPiece',
  }
  const layers = () => (frames[pose] ??= [])
  const selected = () => layers()[index]
  const snapshot = () => clone({ frames, pose, index })
  function remember(before = snapshot()) {
    past.push(before)
    if (past.length > 60) past.shift()
    future.length = 0
  }
  function restore(from, to) {
    if (!from.length) return
    to.push(snapshot())
    const snap = from.pop()
    for (const key of Object.keys(frames)) delete frames[key]
    Object.assign(frames, snap.frames)
    pose = snap.pose
    index = snap.index
    vertex = 0
    tool = 'selectShape'
  }
  const guideBot = clone(draft)
  if (guideBot.rig) delete guideBot.rig[kind]
  if (kind.endsWith('Eye')) {
    delete guideBot.rig?.eyes?.piece
    if (kind === 'middleEye') guideBot.eyes = 4
    else if ([2, 3].includes(guideBot.eyes)) guideBot.eyes = 0
  }
  const guide = creature(guideBot).replace('<svg ', '<svg x="0" y="0" width="200" height="200" ')
  const human = guideBot.form >= 7 && !guideBot.draw.length && !guideBot.rig?.bodyPiece?.piece
  const projection = human && faceKey(kind) ? 'scale(1.282051) translate(-22 4)' : ''
  get('#templateGuide').checked = true
  function preview() {
    const bot = clone(draft)
    if (frames.basePose.length) placePiece(bot, { kind, frames }, fresh)
    if (!tank.firstChild) tank.innerHTML = chamber(bot)
    else tank.querySelector('.bounce').innerHTML = creature(bot)
    tank.dataset.emotion = pose
    tank.classList.toggle('asleep', pose === 'sleep')
    tank.classList.toggle('talk', pose === 'speaking')
  }
  function drawCanvas() {
    const s = selected(),
      span = 200 / zoom
    pad.setAttribute('viewBox', `${center[0] - span / 2} ${center[1] - span / 2} ${span} ${span}`)
    pad.style.cursor = tool === 'selectShape' ? 'default' : 'crosshair'
    const controls =
      tool === 'selectShape' && s
        ? `<polyline points="${s.pts.join(' ')}" fill="none" stroke="#61f7ed" stroke-width="${0.45 / zoom}" stroke-dasharray="2 2" pointer-events="none"/>${s.pts.map(([x, y], i) => `<circle data-point="${i}" cx="${x}" cy="${y}" r="${(i === vertex ? 2.45 : 1.9) / zoom}" fill="${i === vertex ? '#bdff62' : 'white'}" stroke="#1b2451" stroke-width="${0.65 / zoom}"/>`).join('')}`
        : ''
    if (!pad.firstChild)
      pad.innerHTML = `<defs><pattern id="gridV" width="10" height="10" patternUnits="userSpaceOnUse"><path d="M10 0H0V10" stroke="#cedaff23" stroke-width=".34" fill="none"/></pattern></defs><rect width="200" height="200" fill="url(#gridV)"/><path d="M100 0V200M0 100H200" stroke="#d7ddff44" stroke-width=".36" stroke-dasharray="2 2"/><g class="guide" pointer-events="none" opacity=".23" transform="${projection}">${guide}</g><g class="drawing"></g>`
    get('.guide').style.display = get('#templateGuide').checked ? '' : 'none'
    get('.drawing').innerHTML = vectorPaths(layers(), draft, true) + controls
    cancelAnimationFrame(paintFrame)
    if (dragging) paintFrame = requestAnimationFrame(preview)
    else preview()
  }
  function update() {
    drawCanvas()
    const s = selected(),
      style = s || settings
    for (const k of vectorTools) op(k).classList.toggle('active', tool === k)
    get('#pen').value = style.c
    get('#vFill').value = style.fill || '#96e8f4'
    get('#vFilled').checked = !!(style.fill || style.skin)
    get('#nib').value = style.w
    get('output').value = style.w.toLocaleString(state.lang)
    get('#closed').checked = !!style.closed
    if (get('#guideColor')) get('#guideColor').checked = !!style.skin
    if (get('#pupil')) get('#pupil').checked = !!style.gaze
    op('undo').disabled = !past.length
    op('redo').disabled = !future.length
    op('resetZoom').textContent = zoom.toLocaleString(state.lang, { style: 'percent' })
    const poseSelect = get('#vPose')
    if (poseSelect) {
      poseSelect.innerHTML = poseKeys
        .map(
          (k) =>
            `<option value="${k}" ${pose === k ? 'selected' : ''}>${t(k)}${frames[k]?.length ? ' ✓' : ''}</option>`,
        )
        .join('')
      op('cloneBase').disabled = pose === 'basePose' || !frames.basePose.length
    }
    for (const el of dialog.querySelectorAll('.vEdits button')) el.disabled = !s
    op('moveDown').disabled = index < 1
    op('moveUp').disabled = !s || index === layers().length - 1
    get('.coords').hidden = !s
    if (s) {
      vertex = clamp(vertex, 0, s.pts.length - 1)
      get('#axisX').value = s.pts[vertex][0]
      get('#axisY').value = s.pts[vertex][1]
    }
    get('.vPoints').hidden = s?.kind !== 'free'
    op('removePoint').disabled = !s || s.pts.length <= 2
    get('.layers').innerHTML = layers()
      .map((l, i) =>
        button(
          'layer:' + i,
          l.kind,
          `<svg viewBox="0 0 200 200">${vectorPaths([l], draft, true)}</svg>${t(l.kind)} ${(i + 1).toLocaleString(state.lang)}`,
        ),
      )
      .reverse()
      .join('')
    op('layer:' + index)?.classList.add('active')
    get('#vHint').textContent = t(
      s ? 'moveShapeHint' : ['oval', 'boxShape'].includes(tool) || zoom > 1 ? 'holdCircle' : 'newShapeHint',
    )
  }
  function pointAt(e) {
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(pad.getScreenCTM().inverse())
    const step = get('#gridSnap').checked ? 5 : 0.25
    return [pt.x, pt.y].map((n) => clamp(Math.round(n / step) * step, 0, 200))
  }
  function shift(s, dx, dy) {
    s.pts = s.pts.map(([x, y]) => [x + dx, y + dy])
  }
  function adjustZoom(next) {
    const pts = selected()?.pts || []
    zoom = clamp(next, 1, 6)
    center = [0, 1].map((d) =>
      clamp(
        pts.length ? pts.reduce((a, p) => a + p[d], 0) / pts.length : pivots[kind][d],
        100 / zoom,
        200 - 100 / zoom,
      ),
    )
  }
  pad.onpointerdown = (e) => {
    if (e.button !== 0 || dragging) return
    e.preventDefault()
    pad.focus()
    pad.setPointerCapture(e.pointerId)
    const start = pointAt(e),
      before = snapshot()
    if (
      zoom > 1 &&
      tool === 'selectShape' &&
      !e.target.hasAttribute('data-point') &&
      !e.target.hasAttribute('data-layer')
    ) {
      dragging = { id: e.pointerId, pan: [e.clientX, e.clientY], origin: center.slice() }
      return
    }
    const move = tool === 'selectShape',
      handle = e.target.dataset.point
    currentChange = null
    if (move && handle === undefined) {
      index = Number(e.target.dataset.layer ?? -1)
      vertex = 0
      if (!selected()) {
        update()
        return
      }
    }
    if (!move) {
      const made = {
        ...settings,
        kind: tool,
        pts: tool === 'free' ? [start] : makePoints(tool, start, start),
      }
      if (tool === 'stick') {
        made.fill = null
        made.skin = false
        made.closed = false
        made.w = made.w || 3
      }
      if (!made.w && !made.fill && !made.skin) made.w = 3
      index = layers().push(made) - 1
    }
    if (handle !== undefined) vertex = +handle
    dragging = { id: e.pointerId, start, move, handle, before, initial: clone(selected()), edited: false }
    drawCanvas()
  }
  pad.onpointermove = (e) => {
    const d = dragging
    if (!d || d.id !== e.pointerId) return
    if (d.pan) {
      const ratio = 200 / zoom / pad.clientWidth
      center = [e.clientX, e.clientY].map((n, i) =>
        clamp(d.origin[i] - (n - d.pan[i]) * ratio, 100 / zoom, 200 - 100 / zoom),
      )
      drawCanvas()
      return
    }
    const p = pointAt(e),
      s = selected(),
      dx = p[0] - d.start[0],
      dy = p[1] - d.start[1]
    if (!d.edited && !dx && !dy) return
    d.edited = true
    if (d.move) {
      if (d.handle !== undefined) s.pts[vertex] = p
      else {
        s.pts = clone(d.initial.pts)
        shift(s, dx, dy)
      }
    } else if (tool === 'free') {
      const last = s.pts.at(-1)
      if (s.pts.length < 640 && Math.hypot(last[0] - p[0], last[1] - p[1]) >= 0.55) s.pts.push(p)
    } else {
      if (e.shiftKey && ['oval', 'boxShape'].includes(tool))
        p[1] = d.start[1] + (Math.sign(dy) || 1) * Math.abs(dx)
      s.pts = makePoints(tool, d.start, p)
    }
    drawCanvas()
  }
  pad.onpointerup = pad.onpointercancel = (e) => {
    if (!dragging || e.pointerId !== dragging.id) return
    const d = dragging
    dragging = null
    if (d.pan) return
    if (e.type === 'pointercancel' || !d.edited) {
      if (!d.move) {
        layers().pop()
        index = -1
      } else layers()[index] = d.initial
    } else {
      if (!d.move && tool === 'free') selected().pts = simplifyStroke(selected().pts, 0.85 / zoom)
      remember(d.before)
      tool = 'selectShape'
    }
    update()
  }

  function finish() {
    cancelAnimationFrame(paintFrame)
    dialog.close()
    dialog.remove()
  }
  function command(key) {
    if (dragging) return
    const [k, arg] = key.split(':')
    const s = selected(),
      all = layers()
    currentChange = null
    if (k === 'cancel') {
      finish()
      return
    }
    if (k === 'keepInk') {
      if (!frames.basePose.length) {
        get('#vHint').textContent = t('restRequired')
        return
      }
      const id = original?.id || (typeof newID === 'function' ? newID() : String(Date.now()))
      const item = { id, kind, name: get('#partName').value.trim() || t(kind), frames: clone(frames) }
      if (editLibIndex >= 0 && state.library[editLibIndex]) state.library[editLibIndex] = item
      else state.library.unshift(item)
      placePiece(draft, clone(item), fresh)
      partKey = kind
      if (typeof libFilter !== 'undefined') libFilter = extraSlots.includes(kind) ? 'extras' : kind
      editorTab = 'rig'
      finish()
      save()
      render()
      toast(t('vectorSaved'))
      return
    }
    if (k === 'undo') restore(past, future)
    else if (k === 'redo') restore(future, past)
    else if (k === 'layer') {
      index = +arg
      tool = 'selectShape'
      vertex = 0
    } else if (vectorTools.includes(k)) {
      tool = k
      vertex = 0
      if (k !== 'selectShape') index = -1
    } else if (['zoomIn', 'zoomOut', 'resetZoom'].includes(k)) {
      adjustZoom(k === 'resetZoom' ? 1 : zoom + (k === 'zoomIn' ? 1 : -1))
    } else if (k === 'cloneBase') {
      remember()
      frames[pose] = clone(frames.basePose)
      index = layers().length - 1
      tool = 'selectShape'
    } else if (s) {
      remember()
      if (k === 'duplicateShape') {
        const copy = clone(s)
        shift(copy, 6, 6)
        index = all.push(copy) - 1
      }
      if (k === 'mirrorShape') s.pts = s.pts.map(([x, y]) => [200 - x, y])
      if (k === 'deleteShape') {
        all.splice(index, 1)
        index = Math.min(index, all.length - 1)
        vertex = 0
      }
      if (k === 'moveUp' || k === 'moveDown') {
        const next = clamp(index + (k === 'moveUp' ? 1 : -1), 0, all.length - 1)
        all.splice(index, 1)
        all.splice(next, 0, s)
        index = next
      }
      if (k === 'removePoint' && s.kind === 'free' && s.pts.length > 2) {
        s.pts.splice(vertex, 1)
        vertex = Math.max(0, vertex - 1)
      }
      if (k === 'addPoint' && s.kind === 'free') {
        vertex = Math.min(vertex, s.pts.length - 2)
        const p = s.pts[vertex].map((x, i) => (x + s.pts[vertex + 1][i]) / 2)
        s.pts.splice(++vertex, 0, p)
      }
    }
    update()
  }
  dialog.onclick = (e) => {
    const el = e.target.closest('[data-op]')
    if (el) command(el.dataset.op)
  }
  dialog.oncancel = (e) => {
    e.preventDefault()
    finish()
  }
  dialog.onkeydown = (e) => {
    if (['partName', 'axisX', 'axisY'].includes(e.target.id)) return
    const s = selected()
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault()
      command(e.shiftKey ? 'redo' : 'undo')
    } else if (e.target === pad && s) {
      if (['Backspace', 'Delete'].includes(e.key)) {
        e.preventDefault()
        command('deleteShape')
      }
      if (e.key.startsWith('Arrow')) {
        e.preventDefault()
        remember()
        const amount = e.shiftKey ? 5 : 0.5
        shift(
          s,
          amount * ((e.key === 'ArrowRight') - (e.key === 'ArrowLeft')),
          amount * ((e.key === 'ArrowDown') - (e.key === 'ArrowUp')),
        )
        update()
      }
    }
  }
  if (get('#vPose'))
    get('#vPose').onchange = (e) => {
      pose = e.target.value
      index = layers().length - 1
      vertex = 0
      tool = index < 0 ? 'free' : 'selectShape'
      update()
    }
  get('#templateGuide').onchange = drawCanvas
  let currentChange
  for (const [i, id] of ['axisX', 'axisY'].entries()) {
    get('#' + id).onchange = (e) => {
      if (!selected()) return
      if (Number.isFinite(e.target.valueAsNumber)) {
        remember()
        selected().pts[vertex][i] = clamp(e.target.valueAsNumber, -200, 400)
      }
      update()
    }
  }
  for (const el of dialog.querySelectorAll('.vPanel input:not(#partName):not([type=number])')) {
    el.oninput = () => {
      if (selected() && currentChange !== el) remember()
      currentChange = el
      const patch = {}
      if (el.id === 'pen') patch.c = el.value
      if (el.id === 'nib') patch.w = +el.value
      if (el.id === 'vFill' || el.id === 'vFilled') {
        patch.fill = el.id === 'vFill' || el.checked ? get('#vFill').value : null
        patch.skin = false
      }
      if (el.id === 'guideColor') patch.skin = el.checked
      if (el.id === 'closed') patch.closed = el.checked
      if (el.id === 'pupil') {
        patch.gaze = el.checked
        if (el.checked && !get('#vFilled').checked) patch.fill = get('#pen').value
      }
      Object.assign(selected() || settings, patch)
      if (el.id !== 'pupil') Object.assign(settings, patch)
      update()
    }
    el.onchange = () => (currentChange = null)
  }
  dialog.showModal()
  update()
}

function partPreview(piece, bot) {
  const layers = legacyFrames(piece).basePose,
    points = layers.flatMap((l) => l.pts)
  if (!points.length) return ''
  const [x, y] = [0, 1].map((d) => Math.min(...points.map((p) => p[d])))
  const [w, h] = [0, 1].map((d) => Math.max(...points.map((p) => p[d])) - [x, y][d])
  const gap = 8 + Math.max(...layers.map((l) => l.w))
  return `<svg viewBox="${x - gap} ${y - gap} ${w + gap * 2} ${h + gap * 2}">${vectorPaths(layers, bot, true)}</svg>`
}
