'use strict'
// A scene only owns its current walk, gesture and timer. No agent, network or background clock.
const daily = (() => {
  const favorites = [
    [0, 13, 27, 32, 33, 38, 48, 52, 54],
    [1, 6, 9, 18, 26, 34, 43, 53, 56],
    [10, 12, 24, 25, 26, 35, 39, 49, 51],
    [3, 8, 14, 27, 33, 36, 37, 45, 50],
  ]
  const poses = ['inspect', 'tap', 'proud', 'drift']
  const traits = ['cuddle', 'shy', 'snack', 'sprint', 'doze', 'nosy', 'mischief']
  function seed(s) {
    let n = 0
    for (const c of String(s)) n = (n * 31 + c.charCodeAt(0)) >>> 0
    return n
  }
  function trait(item) {
    return (
      traits[item.temper] ||
      (item.kind === 79 ? 'cuddle' : traits[seed(item.name + item.kind) % traits.length])
    )
  }
  function pairKey(a, b) {
    return JSON.stringify([a.id, b.id].sort())
  }
  const learns = (b) => state.tales?.[b.id]?.learn !== false
  function fondOf(b, k) {
    return learns(b) && state.tales?.[b.id]?.favorites?.includes(k)
  }
  function rememberUse(b, k) {
    if (!learns(b) || isWidget || isPet || isEdge || page !== 'pods') return
    const book = nimbo.record(b)
    if (book.favorites?.[0] === k) return
    book.favorites = [k, ...(book.favorites || []).filter((n) => n !== k)].slice(0, 3)
    saveScene()
  }
  function bondType(a, b) {
    if (!learns(a) || !learns(b)) return 0
    const n = state.friendships?.[pairKey(a, b)] || 0
    return !n ? 0 : n < 3 ? 1 : a.mood === b.mood ? 2 : (a.mood + b.mood) % 2 ? 3 : 4
  }
  function collaborated(a, b) {
    if (!a || !b || a.id === b.id || !state.auto || state.chatOnly || !learns(a) || !learns(b)) return
    const key = pairKey(a, b)
    const ties = (state.friendships ??= {})
    ties[key] = Math.min(9, (ties[key] || 0) + 1)
    for (const k of Object.keys(ties)) {
      if (!state.bots.some((x) => state.bots.some((y) => pairKey(x, y) === k))) delete ties[k]
    }
  }
  const enabled = () => visible && (appActive || isWidget || isPet)
  const working = (a) => liveDoodStates.has(a.bot.id) || a.busy
  const onStage = (a) => enabled() && a.el.isConnected && actors.includes(a)
  let nextLine = 0
  function say(a, line, explicit = false) {
    if (
      !line ||
      !onStage(a) ||
      sceneSpeech ||
      working(a) ||
      isWidget ||
      isPet ||
      a.bot.sleep ||
      (!explicit && (state.tales?.[a.bot.id]?.mode === 'off' || Date.now() < nextLine))
    )
      return false
    const node = a.el.querySelector('.speech')
    if (!node) return false
    nextLine = Date.now() + Math.round(23000 * presenceFactor())
    clearTimeout(a.reaction)
    node.textContent = line
    recap.add(a,line)
    a.el.classList.add('talk')
    a.reaction = setTimeout(
      () => {
        node.textContent = ''
        if (sceneSpeech?.actor !== a) a.el.classList.remove('talk', 'happy')
      },
      readTime(line),
    )
    return true
  }
  function release(a) {
    const scene = a.scene
    if (!scene) return
    clearTimeout(scene.timer)
    for (const node of scene.nodes) node.remove()
    for (const anim of scene.motion) anim.cancel()
    if (scene.obj?.reserved === a) delete scene.obj.reserved
    a.scene = null
    delete a.el.dataset.pose
  }
  function cancel(a) {
    if (!a?.scene) return
    const walking = a.motion && a.scene.walking
    release(a)
    if (walking) stop(a)
    schedule(a)
  }
  function begin(a, manual = false) {
    release(a)
    clearTimeout(a.timer)
    const scene = (a.scene = { motion: [], nodes: [], manual })
    scene.wait = (ms, fn) => {
      clearTimeout(scene.timer)
      scene.timer = setTimeout(() => {
        if (a.scene !== scene) return
        if (!onStage(a) || working(a) || drag?.actor === a || a.bot.sleep || (!manual && !state.auto))
          return cancel(a)
        fn()
      }, ms)
    }
    scene.end = () => {
      if (scene === a.scene) {
        release(a)
        schedule(a)
      }
    }
    return scene
  }
  function play(scene, node, frames, duration, delay = 0, iterations = 1) {
    if (node && !state.reduce && enabled())
      scene.motion.push(node.animate(frames, { duration, delay, iterations, easing: 'ease-in-out' }))
  }
  function gesture(a, pose, side = 1) {
    if (state.reduce) return
    const s = a.scene,
      el = a.el
    el.dataset.pose = pose
    const part = (sel) => el.querySelector(sel)
    const frames = (...values) => values.map((transform) => ({ transform }))
    const arm = part('[data-rig="' + (side === 1 ? 'right' : 'left') + 'Arm"] :is(.arm,.handmade)')
    const behavior = {
      inspect: [9, -7, 4, 43, 1730],
      ponder: [7, -3, -5, 74, 1910],
      nod: [8, 7, 5, 14, 1950],
      fume: [-8, 2, 1, 39, 1480],
      adjust: [6, -5, -4, 105, 1540],
      yawn: [-11, -4, -1, 88, 1740],
      tap: [-4, 2, -1, 18, 1230],
      proud: [-8, -10, -3, 70, 1370],
      drift: [-11, 4, -6, 9, 1860],
      eat: [7, -2, -2, 92, 1550],
      pour: [10, 5, 4, 58, 1620],
      type: [5, 3, 2, 47, 510],
      dance: [-13, -15, 0, 96, 630],
      sit: [-8, 20, 1, 18, 1930],
      gravity: [5, -45, -6, 117, 1850],
      shy: [-6, 9, 6, 37, 1770],
      startle: [-9, -22, -9, 94, 780],
    }[pose] || [7, 0, 4, 36, 1420]
    const [angle, lift, gaze, reach, ms] = behavior
    const count = pose === 'dance' ? 3 : pose === 'type' ? 4 : 1
    const lean = angle * side
    play(
      s,
      part('.bounce'),
      frames(
        'none',
        'scale(1.025,.963)',
        `translateY(${lift}px) rotate(${lean}deg) scaleY(${pose === 'sit' ? 0.84 : 1.02})`,
        `translateY(${lift * 0.8}px) rotate(${lean * (pose === 'dance' ? -1 : 0.67)}deg)`,
        'none',
      ),
      ms,
      0,
      count,
    )
    play(
      s,
      part('.face'),
      frames('none', `translate(${side * 6}px,${gaze}px)`, `translate(${side * 4}px,${gaze - 3}px)`, 'none'),
      ms * 0.86,
      0,
      count,
    )
    play(
      s,
      arm,
      frames('none', 'rotate(-11deg)', `rotate(${reach}deg)`, `rotate(${reach * 0.8}deg)`, 'none'),
      ms,
      45,
      count,
    )
    if (['ponder', 'inspect', 'adjust'].includes(pose)) {
      for (const eye of a.pupils)
        play(
          s,
          eye,
          [
            { translate: '0px' },
            { translate: side * 3 + 'px -5px', offset: 0.19 },
            { translate: -side * 4 + 'px -4px', offset: 0.61 },
            { translate: '0px' },
          ],
          ms,
        )
      const lid = part('[data-rig="leftEye"] .eyeLid')
      if (lid) play(s, lid, [{ scale: '1' }, { scale: '1 .12' }, { scale: '1' }], 213, ms * 0.64)
      if (pose === 'adjust')
        play(
          s,
          part('.hat'),
          [{ translate: '0px' }, { translate: '0 -8px' }, { translate: '0 2px' }, { translate: '0px' }],
          660,
          585,
        )
    }
    if (pose === 'nod') {
      play(
        s,
        part('.torso'),
        [
          { translate: '0px' },
          { translate: '0 11px', rotate: '7deg', offset: 0.5 },
          { translate: '0 17px', rotate: '12deg', offset: 0.78 },
          { translate: '0 -9px', rotate: '-6deg', offset: 0.87 },
          { translate: '0px', rotate: '0deg' },
        ],
        ms,
      )
      play(
        s,
        part('.eyes'),
        [
          { scale: '1' },
          { scale: '1 .07', offset: 0.6 },
          { scale: '1 .08', offset: 0.77 },
          { scale: '1 1.16', offset: 0.88 },
          { scale: '1' },
        ],
        ms,
      )
    }
    if (pose === 'fume') {
      play(
        s,
        part('.torso'),
        [{ translate: '-2px' }, { translate: '2px' }, { translate: '-2px' }],
        122,
        260,
        8,
      )
      play(s, part('.eyes'), [{ scale: '1' }, { scale: '1 .53' }, { scale: '1' }], ms)
    }
    if (pose === 'yawn') {
      play(s, part('.mouth'), [{ scale: '1' }, { scale: '.65 1.64' }, { scale: '1' }], ms)
      play(s, part('.eyes'), [{ scale: '1' }, { scale: '1 .08' }, { scale: '1' }], ms)
    }
    if (pose === 'tap')
      play(s, part('.foot'), frames('none', 'rotate(-19deg) translateY(-4px)', 'none'), 300, 80, 4)
    if (['drift', 'shy', 'sit', 'type'].includes(pose))
      play(
        s,
        part('.eyes'),
        frames('none', `scaleY(${pose === 'drift' ? 0.13 : 0.67})`, 'scaleY(.7)', 'none'),
        1420,
        130,
      )
    if (pose === 'startle' || pose === 'gravity') express(el, 'surprised')
    if (pose === 'proud' || pose === 'dance') express(el, 'laugh')
    if (pose === 'shy') express(el, 'love')
  }
  function idle(a, pose) {
    const variations = [
      ['ponder', 'inspect', 'shy'],
      ['tap', 'fume', 'ponder'],
      ['tap', 'proud', 'dance'],
      ['nod', 'yawn', 'drift'],
    ]
    const m = a.bot.mood
    pose ??= Math.random() < 0.36 ? poses[m] : pick(variations[m])
    if (['glasses', 'shades'].includes(hats[a.bot.hat]) && Math.random() < 0.48) pose = 'adjust'
    const s = begin(a)
    gesture(a, pose, a.el.classList.contains('left') ? -1 : 1)
    if (Math.random() < 0.24) say(a, t('idle' + a.bot.mood + '_' + (a.steps % 2)))
    s.wait(2150, s.end)
  }
  function target(a, options, rand = Math.random) {
    const weights = options.map((o) => {
      const distance = Math.abs(a.x - o.x)
      return (
        ((fondOf(a.bot, o.kind) ? 4 : favorites[a.bot.mood]?.includes(o.kind) ? 3 : 1) *
          (o === a.last ? 0.28 : 1)) /
        (1 + distance * 8)
      )
    })
    let score = rand() * weights.reduce((sum, n) => sum + n, 0)
    return options.find((o, i) => (score -= weights[i]) <= 0)
  }
  const restKinds = [6, 14, 36, 40]
  const poseFor = (k) =>
    restKinds.includes(k)
      ? 'sit'
      : [9, 25, 35, 37, 39].includes(k)
        ? 'dance'
        : [1, 18, 42, 53, 55, 56, 57].includes(k)
          ? 'type'
          : [11, 28, 34].includes(k)
            ? 'eat'
            : [3, 8, 12, 23, 24, 27, 29, 41].includes(k)
              ? 'pour'
              : [46, 47, 49, 50, 51].includes(k)
                ? 'gravity'
                : 'inspect'
  function pathFor(o, options) {
    const next =
      {
        23: [24, 12, 30, 6],
        24: [30, 6],
        27: [30, 34, 6],
        34: [1, 32, 36],
        32: [36, 6, 14],
        35: [37],
        13: [38, 32],
        42: [40],
        47: [48, 53],
        55: [56, 57],
        54: [52],
        48: [49],
        46: [51],
      }[o.kind] || []
    const second = next.map((k) => options.find((z) => z.kind === k && !z.reserved)).find(Boolean)
    const seat = second?.kind === 24 && options.find((z) => [30, 6].includes(z.kind) && !z.reserved)
    return [o, second, seat].filter(Boolean)
  }
  // Decorations never mutate inventory, start a tool or consume an actual item on their own.
  function perform(a, o, manual = false) {
    if (!a || !staged.includes(o) || working(a) || o === drag?.object) return false
    if (restKinds.includes(o.kind) && !restSpot(a, o)) {
      if (manual) say(a, t('seatTaken'), true)
      return false
    }
    if (o.reserved && o.reserved !== a) {
      if (!manual) return false
      cancel(o.reserved)
    }
    if (manual) wake(a)
    if (manual && o.kind === 43 && !isWidget && !isEdge) return surprises.play(a, 20, o, manual)
    const chain = pathFor(o, staged)
    let carried = null
    const go = (i) => {
      const obj = chain[i]
      if (!obj || !staged.includes(obj) || obj.reserved || obj === drag?.object) {
        schedule(a)
        return
      }
      const start = obj.x,
        height = obj.y
      const sit = restKinds.includes(obj.kind)
      const spot = sit ? restSpot(a, obj) : nearPosition(a, obj)
      if (!spot) return schedule(a)
      const side = spot.x > obj.x ? -1 : 1
      walk(a, spot.x, spot.y, () => {
        if (!a.scene || a.scene.obj !== obj) return
        const s = a.scene
        s.walking = false
        if (
          !onStage(a) ||
          working(a) ||
          !staged.includes(obj) ||
          obj === drag?.object ||
          start !== obj.x ||
          height !== obj.y
        )
          return s.end()
        a.el.classList.toggle('left', side < 0)
        const box = obj.el.getBoundingClientRect()
        if (!state.reduce) aim(a.pupils, box.x + box.width / 2, box.y + box.height * 0.52, 5)
        const k = obj.kind
        if (manual && i === 0) {
          rememberUse(a.bot,k)
          if(typeof soundscape!=='undefined')soundscape.cue('bloom')
        }
        gesture(a, carried !== null && (sit || k === 30) ? 'eat' : poseFor(k), side)

        if (k === 26)
          play(
            s,
            a.el.querySelector('.arm'),
            [{ rotate: '0deg' }, { rotate: '82deg' }, { rotate: '0deg' }],
            390,
            0,
            2,
          )
        if (k === 25)
          play(
            s,
            a.el.querySelector('.torso'),
            [{ scale: '1' }, { scale: '1 .73' }, { scale: '1' }],
            710,
            0,
            3,
          )
        if ([2, 3, 8, 27, 33, 38, 44, 45, 52].includes(k))
          play(
            s,
            obj.el.querySelector('svg'),
            [
              { rotate: '0deg' },
              { rotate: '-4deg' },
              { rotate: '3deg' },
              { rotate: '-1deg' },
              { rotate: '0deg' },
            ],
            830,
            210,
          )
        if (k === 43) {
          const rider = staged.find((p) => isAnimal(p.kind) && !p.locked && !p.motion && !p.napping)
          if (rider) liftPet(rider, obj)
        }
        if (k === 29 && obj.on && manual) {
          const pet = staged.find((p) => isAnimal(p.kind) && !p.locked)
          if (pet) feedPet(pet, obj)
        }
        if (manual && i === 0 && ![18, 27, 28, 29, 30, 31, 70, 71].includes(k)) toggleProp(obj, true, true)
        else if (!state.reduce && !obj.on && ![18, 27, 28, 29, 30, 31, 70, 71].includes(k)) {
          const svg = obj.el.querySelector('svg')
          const lit = document.createElement('span')
          lit.className = 'propMoment'
          lit.innerHTML = prop(k, true, obj.item)
          obj.el.append(lit)
          s.nodes.push(lit)
          play(s, svg, [{ opacity: 0 }, { opacity: 0 }], 2340)
        }
        if ([26, 10, 13].includes(k)) environmentFX(obj)
        if (!state.reduce && !sit && ![25, 39, 46, 49, 51].includes(k)) reach(a, obj, s, side)
        if (k === 39 && !state.reduce) {
          const d = obj.x > 0.5 ? -140 : 140
          const dx = (obj.x - a.x) * a.stage.clientWidth
          const dy = (obj.y - a.y) * a.stage.clientHeight - obj.el.offsetHeight * 0.24
          play(
            s,
            a.el.querySelector('.bounce'),
            [
              {},
              { translate: dx + 'px ' + (dy - 48) + 'px', offset: 0.19 },
              { translate: dx + 'px ' + dy + 'px', offset: 0.27 },
              { translate: dx + d + 'px ' + dy + 'px', offset: 0.56 },
              { translate: dx + 'px ' + dy + 'px', offset: 0.82 },
              { translate: '0 0' },
            ],
            2040,
          )
          play(s, obj.el, [{ translate: '0px' }, { translate: d + 'px' }, { translate: '0px' }], 1122, 551)
        }
        if ([23, 27, 34, 24, 28, 12].includes(k)) {
          carried = k === 34 ? 34 : k === 24 || k === 12 ? 11 : 28
          carry(a, s, carried, side)
        }
        if (i === chain.length - 1) {
          say(a, chain.length > 1 ? t('chain' + o.kind) : objectCue(k), manual)
          if ((k === 30 || sit) && carried !== null) {
            const friend = staged.find(
              (p) => isAnimal(p.kind) && !p.locked && !p.napping && !p.ball && !p.motion,
            )
            if (friend) {
              trot(friend, clamp(a.x + side * 0.063, 0.04, 0.96), 0.93)
              s.wait(1330, () => {
                express(a.el, 'love')
                if (!state.reduce) sparkle(friend.el, 'pet')
                s.wait(1200, s.end)
              })
              return
            }
          }
        }
        s.wait(state.reduce ? 560 : 2150, () => {
          release(a)
          go(i + 1)
        })
      })
      const s = begin(a, manual)
      s.walking = true
      s.obj = obj
      obj.reserved = a
      if (carried !== null) carry(a, s, carried, side)
    }
    go(0)
    return true
  }
  function reach(a, obj, s, side) {
    if (a.bot.rig?.[side < 0 ? 'leftArm' : 'rightArm']?.piece) return
    const node = document.createElement('span')
    node.className = 'contactHand'
    const unit = 200 / a.el.offsetWidth
    const x = 100 + side * (Math.abs(obj.x - a.x) * a.stage.clientWidth - obj.el.offsetWidth * 0.19) * unit
    const y = 200 + ((obj.y - a.y) * a.stage.clientHeight - obj.el.offsetHeight * 0.43) * unit
    const from = 100 + side * (a.bot.form >= 7 ? 24 : 48)
    node.innerHTML = `<svg viewBox="0 0 200 200" stroke="#18162d" stroke-width="6" stroke-linecap="round"><path fill="none" d="M${from} 129Q${(x + from) / 2} ${y + 12} ${x} ${y}"/><ellipse cx="${x}" cy="${y}" rx="10" ry="9" fill="${inkColor(colors[a.bot.color], '#fff4cf')}"/></svg>`
    a.el.append(node)
    s.nodes.push(node)
    const hand = a.el.querySelector('[data-rig="' + (side === 1 ? 'right' : 'left') + 'Arm"] .arm')
    const duration = obj.kind === 26 ? 430 : 980
    const count = obj.kind === 26 ? 2 : 1
    play(
      s,
      hand,
      [{ opacity: 1 }, { opacity: 0, offset: 0.21 }, { opacity: 0, offset: 0.74 }, { opacity: 1 }],
      duration,
      0,
      count,
    )
    node.style.transformOrigin = from / 2 + '% 65%'
    play(
      s,
      node,
      [
        { scale: '.1', opacity: 0 },
        { scale: '1', opacity: 1, offset: 0.35 },
        { scale: '.93', opacity: 1, offset: 0.68 },
        { scale: '.1', opacity: 0 },
      ],
      duration,
      0,
      count,
    )
  }
  function carry(a, s, k, side) {
    s.held?.remove()
    const node = document.createElement('span')
    node.className = 'heldArt'
    node.style.left = side < 0 ? '4%' : '72%'
    node.innerHTML =
      k === 34
        ? '<svg viewBox="0 0 64 64" stroke="#18162d" stroke-width="4"><circle cx="49" cy="33" r="11" fill="none"/><rect x="7" y="13" width="38" height="41" rx="9" fill="#ffefe0"/><ellipse cx="26" cy="16" rx="18" ry="5" fill="#834838"/></svg>'
        : prop(k, true)
    a.el.querySelector('.bounce').append(node)
    s.held = node
    s.nodes.push(node)
    play(
      s,
      node,
      [
        { translate: '0 14%', opacity: 0 },
        { translate: '0 -16%', opacity: 1 },
        { translate: '0 0', opacity: 1 },
      ],
      400,
    )
  }
  function routine(a) {
    if (a.steps % 3 === 1 && Math.random() < 0.39) {
      idle(a)
      return
    }
    const options = staged.filter(
      (p) =>
        !isAnimal(p.kind) &&
        p !== drag?.object &&
        !p.reserved &&
        p !== a.last &&
        (Math.abs(p.x - a.x) < 0.31 || a.steps % 4 === 0),
    )
    const obj = target(a, options)
    if (obj && (a.steps % 2 === 0 || Math.random() < 0.42)) {
      a.last = obj
      if (perform(a, obj)) return
    }
    const goal = landing(
      a,
      clamp(a.x + (Math.random() < 0.5 ? -1 : 1) * (0.055 + Math.random() * 0.1), 0.066, 0.934),
      0.79 + Math.random() * 0.15,
    )
    walk(a, goal.x, goal.y)
  }
  return {
    begin,
    play,
    gesture,
    seed,
    traits,
    trait,
    learns,
    fondOf,
    bondType,
    collaborated,
    enabled,
    working,
    release,
    cancel,
    say,
    perform,
    routine,
    idle,
    target,
    pathFor,
    restKinds,
  }
})()
