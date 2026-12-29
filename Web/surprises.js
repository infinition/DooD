'use strict'
// A local grammar stores the choices, not generated text. Old entries can be read in either language.
function fruitDrawing(index) {
  const c =
    [
      '#ff7469',
      '#fb476d',
      '#ff638b',
      '#9d77ff',
      '#ffce46',
      '#de274e',
      '#e7fa58',
      '#4de3e0',
      '#9399ff',
      '#ff967d',
      '#ffaf3e',
      '#99edff',
    ][index] || '#ff7469'
  const stem =
    '<path d="M75 64Q68 16 92 10" fill="none" stroke="#624138" stroke-width="8"/><path d="M80 34Q90 2 128 23Q115 54 80 34" fill="#9bdd51"/>'
  const shape = [
    'M80 37C152 33 151 155 79 143C9 157 6 29 80 37Z',
    'M24 64Q78 16 137 65Q122 136 80 151Q34 131 24 64Z',
    'M79 33C141 28 148 147 76 147C14 151 11 54 79 33Z',
    'M80 23L100 63L148 69L112 100L119 147L80 126L39 147L47 100L11 69L58 63Z',
    'M79 20Q51 56 33 98M79 25Q111 42 116 96',
    'M24 102Q31 20 130 40Q155 139 40 136L13 144Z',
    'M79 25C98 53 130 82 130 107C130 163 29 165 29 100Q33 74 79 25Z',
    'M79 140C-42 70 46 8 80 59C121 11 197 79 79 140Z',
  ]
  const i = [0, 0, 1, 2, 3, 4, 5, 6, 2, 0, 2, 7][index] || 0
  return (
    stem +
    `<path d="${shape[i]}" fill="${i === 4 ? 'none' : c}"/>` +
    (i === 4 ? point(39, 112, 32, c) + point(110, 104, 35, c) : '') +
    ([2, 8, 10].includes(index)
      ? seq(7, (j) => point(55 + ((j * 31) % 54), 70 + ((j * 23) % 42), 4, '#ffec93'))
      : '') +
    '<ellipse cx="57" cy="73" rx="8" ry="15" fill="#fff9" stroke="none" transform="rotate(32 57 73)"/>'
  )
}
const surprises = (() => {
  const choose = (pool, prev = [], rng = Math.random) => {
    const fresh = pool.filter((x) => !prev.includes(x))
    const options = fresh.length ? fresh : pool.filter((x) => x !== prev[0])
    return options[Math.floor(rng() * options.length)] ?? pool[0]
  }
  const fruit = (prev) =>
    choose(
      Array.from({ length: 12 }, (_, i) => i),
      [prev],
    )
  function describe(e) {
    if (e.note != null) {
      const friend = byID(e.author)
      return [
        friend ? t('podWhisper').replace('{name}', () => friend.name) : t('chronicle'),
        t('localPost' + e.note),
      ].join(' · ')
    }
    const place = t(worlds[e.room] || 'lab')
    const what = e.kind === 22 ? t('fruitNews').replace('{fruit}', t('fruit' + e.fruit)) : t('odd' + e.kind)
    const result = t('report' + e.intro)
      .replace('{time}', t('field' + e.time))
      .replace('{place}', place)
    const peer = e.peer && byID(e.peer)
    if (peer)
      return t(e.sender ? 'peerSent' : 'peerTrick')
        .replace('{line}', () => what)
        .replace('{name}', () => peer.name)
    return [result, what, t('post' + e.end)].join(' ')
  }
  function entry(bot, kind, previous = [], now = Date.now(), variant = 0) {
    const hour = new Date(now).getHours()
    return {
      kind,
      room: bot.room,
      time: hour < 6 ? 3 : hour < 12 ? 0 : hour < 18 ? 1 : 2,
      fruit: variant,
      intro: choose(
        [0, 1, 2, 3],
        previous.slice(0, 2).map((e) => e.intro),
      ),
      end: choose(
        [bot.mood, bot.mood + 4, bot.mood + 8],
        previous.slice(0, 2).map((e) => e.end),
      ),
    }
  }
  function record(bot, kind, variant = 0) {
    const book = nimbo.record(bot)
    const at = Date.now()
    const episode = entry(bot, kind, book.log.map((l) => l.episode).filter(Boolean), at, variant)
    if ([2, 32, 35, 37].includes(kind)) {
      const friends = state.bots.filter(
        (b) => b !== bot && daily.bondType(bot, b) && state.tales?.[b.id]?.mode !== 'off',
      )
      if (friends.length) {
        episode.author = pick(friends).id
        episode.note = choose(
          Array.from({ length: 8 }, (_, i) => i),
          book.log
            .filter((e) => e.episode?.note != null)
            .slice(0, 4)
            .map((e) => e.episode.note),
        )
      }
    }
    book.log = [{ key: 'local_' + at, at, episode }, ...book.log].slice(0, 40)
    book.recent = [kind, ...(book.recent || []).filter((n) => n !== kind)].slice(0, 9)
    book.nextOdd =
      at + Math.round((book.mode === 'often' ? 30000 : 95000) * (1 + Math.random()) * presenceFactor())
    if (kind === 19) book.lastAccident = at
    return episode
  }
  function available(room, items, night, book = {}, at = Date.now(), accidents = true, ghost = false) {
    const has = (...ks) => items.some((i) => ks.includes(i.kind))
    const forest = room === 16
    const pool = [0, 1, 2, 3, 5, 6, 7, 32, 35, 36, 39]
    if (has(2, 3, 8, 27)) pool.push(4)
    if (has(43)) pool.push(20)
    if (
      has(23, 28, 11, 71) &&
      items.some((o) => [28, 11, 71].includes(o.kind) && at - (o.pickedAt || 0) > 65000)
    )
      pool.push(10)
    if (has(77) || forest || book.recent?.[0] === 10) pool.push(11)
    if (forest || has(78) || room === 1) pool.push(12)
    if (night && ghost) pool.push(13)
    if (has(70, 76) || forest) pool.push(14, 21)
    if (forest || has(73)) pool.push(15)
    if (has(70, 71, 74)) pool.push(16)
    if ((forest && night) || has(75)) pool.push(17)
    if (forest || room === 4 || room === 1) pool.push(38, 33)
    if (has(15, 16, 19, 61, 73, 74)) {
      pool.push(8, 18)
      if (accidents && at - (book.lastAccident || 0) > 3 * 3600000) pool.push(19)
    }
    if (has(21, 72)) pool.push(23)
    if (has(1, 47, 48, 66, 67) || room === 3) pool.push(9, 30)
    if (room === 12 || room === 2) pool.push(37)
    if (has(71)) pool.push(31)
    return pool
  }
  const make = (a, html, sz, x, y, cls = '') => {
    const node = document.createElement('span')
    node.className = 'cameo ' + cls
    node.setAttribute('aria-hidden', 'true')
    node.innerHTML = html
    node.style.width = node.style.height = sz + 'px'
    node.style.left = x * 100 + '%'
    node.style.top = y * 100 + '%'
    a.stage.append(node)
    a.scene.nodes.push(node)
    return node
  }
  const ghosts = () => state.gallery?.filter((g) => !state.bots.some((b) => b.name === g.name)) || []
  function visit(a, s, k, home) {
    const left = a.x > 0.5 ? -1 : 1
    const x = a.x + left * 0.097,
      y = a.y
    const animate = (node, frames, duration = 4200, delay = 0, repeat = 1) =>
      daily.play(s, node, frames, duration, delay, repeat)
    const fly = (node, dx = 180, dy = 35, delay = 0) => {
      animate(
        node,
        Array.from({ length: 25 }, (_, i) => {
          const u = i / 24
          return {
            translate: `${dx * (u - 0.5)}px ${Math.sin(u * 11) * dy}px`,
            rotate: Math.sin(u * 9) * 10 + 'deg',
            opacity: Math.min(1, u * 7, 7 - u * 7),
          }
        }),
        4050,
        delay,
      )
    }
    const art = (k, size = 118, xx = x, yy = y) => make(a, prop(k, true), size, xx, yy)
    const target = (...kinds) =>
      home ||
      staged.find(
        (o) => kinds.includes(o.kind) && !o.motion && !o.locked && !o.reserved && o !== drag?.object,
      )
    const svg = (body) =>
      `<svg viewBox="0 0 100 100" stroke="#181831" stroke-width="4" stroke-linejoin="round">${body}</svg>`
    const pop = (node, high = 24) =>
      animate(node, [
        { opacity: 0, scale: '.1' },
        { scale: '1.15', opacity: 1, translate: '0 -' + high + 'px', offset: 0.19 },
        { scale: '1', opacity: 1, offset: 0.34 },
        { scale: '1', opacity: 1, offset: 0.84 },
        { scale: '.1', opacity: 0 },
      ])
    if ([10, 14, 21, 38].includes(k)) {
      const z = k === 10 ? target(28, 11, 71) : target(70, 27, 3, 8)
      const count = k === 38 ? 12 : k === 10 ? 3 : 5
      for (let i = 0; i < count; i++) {
        const bug =
          k === 38
            ? svg(point(50, 50, 23, '#fff78c'))
            : k === 10
              ? svg(
                  point(28, 29, 25, '#dbedff') + point(73, 29, 24, '#dbedff') + point(50, 61, 28, '#393349'),
                )
              : prop(76, false, { coat: 0, collar: 0 })
        const ox = clamp(
            z?.x ?? x,
            (lens?.x ?? 0.5) - (lens?.view ?? 0.4) * 0.37,
            (lens?.x ?? 0.5) + (lens?.view ?? 0.4) * 0.37,
          ),
          oy = (z?.y ?? y) - 0.15
        const node = make(a, bug, k === 38 ? 17 : k === 10 ? 23 : 47, ox, oy)
        animate(
          node,
          Array.from({ length: 57 }, (_, j) => {
            const u = j / 56,
              w = (i * 0.67 + u * 1.25) * Math.PI * 2
            const reach =
              k === 21 ? Math.min(460, Math.abs((target(27)?.x ?? a.x) - ox) * 3000) : k === 10 ? 48 : 120
            return {
              translate: `${Math.cos(w) * reach}px ${Math.sin(w * 2) * 38 - 60 + i * 7}px`,
              rotate: Math.sin(w) * 19 + 'deg',
              opacity: Math.min(1, u * 10, 10 - u * 10),
            }
          }),
          3970,
          31 * i,
        )
      }
    } else if (k === 11) {
      const spider = art(77, 82, x, 0.56)
      const silk = make(a, '', 1, x, 0.48, 'silk')
      animate(spider, [
        { translate: '0 -365px' },
        { translate: '0 30px', offset: 0.32 },
        { translate: '0 -21px', offset: 0.46 },
        { translate: '0 10px', offset: 0.66 },
        { translate: '0 -365px' },
      ])
      animate(silk, [
        { scale: '1 0' },
        { scale: '1 1.1', offset: 0.32 },
        { scale: '1 .91', offset: 0.46 },
        { scale: '1 1.02', offset: 0.66 },
        { scale: '1 0' },
      ])
    } else if (k === 13 || k === 3) {
      const ghost = k === 13 ? pick(ghosts()) : a.bot
      const node = make(a, creature(ghost || a.bot), a.el.offsetWidth * 0.79, x, y, k === 13 ? 'ghost' : '')
      fly(node, 140 * left, 26)
    } else if ([12, 15, 16, 17, 23, 31].includes(k)) {
      const type = { 12: 78, 15: 73, 16: 74, 17: 75, 23: 72, 31: 74 }[k]
      const node = art(type, k === 16 ? 166 : 108, x, y)
      animate(
        node,
        Array.from({ length: 45 }, (_, i) => {
          const u = i / 44,
            step = Math.sin(10 * Math.PI * u),
            d = left * 212 * Math.max(0, Math.abs(2 * u - 1) - 0.22)
          return {
            translate: `${d}px ${-Math.abs(step) * (k === 12 ? 3 : 15) - (k === 17 ? 170 * u : 0)}px`,
            rotate: step * (k === 12 ? 17 : 6) + 'deg',
            opacity: Math.min(1, u * 8, 8 - u * 8),
          }
        }),
      )
      if (k === 16 || k === 31) pop(art(71, 53, x, y - 0.02))
      if (k === 15)
        pop(
          make(a, svg(point(49, 60, 28, '#ca7142') + round(16, 26, 68, 31, '#643e47', 16)), 42, x, y - 0.02),
        )
    } else if (k === 18 || k === 19 || k === 20) {
      const pet = staged.find((p) => [15, 16, 19, 61, 73, 74].includes(p.kind) && !p.locked && !p.motion)
      const xx = pet?.x ?? x
      const dirt =
        k === 19
          ? Math.random() < 0.5
            ? '<path d="M20 85Q6 61 34 57Q23 39 48 36L49 16Q74 23 70 48Q94 53 85 69Q102 93 20 85Z" fill="#9a6849"/>'
            : '<ellipse cx="50" cy="70" rx="45" ry="16" stroke="#bd8947" fill="#ffd75a99"/>'
          : seq(3, (i) => point(15 + i * 28, 66 - (i % 2) * 34, 10, '#553d42aa'))
      const mark = make(a, svg(dirt), k === 19 ? 45 : 81, xx, 0.941)
      const vac = target(43)
      animate(mark, [
        { scale: '.1', opacity: 0 },
        { scale: '1', opacity: 1, offset: 0.14 },
        { opacity: 1, offset: vac ? 0.46 : 0.78 },
        { opacity: 0, scale: '.2', offset: vac ? 0.62 : 1 },
        { opacity: 0 },
      ])
      if (vac) {
        vac.reserved = a
        s.obj = vac
        const dx = (xx - vac.x) * 3000,
          dy = (0.95 - vac.y) * 560
        animate(vac.el, [
          { translate: '0 0' },
          { translate: `${dx * 0.54}px ${dy * 0.45}px`, rotate: '-7deg', offset: 0.28 },
          { translate: `${dx * 0.44}px ${dy * 0.35}px`, rotate: '9deg', offset: 0.35 },
          { translate: `${dx}px ${dy}px`, offset: 0.54 },
          { translate: `${dx + 14}px ${dy}px`, rotate: '-4deg', offset: 0.68 },
          { translate: '0 0' },
        ])
      }
    } else if (k === 1) {
      const dark = make(a, '', 1, 0.5, 1, 'eclipse')
      animate(dark, [{ opacity: 0 }, { opacity: 0.58 }, { opacity: 0 }])
      fly(make(a, svg(point(50, 50, 41, '#282147')), 128, x, 0.31), 300, 0)
    } else if (k === 4 || k === 22) {
      const tree = target(27, 8, 3, 2)
      if (tree)
        animate(
          tree.el.querySelector('svg'),
          [
            { scale: '1' },
            { scale: '1.19', rotate: '-5deg' },
            { scale: '1.12', rotate: '4deg' },
            { scale: '1' },
          ],
          2410,
        )
      pop(make(a, prop(28, false, { fruit: tree?.item?.fruit || 0 }), 92, tree?.x ?? x, 0.48))
    } else if (k === 0 || k === 6) {
      animate(
        a.el.querySelector('.bounce'),
        [
          { translate: '0 0' },
          { translate: '0 -94px', rotate: '13deg' },
          { translate: '0 -75px', rotate: '-9deg' },
          { translate: '0 0' },
        ],
        3580,
      )
      for (let i = 0; i < 3; i++) fly(art([28, 10, 11][i], 70, x, 0.34 + 0.21 * i), -140, 29, i * 90)
    } else if (k === 33 || k === 36) {
      for (let i = 0; i < 15; i++) {
        const node = make(
          a,
          svg(
            k === 36
              ? '<path fill="#ffe590" d="M50 0L60 42L99 50L60 59L50 100L40 59L0 50L40 41Z"/>'
              : '<path d="M44 0Q91 90 44 90Q4 89 44 0" fill="#82e3fd"/>',
          ),
          k === 36 ? 36 : 20,
          a.x + (Math.random() - 0.5) * 0.24,
          0.15,
        )
        animate(
          node,
          [{ opacity: 0 }, { opacity: 1, offset: 0.26 }, { translate: '-117px 401px', opacity: 0 }],
          1040,
          165 * i,
        )
      }
    } else if (k === 39) {
      fly(make(a, svg(point(50, 50, 45, '#82cffa55') + point(33, 26, 9, 'white')), 142, x, 0.42), 135, 57)
    } else {
      const type = { 2: 54, 5: 62, 7: 11, 8: 10, 9: 66, 30: 47, 32: 54, 35: 55, 37: 49 }[k] ?? 38
      if (k === 5) for (let i = 0; i < 4; i++) fly(art(62, 67, x + i * 0.027, y), 140, 7, i * 64)
      else if (k === 7 || k === 32 || k === 37) fly(art(type, 107, x, 0.63), 300, 48)
      else pop(art(type, 140))
    }
  }
  function play(a, k, home = null, manual = true) {
    if (
      !a ||
      !daily.enabled() ||
      a.bot.sleep ||
      a.busy ||
      daily.working(a) ||
      a.social ||
      isWidget ||
      isPet ||
      isEdge ||
      state.chatOnly
    )
      return false
    stop(a)
    a.nap = false
    updateSleep(a)
    const s = daily.begin(a, manual)
    const ep = record(a.bot, k, home?.item?.fruit)
    if (!state.reduce) {
      visit(a, s, k, home)
      daily.gesture(
        a,
        [18, 19].includes(k)
          ? 'shy'
          : [20, 3, 11, 13, 12].includes(k)
            ? 'startle'
            : [0, 6].includes(k)
              ? 'gravity'
              : 'inspect',
      )
    }
    daily.say(
      a,
      ep.note != null
        ? t('localPost' + ep.note)
        : k === 22
          ? t('fruitNews').replace('{fruit}', t('fruit' + ep.fruit))
          : t('odd' + k),
      true,
    )
    if (!state.reduce && [7, 14, 21, 22, 31].includes(k)) express(a.el, 'laugh')
    const tube = staged.find((z) => z.kind === 18)?.el.querySelector('.tube')
    if (tube && !summaryTaskFor(a.bot) && !state.job) {
      const bulletin = document.createElement('span')
      bulletin.className = 'gazette'
      const author = ep.author && byID(ep.author)
      const title = author ? t('podWhisper').replace('{name}', () => author.name) : t('bulletin')
      const news = author
        ? t('localPost' + ep.note)
        : k === 22
          ? t('fruitNews').replace('{fruit}', t('fruit' + ep.fruit))
          : t('odd' + k)
      bulletin.innerHTML = `<b>${esc(title)}</b>${esc(news)}`
      tube.append(bulletin)
      s.nodes.push(bulletin)
    }
    saveScene()
    s.wait(state.reduce ? 2700 : 4360, s.end)
    return true
  }
  function grow(a, now = Date.now(), only = null) {
    const tree = staged.find(
      (o) =>
        (!only || only === o) &&
        [27, 70].includes(o.kind) &&
        o.on &&
        !o.reserved &&
        o !== drag?.object &&
        (o.item?.bloomAt || o.bloomAt || Infinity) <= now,
    )
    if (!tree) return
    if (tree.item) {
      tree.item.fruit = fruit(tree.item.fruit)
      delete tree.item.bloomAt
      tree.item.on = false
    }
    tree.on = false
    delete tree.bloomAt
    tree.el.classList.remove('powered')
    tree.el.innerHTML = prop(tree.kind, false, tree.item)
    return tree
  }
  function tick(a, manual = false) {
    if (
      !a ||
      a.bot.sleep ||
      a.social ||
      (!manual && a.nap) ||
      a.bot !== current() ||
      page !== 'pods' ||
      isWidget ||
      isPet ||
      isEdge ||
      state.chatOnly ||
      !daily.enabled() ||
      daily.working(a) ||
      sceneSpeech ||
      drag ||
      state.job ||
      liveDoodStates.size ||
      isGenerating() ||
      menu ||
      document.querySelector('dialog[open],.petActions,.petEditor') ||
      (!manual && (!state.auto || inQuietHours() || currentVisit() || lowPowerMode))
    )
      return false
    const book = state.tales?.[a.bot.id] || {}
    const now = Date.now(),
      tree = grow(a, now)
    if (!manual && (book.mode === 'off' || (book.nextOdd || 0) > now || (!tree && Math.random() > 0.22))) {
      if (tree) saveScene()
      return false
    }
    const night = state.night || a.stage.dataset.sky === 'late'
    const pool = available(
      a.bot.room,
      staged.map((p) => p.item || p),
      night,
      book,
      now,
      state.traces !== false,
      ghosts().length > 0,
    )
    const favored = pool.filter((k) => [10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 23, 38].includes(k))
    const k = tree
      ? tree.kind === 70
        ? 31
        : 22
      : choose(favored.length && Math.random() < 0.58 ? favored : pool, book.recent)
    return play(a, k, tree, manual)
  }
  return { tick, entry, describe, play, available, fruit, choose, grow, record }
})()
