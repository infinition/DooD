'use strict'
// One horizon, one vanishing point, no horizontal tiling. The camera moves only the distant layers.
const podFixtures = [
  [0, 1],
  [2, 3],
  [4, 5],
  [6, 7],
  [8, 9],
  [10, 11],
  [45, 34],
  [1, 38],
  [43, 47],
  [27, 8],
  [40, 69],
  [44, 54],
  [33, 66],
  [13, 50],
  [53, 68],
  [39, 52],
  [70,27],
]
function frontier(n, wide, id, rand) {
  const [top, halo, low, deck, trim, light] = [
    ['#121939', '#7954a4', '#f092a4', '#493860', '#253051', '#58f3ed'],
    ['#080e28', '#2f4078', '#96cacd', '#394d74', '#182037', '#ffae55'],
    ['#463155', '#d57159', '#ffcb79', '#914c44', '#452c45', '#6ee6be'],
    ['#142e4e', '#2f8380', '#b6ec8c', '#406364', '#173646', '#ff9965'],
    ['#171c45', '#287691', '#b0e4eb', '#477297', '#213659', '#f9bf6e'],
    ['#251134', '#a43369', '#ff955f', '#8a455c', '#361c42', '#54f6ea'],
    ['#234f76', '#085a79', '#09223f', '#3a5369', '#111e3b', '#ffc472'],
    ['#0e1337', '#373065', '#bf7996', '#605779', '#211a40', '#93edf7'],
    ['#442642', '#da7062', '#ffd19b', '#83505a', '#432a43', '#ffda7c'],
    ['#18243f', '#4e6785', '#e68a5c', '#544359', '#242439', '#ff7956'],
  ][n - 6]
  const stroke = '#14182d',
    windowed = ![8, 9, 13].includes(n)
  const r = round,
    c = point,
    g = group
  const line = (d, color = stroke, w = 4, fill = 'none') =>
    `<path d="${d}" stroke="${color}" stroke-width="${w}" fill="${fill}" stroke-linecap="round" stroke-linejoin="round"/>`
  const url = (key) => `url(#${id}${key})`
  const oval = (x, y, w, h, fill) => `<ellipse cx="${x}" cy="${y}" rx="${w}" ry="${h}" fill="${fill}"/>`
  const sky = gradient(id + 'sky', top, halo, low)
  let art = `<defs>${sky}${gradient(id + 'deck', deck, trim)}${gradient(id + 'sun', '#fff7a1', light, halo)}${gradient(id + 'wash', light + '55', light + '00')}</defs>${r(0, 0, 3000, 430, url('sky'), 0)}`
  let far = '',
    middle = '',
    near = ''
  far += seq(112, () => c(rand(3100) - 50, rand(300), rand(1.7) + 0.4, '#fffce7c9'))
  const planet = (x, y, scale) =>
    g(
      x,
      y,
      c(0, 0, 119, light + '18') +
        c(0, 0, 97, url('sun')) +
        line('M-65 -43q58 45 144 51M-69 1q43 47 109 52', '#fff6c65c', 14) +
        line('M-80 -54C-308 -63 5 113 142 47Q170 28 90 5', light, 8) +
        c(123, -64, 12, '#ffd7af') +
        c(-122, 17, 20, light),
      scale,
    )
  if (n !== 12)
    far +=
      planet(1586, n === 13 ? 142 : 119, n === 13 ? 1.26 : n === 7 ? 0.98 : 0.64) +
      planet(425, 148, 0.36) +
      planet(2585, 181, 0.52)
  const hills = (y, color, h) =>
    line('M-200 420' + seq(33, (i) => `L${i * 112 - 189} ${y - rand(h)}`) + 'V420Z', 'none', 0, color)
  if ([6, 11, 14, 15].includes(n)) {
    for (let tier = 0; tier < 2; tier++)
      middle += seq(34, (i) => {
        const h = 65 + rand(tier ? 149 : 195) + (tier ? 0 : 38)
        const neon = [light, '#f893af', '#ffde87'][i % 3]
        return g(
          i * 104 - 126,
          381 - h,
          r(-30, -15, 56, 52, tier ? trim : top + '92') +
            r(-45, 0, 97, h + 22, tier ? trim : top + 'a1') +
            line('M0 -15v-24', trim, 4) +
            c(0, -39, 3, neon) +
            seq(Math.floor(h / 29), (j) =>
              r(-34, 13 + j * 27, rand(47) + 13, 5, j % 3 ? neon + '66' : neon, 1),
            ) +
            (i % 4 ? '' : r(22, 28, 21, 80, neon, 6) + seq(3, (j) => c(32, 43 + j * 23, 6, trim))),
        )
      })
    middle += g(
      1220,
      119,
      `<g class="env-ship">${r(-35, -5, 83, 19, stroke, 10)}${r(-22, -17, 41, 15, light, 9)}${r(-56, 0, 28, 4, '#ffb363')}</g>`,
    )
  } else if (n === 12) {
    far += seq(14, (i) => line(`M${i * 245} 0l-186 381h-77L${i * 245 - 39} 0`, 'none', 0, '#83fff51a'))
    middle += g(
      1475,
      151,
      `<g class="env-ray">${line('M-154 0Q-68-87 99-2L176-44L154 0L175 37L97 12Q-112 90-154 0Z', stroke, 4, '#152c50')}${c(-108, -8, 6, light)}${line('M-122 5Q-58 41 62 8', '#408292', 7)}</g>`,
    )
    middle += seq(38, (i) =>
      g(
        rand(3000),
        rand(200) + 80,
        line('M-16 0q16-14 32 0q-16 12-32 0l-11 7V-7Z', 'none', 0, i % 3 ? '#7cd6cb' : '#ffaf7b'),
        rand(0.75) + 0.32,
      ),
    )
    near += seq(45, (i) => g(i * 70, 357, sprig(['#236977', '#299585'], rand(80) + 48)))
  } else if (n === 7) {
    middle +=
      g(635, 391, c(0, 0, 242, '#5caec1') + c(0, 0, 232, '#1c516f')) +
      g(
        2120,
        127,
        `<g class="env-spin">${r(-115, -12, 230, 24, trim)}${r(-75, -30, 45, 60, light)}${r(30, -30, 45, 60, light)}${c(0, 0, 32, stroke)}${c(0, 0, 20, '#bcf9ff')}</g>`,
      )
  } else {
    middle += hills(315, halo, 125) + hills(355, trim + 'd9', 108)
    if (n === 10)
      middle +=
        hills(369, '#9bcae4', 66) +
        seq(53, (i) =>
          g(64 * i - 80, 365, line('M-19 0L0 -78 19 0Z', '#f0ffff', 4, '#29617c'), 0.55 + rand(0.6)),
        )
    if (n === 13)
      middle +=
        hills(409, '#685478', 68) + seq(32, () => oval(rand(3000), 366 + rand(23), 17 + rand(55), 8, trim))
  }
  if (n === 8 || n === 15) {
    near += seq(18, (i) =>
      g(
        i * 176,
        365,
        `<g transform="rotate(${rand(36) - 18})">${r(-60, -62, 120, 87, trim, 17)}${r(-48, -53, 96, 39, stroke, 10)}${c(-16, -32, 7, light)}${c(17, -32, 7, light)}${r(-18, 1, 39, 6, deck)}</g>`,
        rand(0.65) + 0.57,
      ),
    )
    for (const x of [295, 1160, 1820, 2705])
      near += g(
        x,
        0,
        line('M0 0V133', stroke, 13) +
          `<g class="crane">${line('M-35 206L-57 167L0 123L56 167L34 206', stroke, 23)}${line('M-35 206L-57 167L0 123L56 167L34 206', '#e58b48', 12)}${c(0, 128, 22, trim)}${c(0, 128, 11, light)}</g>`,
      )
  }
  if (n === 9) {
    near += seq(12, (i) => line(`M${i * 283} 395Q${i * 283 - 166} 83 ${i * 283} -6`, '#b3ffdf6e', 10))
    near += seq(23, (i) =>
      g(
        i * 139,
        405,
        sprig(['#193f50', '#1d6668'], 114 + rand(65)) +
          `<g class="env-swaySlow">${line('M0 0Q41-65 0-119', '#21635a', 16)}${line('M-49-151Q-10-220 39-138L-9-147L30-109Q-24-77-49-151Z', trim, 5, i % 2 ? '#ee786d' : '#fbb465')}${c(-14, -160, 11, '#fffbdd')}${c(-14, -159, 5, trim)}</g>`,
        0.55 + rand(0.82),
      ),
    )
  }
  if (n === 10 || n === 6 || n === 11) {
    const snow = n === 10
    middle += `<g class="weatherFall">${seq(165, () => (snow ? c(rand(3070), rand(500) - 112, rand(2.4) + 0.7, '#ebffffcc') : line(`M${rand(3090)} ${rand(500) - 107}l-5 16`, '#abdcff66', 1.8)))}</g>`
  }
  if (windowed) {
    near += r(0, -8, 3000, 39, stroke, 0) + r(0, 343, 3000, 69, trim, 0) + r(0, 345, 3000, 11, stroke, 0)
    for (const x of [12, 511, 996, 2004, 2489, 2988]) {
      near += g(
        x,
        0,
        line('M-96 14H96L26 94V279L72 349H-71L-25 279V94Z', stroke, 7, trim) +
          r(-10, 83, 20, 197, stroke) +
          r(-5, 99, 10, 99, light) +
          c(0, 250, 6, deck),
      )
    }
    near += seq(25, (i) => r(i * 124 + 6, 378, 84, 5, i % 3 ? deck : light))
  }
  if (n === 14 || n === 15) {
    for (const x of [255, 804, 1180, 1820, 2250, 2777])
      near += g(
        x,
        0,
        line('M-40 0v135q0 50 42 50h61q34 0 34 31v155', stroke, 43) +
          line('M-40 0v135q0 50 42 50h61q34 0 34 31v155', n === 14 ? '#bf8265' : '#598194', 31) +
          r(-66, 82, 52, 21, trim) +
          r(68, 303, 56, 21, trim) +
          r(-59, 110, 37, 42, light, 9) +
          r(-81, 253, 141, 123, trim) +
          seq(3, (j) => r(-76, 260 + j * 35, 130, 31, deck) + r(-35, 267 + j * 35, 42, 10, light)),
      )
  }
  if (n === 11 || n === 6 || n === 10) {
    for (const x of [178, 746, 1150, 1850, 2254, 2822])
      near += g(
        x,
        0,
        line('M0 0V73', stroke, 6) +
          line('M-41 94Q0 27 41 94Z', stroke, 5, n === 10 ? '#f88851' : trim) +
          r(-40, 95, 80, 9, light) +
          line('M-38 104L-129 397H129L38 104Z', 'none', 0, url('wash')),
      )
    if (n === 11)
      near += g(
        1500,
        81,
        r(-124, -42, 248, 84, stroke, 32) +
          line('M-100 0h44l-12-10m12 10-12 10m129-10h42', light, 6) +
          c(-12, 0, 29, '#fd7f94') +
          c(17, -3, 23, light),
      )
  }
  if (n === 13) {
    for (const x of [325, 1134, 1880, 2638])
      near += g(
        x,
        387,
        line('M-68 0L0 -121L74 0', stroke, 16) +
          line('M-68 0L0 -121L74 0', deck, 9) +
          `<g transform="rotate(${x > 1500 ? 27 : -27} 0 -151)">${line('M-103-184Q-11-47 103-184Z', trim, 7, '#b1b2d8')}${line('M0-123V-220', trim, 9)}${c(0, -222, 11, light)}</g>`,
      )
  }
  art += `<g class="orbitDepth">${far}</g><g class="middleDepth">${middle}</g>${near}${r(0, 400, 3000, 161, url('deck'), 0)}`
  art +=
    seq(26, (i) => line(`M${i * 120} 400l${(i - 12.5) * 26} 161`, stroke + '66', 3)) +
    line('M0 445H3000M0 511H3000', stroke + '77', 3) +
    r(0, 399, 3000, 5, light + '99', 0)
  art += seq(23, (i) => oval(i * 137, 417 + rand(39), 15 + rand(39), rand(4) + 1, light + '20'))
  return `<svg class="scenery" aria-hidden="true" viewBox="${wide ? '0 0 3000' : '900 0 1200'} 560" preserveAspectRatio="none">${art}</svg>`
}

