'use strict'
// A meeting borrows the pets' existing movement timers. Its lifetime ends with the scene.
const petPairs = (() => {
  const robots = [21, 72]
  const floaters = [20, 58, 64, 75, 76]
  const active = new Set()
  const ready = (p) =>
    isAnimal(p.kind) &&
    !p.motion &&
    !p.base &&
    !p.locked &&
    !p.napping &&
    !p.ball &&
    !p.pair &&
    !p.perching &&
    p !== drag?.object &&
    staged.includes(p)
  function style(a, b) {
    const moods = [a, b].map((p) => daily.trait(p.item))
    const kinds = [a.kind, b.kind]
    if (moods.includes('shy')) return 'bow'
    if (moods.includes('doze') || moods.includes('cuddle') || state.night) return 'nuzzle'
    if (kinds.some((k) => robots.includes(k))) return 'signal'
    if (kinds.some((k) => floaters.includes(k))) return 'flutter'
    if (kinds.includes(16) || moods.some((m) => ['sprint', 'mischief'].includes(m))) return 'pass'
    return kinds.includes(15) ? 'nuzzle' : 'bow'
  }
  function neighbor(a, manual) {
    const now = Date.now()
    const canJoin = (p) => ready(p) && (manual || (p.nextPair || 0) <= now)
    if (!canJoin(a)) return null
    const score = (p) => Math.abs(a.x - p.x) + (p === a.lastFriend ? 0.17 : 0)
    return staged
      .filter((p) => p !== a && canJoin(p) && Math.abs(a.x - p.x) < (manual ? 1 : 0.22))
      .sort((b, c) => score(b) - score(c))[0]
  }
  function end(pair, resume = true) {
    if (!pair || !active.delete(pair)) return
    clearTimeout(pair.timeout)
    for (const animation of pair.motion) animation.cancel()
    pair.prop?.remove()
    for (const p of pair.pets) {
      p.pair = null
      p.locked = false
      if (p.motion) releasePet(p)
      if (resume) petLater(p)
    }
  }
  function clear(resume) {
    for (const pair of active) end(pair, resume)
  }
  function act(pair) {
    const [left, right] = pair.pets
    const mode = style(left, right)
    const span = (right.x - left.x) * 3000
    left.el.classList.add('faceRight')
    right.el.classList.remove('faceRight')
    const play = (el, frames, duration, delay = 0) => {
      pair.motion.push(el.animate(frames, { duration, delay, easing: 'ease-in-out', fill: 'both' }))
    }
    const token = (color, w, h, round) => {
      const node = (pair.prop = document.createElement('span'))
      node.className = 'petToken'
      node.setAttribute('aria-hidden', 'true')
      Object.assign(node.style, {
        left: left.x * 100 + '%',
        top: left.y * 100 + '%',
        background: color,
        width: w + 'px',
        height: h + 'px',
        borderRadius: round,
        zIndex: Math.max(floorDepth(left), floorDepth(right)) + 1,
      })
      left.el.parentNode.append(node)
      return node
    }
    if (!state.reduce) {
      pair.pets.forEach((p, i) => {
        const d = i ? -1 : 1
        const reach = d * (mode === 'nuzzle' ? 16 : 7)
        const height = mode === 'flutter' && floaters.includes(p.kind) ? 57 : mode === 'pass' ? 23 : 8
        play(
          p.el.querySelector('svg'),
          [
            { translate: '0px 0px', rotate: '0deg' },
            { translate: `${reach}px -${height}px`, rotate: d * 6 + 'deg' },
            { translate: reach + 'px 0px', rotate: d * -5 + 'deg' },
            { translate: reach + 'px 0px', rotate: d * 4 + 'deg' },
            { translate: '0px 0px', rotate: '0deg' },
          ],
          1760,
          i * 245,
        )
      })
      if (mode === 'pass') {
        const ball = token('#ffac50', 25, 25, '50%')
        play(
          ball,
          [0, 0.25, 0.5, 0.75, 1].map((t) => ({
            translate: `${24 + (span - 48) * (1 - Math.abs(2 * t - 1))}px ${-22 - 82 * Math.abs(Math.sin(t * Math.PI * 2))}px`,
            rotate: 720 * t + 'deg',
            opacity: t === 0 || t === 1 ? 0 : 1,
          })),
          1840,
          110,
        )
      } else if (mode !== 'bow') {
        const light = token(
          mode === 'nuzzle' ? '#ff88a0' : '#93f7ff',
          16,
          16,
          mode === 'signal' ? '3px' : '50%',
        )
        if (mode === 'nuzzle') light.classList.add('littleHeart')
        play(
          light,
          [0, 0.25, 0.5, 0.75, 1].map((t) => ({
            translate: `${span / 2 + (mode === 'nuzzle' ? 0 : Math.sin(t * 2 * Math.PI) * 42)}px ${-92 - t * 74}px`,
            opacity: Math.sin(Math.PI * t),
            scale: 0.6 + Math.sin(Math.PI * t) * 0.7,
          })),
          1670,
          230,
        )
      }
    }
    pair.timeout = setTimeout(() => end(pair), state.reduce ? 550 : 2150)
  }
  function start(a, manual = false) {
    if (
      !daily.enabled() ||
      isWidget ||
      isPet ||
      isEdge ||
      (!manual && (!state.auto || state.reduce || active.size || Math.random() > 0.3))
    )
      return false
    const b = neighbor(a, manual)
    if (!b) return false
    const pets = a.x < b.x ? [a, b] : [b, a]
    const mid = (a.x + b.x) / 2
    const gap = style(a, b) === 'bow' ? 0.062 : 0.046
    const y = clamp((a.y + b.y) * 0.5, 0.78, 0.94)
    let targets
    for (const offset of [0, 0.055, -0.055, 0.11, -0.11]) {
      const x = clamp(mid + offset, 0.04 + gap / 2, 0.96 - gap / 2)
      const xs = [x - gap / 2, x + gap / 2]
      if (
        xs.every(
          (v, i) =>
            roomFor(pets[i], v, y, pets[1 - i]) &&
            !staged.some(
              (o) =>
                !isAnimal(o.kind) &&
                o.kind !== RUG &&
                o.kind !== MAT &&
                Math.abs(o.x - v) < 0.043 &&
                Math.abs(o.y - y) < 0.2,
            ),
        )
      ) {
        targets = xs
        break
      }
    }
    if (!targets) return false
    const pair = { pets, motion: [], arrivals: 0 }
    if (manual) lens?.track?.((targets[0] + targets[1]) / 2)
    active.add(pair)
    pets.forEach((p, i) => {
      p.pair = pair
      p.locked = true
      p.lastFriend = pets[1 - i]
      p.nextPair = Date.now() + 42000
      trot(p, targets[i], y, () => {
        if (p.pair === pair && ++pair.arrivals === 2) act(pair)
      })
    })
    return true
  }
  return { start, style, neighbor, clear, end }
})()
