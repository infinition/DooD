'use strict'
const colors = [
  '#a1f944',
  '#ff608b',
  '#37e1ef',
  '#ffc44c',
  '#af88ff',
  '#f38c4a',
  '#fa8bd9',
  '#62fcd3',
  '#b2caff',
  '#fe6653',
]
const forms = [
  'M36 126 Q26 53 89 47 C141 37 170 83 165 136 Q165 171 137 166 Q102 178 65 168 Q23 174 36 126Z',
  'M39 133 C48 111 47 26 105 36 C158 40 136 89 165 130 C193 184 9 190 39 133Z',
  'M39 154 L22 135 33 120 17 89 39 90 33 52 67 65 84 32 107 53 138 33 137 66 174 53 160 91 184 109 162 122 174 154 141 151 126 176 106 164 72 176 61 155Z',
  'M39 174 Q30 138 37 90 C44 19 161 17 166 100 L169 170 Q154 149 137 165 T102 164 T70 165 Q49 151 39 174Z',
  'M34 97 Q2 8 65 59 Q99 42 129 58 Q191 8 163 97 C193 202 4 200 34 97Z',
  'M33 124 Q26 95 46 72 Q32 35 71 52 Q110 14 128 52 Q180 41 160 84 C204 138 148 196 111 166 Q83 187 62 160 Q12 169 33 124Z',
  'M28 105 Q22 63 55 58 L146 52 Q179 52 174 93 L170 142 Q167 170 130 170 L66 166 Q28 166 28 139Z',
]
forms.push(
  'M50 72Q44 29 94 29Q147 24 152 67L142 105Q137 127 104 127Q68 129 59 101Z',
  'M52 68Q49 22 107 29Q146 24 151 71Q152 103 131 115L108 131Q54 118 52 68Z',
)
const hats = [
  'sprout', 'wizard', 'phones', 'screws', 'horns', 'crown', 'bare', 'visorCap', 'halo',
  'beanie', 'glasses', 'shades', 'beret', 'astroHelmet', 'bunnyEars', 'chefHat',
]
const hairStyles = [
  'hairNone', 'hairSpiky', 'hairBob', 'hairCurly', 'hairMohawk', 'hairBuns', 'hairWave', 'hairTuft',
]
const eyeTypes = [
  'goggle', 'bored', 'visor', 'cyclops', 'triple', 'squint',
  'starry', 'anime', 'catEyes', 'cyber', 'sleepy',
]
const mouths = ['fang', 'smirk', 'teeth', 'wow', 'grin']
const backs = [
  'plain', 'bat', 'fins', 'orbit', 'jetpack', 'cape',
  'fairyWings', 'backpack', 'mechArms', 'starAura', 'shell',
]
const moods = ['curious', 'grumpy', 'speedy', 'dreamy']
const starters = [
  [0, 0, 0, 0, 0, 0, 0],
  [1, 1, 1, 1, 1, 1, 1],
  [2, 2, 2, 2, 2, 0, 2],
  [3, 4, 3, 3, 5, 3, 0],
  [4, 3, 4, 4, 4, 1, 3],
  [7, 5, 5, 0, 6, 2, 2],
  [3, 7, 0, 1, 6, 0, 0],
  [7, 8, 1, 4, 6, 0, 1],
]
function starter(n, lang = state.lang) {
  const name = locales[lang]['starter' + n]
  const [color, form, eyes, mouth, hat, back, mood] = starters[n]
  return { name, color, form, eyes, mouth, hat, hair: 0, back, mood, room: n % 3, items: [], draw: [], sleep: false }
}
const seq = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('')
let uid = 0

