'use strict'
const venues = ['diner', 'train', 'office', 'lecture']
const fixtures = [
  [11, 7],
  [10, 1],
  [9, 8],
  [1, 0],
]
function commonRoom(index) {
  let seed = 547
  const rand = (m) => ((seed = (seed * 16807) % 2147483647) / 2147483647) * m
  const ink = '#151931',
    edge = '#434064',
    sill = '#635674'
  const label = (x, y, s, c, size = 24) =>
    `<text x="${x}" y="${y}" fill="${c}" font-weight="900" font-family="Avenir Next, sans-serif" font-size="${size}" text-anchor="middle" letter-spacing="3">${t(s)}</text>`
  const sky = gradient('skyline', '#202355', '#70569d', '#ee849e', '#ffc881')
  const night = seq(320, () => point(rand(3000), rand(290), rand(1.45) + 0.3, '#fff5cd'))
  const distant = seq(52, (i) =>
    group(
      i * 58,
      160 + rand(115),
      round(0, 0, rand(45) + 32, 238, '#463866') +
        round(10, -10, 20, 12, '#463866') +
        seq(6, (j) => round(8, 10 + j * 19, rand(23) + 6, 6, j % 3 ? '#a276af' : '#ffc187')),
    ),
  )
  const mountains = seq(
    31,
    (i) => `<path d="M${i * 100 - 200} 366l184 -${rand(120) + 80} 180 230Z" fill="#332b56"/>`,
  )
  const train = index === 1
  const distantLayer = train
    ? `<g class="passing">${distant}${group(3000, 0, distant)}</g><g class="passing fast">${mountains}${group(3000, 0, mountains)}</g>`
    : distant
  let art = `<defs>${sky}${gradient('deck', '#53445e', '#25233e')}</defs>${round(0, 0, 3000, 400, 'url(#skyline)', 0)}${night}<g class="skyView"/>
 <g class="shuttle">${seq(3, (i) => group(i * 1000 + 60, 156 + (i % 2) * 71, '<path d="M-109 0H-20" stroke="#f497d6" stroke-width="2"/>' + point(0, -6, 16, '#7fdce2') + round(-37, -6, 74, 14, ink, 8) + round(-28, -1, 56, 4, '#ffe690')))}</g>${distantLayer}<g class="skyRain"/>
 ${round(0, 0, 3000, 52, ink)}${round(0, 34, 3000, 18, edge)}
 ${seq(10, (i) => group(300 * i - 10, 0, round(0, 0, 24, 395, ink) + round(3, 0, 9, 355, edge) + round(48, 22, 195, 6, '#ffb1ba')))}
 ${round(0, 325, 3000, 82, ink)}${round(0, 338, 3000, 34, sill)}${round(0, 397, 3000, 170, 'url(#deck)', 0)}
 <g stroke="#191a32" stroke-width="3" fill="none">${seq(23, (i) => `<path d="M${i * 140} 397l${(i - 11) * 24} 178"/>`)}<path d="M0 413H3000M0 451H3000M0 512H3000"/></g>`
  const seat = (x, y, c) =>
    group(
      x,
      y,
      round(0, 0, 187, 94, ink, 23) +
        round(6, 6, 175, 71, c, 18) +
        seq(4, (i) => round(25 + i * 42, 17, 8, 45, '#ffffff25')) +
        round(-8, 67, 203, 32, ink, 13) +
        round(-4, 70, 195, 20, c, 10) +
        round(6, 97, 175, 31, '#282238', 5),
    )
  if (index === 0) {
    art += seq(6, (i) =>
      group(
        i * 500,
        0,
        seat(24, 266, '#b73f68') +
          seat(288, 266, '#b73f68') +
          round(238, 297, 24, 102, ink) +
          round(129, 284, 239, 24, ink, 12) +
          round(133, 287, 231, 12, '#91e6e5') +
          round(204, 244, 20, 41, '#fe6469') +
          round(230, 250, 18, 35, '#ffd268') +
          round(207, 234, 13, 12, '#fff1c6'),
      ),
    )
    art += seq(10, (i) =>
      suspended(
        i * 300 + 150,
        0,
        round(-4, 0, 8, 100, ink) +
          point(0, 107, 26, '#ffe389') +
          '<path d="M-65 108Q0 21 65 108Z" fill="#fb5973" stroke="#191b34" stroke-width="7"/>',
        'lamp', i,
      ),
    )
    art += seq(3, (i) =>
      group(
        500 + i * 1000,
        113,
        round(-181, -39, 362, 93, ink, 45) +
          round(-174, -32, 348, 79, '#ee588f', 38) +
          round(-169, -27, 338, 69, '#3f244e', 36) +
          '<g class="neon">' +
          label(0, 19, 'cafe', '#ffe8a6', 31) +
          '</g>' +
          point(-132, 7, 9, '#73ffe1') +
          point(132, 7, 9, '#73ffe1'),
      ),
    )
    art += round(0, 398, 3000, 7, '#66ced8') + seq(60, (i) => round(i * 50, 541, 25, 15, '#896380', 1))
  } else if (train) {
    art += round(0, 16, 3000, 70, '#232238') + round(0, 77, 3000, 7, '#9b95c1')
    art += seq(5, (i) =>
      group(
        i * 600,
        0,
        seat(73, 265, '#507297') +
          seat(337, 265, '#507297') +
          round(-58, 61, 116, 331, ink, 10) +
          round(-52, 66, 104, 323, '#4e5575') +
          round(-40, 95, 80, 164, '#1c2747', 17) +
          round(-6, 71, 12, 316, ink) +
          round(50, 74, 7, 316, '#faca65') +
          round(543, 74, 7, 316, '#faca65') +
          seq(4, (j) => {
            const x = 95 + j * 136
            // Leave a clear span under each overhead route sign.
            if (Math.abs((i * 600 + x) % 1000 - 500) < 184) return ''
            return group(
              x, 80,
              suspended(
                0, 0,
                round(-3, 0, 6, 34, ink) +
                  '<path d="M0 32L-15 59H15Z" stroke="#191b34" stroke-width="10" stroke-linejoin="round" fill="none"/>' +
                  '<path d="M0 32L-15 59H15Z" stroke="#fdd168" stroke-width="6" stroke-linejoin="round" fill="none"/>',
                'strap', i + j,
              ) + point(0, 0, 7, ink) + point(0, 0, 3.5, '#afaadc'),
            )
          }),
      ),
    )
    art +=
      seq(3, (i) =>
        group(
          500 + i * 1000,
          92,
          round(-157, -18, 314, 54, ink, 7) + label(0, 16, 'trainSign', '#ffee87', 21),
        ),
      ) + round(0, 400, 3000, 5, '#eeae58')
  } else if (index === 2) {
    art += seq(8, (i) =>
      group(
        i * 375,
        0,
        round(65, 118, 233, 146, ink, 14) +
          round(73, 126, 217, 129, '#1c3854') +
          seq(7, (j) =>
            round(
              106 + (j % 2) * 13,
              142 + 14 * j,
              rand(121) + 32,
              6,
              ['#93f5dc', '#f991ba', '#8cb2fd'][j % 3],
            ),
          ) +
          round(165, 264, 31, 34, ink) +
          round(32, 278, 310, 25, sill) +
          round(38, 300, 18, 95, ink) +
          round(314, 300, 18, 95, ink) +
          seat(94, 276, '#495282'),
      ),
    )
    art += seq(3, (i) =>
      group(500 + i * 1000, 90, round(-138, -26, 276, 54, ink) + label(0, 11, 'officeSign', '#97ffbe')),
    )
  } else {
    art += seq(3, (i) =>
      group(
        500 + i * 1000,
        0,
        round(-405, 70, 810, 228, '#c1825d', 14) +
          round(-395, 80, 790, 208, '#204045') +
          label(0, 130, 'classSign', '#ffe2a4') +
          '<g fill="none" stroke="#87cbbd" stroke-width="4"><ellipse cx="-220" cy="188" rx="124" ry="31" transform="rotate(-16 -220 188)"/><circle cx="-220" cy="188" r="36"/><path d="M110 234l95 -93 114 93ZM111 234H319M205 141V234" stroke-dasharray="8 5"/></g>' +
          point(-110, 146, 14, '#efe0a0') +
          round(-83, 276, 73, 9, '#f5e9bb'),
      ),
    )
    art += seq(12, (i) =>
      group(
        250 * i,
        0,
        seat(32, 273, '#7864a5') + round(0, 350, 251, 48, '#654359') + round(0, 336, 251, 17, '#d59b67'),
      ),
    )
  }
  return `<svg class="hall" viewBox="0 0 3000 560">${art}</svg>`
}
function miniRoom(b, i) {
  const inv = typeof podInventory === 'function' ? podInventory(b) : b.items
  const props = inv
    .map((item, k) => {
      const cls = [
        'miniItem',
        isAnimal(item.kind) ? 'miniPet' : '',
        item.kind === CRT ? 'miniCrt' : '',
        item.kind === RUG || item.kind === MAT ? 'miniMat' : '',
      ]
        .filter(Boolean)
        .join(' ')
      const tube = item.kind === CRT && typeof tubeDisplay === 'function' ? tubeDisplay(b) : ''
      return `<span class="${cls}" data-item="${k}">${prop(item.kind, item.on, item)}${tube}</span>`
    })
    .join('')
  return `<div class="miniRoom" data-bot="${esc(b.id)}">${landscape(b.room)}${props}<div class="model ${b.sleep ? 'asleep' : ''}"><div class="bounce">${creature(b)}</div></div><div class="guestSlot"></div></div>`
}
function updateVisitors() {
  document.querySelectorAll('.miniRoom').forEach((room, i) => {
    const bot = (room.dataset.bot ? byID(room.dataset.bot) : null) || state.bots[i]
    if (!bot) return
    const split = !!room.closest('.chatPod')
    const botIdx = state.bots.indexOf(bot)
    const inv = typeof podInventory === 'function' ? podInventory(bot) : bot.items
    let pets = 0
    const occupied = []
    for (const node of room.querySelectorAll('.miniItem')) {
      const item = inv[+node.dataset.item]
      if (!item) continue
      const pet = isAnimal(item.kind)
      const isFlat = item.kind === RUG || item.kind === MAT
      const slot = pets
      let x = pet ? [0.24, 0.76, 0.45, 0.61][pets++ % 4] : clamp(0.5 + (item.x - 0.5) * 2.35, 0.084, 0.916)
      if (pet && item.x > 0.5) x = 1 - x
      let y = pet ? 97 : item.kind === CRT ? clamp(item.y * 100, 32, 74) : clamp(item.y * 100, 30, 92)
      if (!isFlat) {
        for (
          let n = 0;
          n < 12 && occupied.some((o) => Math.abs(o.x - x) < 0.13 && Math.abs(o.y - y) < 14);
          n++
        ) {
          y -= 16
          if (y < 34) {
            x = x > 0.5 ? x - 0.15 : x + 0.15
            y = 94
          }
        }
        occupied.push({ x, y })
      }
      if (split) {
        if (pet) {
          x = [.12,.88,.33,.67][slot % 4]
          y = 96 - 9 * (slot % 2)
        } else if (item.kind === CRT) {
          x = item.x > .5 ? .82 : .18
          y = 64
        }
      }
      node.style.left = x * 100 + '%'
      node.style.top = y + '%'
      node.style.zIndex = floorDepth(item, y / 100)
      if (pet) node.style.animationDelay = -(i * 2.7 + slot * 1.6) + 's'
      if (pet) {
        node.style.setProperty('--shift', x < 0.5 ? '85%' : '-85%')
        node.style.setProperty('--facing', x < 0.5 ? '-1' : '1')
        node.dataset.gait = petPaces[item.kind]?.[0] || 'trot'
      }
    }
    const g = groupForScene()
    const guests = split && recipients.length > 1
        ? recipients.slice(1).map(byID).filter(Boolean)
        : phase() === 'collab' && state.job?.lead === botIdx
        ? [state.bots[state.job.peer]].filter(Boolean)
        : g?.ids[0] === bot.id
          ? g.ids.slice(1).map(byID).filter(Boolean)
          : []
    room.classList.toggle('hosting', guests.length > 0)
    room.classList.toggle('crowd', guests.length > 1)
    room.querySelector('.guestSlot').innerHTML = guests.map((b) => creature(b)).join('')
  })
}
