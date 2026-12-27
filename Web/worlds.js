'use strict'
const worlds = ['lab', 'grove', 'abyss', 'workshop', 'dome', 'nightKitchen']
const objects = [
  'vat',
  'terminal',
  'fungus',
  'bloom',
  'jelly',
  'chest',
  'sofa',
  'lamp',
  'pot',
  'arcade',
  'ball',
  'donut',
  'grill',
  'scope',
  'hammock',
  'cat',
  'dog',
  'slug',
  'crt',
  'lizard',
  'medusa',
  'minibot',
  'rug',
  'fridge',
  'stove',
  'mat',
  'bag',
]
function gradient(id, ...stops) {
  return `<linearGradient id="${id}" x2="0" y2="1">${stops.map((c, i) => `<stop offset="${i / (stops.length - 1)}" stop-color="${c}"/>`).join('')}</linearGradient>`
}
const round = (x, y, w, h, c, r = 5) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}"/>`
const point = (x, y, r, c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`
const group = (x, y, str, scale = 1) => `<g transform="translate(${x} ${y}) scale(${scale})">${str}</g>`
const sprig = (c, h) =>
  seq(
    9,
    (i) =>
      `<path d="M0 0 Q-${h * 0.24} -${h / 2} 0 -${h * (0.5 + (i % 3) * 0.23)} Q${h * 0.14} -${h * 0.36} 0 0" fill="${c[i % 2]}" transform="rotate(${i * 19 - 75})"/>`,
  )
function landscape(n) {
  let seed = 339
  const rand = (m) => ((seed = (seed * 16807) % 2147483647) / 2147483647) * m
  const stars = seq(168, (i) => {
    let x = rand(1200),
      y = rand(350)
    return i % 12
      ? point(x, y, rand(1.7) + 0.35, '#c8feff')
      : group(x, y, '<path d="M0 -7L1 -1 6 0 1 1 0 7 -1 1 -6 0 -1 -1Z" fill="#fff"/>')
  })
  const city = seq(2, (k) =>
    group(
      0,
      k * 67,
      seq(29, (i) => {
        let w = 26 + rand(40),
          h = rand(95) + 24
        let lit = ['#db8bff', '#74eeff', '#ffbf8f', '#79a2f6']
        let col = k ? '#232950' : '#484781'
        return group(
          i * 43,
          370 - h,
          round(0, 0, w, h + 25, col, 6) +
            (i % 2
              ? round(w * 0.38, -12, w * 0.36, 17, col) +
                round(w * 0.5, -35, 2, 33, col) +
                point(w * 0.5, -36, 3, '#ff8480')
              : '') +
            (i % 3 === 0 ? round(-7, 8, w + 14, 11, col) + round(-4, 10, w + 8, 3, lit[i % 4]) : '') +
            seq(Math.floor(h / 13) - 1, (j) =>
              round(7, 21 + j * 12, rand(w - 14), 4, rand(1) > 0.55 ? lit[(i + j) % 4] : '#565890'),
            ),
        )
      }),
    ),
  )
  let art = ''
  if (n === 0) {
    art = `<defs>${gradient('sky', '#161943', '#384281', '#9763c7', '#ffab87')}${gradient('planet', '#ffd891', '#fc937c', '#d44e9c', '#77398e')}${gradient('floor', '#414c72', '#22273f')}</defs>
 ${round(0, 0, 1200, 410, 'url(#sky)')}<g opacity=".8">${stars}</g>
 <g transform="translate(713 151) rotate(-17)">
 <ellipse rx="186" ry="25" fill="none" stroke="#f6bdcc" stroke-width="16" opacity=".8"/>
 ${point(0, 0, 92, 'url(#planet)')}
 <clipPath id="disc">${point(0, 0, 92, 'white')}</clipPath>
 <g clip-path="url(#disc)" opacity=".38" fill="#fff4b0"><path d="M-91 -48q55 14 122 6t65 4v9q-100 11-195 -4Z"/><path d="M-90 21q67 12 197 -3v4q-100 20 -197 6Z"/><path d="M-70 -67h127v6h-127Z"/></g>
 <path d="M-186 0 A186 25 0 0 0 186 0" stroke="#ffdbc9" stroke-width="16" fill="none"/>
 <path d="M-200 0 A200 35 0 0 0 200 0" stroke="#ffe0bd" stroke-width="2.5" fill="none"/></g>
 ${point(417, 134, 25, '#afa1ee')}${point(426, 129, 20, '#5b61a0')}
 <g class="ship">${group(335, 184, point(0, 0, 17, '#7af1dc') + '<ellipse rx="39" ry="10" cy="5" fill="#1e1b45" stroke="#101431" stroke-width="3"/>' + seq(5, (i) => point(-26 + 13 * i, 6, 3, '#befa68')))}</g>
 ${city}
 <g fill="#282d49" stroke="#11142b" stroke-width="6">
 <path fill-rule="evenodd" d="M-10 -10H1210V422H-10Z M136 358L209 91Q226 26 315 26H892Q978 26 997 92L1066 358Z"/>
 ${seq(
   2,
   (i) => `<g transform="translate(${i * 1200} 0) scale(${i ? -1 : 1} 1)">
 <path d="M126 362L195 83Q211 17 300 15H603" fill="none" stroke="#505779" stroke-width="16"/>
 <path d="M300 24L233 360" fill="none" stroke-width="19"/><path d="M300 24L233 360" fill="none" stroke="#434763" stroke-width="10"/>
 <path d="M97 0V184Q97 215 137 215H152V302" fill="none" stroke-width="34"/><path d="M97 0V184Q97 215 137 215H152V302" fill="none" stroke="#595a7d" stroke-width="23"/>
 ${round(12, 101, 132, 78, '#393d5e', 13)}${round(25, 112, 107, 48, '#141c35')}
 <path stroke="#57ebc6" stroke-width="3" fill="none" d="M30 140h14l9 -21 8 33 12 -23 7 11h30"/>
 ${seq(4, (j) => round(35 + 21 * j, 164, 10, 5, j % 2 ? '#ff8b76' : '#61e4ca'))}
 ${round(0, 211, 45, 152, '#555070')}${seq(6, (j) => round(7, 222 + j * 17, 29, 6, '#151c33'))}
 <path d="M190 -10Q112 148 -24 9M141 -12Q93 111 0 58" stroke-width="7" fill="none"/>
 </g>`,
 )}
 ${round(-10, 350, 1220, 55, '#1b213a')}${round(-10, 362, 1220, 26, '#454e6c')}
 </g>
 ${seq(8, (i) => round(43 + i * 151, 370, 75, 5, '#71e4ef'))}
 ${round(0, 400, 1200, 169, 'url(#floor)')}
 <g stroke="#191d35" stroke-width="3" fill="none">${seq(12, (i) => `<path d="M${i * 125 - 65} 402l${(i - 5) * 42} 160"/>`)}
 <path d="M0 427H1200M0 484H1200M0 557H1200"/></g>
 ${seq(9, (i) => round(25 + i * 144, 490, 43, 4, '#586189'))}
 <ellipse cx="600" cy="471" rx="387" ry="60" fill="#202443" stroke="#676398" stroke-width="4"/><ellipse cx="600" cy="471" rx="363" ry="52" stroke="#54587e" stroke-width="2" fill="none"/>`
  } else if (n === 1) {
    art = `<defs>${gradient('sky', '#121733', '#356874', '#84e6bb')}${gradient('floor', '#275266', '#15253e')}</defs>
 ${round(0, 0, 1200, 420, 'url(#sky)')}${stars}${point(560, 148, 88, '#b3ffcb')}${point(529, 137, 19, '#95edbf')}${point(572, 111, 12, '#95edbf')}
 ${seq(3, (i) => seq(14, (j) => `<path fill="${['#418589', '#295267', '#1e384f'][i]}" d="M${j * 104 - 130} 410l122 -${rand(128) + 163 - i * 46} 156 275Z"/>`))}
 ${seq(
   2,
   (i) => `<g transform="translate(${i * 1200} 0) scale(${i ? -1 : 1} 1)">
 <path d="M0 460Q150 282 102 78L290 -8H0Z" fill="#181932"/><path d="M107 386Q156 235 151 167Q161 97 394 -16L271 -8Q123 77 103 134Z" fill="#24354b"/>
 ${seq(9, (j) => {
   let h = 68 + rand(105)
   return (
     `<path d="M${180 + j * 36} -10q-42 ${h} 0 ${h}" stroke="#162b40" stroke-width="4" fill="none"/>` +
     point(180 + j * 36, h - 10, 4 + rand(7), j % 3 ? '#8ff6cc' : '#ffe68b')
   )
 })}
 ${seq(9, (j) => point(55 * j, -6, 32 + rand(50), '#17243a'))}
 ${seq(8, (j) => group(j * 67, 400, sprig(['#0b3347', '#226064'], rand(120) + 42)))}
 </g>`,
 )}
 ${round(0, 394, 1200, 170, 'url(#floor)')}
 ${seq(54, (j) => `<ellipse cx="${rand(1200)}" cy="${399 + rand(161)}" rx="${rand(60) + 4}" ry="${rand(9) + 2}" fill="${j % 2 ? '#397071' : '#173e54'}"/>`)}
 ${seq(2, (i) => group(95 + i * 989, 575, sprig(['#21334c', '#141f39'], 153)))}
 <g class="drift">${seq(39, (i) => point(rand(1160), rand(310) + 83, rand(2.4) + 1, '#edff95'))}</g>`
  } else if (n === 3) {
    art = `<defs>${gradient('sky', '#211c33', '#3d2d4a', '#7c4c57')}${gradient('floor', '#594e61', '#2c2638')}</defs>
 ${round(0, 0, 1200, 410, 'url(#sky)')}
 ${seq(6, (i) => round(60 + i * 190, 28, 120, 180, '#2a223b', 10) + round(76 + i * 190, 44, 88, 120, '#181427', 6))}
 ${seq(8, (i) => round(40 + i * 150, 240, 110, 14, '#8c6e73', 4))}
 ${seq(5, (i) => group(140 + i * 225, 90, point(0, 0, 22, '#ffbc6b') + point(0, 0, 10, '#fff5c4')))}
 ${round(0, 352, 1200, 48, '#282135', 0)}${seq(12, (i) => round(20 + i * 100, 366, 62, 6, '#f7a454'))}
 ${round(0, 400, 1200, 169, 'url(#floor)')}
 <g stroke="#1b1626" stroke-width="3" fill="none">${seq(12, (i) => `<path d="M${i * 125 - 65} 402l${(i - 5) * 40} 160"/>`)}<path d="M0 440H1200M0 505H1200"/></g>`
  } else if (n === 4) {
    art = `<defs>${gradient('sky', '#102738', '#1e5c6b', '#7be3be')}${gradient('floor', '#3f6e5c', '#1e3c38')}</defs>
 ${round(0, 0, 1200, 410, 'url(#sky)')}<g opacity=".7">${stars}</g>
 <path d="M30 405 Q600 -180 1170 405" fill="none" stroke="#a6f5e8" stroke-width="8" opacity=".5"/>
 <path d="M160 405 Q600 -80 1040 405" fill="none" stroke="#85e3d8" stroke-width="4" opacity=".35"/>
 ${seq(9, (i) => `<path d="M${120 + i * 120} 405 L600 48" stroke="#9ef2e5" stroke-width="2" opacity=".2"/>`)}
 ${seq(14, (i) => group(55 + i * 84, 408, sprig(['#237864', '#58c996'], 95 + rand(95))))}
 ${round(0, 396, 1200, 170, 'url(#floor)')}
 <ellipse cx="600" cy="480" rx="340" ry="52" fill="#2b544c" stroke="#76dbb6" stroke-width="3"/>
 <g class="drift">${seq(28, () => point(rand(1160), 90 + rand(290), rand(2.6) + 1, '#d8ff96'))}</g>`
  } else if (n === 5) {
    art = `<defs>${gradient('sky', '#14172b', '#272a47', '#4a3d5e')}${gradient('floor', '#4e485c', '#262336')}</defs>
 ${round(0, 0, 1200, 410, 'url(#sky)')}
 ${round(370, 46, 460, 220, '#101933', 18)}${round(384, 60, 432, 192, '#17284a', 12)}
 <g opacity=".85">${point(520, 130, 34, '#ffe9a8')}${point(532, 122, 28, '#17284a')}</g>
 ${seq(10, (i) => round(40 + i * 116, 290, 96, 12, '#7d6b8a', 4))}
 ${seq(6, (i) => round(70 + i * 186, 302, 52, 56, i % 2 ? '#e88b72' : '#6cc8bd', 8))}
 ${round(0, 356, 1200, 44, '#242038', 0)}${seq(10, (i) => round(24 + i * 120, 368, 76, 5, '#ffd485'))}
 ${round(0, 400, 1200, 169, 'url(#floor)')}
 <g stroke="#1b1829" stroke-width="2" fill="none">${seq(16, (i) => `<path d="M${i * 85 - 40} 400l${(i - 7) * 26} 165"/>`)}<path d="M0 445H1200M0 498H1200"/></g>`
  } else {
    art = `<defs>${gradient('sky', '#228aaf', '#15527c', '#122c54', '#201f45')}${gradient('floor', '#655781', '#322f52')}</defs>
 ${round(0, 0, 1200, 560, 'url(#sky)')}
 ${seq(9, (i) => `<path d="M${i * 164} 0h${rand(95)}l-210 421h-127Z" fill="#81ffed" opacity=".075"/>`)}
 <g class="fish">${seq(13, (i) => group(80 + rand(634), 94 + rand(180), '<path d="M0 0Q15 -16 36 -2L45 -11V11L36 2Q17 17 0 0" fill="#102f54"/>' + point(9, -1, 1.8, '#75e4ef'), rand(1.3) + 0.45))}</g>
 <g class="drift" fill="none" stroke="#91f3ff" opacity=".6">${seq(64, (i) => point(rand(1200), rand(414), rand(6) + 1, 'none'))}</g>
 ${seq(20, (i) => group(61 * i, 436, sprig(['#174164', '#193252'], rand(196) + 64)))}
 <path d="M0 363Q211 435 418 401T823 398T1200 356V560H0Z" fill="url(#floor)"/>
 ${seq(120, (i) => point(rand(1200), 420 + rand(140), rand(4), '#262444'))}
 ${seq(2, (i) => group(i * 1040 + 75, 488, sprig(['#ba4d85', '#ff837c'], 212) + sprig(['#3ed6bc', '#17a5ab'], 114)))}
 `
  }
  return `<svg class="scenery" viewBox="0 0 1200 560" preserveAspectRatio="none">${art}</svg>`
}
function prop(n, on = false, config) {
  const a = on ? '#ff799d' : '#92fa6b',
    dark = '#293350',
    steel = '#656b8b',
    screen = '#10243c'
  const bars = seq(7, (i) =>
    round(42 + i * 11, 61 - ((i * 7) % 25), 7, 8 + ((i * 7) % 25), on ? '#ff7b99' : '#50ffcd', 2),
  )
  const parts = [
    `${round(33, 16, 94, 119, screen, 26)}${round(43, 27, 74, 96, on ? '#713868' : '#176564', 13)}
 <path d="M44 62 Q64 54 84 63 T116 59V119H44Z" fill="${a}" opacity=".72"/>
 <g class="drift">${point(78, 74, 25, '#effbab')}${point(on ? 87 : 74, 73, 13, screen)}${point(80, 68, 4, '#fff')}${point(103, 45, 5, a)}${point(59, 89, 6, a)}</g>
 ${round(26, 9, 108, 22, steel)}${round(26, 118, 108, 28, dark)}${round(56, 126, 48, 9, a)}<path d="M53 39v43" stroke="white" opacity=".5" stroke-width="6"/>`,
    `${round(18, 16, 124, 83, steel, 13)}${round(29, 25, 102, 57, screen, 9)}
 <g stroke="none">${on ? '<path d="M41 42l21 6 -21 7m55 -13 21 6 -21 7" stroke="#fd9" stroke-width="5"/><path d="M70 56q12 19 24 0Z" fill="#ff7497"/>' : bars}</g>
 <path d="M18 94H142L156 128V146H4V128Z" fill="${dark}"/>
 <path d="M18 94H142L156 128H4Z" fill="${steel}"/>${round(23, 105, 68, 12, screen)}${point(116, 109, 9, a)}${point(137, 109, 6, '#ffd265')}`,
    seq(3, (i) =>
      group(
        [89, 38, 120][i],
        [147, 149, 150][i],
        `<path d="M-19 0Q-5 -54 -14 -75H17Q5 -38 21 0Z" fill="#bdeade"/>
 <path d="M-61 -67Q-54 -128 0 -134Q44 -135 62 -71Q47 -53 -61 -67Z" fill="${on ? '#fa868e' : ['#a775ff', '#f993ce', '#40dac7'][i]}"/>
 ${point(-24, -103, 10, '#fffac9')}${point(15, -90, 8, '#fffac9')}${point(6, -118, 5, '#fffac9')}<path d="M-48 -72h94" stroke="#fff499" stroke-width="6"/>`,
        [1, 0.55, 0.42][i],
      ),
    ),
    `${group(80, 150, sprig(['#1a8b86', '#60c988'], 74))}
 <path d="M80 143Q93 100 74 68" stroke="#20917b" stroke-width="11"/>
 ${group(78, 60, seq(9, (i) => `<ellipse rx="18" ry="36" transform="rotate(${40 * i}) translate(0 -23)" fill="${on ? '#ffb95a' : '#fe759e'}"/>`) + point(0, 0, 29, '#ffe381') + point(3, 0, 15, screen) + point(9, -5, 4, 'white'))}`,
    `<g class="drift" stroke="#5b427b">${seq(5, (i) => `<path d="M${42 + i * 19} 79q-22 20 0 42l-4 14" stroke="#f59ad5" stroke-width="8" fill="none"/>`)}
 <path d="M21 86Q21 17 80 14Q135 15 139 86Q123 102 109 88Q93 110 75 89Q59 110 45 89Q28 99 21 86" fill="${on ? '#5dfcef' : '#da83fa'}"/>
 ${point(57, 62, 7, screen)}${point(99, 62, 7, screen)}${point(58, 38, 9, '#ffd6f2')}<path d="M68 72q8 11 17 0" fill="none"/></g>`,
    `${round(19, on ? 29 : 66, 122, 52, '#d38445', 19)}${on ? seq(10, (i) => point(31 + i * 10, 86 - ((i * 17) % 28), 12, '#ffec70')) : ''}
 ${round(13, 93, 134, 54, '#ac593a')}${round(9, 88, 142, 14, '#ffc554')}${round(67, 94, 27, 26, '#ffda67')}${point(81, 106, 4, screen)}`,
    `${round(11, 63, 138, 69, '#704f92', 22)}${round(21, 101, 118, 34, on ? '#ffb39e' : '#ff8297', 12)}
 ${round(3, 93, 26, 52, '#986dba', 12)}${round(131, 93, 26, 52, '#986dba', 12)}
 ${round(47, 76, 45, 30, '#ffcf6e', 10)}`,
    `<path d="M48 143H113L95 122H67Z" fill="${steel}"/><path d="M79 127V55" stroke-width="10"/>
 <path d="M23 77L50 21H110L138 77Z" fill="${on ? '#79628a' : '#ffc45c'}"/>${point(80, 77, 13, on ? '#baa8dd' : '#fff893')}`,
    group(80, 104, sprig(on ? ['#c86cb9', '#f98eaf'] : ['#36b891', '#8cec85'], 99)) +
      `<path d="M34 88H126L112 148H48Z" fill="#e48063"/>${round(29, 86, 102, 16, '#ffb16b')}`,
    `${round(24, 7, 112, 139, '#7c57c5')}${round(33, 13, 94, 17, '#fa9885')}${round(36, 37, 88, 56, screen)}
 ${on ? point(80, 64, 18, '#ffdd7c') : bars}${round(16, 93, 128, 26, '#c294fe')}${point(51, 104, 10, '#f85e95')}${point(113, 104, 6, a)}`,
    `${point(80, 100, 47, on ? '#ff9781' : '#ffd350')}<path d="M34 100 Q75 76 126 100 M79 54Q40 108 79 146" fill="none"/>`,
    `${point(80, 105, 44, '#eaa45b')}${point(80, 99, 42, on ? '#9cfab5' : '#ff87ae')}${point(80, 99, 14, screen)}
 <path d="M57 83l3 5m29 -15 5 -2m-30 47 -5 2m46 -23 5 5" stroke="#fff7a4" stroke-width="5"/>`,
  ]
  return `<svg viewBox="0 0 160 160" stroke="#14132d" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">${n < 12 ? parts[n] : extras(n, on, config)}</svg>`
}