function pairArt(fn) {
  return fn(1) + '<g transform="translate(200 0) scale(-1 1)">' + fn(-1) + '</g>'
}
function wingArtwork(index, c) {
  const raw = [
    '',
    '<path fill="#9253bb" d="M56 110 Q26 56 5 72 Q16 89 5 124 Q31 111 40 144Z"/><path d="M47 125 Q32 91 18 89" fill="none"/>',
    `<path fill="${c}" d="M46 96 Q-10 34 20 106 Q-8 92 39 139Z"/>`,
    '<ellipse cx="100" cy="111" rx="97" ry="25" transform="rotate(-25 100 111)" fill="none" stroke="#ffe879" stroke-width="4"/><circle cx="18" cy="153" r="10" fill="#ff9564"/>',
    '<rect x="26" y="92" width="22" height="52" rx="10" fill="#8a96b3"/><path d="M31 144l6 18 6-18Z" fill="#64f9ff" stroke="none"/>',
    '<path fill="#d44e78" d="M52 104 Q16 126 12 178 Q58 170 100 176 Q142 170 188 178 Q184 126 148 104Z"/>',
    '<path fill="#88f7ff" fill-opacity=".72" d="M54 102 Q8 54 10 92 Q24 108 16 136 Q38 144 54 122Z"/><path d="M46 108 Q26 92 18 96" fill="none" stroke="#fff" stroke-width="3"/>',
    '<rect x="44" y="88" width="112" height="72" rx="22" fill="#e87948"/><rect x="64" y="114" width="72" height="32" rx="10" fill="#ffb86c"/><path d="M72 126h56" stroke="#78351c" stroke-width="4"/>',
    '<path d="M52 114 Q18 96 14 68" fill="none" stroke="#8d99b8" stroke-width="11"/><path d="M14 68 L4 58 M14 68 L24 56" fill="none" stroke="#64f9ff" stroke-width="5"/><circle cx="14" cy="68" r="6" fill="#ff6b8b"/>',
    '<g stroke="none"><path fill="#ffe875" d="M22 68l5 10 11 2-8 8 2 11-10-5-10 5 2-11-8-8 11-2Z"/><path fill="#6ef3ff" d="M174 56l4 8 9 1-6 6 1 9-8-4-8 4 1-9-6-6 9-1Z"/><circle cx="176" cy="136" r="7" fill="#ff9ed2"/><circle cx="24" cy="144" r="6" fill="#a1f944"/></g>',
    '<ellipse cx="100" cy="122" rx="68" ry="52" fill="#46a377"/><path d="M100 72 L126 96 L126 140 L100 162 L74 140 L74 96 Z" fill="#63d19a" stroke-width="4"/><path d="M74 96 L44 92 M126 96 L156 92 M74 140 L48 148 M126 140 L152 148" fill="none" stroke-width="4"/>',
  ][index]
  return [3, 5, 7, 9, 10].includes(index) || !raw ? raw : pairArt(() => raw)
}
function hairArtwork(index, b, ink = '#121128') {
  const hc = inkColor(b?.hairColor, ['#3a2d6b', '#ff6e9c', '#ffb648', '#42d9c8', '#a1f944', '#635994', '#ff7b54', '#c084fc'][index % 8])
  const styles = [
    '',
    `<path fill="${hc}" d="M46 66 L36 38 L62 48 L72 16 L96 42 L118 14 L126 44 L158 34 L152 66 Q128 52 100 56 Q72 52 46 66Z"/>`,
    `<path fill="${hc}" d="M36 96 Q32 32 100 26 Q168 32 164 96 L152 94 Q148 56 100 52 Q52 56 48 94Z"/>`,
    `<g fill="${hc}"><circle cx="60" cy="52" r="22"/><circle cx="88" cy="38" r="24"/><circle cx="118" cy="39" r="23"/><circle cx="142" cy="54" r="21"/><circle cx="100" cy="52" r="22"/></g>`,
    `<path fill="${hc}" d="M84 56 Q76 16 100 6 Q124 16 116 56 Q100 46 84 56Z"/><path d="M94 22 Q100 32 106 22" fill="none" stroke="#fff" stroke-width="3" opacity=".6"/>`,
    `<g fill="${hc}"><circle cx="52" cy="40" r="20"/><circle cx="148" cy="40" r="20"/><path d="M48 64 Q100 32 152 64 Q124 50 100 54 Q76 50 48 64Z"/></g>`,
    `<path fill="${hc}" d="M48 66 Q44 26 98 24 Q146 22 156 54 Q134 38 112 52 Q92 38 66 56 Q56 60 48 66Z"/>`,
    `<path fill="${hc}" d="M84 54 Q76 24 98 20 Q92 36 114 26 Q122 40 112 54 Q100 48 84 54Z"/>`,
  ]
  return styles[index] || ''
}
function hatArtwork(index, c) {
  return [
    `<path fill="none" d="M98 53 Q109 30 88 21"/><circle cx="86" cy="19" r="12" fill="${c}"/><circle cx="82" cy="15" r="4" fill="white" stroke="none"/>`,
    '<path fill="#7455dc" d="M46 62 Q71 48 81 20 Q101 1 124 17 L109 26 Q122 51 149 59 Q143 72 46 62Z"/><path d="M76 45 L123 44 131 54 68 55Z" fill="#ffab49"/><path d="M92 25l4 4 6 1-5 4-1 6-4-5-6 1 3-5-2-5Z" fill="#fff49c" stroke="none"/>',
    '<path d="M32 100 C10 4 172 3 168 100" fill="none" stroke-width="14"/><path d="M32 100 C10 4 172 3 168 100" fill="none" stroke-width="5" stroke="#7166af"/>' +
      pairArt(
        () =>
          '<rect x="14" y="85" width="26" height="48" rx="11" fill="#504675"/><path d="M22 98v19" stroke="#ffd854"/>',
      ),
    pairArt(
      () =>
        '<path d="M51 71L31 48 39 40 60 61" fill="#a0abc9"/><rect transform="rotate(-40 32 42)" x="18" y="36" width="27" height="11" rx="4" fill="#b0bdd9"/>',
    ),
    pairArt(() => '<path d="M45 73 Q21 63 34 23 Q41 48 69 55Z" fill="#ffce69"/>'),
    '<path d="M75 55L63 19 86 31 98 7 110 31 135 17 125 55Z" fill="#ffcf44"/><circle cx="99" cy="39" r="6" fill="#e84f85"/>',
    '',
    '<path fill="#3b7ae8" d="M50 56 Q100 18 150 56 Z"/><path fill="#274ea8" d="M46 56 Q105 44 166 59 Q114 70 46 56Z"/>',
    '<ellipse cx="100" cy="24" rx="44" ry="11" fill="none" stroke="#ffe57a" stroke-width="7"/>',
    '<circle cx="100" cy="14" r="11" fill="#ff8ba7"/><path fill="#f25f7c" d="M50 56 Q56 16 100 16 Q144 16 150 56Z"/><rect x="46" y="46" width="108" height="16" rx="7" fill="#ffd166"/>',
    '<g fill="#d9f6ff" fill-opacity=".28" stroke-width="5"><circle cx="72" cy="98" r="24"/><circle cx="128" cy="98" r="24"/><path d="M96 98h8M48 96l-10-4M152 96l10-4" fill="none"/></g>',
    '<g><path fill="#141626" d="M36 80 H94 L88 112 Q64 118 42 108 Z M106 80 H164 L158 108 Q136 118 112 112 Z"/><path d="M94 86h12" fill="none" stroke-width="6"/><path d="M48 88 L64 102 M118 88 L134 102" stroke="#a1f944" stroke-width="4"/></g>',
    '<path fill="#e04f72" d="M44 54 Q40 20 104 22 Q156 24 152 50 Q108 62 44 54Z"/><path d="M100 22 L106 10" fill="none" stroke-width="5"/>',
    '<circle cx="100" cy="96" r="78" fill="#8ff3ff" fill-opacity=".16" stroke="#d4f7ff" stroke-width="5"/><path d="M54 52 Q76 32 108 34" fill="none" stroke="#fff" stroke-width="6" opacity=".65"/>',
    pairArt(() => '<path fill="#ffd9ec" d="M68 54 Q52 8 74 6 Q92 10 84 54Z"/><path fill="#ff8cb8" stroke="none" d="M71 48 Q62 20 74 16 Q82 20 79 48Z"/>'),
    '<path fill="#ffffff" d="M56 58 Q38 40 54 24 Q68 8 88 18 Q100 4 112 18 Q132 8 146 24 Q162 40 144 58Z"/><rect x="58" y="50" width="84" height="14" rx="4" fill="#e9edf5"/>',
  ][index]
}
function eyeDot(x, y, r, iris, ink) {
  return `<g transform="translate(${x} ${y})"><circle r="${r}" fill="#fffee9"/><g class="pupil" stroke="none"><path fill="${inkColor(iris, ink)}" d="M-6 2 L-5 -3 -1 -6 4 -5 7 -1 5 5 0 7 -5 6Z"/><circle cx="-2" cy="-2" r="1.7" fill="white"/></g></g>`
}
function eyesArtwork(index, b, ink = '#121128', withRig = true) {
  const wrap = (slot, art) => (withRig ? rigPart(b, slot, `<g class="eyeLid">${art}</g>`) : art)
  const dual = (str) =>
    wrap('leftEye', str) +
    wrap('rightEye', '<g transform="translate(200 0) scale(-1 1)">' + str + '</g>')
  return [
    wrap('leftEye', eyeDot(73, 98, 27, b.iris, ink)) + wrap('rightEye', eyeDot(127, 96, 26, b.iris, ink)),
    dual(
      `<path d="M45 95A27 27 0 0 0 99 95Z" fill="#fff8d8"/><circle class="pupil" cx="77" cy="102" r="5" fill="${inkColor(b.iris, ink)}"/><path d="M47 86L92 91" stroke-width="3"/>`,
    ),
    `<rect x="40" y="75" width="120" height="46" rx="20" fill="#201d40"/><path d="M51 92 Q52 81 71 81" fill="none" stroke="#55527a"/><g class="pupil" stroke="${inkColor(b.iris, '#65ffff')}" stroke-width="7"><path d="M77 91v15m45-15v15"/></g>`,
    eyeDot(100, 96, 36, b.iris, ink),
    wrap('leftEye', eyeDot(62, 107, 19, b.iris, ink)) +
      wrap('middleEye', eyeDot(100, 87, 24, b.iris, ink)) +
      wrap('rightEye', eyeDot(138, 107, 19, b.iris, ink)),
    dual(
      `<path d="M49 85L95 99 Q78 137 49 99Z" fill="#fffddd"/><circle class="pupil" cx="78" cy="104" r="5" fill="${inkColor(b.iris, ink)}"/>`,
    ),
    dual(
      `<circle cx="73" cy="98" r="24" fill="#1b1838"/><g class="pupil" stroke="none"><path fill="${inkColor(b.iris, '#ffe86b')}" d="M73 82l4 11 12 1-9 7 3 11-10-6-10 6 3-11-9-7 12-1Z"/><circle cx="67" cy="90" r="3" fill="#fff"/></g>`,
    ),
    dual(
      `<ellipse cx="73" cy="98" rx="22" ry="26" fill="#ffffff"/><g class="pupil" stroke="none"><ellipse cx="75" cy="100" rx="12" ry="15" fill="${inkColor(b.iris, '#3e2d7d')}"/><circle cx="71" cy="93" r="5" fill="#fff"/><circle cx="80" cy="106" r="2.5" fill="#fff"/></g><path d="M50 84 Q72 68 95 82" fill="none" stroke-width="4.5"/>`,
    ),
    dual(
      `<path d="M48 96 Q74 74 96 98 Q74 122 48 96Z" fill="#f9ff9e"/><g class="pupil" stroke="none"><ellipse cx="74" cy="97" rx="4.5" ry="13" fill="${inkColor(b.iris, ink)}"/><circle cx="72" cy="92" r="2" fill="#fff"/></g>`,
    ),
    wrap('leftEye', eyeDot(72, 98, 23, b.iris, ink)) +
      wrap(
        'rightEye',
        `<circle cx="128" cy="98" r="26" fill="#13253b" stroke="#64f9ff" stroke-width="4"/><g class="pupil"><circle cx="128" cy="98" r="10" fill="none" stroke="${inkColor(b.iris, '#a1f944')}" stroke-width="3"/><path d="M128 82v8m0 16v8m-16-16h8m16 0h8" stroke="${inkColor(b.iris, '#a1f944')}" stroke-width="2.5"/></g>`,
      ),
    dual(
      `<path d="M48 98 A25 22 0 0 0 98 98 Q73 90 48 98Z" fill="#fff8e0"/><circle class="pupil" cx="74" cy="104" r="5" fill="${inkColor(b.iris, ink)}"/><path d="M46 96 Q73 86 100 96" fill="none" stroke-width="4"/>`,
    ),
  ][index]
}
function mouthArtwork(index) {
  return [
    '<path d="M77 134Q103 142 122 133Q106 175 77 134Z"/><path d="M82 136l9 15 5-13m10 0 6 10 5-13" fill="white" stroke-width="2"/>',
    '<path d="M79 142 Q97 145 121 131M116 130l8 3" fill="none"/>',
    '<path d="M72 132L128 132Q101 174 72 132Z" fill="#fff"/><path d="M84 135l7 11 8-11 7 10 8-11" stroke-width="3"/>',
    '<ellipse cx="101" cy="142" rx="10" ry="11"/><path d="M97 146h7" stroke="#ff8597" stroke-width="4"/>',
    '<path d="M75 132Q102 151 128 131" fill="none"/>',
  ][index]
}
function builtinGlyph(kind, index, bot) {
  const c = colors[bot?.color ?? 0],
    ink = '#121128'
  const empty = '<circle cx="100" cy="100" r="36" fill="none" stroke="#858ba8" stroke-width="6" stroke-dasharray="8 8"/><path d="M75 125L125 75" stroke="#858ba8" stroke-width="6"/>'
  if (kind === 'bodyPiece') {
    const shape = forms[index]
    const human = index >= 7
    const suit = index === 7 ? '#548aff' : '#f25e61'
    const hair =
      index === 7
        ? '<path fill="#473a6e" d="M51 69L38 53L54 53L34 31L74 40L68 16L100 28Q149 7 162 47L143 68L129 43L97 53L84 41L61 53Z"/>'
        : '<path d="M69 42Q58 8 118 9Q85 22 149 18L118 41L91 36Z" fill="#ffb452"/>'
    const humanBody = `<path d="M85 107v16l-13 9L68 158Q102 167 133 158L126 130L111 122V105Z" fill="${suit}"/><path d="M84 118L100 142L116 119Z" fill="#fff"/>${point(48, 81, 12, c)}${point(151, 81, 12, c)}`
    return `<svg viewBox="10 8 180 182" fill="${ink}" stroke="${ink}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">${human ? humanBody : ''}<path d="${shape}" fill="${c}"/>${human ? hair : '<g stroke="none" fill="#fff" opacity=".35"><ellipse cx="68" cy="69" rx="10" ry="5" transform="rotate(-30 68 69)"/></g>'}</svg>`
  }
  if (kind === 'eyes')
    return `<svg viewBox="28 56 144 82" fill="${ink}" stroke="${ink}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">${eyesArtwork(index, bot || {}, ink, false)}</svg>`
  if (kind === 'mouth')
    return `<svg viewBox="62 122 76 54" fill="${ink}" stroke="${ink}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">${mouthArtwork(index)}</svg>`
  if (kind === 'hat') {
    const art = hatArtwork(index, c)
    const boxes = [
      '60 2 68 58',
      '38 -2 120 78',
      '6 2 188 136',
      '10 18 180 68',
      '14 14 172 68',
      '54 0 92 64',
      '40 40 120 120',
      '38 14 136 62',
      '46 4 108 42',
      '38 0 124 72',
      '30 68 140 60',
      '28 70 144 56',
      '34 6 130 62',
      '14 10 172 172',
      '34 0 132 64',
      '34 0 132 72',
    ]
    return `<svg viewBox="${boxes[index] || '4 -2 192 140'}" fill="${ink}" stroke="${ink}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">${art || empty}</svg>`
  }
  if (kind === 'hair') {
    const art = hairArtwork(index, bot || {}, ink)
    return `<svg viewBox="${art ? '24 2 152 104' : '40 40 120 120'}" fill="${ink}" stroke="${ink}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">${art || empty}</svg>`
  }
  if (kind === 'back') {
    const art = wingArtwork(index, c)
    return `<svg viewBox="${art ? '-14 38 228 146' : '40 40 120 120'}" fill="${ink}" stroke="${ink}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">${art || empty}</svg>`
  }
  return ''
}

function creature(b) {
  const id = 'paint' + ++uid,
    c = colors[b.color],
    ink = '#121128'
  const shape = b.draw?.length > 3 ? 'M' + b.draw.join(' L') + 'Z' : forms[b.form]
  const wing = wingArtwork(b.back, c)
  const hair = hairArtwork(b.hair || 0, b, ink)
  const hat = hatArtwork(b.hat, c)
  const eyes = eyesArtwork(b.eyes, b, ink, true)
  const mouth = mouthArtwork(b.mouth)
  return `<svg class="toon" data-shape="${b.form}"  viewBox="0 0 200 200" fill="${ink}" stroke="${ink}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">
 <defs><linearGradient id="${id}" x2=".3" y2="1"><stop stop-color="#fff" stop-opacity=".34"/><stop offset=".37" stop-color="#fff" stop-opacity="0"/><stop offset=".83" stop-color="#27114d" stop-opacity=".06"/><stop offset="1" stop-color="#261655" stop-opacity=".36"/></linearGradient></defs>
 ${bodyArt(b, c, shape, id, wing, hat, eyes, mouth, hair)}</svg>`
}
