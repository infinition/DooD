'use strict'
// A common coordinate system keeps the specimen registered to the glass and hatch.
function chamber(bot) {
  const id = 'tank' + ++uid
  const dark = '#0a1121',
    steel = '#4c667b',
    edge = '#8ba3ad',
    light = '#69fee3'
  const tube = (path) =>
    [dark, steel, edge]
      .map((c, i) => `<path d="${path}" fill="none" stroke="${c}" stroke-width="${[26, 17, 5][i]}"/>`)
      .join('')
  const clampRail = seq(2, (i) =>
    group(
      i ? 344 : 41,
      0,
      round(-10, 80, 34, 270, dark, 15) +
        round(-4, 88, 22, 260, steel, 10) +
        round(2, 96, 7, 231, '#99afba') +
        seq(3, (k) => round(-13, 119 + 79 * k, 39, 19, dark, 6) + round(-9, 122 + 79 * k, 30, 8, edge, 3)),
    ),
  )
  const base =
    round(42, 336, 316, 61, dark, 21) +
    round(50, 342, 300, 42, steel, 14) +
    round(64, 381, 272, 18, dark, 8) +
    round(76, 385, 248, 5, light, 4) +
    seq(2, (i) =>
      group(
        68 + i * 212,
        351,
        seq(4, (k) => round(k * 12, 0, 7, 19, dark, 3)),
      ),
    ) +
    round(131, 344, 138, 33, dark, 7) +
    seq(11, (i) => round(140 + i * 11, 351, 7, 18, i < 8 ? light : '#7e9cad', 2))
  const lid =
    round(70, 23, 260, 40, dark, 18) +
    round(78, 29, 244, 30, steel, 11) +
    round(42, 44, 316, 47, dark, 15) +
    round(49, 50, 302, 24, edge, 9) +
    round(49, 58, 302, 20, steel, 7) +
    round(115, 36, 170, 54, dark, 15) +
    round(122, 42, 156, 40, '#233c4b', 11) +
    seq(3, (i) => point(175 + i * 25, 62, 7, i === 2 ? '#ff8b67' : light)) +
    seq(2, (i) => group(65 + 234 * i, 59, point(0, 0, 6, dark) + point(35, 0, 6, dark)))
  return `<div class="chamber" aria-label="${t('incubator')}">
 <svg class="machine" viewBox="0 0 400 420" aria-hidden="true">
 <defs>${gradient(id, '#256d79', '#114251', '#173346')}${gradient(id + 'water', '#53efc755', '#18e8bc15', '#63ffc650')}
 <clipPath id="${id}clip">${round(65, 75, 270, 269, 'white', 22)}</clipPath></defs>
 <ellipse cx="200" cy="391" rx="188" ry="20" fill="#06081588"/>
 ${tube('M113 53Q22 9 23 85V292Q20 354 79 357') + tube('M270 65H348Q377 65 377 106V246Q377 282 343 282')}
 ${clampRail}${round(55, 64, 290, 285, dark, 30)}${round(65, 72, 270, 271, 'url(#' + id + ')', 19)}
 <g clip-path="url(#${id}clip)">
 <g class="broth">${round(59, 95, 284, 300, 'url(#' + id + 'water)', 0)}<path d="M56 96Q127 80 195 94T344 93" stroke="#77ffe5" stroke-width="3" fill="none"/>
 ${seq(15, (i) => group(75 + ((i * 83) % 248), 335 - i * 13, `<circle class="gas b${i % 4}" r="${3 + ((i * 11) % 8)}" fill="#91ffe324" stroke="#97ffda99" stroke-width="2"/>`))}</g>
 ${seq(11, (i) => round(72, 113 + i * 19, i % 5 ? 7 : 15, 2, '#9bffe675'))}
 </g>
 ${base}<g class="hatch">${lid}</g>
 </svg>
 <div class="model"><div class="bounce">${creature(bot)}</div></div>
 <svg class="glassCover" viewBox="0 0 400 420"><path d="M82 97v223M95 101v114M313 97v235" stroke="#eefff633" stroke-width="9" stroke-linecap="round"/><g class="beam">${round(66, 110, 268, 16, '#82fff92e') + round(66, 115, 268, 4, '#abffe0')}</g></svg>
 </div>`
}
function hatch(bot) {
  const dialog = document.createElement('dialog')
  dialog.className = 'hatching'
  dialog.innerHTML = `<div class="hatchScene"><strong>${t('incubator')}</strong>${chamber(bot)}
 <h2 aria-live="polite"></h2><button type="button">${t('skip')}</button></div>`
  document.body.append(dialog)
  const title = dialog.querySelector('h2'),
    stage = dialog.querySelector('.chamber')
  const model = stage.querySelector('.model')
  const timers = []
  const later = (ms, fn) => timers.push(setTimeout(fn, ms))
  const close = () => {
    timers.forEach(clearTimeout)
    clearTimeout(model.endExpression)
    dialog.close()
    dialog.remove()
  }
  dialog.oncancel = (e) => {
    e.preventDefault()
    close()
  }
  dialog.querySelector('button').onclick = close
  dialog.showModal()
  const welcome = () => {
    title.textContent = t('labReady').replace('{name}', bot.name)
    dialog.querySelector('button').textContent = t('done')
  }
  if (state.reduce) {
    welcome()
    later(1400, close)
    return
  }
  title.textContent = t('labStart')
  stage.classList.add('starting')
  later(950, () => {
    title.textContent = t('labScan')
    model.classList.add('asleep')
  })
  later(1850, () => {
    title.textContent = t('labPop')
    model.classList.remove('asleep')
    express(model, 'surprised')
    stage.classList.add('charging')
  })
  later(2350, () => {
    stage.classList.add('opening')
    for (let i = 0; i < 32; i++) {
      const dot = document.createElement('i')
      stage.append(dot)
      const x = (i % 2 ? 1 : -1) * (65 + Math.random() * 165),
        y = Math.random() * 80
      dot.style.background = ['#8afadd', '#fff2ab', '#ff829b', '#8ad3ff'][i % 4]
      dot.animate(
        [
          { transform: 'scale(0)' },
          { transform: `translate(${x * 0.54}px,${-95 - y}px) rotate(130deg)`, opacity: 1, offset: 0.36 },
          { transform: `translate(${x}px,${120 + y}px) rotate(460deg)`, opacity: 0 },
        ],
        { duration: 900 + Math.random() * 500, fill: 'both' },
      )
    }
  })
  later(3130, () => {
    welcome()
    express(model, 'laugh')
  })
  later(4820, close)
}
