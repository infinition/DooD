'use strict'

// A pair owns its motion until either participant is picked up, hidden or called to work.
const duets = (() => {
  const active = new Set()
  const last = new WeakMap()
  const moves = ['comet', 'mirror', 'socks', 'clap', 'hat', 'stare', 'cup', 'feint', 'picnic', 'salute']
  const tricks = { socks: 29, hat: 27, stare: 34, cup: 26, feint: 28 }
  function remember(a, b, move, counter) {
    if (counter) delete nimbo.record(a).prank
    else nimbo.record(b).prank = { from: a.id, move, at: Date.now() }
    for (const [self, peer] of [
      [a, b],
      [b, a],
    ]) {
      const e = surprises.record(self, counter ? 25 : tricks[move])
      e.peer = peer.id
      e.sender = self === a
    }
    daily.collaborated(a, b)
  }
  function pending(a, b) {
    const prank = state.tales?.[a.id]?.prank
    return prank?.from === b.id && Object.hasOwn(tricks, prank.move) ? prank.move : null
  }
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
    clearTimeout(pair.receipt)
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
    let b = preferred || nearest(a, manual)
    if (!eligible(b) || a === b || b.stage !== a.stage || (!manual && Date.now() - (b.lastPair || 0) < 25000))
      return false
    const local =
      !isWidget &&
      !isEdge &&
      !isPet &&
      !sceneSpeech &&
      !state.job &&
      !liveDoodStates.size &&
      (manual || !inQuietHours()) &&
      [a, b].every((actor) => state.tales?.[actor.bot.id]?.mode !== 'off' && daily.learns(actor.bot))
    if (local && pending(b.bot, a.bot)) [a, b] = [b, a]
    const counter = local && pending(a.bot, b.bot)
    stop(a)
    stop(b)
    const pair = { actors: [a, b], animations: [], nodes: [] }
    const size = Math.min(a.el.offsetWidth, b.el.offsetWidth)
    const dx = Math.abs(a.x - b.x) * a.stage.clientWidth
    const dy = Math.abs(a.y - b.y) * a.stage.clientHeight
    const dir = a.x < b.x ? 1 : -1
    let move = moves[((last.get(a.bot) ?? -1) + 1) % moves.length]
    if (!manual) move = surprises.choose(moves, [moves[last.get(a.bot)]])
    if (
      !manual &&
      !counter &&
      tricks[move] &&
      [a, b].some((z) =>
        (state.tales?.[z.bot.id]?.log || []).some((e) => e.episode?.peer && Date.now() - e.at < 180000),
      )
    )
      move = 'mirror'
    if (counter) move = counter === 'hat' ? 'socks' : 'hat'
    if (move === 'clap' && (dx > size * 1.55 || dy > size * 0.42)) move = 'comet'
    if (!local && tricks[move]) move = 'mirror'
    active.add(pair)
    for (const actor of pair.actors) {
      last.set(actor.bot, moves.indexOf(move))
      actor.duet = pair
      actor.lastPair = Date.now()
      actor.el.dataset.duet = move
      face(actor, actor === a ? b : a)
    }
    const duration = move === 'socks' ? 1840 : move === 'clap' ? 1600 : 2480
    if (move === 'picnic' || move === 'salute') {
      const picnic = move === 'picnic'
      pair.actors.forEach((actor,i)=>{
        const sign = i ? -dir : dir
        const lag = i * 210
        const reach = picnic ? [0,26,63,74,63,74,31,0] : [0,48,128,95,142,88,50,0]
        arm(pair,actor,sign,reach,2050,lag)
        arm(pair,actor,-sign,reach.map(n=>picnic?n:n*.76),2050,lag)
        motion(pair,actor.el.querySelector('.bounce'),[0,-.04,.02,-.05,0].map((v)=>({
          transform:`translateY(${size*v}px) rotate(${sign*v*75}deg)`,
        })),1740,lag)
        if(picnic) {
          const snack=document.createElement('span')
          snack.className='duetToken'
          snack.setAttribute('aria-hidden','true')
          snack.innerHTML=prop(28,false,{fruit:Math.floor(pair.actors[0].lastPair/1000)%12})
          const tall=actor.el.offsetHeight
          snack.style.width=(actor.el.offsetWidth*.24)+'px'
          snack.style.left=actor.x*100+'%'
          snack.style.top=actor.y*100+'%'
          actor.stage.append(snack)
          pair.nodes.push(snack)
          const mouth=tall*(actor.bot.form >= 7 ? .46 : .31)
          motion(pair,snack,[[0,0,.1,0],[.2,.25,.17,1],[.4,0,.01,1],[.55,.09,.13,.68],[.72,0,.02,.68],[.92,0,.02,0],[1,0,.02,0]].map(([offset,x,y,k])=>({
            offset,opacity:1,transform:`translate(-50%,-50%) translate(${sign*x*size}px,${tall*y-mouth}px) scale(${k})`
          })),2060,lag)
          motion(pair,actor.el.querySelector('.mouth'),[1,1,1.52,.9,1.43,.88,1].map(k=>({scale:`1 ${k}`})),1770,lag)
        } else express(actor.el,'laugh')
      })
    } else if (move === 'mirror') {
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
    } else if (move === 'stare' || move === 'feint') {
      pair.actors.forEach((actor, i) => {
        const sign = i ? -dir : dir
        const reach = sign * Math.min(size * 0.12, dx * 0.14)
        motion(
          pair,
          actor.el.querySelector('.bounce'),
          [
            { transform: 'none' },
            { transform: `translateX(${reach}px) rotate(${sign * 10}deg)`, offset: 0.29 },
            { transform: `translateX(${reach}px) rotate(${sign * 8}deg)`, offset: 0.68 },
            { transform: 'none' },
          ],
          1580,
          i * 96,
        )
        if (move === 'stare')
          motion(
            pair,
            actor.el.querySelector('.eyes'),
            [
              { scale: '1' },
              { scale: '1.1 1.18' },
              { scale: i ? '1 .08' : '1.1 1.16', offset: 0.91 },
              { scale: '1' },
            ],
            1390,
          )
        else arm(pair, actor, sign, [0, 66, 21, 35, 0], 1540, i * 80)
      })
      hop(pair, b, size * 0.21, -dir, 1680)
      express(a.el, 'laugh')
    } else if (move === 'hat' || move === 'cup') {
      const hat = move === 'hat'
      const token = document.createElement('span')
      token.className = 'duetToken'
      token.setAttribute('aria-hidden', 'true')
      token.innerHTML = hat
        ? '<svg viewBox="0 0 90 60" fill="#ffb02e" stroke="#18162c" stroke-width="4" stroke-linejoin="round"><path d="M12 47L4 10L32 27L45 4L58 27L86 10L78 47Q47 59 12 47Z"/><circle cx="45" cy="37" r="7" fill="#8affce"/></svg>'
        : prop(34)
      const w = a.stage.clientWidth,
        h = a.stage.clientHeight
      const x = (b.x - a.x) * w,
        y = (b.y - a.y) * h + a.el.offsetHeight * 0.52 - b.el.offsetHeight * (hat ? 0.91 : 0.45)
      token.style.cssText = `width:${size * (hat ? 0.56 : 0.4)}px;left:${a.x * w}px;top:${a.y * h - a.el.offsetHeight * 0.52}px`
      a.stage.append(token)
      pair.nodes.push(token)
      motion(
        pair,
        token,
        [
          [0, 0, 0, 0.01, 0],
          [0.15, 0.16, -size * 0.24, 1, 16],
          [0.32, 0.56, Math.min(0, y) - size * 0.39, 1, -17],
          [0.53, 1, y, 1, 6],
          [0.6, 1, y - 9, 1, -4],
          [0.68, 1, y, 1, 1],
          [0.89, 1, y, 1, 2],
          [1, 1, y, 0.02, 22],
        ].map(([offset, u, dy, scale, rot]) => ({
          offset,
          opacity: 1,
          transform: `translate(-50%,-50%) translate(${x * u}px,${dy}px) rotate(${dir * rot}deg) scale(${scale})`,
        })),
        2220,
      )
      arm(pair, a, dir, [0, -12, 92, 55, 0], 850)
      arm(pair, b, -dir, [0, 45, 95, 71, 0], 990, 1080)
      express(a.el, 'laugh')
      express(b.el, 'surprised')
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
    const trick = tricks[move]
    const chat = move === 'picnic' ? 13 : move === 'salute' ? 14 : daily.bondType(a.bot, b.bot) || 5 + moves.indexOf(move)
    const line = counter
      ? t('peerPayback').replace('{name}', () => b.bot.name)
      : trick
        ? t('odd' + trick)
        : t('duetLine' + chat)
    const speak = local && daily.say(a, line, manual)
    if (trick && local) {
      pair.receipt = setTimeout(() => {
        if (
          !active.has(pair) ||
          !daily.enabled() ||
          sceneSpeech ||
          state.job ||
          liveDoodStates.size ||
          (!manual && !state.auto)
        )
          return
        remember(a.bot, b.bot, move, counter)
        saveScene()
      }, 1300)
    }
    if (speak) {
      pair.reply = setTimeout(() => {
        if (!active.has(pair) || sceneSpeech || !visible || (!state.auto && !manual)) return
        daily.say(b, t(counter ? 'peerComeback' : trick ? 'odd24' : 'duetReply' + chat), true)
        if (chat === 3) express(b.el, 'surprised')
      }, 2450)
    }
    pair.timer = setTimeout(() => end(pair), speak ? 4900 : duration)
    return true
  }
  function interrupt(id) {
    for (const pair of active) {
      if (pair.actors.some((actor) => actor.bot.id === id)) end(pair)
    }
  }
  return { start, end, clear, interrupt, remember, pending }
})()
