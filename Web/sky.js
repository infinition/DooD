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
  function bodies() {
    return `<g class="sunDisc">${point(0, 0, 66, '#ffec9033')}${point(0, 0, 52, '#ffec9077')}${point(0, 0, 44, '#fff4ad')}</g>
   <g class="pipDisc">${point(0, 0, 30, '#f3a55a')}${point(-4, -5, 25, '#ffdb85')}${point(-1, -13, 6, '#edab68')}${point(-16, 1, 4, '#edab68')}</g>
   <g class="ploDisc">${point(0, 0, 21, '#ad84ec')}${point(-4, -4, 16, '#cfb0fc')}${point(-8, -9, 4, '#b592ed')}</g>`
  }
  function move(root, s, map) {
    for (const [name, angle] of [
      ['sun', s.sun],
      ['pip', s.pip],
      ['plo', s.plo],
    ]) {
      const el = root.querySelector('.' + name + 'Disc')
      if (!el) continue
      const sun = name === 'sun',
        h = Math.sin(angle)
      const x = map
        ? 380 - (sun ? 316 : name === 'pip' ? 260 : 212) * Math.cos(angle)
        : 1500 - (sun ? 405 : name === 'pip' ? 360 : 295) * Math.cos(angle)
      const y = map
        ? 210 - (sun ? 166 : name === 'pip' ? 174 : 151) * h
        : 184 - (sun ? 108 : name === 'pip' ? 116 : 78) * h
      el.setAttribute('transform', `translate(${x} ${y}) scale(${map ? 0.8 : 1})`)
      el.setAttribute('opacity', map ? 1 : clamp(0.5 + h * 4, 0, 1) * (sun ? 1 : 1 - 0.32 * s.light))
    }
  }
  function paint(root, key, s, precip) {
    const sea = ['abyss', 'reefHome'].includes(key)
    const sky = root.querySelector('.skyView')
    if (!sky) return
    if (!sky.childElementCount) {
      sky.innerHTML = `<rect class="skyTint" width="3000" height="402"/>${sea ? '' : `<g class="skyStars">${[462, 1240, 1770, 2530].map((x, i) => group(x, 100 + (i % 2) * 34, stars)).join('')}</g>${bodies()}`}`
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
  return { update, options, time, sample, weather, bodies, stars }
})()
