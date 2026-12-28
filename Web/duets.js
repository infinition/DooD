'use strict'

// A pair owns its motion until either participant is picked up, hidden or called to work.
const duets = (() => {
  const active = new Set()
  const last = new WeakMap()
  const moves = ['comet', 'mirror', 'socks', 'clap']
  function eligible(a) {
    return (
      a &&
      actors.includes(a) &&
      !a.bot.sleep &&
      !a.nap &&
      !a.busy &&
      !a.partner &&
      !a.scene &&
      !a.duet &&
      a !== drag?.actor &&
      !a.el.classList.contains('reaching') &&
      !liveDoodStates.has(a.bot.id)
    )
  }
  function nearest(a, manual) {
    const dist = (b) => Math.hypot((b.x - a.x) * a.stage.clientWidth, (b.y - a.y) * a.stage.clientHeight)
    return actors
      .filter(
        (b) =>
          b !== a &&
          b.stage === a.stage &&
          eligible(b) &&
          (!b.motion || manual) &&
          !!b.social === !!a.social &&
          (manual || dist(b) < a.el.offsetWidth * 1.95),
      )
      .sort((l, r) => dist(l) - dist(r))[0]
  }
  function end(pair, resume = true) {
    if (!pair || !active.delete(pair)) return
    clearTimeout(pair.timer)
    clearTimeout(pair.reply)
    for (const animation of pair.animations) animation.cancel()
    for (const node of pair.nodes) node.remove()
    for (const a of pair.actors) {
      a.duet = null
      delete a.el.dataset.duet
      for (const pupil of a.pupils) pupil.style.removeProperty('transform')
      if (resume) schedule(a)
    }
  }
  function clear(resume = false) {
    for (const pair of [...active]) end(pair, resume)
  }
  function motion(pair, node, frames, duration, delay = 0, easing = 'ease-in-out') {
    if (node) pair.animations.push(node.animate(frames, { duration, delay, easing }))
  }
  function face(a, b) {
    const rect = b.el.getBoundingClientRect()
    a.el.classList.toggle('left', b.x < a.x)
    aim(a.pupils, rect.left + rect.width / 2, rect.top + rect.height * 0.5, 5)
  }
  function arm(pair, a, side, angles, duration, delay = 0) {
    const hand = a.el.querySelector(`[data-rig="${side > 0 ? 'right' : 'left'}Arm"] .arm`)
    motion(
      pair,
      hand,
      angles.map((angle) => ({ transform: `rotate(${angle}deg)` })),
      duration,
      delay,
    )
  }
  function hop(pair, a, height, dir, delay = 0) {
    motion(
      pair,
      a.el.querySelector('.bounce'),
      [
        { transform: 'none' },
        { transform: 'scale(1.09,.86)', offset: 0.18 },
        { transform: `translateY(-${height}px) rotate(${dir * 8}deg) scale(.96,1.05)`, offset: 0.49 },
        { transform: 'scale(1.1,.88)', offset: 0.81 },
        { transform: 'none' },
      ],
      620,
      delay,
    )
    motion(
      pair,
      a.el.querySelector('.shadow'),
      [{ transform: 'scale(1)' }, { transform: 'scale(.64)', opacity: 0.46 }, { transform: 'scale(1)' }],
      620,
      delay,
    )
  }
  function fly(pair, from, to, delay, sock, side) {
    const node = document.createElement('span')
    node.className = 'duetToken'
    node.setAttribute('aria-hidden', 'true')
    node.innerHTML = `<svg viewBox="0 0 48 48" stroke="#18162c" stroke-width="3" stroke-linejoin="round">${
      sock
        ? `<path fill="${side > 0 ? '#fd86af' : '#92e8ff'}" d="M17 5h20v24q0 12-10 13H9q-10-4-3-13l11-6Z"/><path fill="#fff3ac" d="M15 4h24v8H15zM36 29q-9-2-9 12 10-1 9-12ZM6 29q8-2 9 13H8q-8-4-2-13Z"/>`
        : `<circle cx="24" cy="24" r="20" fill="#adff83"/><path d="M5 18q24 16 38-1M8 36q22-10 26-28" fill="none" stroke="#3b8463"/><ellipse cx="16" cy="13" rx="6" ry="3" fill="white" stroke="none"/>`
    }</svg>`
    const stage = from.stage
    const size = Math.min(from.el.offsetWidth, to.el.offsetWidth)
    const startX = from.x * stage.clientWidth + side * from.el.offsetWidth * 0.36
    const endX = to.x * stage.clientWidth - side * to.el.offsetWidth * 0.36
    const startY = from.y * stage.clientHeight - from.el.offsetHeight * 0.47
    const endY = to.y * stage.clientHeight - to.el.offsetHeight * 0.47
    const height = Math.min(Math.min(startY, endY) * 0.7, size * (sock && side < 0 ? 0.29 : 0.82))
    node.style.width = size * 0.18 + 'px'
    node.style.left = startX + 'px'
    node.style.top = startY + 'px'
    stage.append(node)
    pair.nodes.push(node)
    const frames = Array.from({ length: 33 }, (_, i) => {
      const u = i / 32
      const x = (endX - startX) * u,
        y = (endY - startY) * u - 4 * height * u * (1 - u)
      return {
        offset: u,
        transform: `translate(-50%,-50%) translate(${x}px,${y}px) rotate(${side * 400 * u}deg) scale(${Math.min(1, 10 * u, 10 * (1 - u))})`,
        opacity: 1,
      }
    })
    motion(pair, node, frames, 820, delay, 'linear')
  }
  function start(a, manual = false, preferred = null) {
    if (
      !visible ||
      state.reduce ||
      state.night ||
      !['home', 'pods'].includes(page) ||
      !eligible(a) ||
      (!manual && (!state.auto || active.size || sceneSpeech || Date.now() - (a.lastPair || 0) < 25000))
    )
      return false
    const b = preferred || nearest(a, manual)
    if (!eligible(b) || a === b || b.stage !== a.stage || (!manual && Date.now() - (b.lastPair || 0) < 25000))
      return false
    stop(a)
    stop(b)
    const pair = { actors: [a, b], animations: [], nodes: [] }
    const size = Math.min(a.el.offsetWidth, b.el.offsetWidth)
    const dx = Math.abs(a.x - b.x) * a.stage.clientWidth
    const dy = Math.abs(a.y - b.y) * a.stage.clientHeight
    const dir = a.x < b.x ? 1 : -1
    let move = moves[((last.get(a.bot) ?? -1) + 1) % moves.length]
    if (move === 'clap' && (dx > size * 1.55 || dy > size * 0.42)) move = 'mirror'
    active.add(pair)
    for (const actor of pair.actors) {
      last.set(actor.bot, moves.indexOf(move))
      actor.duet = pair
      actor.lastPair = Date.now()
      actor.el.dataset.duet = move
      face(actor, actor === a ? b : a)
    }
    const duration = move === 'socks' ? 1840 : move === 'clap' ? 1600 : 2480
    if (move === 'mirror') {
      pair.actors.forEach((actor, i) => {
        const sign = i ? -dir : dir
        const delay = i * 230
        const frames = [0, 1, -1, 1, -1, 0].map((k) => ({
          transform: `rotate(${sign * k * 12}deg) translateY(${-Math.abs(k) * size * 0.045}px)`,
        }))
        motion(pair, actor.el.querySelector('.bounce'), frames, 1340, delay)
        arm(pair, actor, sign, [0, 98, 25, 98, 25, 0], 1340, delay)
        arm(pair, actor, -sign, [0, 25, 98, 25, 98, 0], 1340, delay)
        hop(pair, actor, size * 0.23, sign, 1680)
        express(actor.el, 'laugh')
      })
    } else if (move === 'clap') {
      const gap = (dx - (a.el.offsetWidth + b.el.offsetWidth) * 0.45) / 2
      pair.actors.forEach((actor, i) => {
        const side = i ? -dir : dir
        const lift = (actor.y - Math.min(a.y, b.y)) * a.stage.clientHeight + size * 0.09
        motion(
          pair,
          actor.el.querySelector('.bounce'),
          [
            { transform: 'none' },
            { transform: `translateX(${-side * 12}px) scaleY(.88)`, offset: 0.22 },
            { transform: `translate(${side * gap}px,-${lift}px) rotate(${side * 5}deg)`, offset: 0.5 },
            { transform: 'scale(1.09,.91)', offset: 0.84 },
            { transform: 'none' },
          ],
          1040,
        )
        arm(pair, actor, side, [0, 18, 70, 30, 0], 1040)
        express(actor.el, 'laugh')
      })
      const star = document.createElement('span')
      star.className = 'duetBurst'
      star.style.left = (a.x + b.x) * 50 + '%'
      star.style.top = Math.min(a.y, b.y) * a.stage.clientHeight - size * 0.59 + 'px'
      star.setAttribute('aria-hidden', 'true')
      a.stage.append(star)
      pair.nodes.push(star)
      motion(
        pair,
        star,
        [
          { transform: 'translate(-50%,-50%) scale(0)', opacity: 1 },
          { transform: 'translate(-50%,-50%) scale(1.2)', opacity: 1, offset: 0.25 },
          { transform: 'translate(-50%,-50%) scale(.6) rotate(32deg)', opacity: 0 },
        ],
        440,
        465,
      )
    } else {
      const sock = move === 'socks'
      const back = sock ? 300 : 1270
      fly(pair, a, b, 250, sock, dir)
      fly(pair, b, a, back, sock, -dir)
      arm(pair, a, dir, [0, -14, 68, 35, 0], 720)
      arm(pair, b, -dir, [0, 10, 75, 25, 0], 720, back - 215)
      hop(pair, b, size * 0.14, -dir, 920)
      hop(pair, a, size * 0.14, dir, back + 635)
      express(a.el, sock ? 'love' : 'laugh')
      express(b.el, sock ? 'love' : 'surprised')
    }
    const connection=daily.bondType(a.bot,b.bot)
    const chat=connection || 5+moves.indexOf(move)
    const speak=!isWidget && !sceneSpeech && state.tales?.[b.bot.id]?.mode!=='off' &&
      daily.say(a,t('duetLine'+chat))
    if(speak){
      pair.reply=setTimeout(()=>{
        if(!active.has(pair)||sceneSpeech||!visible||!state.auto)return
        daily.say(b,t('duetReply'+chat),true)
        if(connection===3)express(b.el,'surprised')
      },2450)
    }
    pair.timer = setTimeout(() => end(pair), speak?4800:duration)
    return true
  }
  function interrupt(id) {
    for (const pair of active) {
      if (pair.actors.some((actor) => actor.bot.id === id)) end(pair)
    }
  }
  return { start, end, clear, interrupt }
})()
