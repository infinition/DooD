'use strict'
// A local day is shared across windows. Accelerating it never changes jobs, reminders or chat timestamps.
const nimboSky = (() => {
  const day = 86400000,
    tau = 2 * Math.PI
  const mod = (a, b) => ((a % b) + b) % b
  const speeds = [1, 12, 60, 240]
  const speed = () => (speeds.includes(state.skyRate) ? state.skyRate : 1)
  function time(now = Date.now()) {
    const d = new Date(now)
    const local = now - d.getTimezoneOffset() * 60000
    if (state.skyClock === false) return Math.floor(local / day) * day + (state.night ? 0 : day / 2)
    return speed() !== 1 && Number.isFinite(state.skyEpoch) && Number.isFinite(state.skyStart)
      ? state.skyEpoch + (now - state.skyStart) * speed()
      : local
  }
  function sample(stamp) {
    const days = stamp / day,
      hour = mod(days, 1) * 24
    const sun = (tau * (hour - 6)) / 24
    const pip = tau * mod(days * 0.91 + 0.18, 1),
      plo = tau * mod(days * 0.73 + 0.52, 1)
    const tide = 0.5 - 0.29 * Math.cos(2 * pip) - 0.21 * Math.cos(2 * plo)
    const light = clamp(0.5 + 1.7 * Math.sin(sun), 0, 1)
    const phase = hour < 5 || hour >= 20 ? 'late' : hour < 8 ? 'dawn' : hour >= 17 ? 'sunset' : 'noon'
    return { hour, phase, light, sun, pip, plo, tide }
  }
  function weather(key, stamp) {
    if (['abyss', 'reefHome', 'starship', 'moonDeck'].includes(key)) return 'dry'
    const forced = state.weather?.[key]
    if (['snow', 'rain', 'dry'].includes(forced)) return forced
    let seed = Math.floor(stamp / 1800000)
    for (const c of key) seed = Math.imul(seed ^ c.charCodeAt(0), 16777619)
    seed = Math.imul(seed ^ (seed >>> 16), 0x45d9f3b) >>> 0
    const roll = seed % 100
    if (['snowVillage','northLights','blueGlacier','crystalPeak'].includes(key)) return roll<(key==='snowVillage'?70:32)?'snow':'dry'
    if (['shellBay','tropic','cenote','neonCity'].includes(key)) return roll<(key==='shellBay'?14:39)?'rain':'dry'
    if (['sandPyramids','cactusMesa'].includes(key)) return roll<2?'rain':'dry'
    return key === 'polarBase' ? (roll < 50 ? 'snow' : 'dry') : roll < 6 ? 'snow' : roll < 23 ? 'rain' : 'dry'
  }
  function location() {
    return page === 'pods' ? worlds[current().room] : venues[state.common]
  }
  function label(s) {
    const clock = new Intl.DateTimeFormat(state.lang, {
      timeZone: 'UTC',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(new Date(Math.round(s.hour * 3600000)))
    return [clock, t(s.tide > 0.76 ? 'highTide' : s.tide < 0.24 ? 'lowTide' : 'midTide')].join(' · ')
  }
  const stars = `<g class="starThread"><path d="M-100 10L-63-22 -13 8 21-4 60 28 102-8" fill="none" stroke="#dcddff" stroke-width="1.6" opacity=".48"/>${[
    [-100, 10],
    [-63, -22],
    [-13, 8],
    [21, -4],
    [60, 28],
    [102, -8],
  ]
    .map(([x, y], i) => point(x, y, i % 2 ? 3 : 4, '#fffed4'))
    .join('')}</g>`
  function bodies(snapshot) {
    // Miniatures take a snapshot at render time and need no individual timers.
    const pose = snapshot ? positions(snapshot, false) : null
    function disc(name, index) {
      const cls = `class="${name}Disc"`
      if (!pose) return cls
      const [, x, y, scale, opacity] = pose[index]
      return `${cls} transform="translate(${x} ${y}) scale(${scale})" opacity="${opacity}"`
    }
    return `<g ${disc('sun', 0)}>${point(0,0,66,'#ffb74933')}${point(0,0,52,'#ffcf5080')}
      <path d="M0-57v-6 M0 57v6 M57 0h6 M-57 0h-6 M40 40l5 5 M-40 40l-5 5 M40-40l5-5 M-40-40l-5-5" stroke="#ffdf77" stroke-width="4" stroke-linecap="round"/>
      ${point(0,0,44,'#ffd56c')}${point(-2,-4,40,'#fff4ad')}
      <path d="M-30-10Q-25-28-7-31" fill="none" stroke="#fffce1" stroke-width="6" stroke-linecap="round"/></g>
    <g ${disc('pip', 1)}>${point(0,0,36,'#ffb66929')}${point(0,0,30,'#d1774d')}${point(-3,-3,26,'#ffce83')}
      ${point(-2,-13,6,'#efa259')}${point(-14,1,4,'#efa259')}${point(10,9,7,'#eca05a')}
      <path d="M-27 4C-81 29 27 9 44-10Q50-17 27-12" fill="none" stroke="#ffecbd" stroke-width="3.5" stroke-linecap="round"/></g>
    <g ${disc('plo', 2)}>${point(0,0,26,'#c7abff33')}${point(0,0,21,'#9464d7')}${point(-3,-2,18,'#d7c5ff')}
      ${point(-7,-8,5,'#b592ed')}${point(4,4,4,'#b592ed')}${point(-10,6,2,'#b592ed')}</g>`
  }
  // The planet map is a diagram. Keep the three orbits clear of its destinations, even on narrow screens.
  function positions(s, map) {
    if (map) return [
      ['sun', 97 - 25 * Math.cos(s.sun), 158 - 83 * Math.sin(s.sun), .92, 1],
      ['pip', 651 - 39 * Math.cos(s.pip), 132 - 69 * Math.sin(s.pip), 1.08, 1],
      ['plo', 669 - 44 * Math.cos(s.plo), 310 - 34 * Math.sin(s.plo), 1.24, 1],
    ]
    const arcs = [
      ['sun', 379, 1, 142, 83],
      ['pip', 345, 1.26, -68, 87],
      ['plo', 295, 1.17, 0, 56],
    ]
    return arcs.map(([name, radius, scale, offset, rise]) => {
      const h = Math.sin(s[name])
      const opacity = clamp(.5 + h * 4, 0, 1) * (name === 'sun' ? 1 : 1 - .25 * s.light)
      return [name, 1500 - radius * Math.cos(s[name]) + h * offset, 214 - rise * h, scale, opacity]
    })
  }
  function move(root, s, map) {
    for (const [name, x, y, scale, opacity] of positions(s, map)) {
      const el = root.querySelector('.' + name + 'Disc')
      if (!el) continue
      el.setAttribute('transform', `translate(${x} ${y}) scale(${scale})`)
      el.setAttribute('opacity', opacity)
    }
  }
  function paint(root, key, s, precip) {
    const sea = ['abyss', 'reefHome'].includes(key)
    const sky = root.querySelector('.skyView')
    if (!sky) return
    if (!sky.childElementCount) {
      sky.innerHTML = `<rect class="skyTint" width="3000" height="402"/>${sea ? '' : `<g class="skyStars">${group(1320, 99, stars)}</g><g class="celestial">${bodies()}</g>`}`
      if (sea)
        sky.innerHTML += `<g class="seaLevel"><path d="M0 -210H3000V10${seq(30, () => 'q-25 -14 -50 0t-50 0')}Z" fill="#6efaff30" stroke="#aeffff80" stroke-width="3"/></g>`
    }
    const tint = sky.querySelector('.skyTint')
    tint.setAttribute('fill', s.phase === 'late' ? '#060529' : s.phase === 'noon' ? '#81dfff' : '#ff9954')
    tint.setAttribute(
      'opacity',
      sea ? 0.13 + s.light * 0.19 : s.phase === 'late' ? 0.68 : s.phase === 'noon' ? 0.29 : 0.38,
    )
    if (sea) sky.querySelector('.seaLevel').setAttribute('transform', `translate(0 ${145 - 116 * s.tide})`)
    else {
      sky.querySelector('.skyStars').setAttribute('opacity', 1 - s.light)
      move(sky, s, false)
    }
    root.querySelector('.polarCurtain')?.setAttribute('opacity', (1-s.light)*.96)
    root.querySelector('.bayTide')?.setAttribute('transform', 'translate(0 '+(15-32*s.tide)+')')
    root.querySelector('.cityGlow')?.setAttribute('opacity', .18+.82*(1-s.light))
    const rain = root.querySelector('.skyRain')
    if (!rain || rain.dataset.kind === precip) return
    rain.dataset.kind = precip
    if (precip === 'dry') {
      rain.replaceChildren()
      return
    }
    // Batch equal-sized drops in one path per band, moving the whole layer together.
    const snow = precip === 'snow'
    const bands = snow ? ['', '', ''] : ['']
    for (let i = 0; i < (snow ? 70 : 98); i++) {
      const x = ((i * 673) % 3120) - 60,
        y = (i * 47) % 110
      bands[i % bands.length] += `M${x} ${y}${snow ? 'v.01' : 'l-4 13'}`
    }
    const drops = bands
      .map((d, i) => `<path d="${d}" stroke-width="${snow ? 2 * (1 + i) : 1.7}"/>`)
      .join('')
    rain.innerHTML = `<g class="drizzle" fill="none" stroke="${snow ? '#ecffffbf' : '#bce9ff99'}" stroke-linecap="round">${seq(5, (i) => group((4 - i) * (snow ? 0 : 34), 110 * i - 110, drops))}</g>`
  }
  function mapPaint() {
    const map = document.querySelector('.atlasMap')
    if (!map) return
    const s = sample(time())
    move(map, s, true)
    map.dataset.sky = s.phase
    map.querySelector('.mapTide').setAttribute('transform', `translate(0 ${312 - s.tide * 165})`)
    map
      .querySelector('.liftTown')
      .setAttribute('transform', `translate(0 ${-Math.max(0, s.tide - 0.72) * 52})`)
    map.querySelector('.mapTime').textContent = label(s)
  }
  function update() {
    clearTimeout(skyTimer)
    if (!visible || (!appActive && !isWidget) || isPet || !state) return
    const stage = document.getElementById('stage')
    const map = document.querySelector('.atlasMap')
    if (map) mapPaint()
    const active = stage?.dataset.view && stage.querySelector('.scenery,.hall')
    if (active) {
      const stamp = time(),
        s = sample(stamp),
        key = location()
      const changed = stage.dataset.sky !== s.phase
      stage.dataset.sky = s.phase
      if(changed && state.music)soundscape.sync()
      paint(stage, key, s, weather(key, stamp))
      const button = document.querySelector('.skyButton')
      if (button) {
        button.title = label(s)
        button.querySelector('span').textContent = button.title.split(' · ')[0]
      }
    }
    if ((active || map) && state.skyClock !== false) {
      const wait = Math.max(
        lowPowerMode || isWidget ? 15000 : 1000,
        Math.ceil((60000 - mod(time(), 60000)) / speed()),
      )
      skyTimer = setTimeout(update, wait)
    }
  }
  function options() {
    const key = location(),
      allowed = !['abyss', 'reefHome', 'starship', 'moonDeck'].includes(key)
    const choices = [
      ['local', 'skyLocal'],
      ...speeds.slice(1).map((n) => [n, '']),
      ['day', 'skyDay'],
      ['night', 'skyNight'],
    ]
    const selected =
      state.skyClock === false ? (state.night ? 'night' : 'day') : speed() === 1 ? 'local' : speed()
    const d = openSheet(
      t('nimboClock'),
      `<section class="skyOptions"><strong></strong><label>${t('skyRate')}<select id="skySpeed">${choices.map(([val, k]) => `<option value="${val}" ${val === selected ? 'selected' : ''}>${k ? t(k) : val + '×'}</option>`).join('')}</select></label>
   ${allowed ? `<label>${t('localWeather')} · ${t(key)}<select id="skyWeather">${['variable', 'dry', 'rain', 'snow'].map((k) => `<option value="${k}" ${state.weather?.[key] === k ? 'selected' : ''}>${t('sky_' + k)}</option>`).join('')}</select></label>` : ''}
   <small>${t('skyRule')}</small>${typeof soundscape === 'undefined' ? '' : soundscape.controls()}</section>`,
    )
    const show = () => {
      d.querySelector('section strong').textContent = label(sample(time()))
    }
    show()
    d.querySelector('#skySpeed').onchange = (e) => {
      const mode = e.target.value
      state.skyEpoch = time()
      state.skyStart = Date.now()
      state.skyRate = Number(mode) || 1
      state.skyClock = !['day', 'night'].includes(mode)
      state.night = mode === 'night'
      document.querySelector('.panorama')?.classList.toggle('night', state.night)
      update()
      show()
      save()
      if (typeof soundscape !== 'undefined') soundscape.sync()
    }
    if (allowed)
      d.querySelector('#skyWeather').onchange = (e) => {
        state.weather ??= {}
        state.weather[key] = e.target.value
        update()
        save()
      }
    if (typeof soundscape !== 'undefined') soundscape.wire(d)
  }
  return { update, options, time, sample, weather, positions, bodies, stars }
})()
