'use strict'
// SVG map and accessible HTML destinations share the same 760 x 420 coordinate system.
const atlas = (() => {
  function globe() {
    const ink = '#141932'
    const town = seq(7, (i) =>
      group(
        i * 19 - 59,
        0,
        round(0, -(i % 3) * 15 - 41, 19, 59 + (i % 3) * 15, ['#86aeed', '#e88662', '#ab8ee5'][i % 3], 6) +
          seq(3, (j) => point(9, -(i % 3) * 15 - 29 + j * 12, 3, '#ffe695')),
      ),
    )
    const science = `<path d="M-25-94H25V-54L63 9Q71 29 47 29H-47Q-71 29-63 9L-25-54Z" fill="#c6f4f3"/><path d="M-40-23Q-12-5 41-24L61 11Q64 25 43 25H-45Q-67 26-61 8Z" fill="#d0fc72"/>${round(-35, -100, 70, 19, '#ffb35a', 7)}${point(-18, 1, 7, '#fff')}${point(16, -9, 4, '#fff')}${point(11, -48, 5, '#c0df48')}`
    const docks = `${[-1, 0, 1].map((i) => group(i * 41, 0, round(-21, -37, 42, 61, ['#fea06d', '#ff786e', '#ffca77'][i + 1], 18) + round(-14, -24, 28, 21, ink, 9) + point(-2, -14, 6, '#7fe6f2') + round(-8, 12, 16, 15, ink), i ? 0.84 : 1.28)).join('')}`
    const library = `<path d="M-65 -43 L0 -77 L65 -43Z" fill="#fdc572"/>${round(-62,-42,124,67,'#fff2c7',6)}${round(-51,-32,102,53,ink,4)}${seq(8,i=>round(-47+i*12,-21-i%3*4,11,40+i%3*4,['#fd8c70','#98e4c4','#d8a2ff','#ffdb84'][i%4],3))}${point(0,-55,8,'#92ecff')}`
    const station = (x, y, picture, color, scale) =>
      group(
        x,
        y,
        `<g stroke="${ink}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><ellipse cy="28" rx="86" ry="25" fill="#1a2149"/><ellipse cy="19" rx="86" ry="25" fill="${color}"/>${picture}</g>`,
        scale,
      )
    return `<svg class="planetArt" aria-hidden="true" viewBox="0 0 760 420">
    <defs>
      <radialGradient id="atlasSea" cx=".28" cy=".21" r=".82"><stop stop-color="#7ff5f4"/><stop offset=".58" stop-color="#359ed0"/><stop offset="1" stop-color="#333977"/></radialGradient>
      <clipPath id="globeFrame"><circle cx="380" cy="214" r="152"/></clipPath>
    </defs>
    ${seq(106, (i) => point((i * 287) % 760, (i * i * 73 + 61 * i) % 420, (i % 3) * 0.45 + 0.55, i % 4 ? '#bce3ff88' : '#fff4cd'))}
    <circle cx="380" cy="214" r="170" fill="#6078ff1b"/>
    <ellipse cx="380" cy="214" rx="304" ry="76" transform="rotate(-16 380 214)" stroke="#ceadf3" stroke-width="12" fill="none"/>
    <circle cx="380" cy="214" r="154" fill="url(#atlasSea)" stroke="#aaddff" stroke-width="5"/>
    ${group(126,312,nimboSky.stars,.68)}
    <g clip-path="url(#globeFrame)">
      <g fill="#72ca82" stroke="#22778d" stroke-width="4">
        <path d="M199 142Q223 62 350 62Q458 93 432 132Q406 139 386 122Q360 135 337 119Q314 114 312 153Q331 182 269 186L201 183Z"/>
        <path d="M222 240Q262 172 309 199Q323 220 359 221Q395 228 345 267Q304 284 307 334L259 326Z"/>
        <path d="M519 130C442 150 451 177 412 201Q381 221 431 236Q452 239 436 263Q387 302 435 325Q485 352 519 272Z"/>
      </g>
      <path d="M267 98q27 25 76 2t73 9M255 220q27-29 65 7M469 191l32-28" stroke="#c6ed83" fill="none" stroke-width="12" stroke-linecap="round"/>
      <g class="mapTide"><path d="M165 0q25 -10 50 0t50 0t50 0t50 0t50 0t50 0t50 0t50 0v300H165Z" stroke="#92fffc" fill="#55ceff66" stroke-width="2"/></g>
      <path d="M474 67C563 221 385 396 216 284L279 388H550V60Z" fill="#18225555"/>
      <path d="M270 196Q378 183 378 114M384 134Q386 222 471 238M300 226Q352 292 449 267" stroke="#fff4b6" stroke-dasharray="4 10" stroke-width="3" stroke-linecap="round" fill="none"/>
    </g>
    <path d="M88 298C129 381 731 179 670 122" stroke="#e1c4ff" fill="none" stroke-width="13" stroke-linecap="round"/>
    <g class="liftTown">${station(377, 99, town, '#8adbb6', 0.82)}</g>
    ${station(259, 225, docks, '#ffc075', 0.81)}
    ${station(380,334,library,'#ffd57c',.76)}
    ${station(493, 217, science, '#c0d55c', 0.68)}
    ${nimboSky.bodies()}
    <g class="tinyShip" stroke="${ink}" stroke-width="3">${point(502, 82, 17, '#92ecff')}${round(470, 80, 64, 16, '#fd7a6a', 10)}${seq(3, (i) => point(488 + i * 14, 88, 4, '#ffea8b'))}</g>
  </svg>`
  }
  function openMap() {
    if (state.chatOnly) return
    const existing = document.querySelector('.atlasSheet[open]')
    if (existing) return existing.close()
    const keys = ['home', 'pods', 'forge','library']
    const d = openSheet(
      t('planetOpen'),
      `<section class="atlasMap">${globe()}<small class="mapTime"></small>
   ${keys.map((k) => `<button type="button" class="landmark lm${k}" data-go="${k}"><span>${icon(k)}${esc(t(k))}</span></button>`).join('')}
   </section>
   <div class="tripFoot"><strong>${esc(t('mapHomes'))}</strong><button class="readAtlas" type="button">${icon('nimbo')}${esc(t('doodpedia'))}</button></div>
   <div class="homeList">${state.bots.map((bot, i) => `<button type="button" data-home="${i}">${thumbnail(bot)}<span>${esc(bot.name)}<small>${esc(t(worlds[bot.room]))}</small></span></button>`).join('')}</div>`,
      false,
    )
    d.classList.add('atlasSheet')
    const shade=document.createElement('div')
    shade.className='mapShade'
    d.before(shade)
    shade.onclick=()=>d.close()
    const header=app.querySelector('header')
    const trigger=header.querySelector('[data-action="planetNav"]')
    trigger?.setAttribute('aria-expanded','true')
    const layout=()=>{
      const top=(app.querySelector('header')||header).getBoundingClientRect().bottom
      for(const node of [d,shade]) node.style.setProperty('--nav-bottom',Math.ceil(top)+'px')
    }
    const observer=new ResizeObserver(layout)
    observer.observe(header)
    observer.observe(app)
    layout()
    const exit=e=>{
      if(e.key==='Escape' && d.open && !document.querySelector('dialog:modal')){
        e.preventDefault()
        e.stopImmediatePropagation()
        d.close()
        trigger?.focus({preventScroll:true})
      }
    }
    document.addEventListener('keydown',exit,true)
    d.addEventListener('close',()=>{
      observer.disconnect()
      document.removeEventListener('keydown',exit,true)
      shade.remove()
      trigger?.setAttribute('aria-expanded','false')
    },{once:true})
    setSky()
    d.addEventListener('close',setSky,{once:true})
    d.querySelector('.readAtlas').onclick = () => {
      d.close()
      openBook()
    }
    for (const node of d.querySelectorAll('[data-go],[data-home]'))
      node.onclick = () => {
        d.close()
        if (node.hasAttribute('data-home')) {
          state.selected = +node.dataset.home
          save()
        }
        const k = node.dataset.go || 'pods'
        if(k==='library')return openDocumentCenter()
        if (k === page && k === 'forge') return
        pageTo(k)
      }
  }
  const sections = ['atlasLore', 'atlasPlaces', 'atlasPets', 'atlasThings', 'atlasFruits', 'atlasNotes']
  function entries() {
    const out = []
    const add = (part, name, body, picture, extra = '') => out.push({ part, name, body, picture, extra })
    for (const [key, notes] of Object.entries({
      atlasSky: ['nimboIntro'],
      atlasHome: ['nimboJourney'],
      atlasClan: ['nimboCulture'],
      atlasRule: ['atlasRuleText'],
      atlasCoin: ['atlasCoinText'],
      atlasTaste: ['atlasTasteText'],
      atlasHero: ['atlasHeroText'],
      atlasPost: ['atlasPostText'],
      atlasTrade: ['atlasTradeText'],
      atlasSaying: ['atlasSayingText'],
      atlasWild: ['atlasWildText'],
      atlasCustom: Array.from({ length: 9 }, (_, i) => 'nimboStory_shared' + i),
    }))
      add(0, t(key), notes.map(t).join('\n\n'))
    for (const place of ['lab', 'station', 'port', 'garden'])
      add(
        0,
        t('nimboPlace_' + place),
        Array.from({ length: 5 }, (_, i) => t('nimboStory_' + place + i)).join('\n\n'),
      )
    for (const key of ['pet', 'kitchen', 'sport', 'stars'])
      add(
        0,
        t({ pet: 'atlasPets', kitchen: 'kitchen', sport: 'fitness', stars: 'scope' }[key]),
        t('nimboStory_' + key),
      )
    worlds.forEach((key, i) => add(1, t(key), t('nimboStory_room' + i), () => landscape(i), 'vista'))
    venues.forEach((key, i) =>
      add(
        1,
        t(key),
        t('atlasPlace' + i),
        () => commonRoom(i).replace('0 0 3000 560', '900 0 1200 560'),
        'vista',
      ),
    )
    const tips = {
      0: 'goMemory',
      1: 'atlasDev',
      13: 'goWatch',
      18: 'atlasScreen',
      23: 'atlasFood',
      27: 'atlasGroveText',
      32: 'readIndex',
      43: 'atlasRide',
      52: 'goAgenda',
      53: 'goInbox',
      54: 'goInbox',
      55: 'goInbox',
      56: 'seeFiles',
      57: 'goAgenda',
      68: 'goMemory',
      69: 'goAgenda',
      70: 'atlasHoney',
      72: 'atlasBot',
    }
    objects.forEach((key, i) =>
      add(
        isAnimal(i) ? 2 : 3,
        t(key),
        [t('use' + i), tips[i] && t(tips[i])].filter(Boolean).join('\n'),
        () => prop(i, false, isAnimal(i) ? { collar: 0 } : undefined),
        'specimen',
      ),
    )
    add(4, t('atlasGrove'), t('atlasGroveText'), () => prop(27), 'specimen')
    for (let i = 0; i < 12; i++)
      add(4, t('fruit' + i), t('fruitNote' + i), () => prop(28, false, { fruit: i }), 'specimen')
    const history = state.bots
      .flatMap((b) => (state.tales?.[b.id]?.log || []).map((l) => ({ b, l })))
      .sort((a, b) => b.l.at - a.l.at)
    for (const { b, l } of history.slice(0, 60)) add(5, b.name + ' · ' + stamp(l.at), nimbo.text(l))
    return out
  }
  const chapterIcons = ['nimbo','pods','heartPet','boxShape','sproutLeaf','context']
  function openBook(category = 0) {
    const d = openSheet(
      t('doodpedia'),
      `<div class="atlasSearch"><button class="hostAgain" type="button">${icon('nimbo')}${esc(t('guideReplay'))}</button><input type="search" aria-label="${esc(t('atlasSearch'))}" placeholder="${esc(t('atlasSearch'))}"></div><div class="bookTabs">${sections.map((key, i) => `<button data-index="${i}" type="button">${icon(chapterIcons[i])}${esc(t(key))}</button>`).join('')}</div><div class="bookGrid"></div>`,
    )
    d.classList.add('encyclopedia')
    d.querySelector('.hostAgain').onclick = () => welcomeNimbo()
    const input = d.querySelector('input'),
      grid = d.querySelector('.bookGrid')
    const all = entries()
    const pictures = [38,7,69,33,71,34,39,54,30,35,75,70,0,45,43,27,15,24,26,13]
    all.filter(e=>e.part===0).forEach((entry,i)=>{
      entry.picture = i===0 ? globe : () => prop(pictures[i] ?? 38)
      entry.extra = 'folklore'
    })
    all.filter(e=>e.part===5).forEach(entry=>{
      const b = state.bots.find(b=>entry.name.startsWith(b.name+' · '))
      if(b) entry.picture = () => creature(b)
      entry.extra = 'specimen'
    })
    let matches = [], savedTop = 0, selected = -1
    function read(i) {
      if(!matches.length)return
      if(selected<0) savedTop=grid.scrollTop
      selected=(i+matches.length)%matches.length
      const item=matches[selected]
      observer.disconnect()
      grid.classList.add('readingAtlas')
      grid.innerHTML=`<div class="chapterNav"><button type="button" data-index-back>${icon('left')}${esc(t('atlasBack'))}</button>
      <span>${selected+1} / ${matches.length}</span>
      <button type="button" aria-label="${t('atlasPrev')}" data-prev>${icon('left')}</button>
      <button type="button" aria-label="${t('atlasNext')}" data-next>${icon('right')}</button></div>
      <article class="entry ${item.extra}"><div data-art>${item.picture?.() || ''}</div>
      <section><small>${esc(t(sections[item.part]))}</small><h2>${esc(item.name)}</h2><p>${esc(item.body)}</p></section></article>`
      grid.querySelector('[data-index-back]').onclick=()=>{
        const was=selected
        show()
        grid.scrollTop=savedTop
        grid.querySelector(`[data-read="${was}"]`)?.focus({preventScroll:true})
      }
      grid.querySelector('[data-next]').onclick=()=>read(selected+1)
      grid.querySelector('[data-prev]').onclick=()=>read(selected-1)
      grid.scrollTop=0
      grid.querySelector('[data-index-back]').focus({preventScroll:true})
    }
    grid.onclick = e=>{
      const card=e.target.closest('[data-read]')
      if(card) read(+card.dataset.read)
    }
    d.addEventListener('keydown',e=>{
      if(selected<0||e.target===input)return
      if(e.key==='ArrowRight'||e.key==='ArrowLeft') {
        e.preventDefault()
        read(selected+(e.key==='ArrowRight'?1:-1))
      } else if(e.key==='Escape'){
        e.preventDefault()
        grid.querySelector('[data-index-back]').click()
      }
    })
    const normalize = (s) => s.toLocaleLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
    function show() {
      const query = normalize(input.value.trim())
      selected=-1
      grid.classList.remove('readingAtlas')
      matches = all.filter((e) =>
        query ? normalize(e.name + ' ' + e.body).includes(query) : e.part === category,
      )
      d.querySelectorAll('[data-index]').forEach((n) =>
        n.setAttribute('aria-pressed', String(!query && +n.dataset.index === category)),
      )
      grid.innerHTML =
        matches
          .map(
            (e, i) =>
              `<article class="entry ${e.extra}"><button type="button" data-read="${i}" aria-label="${esc(t('atlasRead')+' · '+e.name)}"></button>${e.picture ? `<div data-art="${i}"></div>` : ''}<section><strong>${esc(e.name)}</strong><p>${esc(e.body)}</p></section></article>`,
          )
          .join('') || `<p>${esc(t(category === 5 && !query ? 'atlasEmpty' : 'atlasNone'))}</p>`
      grid.scrollTop = 0
      observer.disconnect()
      grid.querySelectorAll('[data-art]').forEach((node) => observer.observe(node))
      function renderImage(node) {
        const entry = matches[+node.dataset.art]
        if (node.isConnected && entry?.picture) node.innerHTML = entry.picture()
      }
      grid.paint = renderImage
    }
    const observer = new IntersectionObserver(
      (list) =>
        list.forEach((e) => {
          if (e.isIntersecting && grid.contains(e.target)) {
            grid.paint(e.target)
            observer.unobserve(e.target)
          }
        }),
      { root: grid, rootMargin: '120px' },
    )
    d.addEventListener('close', () => observer.disconnect(), { once: true })
    input.oninput = show
    d.querySelectorAll('[data-index]').forEach(
      (node) =>
        (node.onclick = () => {
          input.value = ''
          category = +node.dataset.index
          show()
        }),
    )
    show()
  }
  return { openMap, openBook, entries, globe }
})()

