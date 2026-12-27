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
const hats = ['sprout', 'wizard', 'phones', 'screws', 'horns', 'crown', 'bare', 'visorCap', 'halo']
const eyeTypes = ['goggle', 'bored', 'visor', 'cyclops', 'triple', 'squint']
const mouths = ['fang', 'smirk', 'teeth', 'wow', 'grin']
const backs = ['plain', 'bat', 'fins', 'orbit', 'jetpack', 'cape']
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
  return { name, color, form, eyes, mouth, hat, back, mood, room: n % 3, items: [], draw: [], sleep: false }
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
  ][index]
  return index === 3 || index === 5 || !raw ? raw : pairArt(() => raw)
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
  ][index]
}
function eyeDot(x, y, r, iris, ink) {
  return `<g transform="translate(${x} ${y})"><circle r="${r}" fill="#fffee9"/><g class="pupil" stroke="none"><path fill="${inkColor(iris, ink)}" d="M-6 2 L-5 -3 -1 -6 4 -5 7 -1 5 5 0 7 -5 6Z"/><circle cx="-2" cy="-2" r="1.7" fill="white"/></g></g>`
}
function eyesArtwork(index, b, ink = '#121128', withRig = true) {
  const wrap = (slot, art) => (withRig ? rigPart(b, slot, art) : art)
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
    ]
    return `<svg viewBox="${boxes[index] || '4 -2 192 140'}" fill="${ink}" stroke="${ink}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">${art || empty}</svg>`
  }
  if (kind === 'back') {
    const art = wingArtwork(index, c)
    return `<svg viewBox="${art ? '-14 38 228 136' : '40 40 120 120'}" fill="${ink}" stroke="${ink}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">${art || empty}</svg>`
  }
  return ''
}

function creature(b) {
  const id = 'paint' + ++uid,
    c = colors[b.color],
    ink = '#121128'
  const shape = b.draw?.length > 3 ? 'M' + b.draw.join(' L') + 'Z' : forms[b.form]
  const wing = wingArtwork(b.back, c)
  const hat = hatArtwork(b.hat, c)
  const eyes = eyesArtwork(b.eyes, b, ink, true)
  const mouth = mouthArtwork(b.mouth)
  return `<svg class="toon" data-shape="${b.form}"  viewBox="0 0 200 200" fill="${ink}" stroke="${ink}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">
 <defs><linearGradient id="${id}" x2=".3" y2="1"><stop stop-color="#fff" stop-opacity=".34"/><stop offset=".37" stop-color="#fff" stop-opacity="0"/><stop offset=".83" stop-color="#27114d" stop-opacity=".06"/><stop offset="1" stop-color="#261655" stop-opacity=".36"/></linearGradient></defs>
 ${bodyArt(b, c, shape, id, wing, hat, eyes, mouth)}</svg>`
}