let skyTimer
function setSky() {
  clearTimeout(skyTimer)
  const stage = document.getElementById('stage')
  if (!stage?.dataset.view || !daily.enabled() || !stage.querySelector('.scenery,.hall')) return
  const d = new Date(),
    hour = d.getHours()
  const phase = hour < 6 || hour >= 22 ? 'late' : hour < 9 ? 'dawn' : hour >= 18 ? 'sunset' : 'noon'
  stage.dataset.sky = state.skyClock && !state.night ? phase : 'noon'
  if (state.skyClock && !state.night) {
    d.setHours(hour + 1, 0, 1, 0)
    skyTimer = setTimeout(setSky, d.getTime() - Date.now())
  }
}
function roomAnchors(room, bot) {
  const used = bot.items.filter(o=>!isAnimal(o.kind)&&![22,25].includes(o.kind)).map(o=>o.x)
  const types = podFixtures[room] || podFixtures[0]
  const fixtures = types.map((k, i) => {
    const offset=((room*7+i*3)%11-5)*.008
    const spots = i ? [.645+offset,.731,.828,.936] : [.355+offset,.269,.172,.064]
    const x = spots.find((x) => used.every((u) => Math.abs(u - x) > 0.037)) ?? spots[0]
    return { kind: k, x, y: 0.795 }
  })
  return fixtures.filter((f) => !bot.items.some((o) => o.kind === f.kind))
}
