'use strict'
const worlds = ['lab', 'grove', 'abyss', 'workshop', 'dome', 'nightKitchen', 'skyFlat', 'starship', 'scrapYard', 'alienHouse', 'polarBase', 'spaceMotel', 'reefHome', 'moonDeck', 'paperOffice', 'turboGarage', 'honeyWood']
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
  'moonTree', 'moonPear', 'petBowl', 'podTable', 'petTower',
  'bookshelf', 'aquarium', 'coffee', 'synth', 'beanbag', 'jukebox', 'globe', 'skateboard',
  'dreamBed', 'mistBath', 'sockWash', 'floorBot', 'prism', 'swing', 'rift', 'molecule', 'twinVat', 'zeroG', 'timeLoop', 'beamPad', 'planBoard', 'keyMill', 'postBox', 'dialPod', 'paperPod', 'dayWheel', 'octo', 'triclops', 'puff', 'tinyRex', 'shellTown', 'sproutling', 'bubbleFish', 'crumb', 'microCity', 'thinkVend', 'filesPod', 'sleepClock',
  'apiary','honeyJar','circuitPup','copperSquirrel','honeyBear','nightOwl','bumble','webster','ribbonSnake','hugbug',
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
let sceneSerial = 0
function landscape(n, wide = false) {
  const id = 'view' + ++sceneSerial
  const paint = (key) => `url(#${id}${key})`
  let seed = 173 + n
  const rand = (m) => ((seed = (seed * 16807) % 2147483647) / 2147483647) * m
  const oval = (x, y, w, h, c) => `<ellipse cx="${x}" cy="${y}" rx="${w}" ry="${h}" fill="${c}"/>`
  if(n===16)return forestSky(wide,id,rand)
  if(n>=6 && n<worlds.length)return frontier(n,wide,id,rand)
  const colors = [
    ['#17153e', '#494d95', '#fe9b96', '#475078', '#21243d'],
    ['#102442', '#245472', '#63d9a1', '#24605f', '#122c42'],
    ['#2186af', '#104c76', '#151537', '#675383', '#2a2648'],
    ['#281c3b', '#854556', '#ffa854', '#6c4250', '#261e35'],
    ['#1a3254', '#268d90', '#fac989', '#377561', '#183b3d'],
    ['#131439', '#423c75', '#fc8e87', '#53485e', '#242039'],
  ][n]
  const sea = n === 2,
    garden = n === 4,
    wild = n === 1 || garden || sea,
    kitchen = n === 5,
    shop = n === 3
  const stroke = '#16172f'
  const band = (y, h, c) => round(0, y, 3000, h, c, 0)
  const drift = (name, art) => `<g class="env-${name}">${art}</g>`
  let art = `<defs>${gradient(id + 'sky', ...colors.slice(0, 3))}${gradient(id + 'floor', ...colors.slice(3))}${gradient(id + 'moon', '#ffdf9a', '#fb8177', '#9c4899')}${gradient(id + 'light', '#fff8ba66', '#fff8ba00')}</defs>${band(0, 410, paint('sky'))}`
  if (!sea) {
    art += seq(172, () => point(rand(3000), rand(320), rand(1.7) + 0.4, '#e6f9ff'))
    art += drift(
      'twinkle',
      seq(38, () =>
        group(rand(3000), rand(300), '<path d="M0 -6L1 -1L6 0L1 1L0 6L-1 1L-6 0L-1 -1Z" fill="#ffffdd"/>'),
      ),
    )
    art += '<g class="orbitDepth">' + group(
      1570,
      136,
      point(0, 0, 110, '#ffb79618') +
        point(0, 0, 89, paint('moon')) +
        `<g transform="rotate(-16)"><path d="M-78 -34Q0 -11 78 -34M-85 21Q0 41 85 21" fill="none" stroke="#ffe19955" stroke-width="12"/><path d="M-89 -10C-265 4 -90 51 84 19Q215 -6 89 -13Q184 0 56 10Q-164 23 -89 -10" fill="#ffeac1"/></g>` +
        point(-190, -46, 20, '#a2edda') +
        point(134, -74, 9, '#ffcb94'),
      kitchen ? 0.74 : 1,
    )+'</g>'
  }
  art += '<g class="skyView"/>'
  if (wild) {
    art += seq(
      21,
      (i) => `<path d="M${i * 151 + rand(70)} 0h${20 + rand(88)}l-190 394h-152Z" fill="#9bfff513"/>`,
    )
    art += seq(
      2,
      (j) =>
        `<path fill="${j ? '#11284377' : '#22315450'}" d="M-10 420` +
        seq(22, (i) => `L${i * 147} ${150 + rand(117) + j * 84}`) +
        'V420Z"/>',
    )
    art += '<g class="skyRain"/>'
    if (garden) {
      art += `<g fill="none" stroke="#c1fff563"><path d="M0 118Q1500 -60 3000 118M0 247Q1500 134 3000 247" stroke-width="5"/>${seq(11, (i) => `<path d="M${i * 320 - 100} 405Q${i * 287 + 60} 160 ${i * 242 + 290} -30" stroke-width="10"/>`)}</g>`
      for (const x of [490, 1280, 2120, 2720])
        art += group(
          x,
          0,
          `<path d="M0 0V139M0 97L-43 165H43L0 97" fill="none" stroke="#12374a" stroke-width="4"/>` +
            drift(
              'sway',
              group(
                0,
                169,
                sprig(['#258370', '#83e385'], 78) +
                  `<path d="M-47 -5H47L31 28H-31Z" fill="#ba6761" stroke="#272639" stroke-width="4"/>`,
              ),
            ),
        )
    } else if (!sea) {
      art += seq(12, (i) =>
        group(
          i * 271 - 20,
          0,
          `<path d="M-82 411Q15 140 -59 -22H58Q-2 187 90 417Z" fill="#18243c"/><path d="M-42 390Q24 121 -26 0" fill="none" stroke="#184353" stroke-width="12"/>` +
            point(0, -39, 139, '#12253a') +
            point(70, -40, 95, '#18334a') +
            seq(4, (j) =>
              group(
                j * 45 - 72,
                0,
                round(0, 0, 3, 118 - j * 21, '#43a38d') + point(1, 118 - j * 21, 7, '#aff992'),
              ),
            ),
          0.8 + rand(0.35),
        ),
      )
    } else {
      for (const x of [345, 1215, 2050, 2750])
        art += group(
          x,
          391,
          `<path d="M-134 24V-120A134 134 0 0 1 134 -120V24H74V-120A74 74 0 0 0 -74 -120V24Z" fill="#263859" stroke="#395078" stroke-width="8"/><path d="M-103 -120A103 103 0 0 1 103 -120" fill="none" stroke="#56a4ad" stroke-width="6" stroke-dasharray="10 13"/>`,
          0.62 + rand(0.52),
        )
      const fish = `<path d="M-31 0Q-16 -23 15 -4L32 -16L27 0L32 16L15 5Q-19 24 -31 0" fill="#103250"/>${point(-17, -2, 2, '#90fff6')}`
      art += drift(
        'shoal',
        seq(6, (i) =>
          group(
            75 + i * 565,
            80 + rand(110),
            seq(6, () => group(rand(216), rand(80), fish, 0.26 + rand(0.62))),
          ),
        ),
      )
      art += drift(
        'ray',
        group(
          1560,
          120,
          `<path d="M-138 -29Q-38 12 -23 -9Q0 -32 23 -9Q46 12 138 -29Q57 69 5 35Q20 118 91 122Q10 125 -5 35Q-57 69 -138 -29" fill="#122849"/>${point(-10, -5, 3, '#9bffe4')}${point(10, -5, 3, '#9bffe4')}`,
        ),
      )
    }
    art += seq(46, (i) =>
      group(i * 67, 416, sprig(sea ? ['#172847', '#174465'] : ['#174452', '#19565a'], 68 + rand(127))),
    )
    art += seq(16, (i) =>
      group(
        i * 198 + rand(92),
        406,
        drift(
          i % 2 ? 'sway' : 'swaySlow',
          sprig(sea ? ['#218d99', '#395182'] : ['#247d6b', '#35b484'], 120 + rand(130)),
        ) +
          seq(4, (j) =>
            group(
              rand(112) - 56,
              0,
              round(-5, -66, 10, 66, sea ? '#bb6f9e' : '#8bcf9f') +
                oval(0, -67, 22, 14, (sea ? ['#f78197', '#bf87ff'] : ['#ffb36b', '#73fabb'])[j % 2]) +
                point(6, -72, 4, '#fff6b8'),
              0.45 + rand(1.1),
            ),
          ),
      ),
    )
    art += drift(
      'motes',
      seq(94, () =>
        group(
          rand(3000),
          110 + rand(321),
          sea
            ? `<circle r="${rand(5) + 2}" fill="#b0ffff13" stroke="#bbffff88"/>`
            : point(0, 0, rand(2.4) + 1, '#eaff90'),
        ),
      ),
    )
  } else {
    art += seq(2, (k) =>
      seq(68, (i) => {
        const h = 65 + rand(118) - k * 54
        return group(
          i * 45,
          351 - h,
          round(0, 0, 48, h + 71, k ? '#212645' : '#474275') +
            round(22, -24, 2, 33, stroke) +
            point(23, -24, 2, '#ff9282') +
            seq(Math.floor(h / 20), (j) =>
              round(6, j * 17 + 10, rand(24) + 4, 4, ['#faaf89', '#89cbeb', '#745a9b'][i % 3]),
            ),
        )
      }),
    )
    art += drift(
      'ship',
      group(
        1240,
        127,
        round(0, -13, 64, 23, '#2b2d53', 12) +
          round(19, -22, 27, 17, '#91e1da', 9) +
          round(-21, -6, 26, 6, '#ffd582'),
      ),
    )
    art += '<g class="skyRain"/>' +
      band(0, 26, stroke) +
      band(22, 11, kitchen ? '#966172' : '#535275') +
      band(337, 70, stroke) +
      band(343, 11, '#775f80')
    for (const x of [5, 595, 1080, 1920, 2405, 2995])
      art += group(
        x,
        0,
        `<path fill="${stroke}" d="M-86 0H86L27 84V270L94 343H-94L-27 270V84Z"/>` +
          round(-17, 28, 34, 292, '#484266', 14) +
          round(-5, 104, 10, 99, shop ? '#f19656' : '#78ceca'),
      )
    for (const x of [268, 835, 1180, 1820, 2165, 2732]) {
      art += group(
        x,
        0,
        round(-3, 0, 6, 74, stroke) +
          oval(0, 87, 28, 9, '#ffe990') +
          `<path d="M-35 88Q0 10 35 88Z" fill="${kitchen ? '#bd575b' : '#343356'}" stroke="${stroke}" stroke-width="4"/><path d="M-24 89L-120 367H120L24 89Z" fill="${paint('light')}"/>`,
      )
      if (kitchen) {
        art += group(
          x,
          272,
          round(-112, -10, 224, 13, '#845671') +
            seq(5, (j) =>
              group(
                -96 + j * 41,
                -11,
                round(
                  0,
                  -34 - (j % 2) * 14,
                  28,
                  34 + (j % 2) * 14,
                  ['#ec9884', '#92cbd3', '#ebbb72'][j % 3],
                  7,
                ) +
                  round(-2, -39 - (j % 2) * 14, 32, 8, stroke) +
                  point(14, -17, 6, '#fff1c1'),
              ),
            ) +
            round(-111, 14, 222, 69, '#583b56') +
            round(-102, 28, 204, 44, '#82546c') +
            round(-28, 35, 56, 6, '#efb578'),
        )
      } else if (shop) {
        art += group(
          x,
          190,
          drift(
            'spin',
            point(0, 0, 49, '#985854') +
              seq(12, (i) => `<g transform="rotate(${30 * i})">${round(-10, -61, 20, 19, '#985854')}</g>`) +
              point(0, 0, 25, stroke) +
              point(0, 0, 12, '#ffc471'),
          ),
        )
      } else {
        art += group(
          x - 80,
          280,
          round(-10, -8, 180, 13, '#42396b') +
            seq(4, (j) =>
              group(
                42 * j,
                0,
                round(0, -65, 30, 58, '#273452', 15) +
                  round(4, -52, 22, 37, ['#63d9c4', '#bb79d9', '#efa274'][j % 3], 12) +
                  point(15, -37, 6, '#e8ebae') +
                  point(15, -36, 3, stroke),
              ),
            ),
        )
      }
    }
    if (kitchen)
      art += group(
        1510,
        340,
        round(-98, -7, 196, 10, '#876085') +
          round(-39, -38, 76, 34, '#bd5956', 13) +
          round(-49, -45, 96, 10, '#ffd09d') +
          drift(
            'steam',
            `<path d="M-22 -50q22 -16 0 -38t0 -33M14 -51q22 -18 0 -34t0 -41" fill="none" stroke="#ffe9d0aa" stroke-width="6"/>`,
          ),
      )
    art += seq(24, (i) => round(i * 125 + 29, 375, 67, 5, shop ? '#ff9b56' : '#84d9e7'))
  }
  art += band(400, 161, paint('floor'))
  if (wild) {
    art += seq(160, () => oval(rand(3000), 404 + rand(156), rand(23) + 2, rand(4) + 1, '#10142733'))
    art += seq(21, (i) =>
      group(
        i * 146,
        408 + rand(24),
        sprig(sea ? ['#4498a3', '#885480'] : ['#296554', '#437a63'], 37 + rand(49)),
      ),
    )
  } else {
    art += `<g stroke="#19162e88" stroke-width="3" fill="none">${seq(27, (i) => `<path d="M${i * 116} 400l${(i - 13) * 25} 161"/>`)}<path d="M0 437H3000M0 497H3000"/></g>`
  }
  return `<svg class="scenery" aria-hidden="true" viewBox="${wide ? '0 0 3000' : '900 0 1200'} 560" preserveAspectRatio="none">${art}</svg>`
}
function prop(n, on = false, config) {
  const wrap = art => `<svg viewBox="0 0 160 160" stroke="#14132d" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">${art}</svg>`
  if(n>=12)return wrap(extras(n,on,config))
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
  return wrap(parts[n])
}
