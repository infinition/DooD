'use strict'

// Once per venue, materialize its original fixtures so they can be moved or removed like any new item.
function habitatStore() {
  if (page !== 'home') return current()
  const rooms = (state.sharedLayouts ??= {})
  const room = state.common
  return (rooms[room] ??= {
    items: fixtures[room].map((kind, i) => ({ kind, x: i ? 0.678 : 0.322, y: i ? 0.795 : 0.79, on: false })),
  })
}
function furnitureBar() {
  return `<button type="button" class="glass shelfToggle" aria-expanded="false" aria-label="${t('furnish')}" title="${t('furnish')}">${icon('furnish')}<span>${t('furnish')}</span></button>
 <section class="furnishPanel" aria-label="${t('category')}" hidden></section>
 <div class="dropActions" hidden><span></span><button type="button" class="chipBtn acceptDrop">${t('dropHere')}</button><button type="button" class="square stopDrop" aria-label="${t('cancel')}">${icon('close')}</button></div>`
}
const furnishing = (() => {
  let active, dispose
  function reset() {
    dispose?.()
    dispose = null
    active = null
  }
  function wire(stage) {
    const frame = stage.parentElement,
      toggle = frame.querySelector('.shelfToggle'),
      panel = frame.querySelector('.furnishPanel')
    if (!toggle) return
    const controls = frame.querySelector('.dropActions')
    const hooks = new AbortController()
    const opts = { signal: hooks.signal }
    let selection, pointer, preview, spot, origin
    const previous = () => panel.querySelector('select')
    function close() {
      panel.hidden = true
      toggle.setAttribute('aria-expanded', 'false')
      panel.replaceChildren()
    }
    function cancel() {
      if (pointer?.hasPointerCapture(origin?.pointerId)) pointer.releasePointerCapture(origin.pointerId)
      preview?.remove()
      pointer = null
      controls.querySelector('.acceptDrop').hidden = false
      origin = preview = selection = spot = null
      controls.hidden = true
      frame.classList.remove('placing', 'draggingStock')
      erase = false
      stage.classList.remove('erasing', 'movingProps')
    }
    function leave() {
      cancel()
      close()
    }
    function available(kind) {
      if (habitatStore().items.length >= 48) {
        toast(t('limit'))
        return false
      }
      if (page === 'pods' && isAnimal(kind) && !hasPetSpace(current())) {
        toast(t('fullHabitat'))
        return false
      }
      return true
    }
    function move(x, y) {
      const box = stage.getBoundingClientRect(),
        bounds = frame.getBoundingClientRect()
      const left = Math.max(box.left, bounds.left),
        right = Math.min(box.right, bounds.right)
      const top = Math.max(box.top, bounds.top),
        bottom = Math.min(box.bottom, bounds.bottom)
      const px = clamp(x ?? (left + right) / 2, left, right),
        py = y ?? box.top + box.height * 0.85
      const rawY = (py - box.top) / box.height
      const rawX = clamp((px - box.left) / box.width, 0.032, 0.968)
      const base = supportAt({ kind: selection }, rawX, rawY, 0.118)
      spot = {
        x: base ? clamp(rawX, base.x - 0.019, base.x + 0.019) : rawX,
        y: base ? restHeight(base) : rawY < 0.715 ? 0.826 : clamp(rawY, 0.735, 0.965),
      }
      preview.style.left = spot.x * 100 + '%'
      preview.style.top = spot.y * 100 + '%'
      preview.classList.toggle('onShelf', !!base)
      const valid = (px === x && py >= top && py <= bottom) || x == null
      preview.hidden = !valid
      return valid
    }
    function start(kind, dragging = false) {
      if (!available(kind)) return false
      selection = kind
      preview = document.createElement('span')
      preview.className =
        'object placed ghostProp' +
        (isAnimal(kind) ? ' critter' : '') +
        ([RUG, MAT].includes(kind) ? ' floorMat' : '') +
        (kind === CRT ? ' crtScreen' : '')
      preview.innerHTML = prop(kind)
      preview.setAttribute('aria-hidden', 'true')
      stage.append(preview)
      frame.classList.add('placing')
      if (dragging) frame.classList.add('draggingStock')
      else {
        close()
        controls.hidden = false
        controls.querySelector('span').textContent = t(objects[kind])
        controls.querySelector('.acceptDrop').focus({ preventScroll: true })
        move()
      }
      return true
    }
    function finish() {
      if (!spot || preview.hidden) return
      const where = spot,
        kind = selection
      leave()
      if (!available(kind)) return
      if (isAnimal(kind)) return makeAnimal(kind, -1, where)
      placeObject({ kind }, where)
    }
    function fill() {
      const grid = panel.querySelector('.stockGrid')
      const query = panel.querySelector('input').value.trim().toLocaleLowerCase(state.lang)
      const ids = query
        ? objects.map((_, i) => i).filter((i) => t(objects[i]).toLocaleLowerCase(state.lang).includes(query))
        : groups[shelf]
      grid.innerHTML =
        ids
          .map(
            (i) =>
              `<button type="button" data-place="${i}" title="${esc(t(objects[i]))}">${prop(i)}<span>${esc(t(objects[i]))}</span></button>`,
          )
          .join('') || `<small>${t('noProps')}</small>`
      grid.scrollTop = 0
    }
    function open() {
      cancel()
      toggle.setAttribute('aria-expanded', 'true')
      panel.hidden = false
      panel.innerHTML = `<div class="stockTools"><select id="category" aria-label="${t('category')}">${categories.map((k, i) => `<option value="${i}" ${shelf === i ? 'selected' : ''}>${t(k)}</option>`).join('')}</select><input type="search" aria-label="${t('findProp')}" placeholder="${t('findProp')}"><button type="button" class="square moveProps" aria-label="${t('moveProps')}" title="${t('moveProps')}">${icon('moveProps')}</button><button type="button" class="square eraseProp" aria-label="${t('erase')}" title="${t('erase')}">${icon('erase')}</button><button type="button" class="square closeStock" aria-label="${t('close')}">${icon('close')}</button></div><small>${t('furnishHint')}</small><div class="stockGrid"></div>`
      const search = panel.querySelector('input')
      previous().onchange = (e) => {
        shelf = +e.target.value
        search.value = ''
        fill()
      }
      search.oninput = fill
      panel.querySelector('.closeStock').onclick = leave
      panel.querySelector('.moveProps').onclick = () => {
        close()
        stage.classList.add('movingProps')
        controls.hidden = false
        controls.querySelector('span').textContent = t('moveProps')
        controls.querySelector('.acceptDrop').hidden = true
      }
      panel.querySelector('.eraseProp').onclick = () => {
        close()
        erase = true
        stage.classList.add('erasing')
        controls.hidden = false
        controls.querySelector('span').textContent = t('eraseHint')
        controls.querySelector('.acceptDrop').hidden = true
      }
      fill()
    }
    toggle.onclick = () => {
      if (panel.hidden && controls.hidden && !preview) open()
      else leave()
    }
    controls.querySelector('.stopDrop').onclick = leave
    controls.querySelector('.acceptDrop').onclick = finish
    panel.onpointerdown = (e) => {
      const button = e.target.closest('[data-place]')
      if (!button || e.button !== 0 || pointer) return
      pointer = button
      origin = e
      button.setPointerCapture(e.pointerId)
    }
    panel.onpointermove = (e) => {
      if (!pointer || e.pointerId !== origin.pointerId) return
      if (!preview && Math.hypot(e.clientX - origin.clientX, e.clientY - origin.clientY) < 7) return
      if (!preview && !start(+pointer.dataset.place, true)) {
        cancel()
        return
      }
      move(e.clientX, e.clientY)
    }
    panel.onpointerup = (e) => {
      if (!pointer || e.pointerId !== origin.pointerId) return
      const kind = +pointer.dataset.place
      pointer = origin = null
      if (!preview) start(kind)
      else if (move(e.clientX, e.clientY)) finish()
      else cancel()
    }
    panel.onpointercancel = panel.onlostpointercapture = () => {
      if (pointer) cancel()
    }
    panel.onclick = (e) => {
      const el = e.target.closest('[data-place]')
      if (!e.detail && el) start(+el.dataset.place)
    }
    frame.addEventListener(
      'pointermove',
      (e) => {
        if (preview && !pointer && !e.target.closest('.dropActions')) move(e.clientX, e.clientY)
      },
      opts,
    )
    frame.addEventListener(
      'pointerdown',
      (e) => {
        if (e.target.closest('.dropActions,.shelfToggle,.furnishPanel')) return
        close()
        if (!preview || pointer) return
        e.stopImmediatePropagation()
        e.preventDefault()
        if (move(e.clientX, e.clientY)) finish()
        frame.addEventListener(
          'click',
          (ev) => {
            if (ev.target === stage) ev.stopImmediatePropagation()
          },
          { ...opts, capture: true, once: true },
        )
      },
      { ...opts, capture: true },
    )
    frame.addEventListener(
      'click',
      (e) => {
        if (preview && e.target === stage) e.stopImmediatePropagation()
      },
      { ...opts, capture: true },
    )
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.key === 'Escape' && (preview || erase || !panel.hidden || !controls.hidden)) {
          e.stopImmediatePropagation()
          leave()
          toggle.focus()
          return
        }
        if (!preview || pointer) return
        const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
        if (!d) return
        e.preventDefault()
        const r = stage.getBoundingClientRect()
        move(r.left + spot.x * r.width + 8 * d[0], r.top + spot.y * r.height + 6 * d[1])
      },
      { ...opts, capture: true },
    )
    window.addEventListener('blur', leave, opts)
    active = { start, leave }
    dispose = () => {
      hooks.abort()
      leave()
    }
  }
  return { reset, wire, start: (k) => active?.start(k), leave: () => active?.leave() }
})()
function placeObject(item, spot) {
  if (!spot || !Number.isFinite(spot.x) || !Number.isFinite(spot.y)) return
  const store = habitatStore()
  if (store.items.length >= 48) {
    toast(t('limit'))
    return
  }
  if (item.kind === 28) Object.assign(item, { fruit: Math.floor(Math.random() * 12), pickedAt: Date.now() })
  if (item.kind === CRT && page === 'pods') delete store.noScreen
  const entry = { ...item, ...spot, on: item.kind === CRT }
  store.items.push(entry)
  const stage = $('#stage')
  const placeholder = staged.find((o) => o.kind === item.kind && (!o.item || o.item.virtual))
  if (placeholder) {
    if (placeholder.reserved) daily.cancel(placeholder.reserved)
    detachShelf(placeholder)
    staged.splice(staged.indexOf(placeholder), 1)
    placeholder.el.remove()
  }
  addProp(stage, item.kind, spot.x, spot.y, entry)
  const obj = staged.at(-1)
  obj.base = supportAt(obj)
  position(obj)
  if (!state.reduce)
    obj.el
      .querySelector('svg')
      ?.animate([{ scale: '.9 1.08' }, { scale: '1.045 .96' }, { scale: '1 1' }], 260)
  soundscape.cue()
  refreshContext()
  saveScene()
}
