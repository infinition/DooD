'use strict'
function forestSky(wide, id, rand) {
  const p = point,
    r = round,
    g = group
  const path = (d, fill, stroke = 'none', w = 1) =>
    `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round"/>`
  const sky = (name, ...colors) => gradient(id + name, ...colors)
  const paint = (k) => 'url(#' + id + k + ')'
  let art = `<defs>${sky('fog', '#183e53', '#7cd7a5', '#ffdf87')}${sky('moss', '#4e9e71', '#25595b', '#173148')}${sky('ray', '#ffefb677', '#fff3ad00')}${sky('oak', '#274d50', '#162c41')}</defs>${r(0, 0, 3000, 430, paint('fog'), 0)}`
  art +=
    skyLayer(wide) +
    '<g class="orbitDepth">' +
    seq(3, (i) =>
      path(
        'M-300 415' + seq(26, (j) => `L${j * 150 - 280} ${208 + 50 * i - rand(84)}`) + 'V420Z',
        ['#78bca5', '#47998f', '#2a6e75'][i],
      ),
    ) +
    '</g>'
  art +=
    '<g class="middleDepth">' +
    seq(48, (i) =>
      g(
        i * 72 - 192,
        0,
        path('M-9 0H19L15 253 36 390H-36L-7 252Z', '#17455377') + p(0, 34, 41 + rand(77), '#286964aa'),
      ),
    ) +
    seq(17, (i) => path(`M${i * 204} 0h${44 + rand(85)}l-280 420h-185Z`, paint('ray'))) +
    '</g>'
  art += '<g class="skyRain"/>'
  const bough = `<path d="M0 316Q9 176-124 126M0 262Q8 102 139 77" stroke="#1b3642" stroke-width="19" fill="none"/>`
  for (const x of [70, 394, 790, 1110, 1890, 2210, 2610, 2940]) {
    art += g(
      x,
      0,
      bough +
        path('M-59 0Q-16 232-55 350L-126 411H115L52 345Q22 88 71 0Z', paint('oak'), '#122a39', 5) +
        path('M-22 60Q16 204 -20 331L-54 376', 'none', '#326061', 9) +
        r(-21, 242, 48, 74, '#102939', 24) +
        p(-6, 269, 5, '#ffdb75') +
        p(11, 269, 5, '#ffdb75') +
        seq(3, (i) =>
          g(
            36,
            151 + i * 24,
            path('M-10 0Q9-26 42 0Q26 10-10 6Z', i % 2 ? '#e78259' : '#ffc068', '#122d39', 4),
          ),
        ) +
        suspended(
          106,
          0,
          path('M0 0V166', 'none', '#203243', 4) +
            p(0, 191, 41, '#ffe07425') +
            r(-14, 161, 28, 47, '#ffe98b', 13) +
            r(-17, 164, 34, 7, '#4e4b46') +
            r(-15, 196, 30, 7, '#4e4b46'),
          'basket', Math.floor(x / 90),
        ),
    )
  }
  art +=
    seq(51, (i) => p(i * 62, rand(47) - 29, 48 + rand(50), i % 3 ? '#143948' : '#245950')) +
    seq(49, (i) => g(i * 64, 409, sprig(['#318670', '#276659'], 45 + rand(70)))) +
    r(0, 400, 3000, 161, paint('moss'), 0) +
    seq(
      105,
      () =>
        `<ellipse cx="${rand(3000)}" cy="${rand(152) + 405}" rx="${rand(35) + 2}" ry="3" fill="#121e3930"/>`,
    )
  for (let j = 0; j < 3; j++)
    art += g(
      j * 1000,
      0,
      `<g class="fireflies">${seq(15, () => g(rand(970), 100 + rand(257), p(0, 0, 9, '#e1ff6b34') + p(0, 0, 3, '#ffff94')))}</g>`,
    )
  return `<svg class="scenery" aria-hidden="true" viewBox="${wide ? '0 0 3000' : '900 0 1200'} 560" preserveAspectRatio="none">${art}</svg>`
}
function woodlandArt(k, c = '#f7b94f', pattern = 0, accessory = '', active = false) {
  const r = round,
    b = point,
    ink = '#17172d',
    fill = '#ffebbc'
  const path = (d, f = 'none', stroke = ink, w = 4) =>
    `<path d="${d}" fill="${f}" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`
  const eyes = (x, y) =>
    '<g class="petEyes">'+[x, 160 - x].map((i) => petEye(i, y, active, ink)).join('')+'</g>'
  if (k === 70)
    return (
      path('M39 143V15H92V33', 'none', '#694654', 12) +
      r(10, 137, 73, 11, '#cc8154') +
      seq(5, (i) =>
        r(
          61 - Math.sin(i * 0.72) * 21,
          28 + i * 16,
          60 + Math.sin(i * 0.72) * 42,
          24,
          ['#ffd664', '#f79b39'][i % 2],
          13,
        ),
      ) +
      b(92, 88, 14, ink) +
      path('M112 112q-2 17 6 18q10 0 5-19', '#ffbc39')
    )
  if (k === 71)
    return (
      r(33, 50, 94, 98, '#ffba3d', 21) +
      r(30, 34, 100, 23, '#f98451', 10) +
      r(31, 79, 98, 36, fill) +
      b(80, 96, 13, '#ed924c') +
      path('M76 83v25M85 83v25')
    )
  const paws = k <= 75 ? petLegs(k, c, k === 75 ? '#ffb844' : c) : ''
  const marks =
    pattern === 1
      ? coatSpot(k)
      : pattern === 2
        ? path('M71 46l3 9m9-14v11m10-6-2 8', 'none', ink, 5)
        : ''
  let rear = paws + r(46, 86, 68, 48, c, 20),
    head = r(28, 32, 104, 75, c, 34) + marks + eyes(58, 72) + path('M69 94q10 8 21 0')
  if (k === 72) {
    rear +=
      `<g class="wag">${path('M111 118q37 1 32-37', 'none', ink, 7)}${b(143, 80, 7, '#6bf5d7')}</g>` +
      r(64, 112, 32, 13, ink) +
      r(69, 116, 22, 5, '#96fa91')
    head =
      path('M80 34V15') +
      b(80, 13, 8, '#ff7b71') +
      r(21, 34, 118, 73, c, 21) +
      r(33, 45, 94, 47, '#273048', 17) +
      r(11, 42, 19, 49, c) +
      r(130, 42, 19, 49, c) +
      marks +
      `<g class="diode">${[50, 94].map((x) => r(x, 55, 14, 25, '#65ffe3', 7)).join('')}</g>` +
      r(70, 87, 20, 11, ink)
  }
  if (k === 73) {
    rear =
      `<g class="wag">${path('M99 130Q157 119 147 50Q141 12 112 20Q80 25 95 61Q107 78 119 55Q134 95 96 114Z', c)}</g>` +
      rear
    head = path('M37 54L41 6 69 37M91 38L126 8 120 62', c) + head + r(75, 90, 12, 16, fill)
  }
  if (k === 74)
    head = b(43, 38, 22, c) + b(117, 38, 22, c) + head + r(62, 86, 36, 20, fill, 10) + b(80, 91, 6, ink)
  if (k === 75) {
    rear = `<g class="wingL">${path('M52 80Q-3 72 8 122Q10 143 43 114Z',c)}</g>
      <g class="wingR">${path('M108 80Q163 72 152 122Q150 143 117 114Z',c)}</g>` + rear
    head =
      path('M24 12L77 43 135 12 126 78H35Z', c) +
      r(28, 32, 104, 75, c, 34) + marks +
      b(55, 70, 23, fill) +
      b(105, 70, 23, fill) +
      eyes(55, 71) +
      path('M68 85l12 15 13-15Z', '#ffb844')
  }
  if (k === 76) {
    rear =
      `<g class="wings">${b(46, 44, 31, '#defaffbb')}${b(106, 35, 26, '#defaffbb')}</g>` +
      r(40, 79, 102, 45, c, 23) +
      r(110, 81, 12, 41, ink)
    head = group(0, 16, path('M51 53L40 19M89 50L99 13') + head, 0.83)
  }
  if (k === 77)
    rear =
      seq(8, (i) => {
        const side = i < 4 ? -1 : 1, row = i % 4
        const d = `M${80+side*22} ${77+row*10}Q${80+side*(87-row*11)} ${46+row*18} ${80+side*(69-row*11)} ${123+row*8}`
        return `<g class="spiderLeg ${(row + (side > 0 ? 1 : 0)) % 2 ? 'hind' : 'fore'}">${path(d,'none',ink,6)}</g>`
      }) + r(49, 70, 62, 54, c, 24)
  if (k === 79) {
    rear =
      '<g class="feelers">' +
      seq(
        4,
        (i) =>
          '<g class="tendril">' + path(`M${48 + 21 * i} 90q-19 25 0 46t14-7`, 'none', ink, 15) +
          path(`M${48 + 21 * i} 90q-19 25 0 46t14-7`, 'none', c, 8) + '</g>',
      ) +
      '</g>'
    head =
      path('M62 36L40 17M98 36L120 17') +
      b(40, 17, 10, c) +
      b(120, 17, 10, c) +
      head +
      path('M80 47C51 26 78 21 80 32C84 20 108 28 80 47Z', '#ff637d', ink, 2)
  }
  if (k === 78) {
    rear =
      '<g class="glideFoot">' + path('M71 79C151 131 26 103 34 130T142 115', 'none', ink, 29) +
      path('M71 79C151 131 26 103 34 130T142 115', 'none', c, 20) + '</g>'
    head += `<g class="flick">${path('M66 95l-32 19-9-3m9 3-4 9', 'none', '#f96d7b')}</g>`
  }
  return rear + `<g class="petHead">${head}</g>` + accessory
}