function welcomeNimbo() {
  const host={...starter(4),form:5,eyes:4,hat:5,hair:0,back:3,color:7,mouth:2,iris:'#52369f'}
  const d=openSheet(t('guideName'),`<div class="guidePortrait">${creature(host)}</div>
    <p aria-live="polite"></p><footer><button class="skipGuide">${t('guideSkip')}</button>
    <small></small><button class="nextGuide primary"></button></footer>`)
  d.classList.add('nimboGuide')
  const steps=['guideIntro','guideWork','guideWorld']
  let step=0
  const next=d.querySelector('.nextGuide')
  function show() {
    d.querySelector('p').textContent=t(steps[step])
    d.querySelector('small').textContent=(step+1)+' / '+steps.length
    next.textContent=t(step===2?'guideDone':'guideNext')
    if(!state.reduce) d.querySelector('.toon').animate([
      {transform:'rotate(-4deg)'},{transform:'translateY(-8px) rotate(5deg)'},{transform:'none'}
    ],{duration:480,easing:'ease-out'})
  }
  d.querySelector('.skipGuide').onclick=()=>d.close()
  next.onclick=()=>++step<steps.length?show():d.close()
  d.onpointermove=e=>aim(d.querySelectorAll('.pupil'),e.clientX,e.clientY,4)
  show()
}
