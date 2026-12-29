'use strict'
let actors = [],
  observer,
  visible = true,
  drag = null,
  staged = [],
  nextFrame = 0
const clamp = (x, a, b) => Math.max(a, Math.min(b, x))
const pick = (a) => a[Math.floor(Math.random() * a.length)]
const positions = new WeakMap()
function clearLife() {
  furnishing.reset()
  recap.leave()
  clearTimeout(skyTimer)
  document.querySelector('.objectChoice')?.close()
  duets.clear()
  cancelAnimationFrame(nextFrame)
  nextFrame=0
  document.querySelector('.petEditor')?.remove()
  clearTimeline()
  clearVisit()
  portraitObserver?.disconnect()
  releasePets()
  if(lens){
    delete lens.track
    delete lens.command
    delete lens.centerGroup
  }
  lens = null
  clearTimeout(cueTimer)
  observer?.disconnect()
  cameraObserver?.disconnect()
  for (const a of actors) {
    clearTimeout(a.timer)
    a.finishReach?.()
    daily.release(a)
    clearTimeout(a.reaction)
    if (!a.guest && !a.social && !a.busy && a.stage.dataset.view) {
      const xy = positions.get(a.bot) || {}
      xy[a.stage.dataset.view] = { x: a.x, y: a.y }
      positions.set(a.bot, xy)
    }
    a.motion?.cancel()
  }
  actors = []
  staged = []
  drag = null
}
let appActive = true
let lowPowerMode = false
function setAppActive(flag) {
  const next = Boolean(flag)
  if (appActive === next) return
  appActive = next
  setSky()
  soundscape.sync()
  document.body.classList.toggle('bgIdle', !appActive && !isWidget && !isPet && !isEdge)
  if (!appActive && !isWidget && !isPet && !isEdge) {
    if (typeof schedulePlannedPreviewTick === 'function') schedulePlannedPreviewTick(false)
    finishLine()
    drag?.abort()
    duets.clear()
    creaturePause(true)
    for (const a of actors) {
      daily.cancel(a)
      clearTimeout(a.timer)
      a.motion?.pause()
    }
  } else if (visible) {
    creaturePause(false)
    for (const a of actors) {
      a.motion?.play()
      followActor(a)
      if (!a.motion) schedule(a)
    }
  }
}
function setLowPower(flag) {
  const next = Boolean(flag)
  if (lowPowerMode === next) return
  lowPowerMode = next
  setSky()
  soundscape.sync()
  document.body.classList.toggle('lowPower', lowPowerMode)
}
window.setAppActive = setAppActive
window.setLowPower = setLowPower
function setVisible(flag) {
  if (visible === flag) return
  visible = flag
  setSky()
  soundscape.sync()
  if(!flag){drag?.abort();duets.clear();furnishing.leave()}
  creaturePause(!flag || (!appActive && !isWidget && !isPet && !isEdge))
  if (page === 'timeline') timelineVisibility(flag)
  if (!flag) {
    if (typeof schedulePlannedPreviewTick === 'function') schedulePlannedPreviewTick(false)
    finishLine()
  }
  document.body.classList.toggle('paused', !visible)
  if (flag && isWidget && typeof window.flushPendingWidget === 'function') window.flushPendingWidget()
  for (const a of actors) {
    if (flag && (appActive || isWidget || isPet || isEdge)) {
      a.motion?.play()
      followActor(a)
      if (!a.motion) schedule(a)
    } else {
      daily.cancel(a)
      clearTimeout(a.timer)
      a.motion?.pause()
    }
  }
}
function presenceFactor() {
  return state?.presence === 'calm' ? 1.65 : state?.presence === 'lively' ? 0.55 : 1
}
function schedule(a, delay) {
  clearTimeout(a.timer)
  if (!visible || (!appActive && !isWidget && !isPet && !isEdge) || isPet || !daily.enabled() || !state.auto || a.scene || daily.working(a) || a.motion || a.duet || a.social || a.busy || a.bot.sleep || !actors.includes(a) || a === drag?.actor) return
  const base = a.nap
    ? 15000 + Math.random() * 18000
    : [4300, 8900, 3300, 7400][a.bot.mood] + Math.random() * 5700
  const ms = delay ?? Math.round(base * presenceFactor())
  a.timer = setTimeout(() => routine(a), ms)
}
function updateSleep(a) {
  a.el.classList.toggle('asleep', a.bot.sleep || a.nap)
  if (
    !isPet &&
    a.bot === current() &&
    $('footer')?.children.length &&
    !!$('.actions [data-action=wake]') !== !!(a.bot.sleep || a.nap)
  )
    controls()
  a.el.classList.remove('walking')
}
function stop(a) {
  if(!a)return
  daily.release(a)
  a.finishReach?.()
  if (a.bot) detachShelf(a)
  if(a.duet)duets.end(a.duet)
  if (a.partner) {
    a.partner.locked = false
    petLater(a.partner)
    a.partner = null
  }
  clearTimeout(a.timer)
  if (a.motion) {
    const r = a.el.getBoundingClientRect(),
      box = a.stage.getBoundingClientRect()
    a.x = (r.left + r.width / 2 - box.left) / (box.width || 1)
    a.y = (r.bottom - box.top) / (box.height || 1)
    a.motion.onfinish = null
    a.motion.cancel()
    a.motion = null
    a.goal = null
    position(a)
  }
  a.el.classList.remove('walking')
}
// Ground contact is the bottom centre of the sprite. Floor mats stay below feet; equal depths keep pets reachable.
function floorDepth(entity, y = entity.y) {
  if (entity.base) return floorDepth(entity.base) + 4
  if (!entity.bot && entity.kind === RUG) return 5
  if (!entity.bot && entity.kind === MAT) return 6
  return 10 + 3 * Math.round(y * 1000) + (entity.bot ? 1 : isAnimal(entity.kind) ? 2 : 0)
}
function groundFrames(entity,dx,dy,y){
 return [
  {transform:'translate(-50%,-100%)',zIndex:floorDepth(entity)},
  {transform:`translate(calc(-50% + ${dx}px),calc(-100% + ${dy}px))`,zIndex:floorDepth(entity,y)}
 ]
}
function position(a) {
  a.el.style.left = a.x * 100 + '%'
  a.el.style.top = a.y * 100 + '%'
  a.el.style.zIndex = floorDepth(a)
}
function wake(a) {
  stop(a)
  a.nap = false
  a.steps = 0
  if (a.bot.sleep) {
    a.bot.sleep = false
    saveScene()
  }
  updateSleep(a)
}
function sparkle(el, type) {
  const layer = document.createElement('span')
  layer.className = 'sparks'
  layer.innerHTML = seq(9, (i) => `<i>${type === 'pet' ? '♥' : type === 'sleep' ? 'z' : '✦'}</i>`)
  el.append(layer)
  ;[...layer.children].forEach((v, i) => {
    const angle = i * 2.4
    v.animate(
      [
        { transform: 'scale(.3)', opacity: 1 },
        {
          transform: `translate(${Math.sin(angle) * 63}px,${-65 + Math.cos(angle) * 55}px) rotate(${i * 20}deg)`,
          opacity: 0,
        },
      ],
      { duration: 760, delay: i * 20, fill: 'forwards' },
    )
  })
  setTimeout(() => layer.remove(), 1050)
}
function animate(a, type = 'pet', phrase = '') {
  clearTimeout(a.reaction)
  const el = a.el
  el.classList.remove('happy', 'talk')
  if (!state.reduce) {
    if (type !== 'sleep') {
      el.classList.add('happy')
      const height = type === 'play' ? 64 : 22
      if (isPet) desktopPet.jump(type === 'play')
      else el.querySelector('.bounce').animate(
        [
          { transform: 'scale(1)' },
          { transform: 'scale(1.13,.83)', offset: 0.15 },
          { transform: `translateY(-${height}px) rotate(-8deg) scale(.93,1.08)`, offset: 0.46 },
          { transform: 'scale(1.12,.84)', offset: 0.8 },
          { transform: 'scale(1)' },
        ],
        { duration: type === 'play' ? 850 : 620, easing: 'ease-in-out' },
      )
    }
    sparkle(el, type)
  }
  const bubble = el.querySelector('.speech')
  bubble.textContent = phrase
  recap.add(a,phrase)
  if (phrase) el.classList.add('talk')
  a.reaction = setTimeout(() => {
    el.classList.remove('happy', 'talk')
    bubble.textContent = ''
  }, phrase ? readTime(phrase):2400)
}
function walk(a, x, y, arrive, maxTime = 4900) {
  stop(a)
  const width = a.stage.clientWidth,
    height = a.stage.clientHeight
  const dx = (x - a.x) * width,
    dy = (y - a.y) * height
  const dist = Math.hypot(dx, dy)
  const duration = state.reduce ? 80 : clamp(dist / [0.115, 0.085, 0.185, 0.092][a.bot.mood], 380, maxTime)
  if (Math.abs(dx) > 4) a.el.classList.toggle('left', dx < 0)
  const cycles=Math.max(1,Math.round(duration/[630,820,430,970][a.bot.mood]))
  const stride=clamp(Math.abs(dx)*50/(cycles*(a.el.offsetWidth||200)),1,17)
  a.el.style.setProperty('--stride',stride+'px')
  a.el.style.setProperty('--liftFoot',clamp(dist/cycles*.11,3,11)+'px')
  a.el.style.setProperty('--pace',duration/cycles+'ms')
  a.el.classList.add('walking')
  a.goal = { x, y }
  a.motion = a.el.animate(
    groundFrames(a,dx,dy,y),
    { duration, easing: 'cubic-bezier(.22,.15,.78,.85)' },
  )
  followActor(a)
  a.motion.onfinish = () => {
    if(!a.el.isConnected || !actors.includes(a))return
    a.x = x
    a.y = y
    position(a)
    a.motion = null
    a.goal = null
    if (!a.social && lens?.follow && a.bot === current()) lens.track(a.x)
    if(sceneSpeech?.actor===a)positionSpeech()
    a.el.classList.remove('walking')
    if(!state.reduce&&dist>50&&!a.social){
      a.el.querySelector('.bounce')?.animate([{scale:'1 1'},{scale:'1.045 .96',offset:.32},{scale:'.99 1.015',offset:.72},{scale:'1 1'}],{duration:245,easing:'ease-out'})
    }
    arrive?.()
    schedule(a)
  }
}
// A destination is occupied from the first step, including walks interrupted by a nap.
function roomFor(a, x, y, ignore = null) {
  const radius = z => (z.el?.offsetWidth || (z.bot ? 240 : 140)) * .45
  const clear = z => {
    if (z === a || z === ignore) return true
    const spot = z.goal || z
    return Math.abs(spot.y - y) > .27 || Math.abs(spot.x - x) * 3000 >= radius(a) + radius(z) + 6
  }
  return actors.every(clear) && staged.every(z => !isAnimal(z.kind) || clear(z))
}
function restSpot(a, obj) {
  if (obj === drag?.object || (obj.reserved && obj.reserved !== a)) return null
  if (staged.some(z => z !== a && (z.base === obj || z.perching === obj))) return null
  const y = a.bot ? clamp(obj.y + .012, .72, .96) :
    clamp(obj.y - ([RUG,MAT].includes(obj.kind) ? .01 : .065), .54, .93)
  return roomFor(a, obj.x, y) ? { x: obj.x, y } : null
}
function nearestRest(a, kinds, range = 1) {
  const seats = staged.filter(obj => kinds.includes(obj.kind) && Math.abs(obj.x-a.x) < range)
    .sort((l,r) => Math.abs(l.x-a.x) - Math.abs(r.x-a.x))
  for (const seat of seats) {
    const spot = restSpot(a, seat)
    if (spot) return spot
  }
  return null
}
function floorRest(a) {
  if (roomFor(a,a.x,a.y)) return null
  for (let i=1;i<20;i++) for (const sign of [-1,1]) {
    const x = a.x + sign*i*.055
    if (x>.045 && x<.955 && roomFor(a,x,.91)) return {x,y:.91}
  }
  return null
}
function routine(a) {
  if(!daily.enabled()||!actors.includes(a)||a.scene||a.duet||daily.working(a)||!state.auto||a.social||a.bot.sleep||a.motion)return
  if (a.nap) {
    a.nap = false
    a.steps = 0
    updateSleep(a)
    animate(a, 'wake')
    schedule(a)
    return
  }
  a.steps++
  if (a.steps >= [7, 5, 9, 4][a.bot.mood] || (state.night && a.steps >= 2)) {
    const sofa = nearestRest(a, daily.restKinds) || floorRest(a)
    const rest = () => {
      a.nap = true
      updateSleep(a)
      schedule(a)
    }
    if (sofa) walk(a, sofa.x, sofa.y, rest)
    else rest()
    return
  }
  if (isPet) {
    animate(a, 'play')
    schedule(a)
    return
  }
  if (friendlyVisit(a) || surprises.tick(a))return
  if (!isWidget && nimbo.inPod(a)) return
  if (actors.length>1 && Math.random()<0.42 && duets.start(a)) return
  const pets = staged.filter(
    (p) => isAnimal(p.kind) && !p.locked && !p.napping && !p.ball && drag?.object !== p,
  )
  if (pets.length && a.steps % 3 === 1) {
    const pet = pick(pets)
    const turns = a.steps
    bond(a, pet, pet.kind === 16 ? 'fetch' : 'petting')
    a.steps = turns
    return
  }
  daily.routine(a)
}
function reactToAgentTool(botId, toolName, ok = true) {
  if (state.reduce || (page !== 'home' && page !== 'pods')) return
  const actor = actors.find((a) => a.bot.id === botId)
  if (!actor || actor===drag?.actor || actor.bot.sleep) return
  if(actor.duet)duets.end(actor.duet)
  const preferred = {library_search:[32,0,CRT],ask_dood:[55,52,CRT],schedule_mission:[57,52,CRT],write_file:[53,56,1],read_extract:[32,1,CRT],run_shell:[1,53,CRT]}[toolName] || (
    toolName === 'web_search' || toolName === 'web_fetch'
      ? [13, 1, CRT]
      : toolName === 'recall_memory' || toolName === 'remember_fact' || toolName === 'forget_memory'
        ? [0, CRT, 1]
        : [1, CRT, 9])
  const target = preferred
    .map((k) => staged.find((p) => p.kind === k && p!==drag?.object))
    .find(Boolean)
  if (target) {
    walk(actor, clamp(target.x + (actor.x < target.x ? -0.055 : 0.055), 0.07, 0.93), clamp(target.y + 0.02, 0.62, 0.94))
    if (!target.el.classList.contains('powered')) {
      target.el.classList.add('powered')
      setTimeout(() => {
        if (!target.on) target.el.classList.remove('powered')
      }, 1500)
    }
  }
  const bounce = actor.el.querySelector('.bounce')
  if (bounce) {
    bounce.animate(
      ok
        ? [{ transform: 'translateY(0)' }, { transform: 'translateY(-10px)' }, { transform: 'translateY(0)' }]
        : [
            { transform: 'translateX(0)' },
            { transform: 'translateX(-5px)' },
            { transform: 'translateX(5px)' },
            { transform: 'translateX(0)' },
          ],
      { duration: ok ? 420 : 340, easing: 'ease-out' },
    )
  }
  if (ok && typeof sparkle === 'function') sparkle(actor.el, 'star')
}
function environmentFX(obj) {
  const stage = $('#stage')
  if (!stage || state.reduce) return
  const x = obj.x * stage.clientWidth,
    y = obj.y * stage.clientHeight - obj.el.offsetHeight * 0.6
  const height = stage.clientHeight
  if (obj.kind === 1) {
    const ufo = stage.querySelector('.ship')
    if (ufo)
      ufo.animate(
        [
          { transform: 'translate(40px,0)' },
          { transform: 'translate(310px,-85px)' },
          { transform: 'translate(540px,26px)' },
          { transform: 'translate(0,0)' },
        ],
        { duration: 2100, easing: 'ease-in-out' },
      )
  }
  if (obj.kind === 10) {
    const ball = obj.el.querySelector('svg')
    ball.animate(
      [0, 1, 2, 3, 4, 5, 6].map((i) => ({
        transform:
          'translateY(' + -1 * (i % 2) * (1 - i * 0.11) * height * 0.52 + 'px) rotate(' + i * 120 + 'deg)',
      })),
      { duration: 1750, easing: 'ease-out' },
    )
  }
  if (obj.kind === BAG) {
    const bagPart = obj.el.querySelector('.punchBag')
    if (bagPart) {
      bagPart.animate(
        [
          { transform: 'rotate(0deg)' },
          { transform: 'rotate(24deg)', offset: 0.16 },
          { transform: 'rotate(-16deg)', offset: 0.42 },
          { transform: 'rotate(9deg)', offset: 0.66 },
          { transform: 'rotate(-4deg)', offset: 0.84 },
          { transform: 'rotate(0deg)' },
        ],
        { duration: 980, easing: 'ease-out' },
      )
    }
  }
  if (obj.kind === 13) {
    for (let i = 0; i < 8; i++) {
      const meteor = document.createElement('span')
      meteor.className = 'meteor'
      meteor.style.left = obj.x * 100 + (Math.random() - 0.5) * 23 + '%'
      stage.append(meteor)
      meteor.animate(
        [
          { opacity: 0, transform: 'translate(100px,-55px) rotate(-32deg)' },
          { opacity: 1, offset: 0.35 },
          { opacity: 0, transform: 'translate(-250px,175px) rotate(-32deg)' },
        ],
        { duration: 860, delay: i * 173, fill: 'both' },
      )
      setTimeout(() => meteor.remove(), 2400)
    }
  }
  const palette = [
    '#aff77b',
    '#6dffff',
    '#e8a4ff',
    '#ff9db7',
    '#9efbff',
    '#ffda58',
    '#f996bb',
    '#fff497',
    '#a9fb6b',
    '#ac98ff',
    '#ff875b',
    '#fb8cab',
  ]
  const fx = document.createElement('span')
  fx.className = 'effect'
  stage.append(fx)
  const total = obj.kind < 6 ? 15 : 7
  for (let i = 0; i < total; i++) {
    const dot = document.createElement('i')
    dot.style.background = palette[obj.kind % palette.length]
    dot.style.left = x + 'px'
    dot.style.top = y + 'px'
    fx.append(dot)
    const dx = (Math.random() - 0.5) * Math.min(360, stage.clientWidth * 0.55)
    const h = height * (0.13 + Math.random() * 0.42)
    const fall = [2, 3, 5, 11].includes(obj.kind)
    if (obj.kind === 0 || obj.kind === 4) {
      dot.style.background = 'transparent'
      dot.style.border = '2px solid ' + palette[obj.kind % palette.length]
    }
    if (obj.kind === 1 || obj.kind === 9) dot.style.borderRadius = 0
    dot.animate(
      [
        { transform: 'scale(.3)', opacity: 0 },
        { transform: 'translate(' + dx * 0.45 + 'px,' + -h * 0.68 + 'px)', opacity: 1, offset: 0.34 },
        { transform: 'translate(' + dx + 'px,' + (fall ? 50 : -h) + 'px) scale(.5)', opacity: 0 },
      ],
      { duration: 1000 + Math.random() * 800, delay: 35 * i, easing: 'ease-out', fill: 'both' },
    )
  }
  setTimeout(() => fx.remove(), 2450)
}
function toggleProp(obj, persist = true, subtle = false) {
  obj.on = !obj.on
  const owner = obj.owner || current()
  obj.el.innerHTML =
    prop(obj.kind, obj.on, obj.item) + (obj.kind === CRT && typeof tubeDisplay === 'function' ? tubeDisplay(owner) : '')
  obj.el.classList.toggle('powered', obj.on)
  if (!state.reduce && !subtle) {
    const svg = obj.el.querySelector('svg')
    if (svg && obj.kind !== FRIDGE && obj.kind !== RUG && obj.kind !== MAT && obj.kind !== BAG) {
      svg.animate(
        [{ transform: 'scale(1)' }, { transform: 'scale(.89,1.09) rotate(5deg)' }, { transform: 'scale(1)' }],
        { duration: 460 },
      )
    }
    environmentFX(obj)
  }
  if (obj.item && persist) {
    if (obj.item.virtual && current().items.length < 48) {
      delete obj.item.virtual
      delete current().noScreen
      current().items.push(obj.item)
    }
    obj.item.on = obj.on
    refreshContext()
    saveScene()
  }
}
function addProp(stage, kind, x, y, item, owner = current()) {
  const el = document.createElement('button')
  const obj = { el, kind, x, y, item, owner, on: item?.on || false }
  el.className = 'object' + (item ? ' placed' : '') + (obj.on ? ' powered' : '')
  el.dataset.kind = kind
  if (kind === CRT) el.classList.add('crtScreen')
  if(item?.virtual)el.classList.add('wallMount')
  if (kind === RUG) el.classList.add('floorMat', 'rugItem')
  if (kind === MAT) el.classList.add('floorMat', 'gymMat')
  if (kind === FRIDGE) el.classList.add('fridgeProp')
  if (kind === STOVE) el.classList.add('stoveProp')
  if (kind === BAG) el.classList.add('punchProp')
  el.innerHTML =
    prop(kind, obj.on, item) + (kind === CRT && typeof tubeDisplay === 'function' ? tubeDisplay(owner) : '')
  if (isAnimal(kind)) {
    el.classList.add('critter', 'species-' + objects[kind])
    el.dataset.label = item.name
    el.dataset.sleep = t('sleepSymbol')
  }
  el.title = item?.name || (kind===28 ? t('fruit'+(item?.fruit||0)) : t(objects[kind]))
  el.setAttribute('aria-label', el.title)
  stage.append(el)
  staged.push(obj)
  position(obj)
  if (isAnimal(kind)) petLater(obj)
  el.onpointerdown = (e) => beginDrag(e, null, obj, stage)
  el.onclick = (e) => {
    if (!e.detail) activate(obj)
  }
}
function activate(obj, direct = false) {
  if(!direct)soundscape.cue()
  if (erase) {
    furnishing.leave()
    const store=habitatStore()
    if(page==='pods'&&podFixtures[store.room]?.includes(obj.kind)){
      store.removedFixtures??={}
      store.removedFixtures[store.room]=[...new Set([...(store.removedFixtures[store.room]||[]),obj.kind])]
    }
    if(obj.reserved)daily.cancel(obj.reserved)
    detachShelf(obj)
    store.items=store.items.filter(p=>p!==obj.item)
    if(page==='pods'&&obj.kind===CRT)store.noScreen=true
    render()
    saveScene()
    return
  }
  if (isAnimal(obj.kind)) {
    petActions(obj)
    return
  }
  if (!direct && objectChoices(obj)) return
  if (obj.kind === CRT) {
    if (typeof openScreenThread === 'function') openScreenThread(obj.owner || current())
    else enterChat(state.selected)
    return
  }
  if (page==='pods' && obj.on && obj.kind===1 && current().workspace && bridge && typeof openWorktreeSheet==='function')
    return openWorktreeSheet(current().id)
  const a=actors.find(a=>a.bot===current())
  if(!a || daily.working(a))return
  const dog=staged.find(p=>p.kind===16&&!p.locked)
  if(dog&&obj.kind===10)return bond(a,dog,'fetch')
  daily.perform(a,obj,true)
}
function addActor(stage, bot, x, y) {
  const el = document.createElement('button')
  el.className = 'actor mood' + bot.mood
  el.style.setProperty('--delay', -Math.random() * 4 + 's')
  el.setAttribute('aria-label', bot.name)
  el.innerHTML = `<span class="shadow"></span><span class="bounce">${creature(bot)}</span><span class="zzz">${t('sleepSymbol')}</span><span class="speech"></span>`
  stage.append(el)
  const a = { stage, el, bot, x, y, steps: 0, nap: false, pupils: el.querySelectorAll('.pupil') }
  actors.push(a)
  position(a)
  updateSleep(a)
  schedule(a)
  if (!isPet) {
    el.onpointerdown = (e) => beginDrag(e, a, null, stage)
    el.onclick = (e) => {
      if (!e.detail) touch(a)
    }
  }
}
function touch(a) {
  soundscape.cue()
  wake(a)
  if (!isPet) {
    state.selected = state.bots.indexOf(a.bot)
    if (acknowledge(state.selected)) cueActivity()
    controls()
    save()
  }
  animate(a, 'pet', isPet ? '' : pick([t('hi' + a.bot.mood), '!', '...']))
  schedule(a)
}
function beginDrag(e, actor, object, stage) {
  if (drag || e.button !== 0) return
  e.preventDefault()
  const node = e.currentTarget
  if (actor) stop(actor)
  if (object?.reserved)daily.cancel(object.reserved)
  if (object && isAnimal(object.kind)) {
    object.wasSleeping = object.napping
    if (object.base && object.locked) fallToFloor(object,false)
    releasePet(object)
  }
  node.setPointerCapture(e.pointerId)
  const r = stage.getBoundingClientRect(),
    a = actor || object
  const x = a.x,
    y = a.y
  const base=object?.base
  const abort=()=>node.onpointercancel?.({type:'pointercancel'})
  drag = { actor, object, abort }
  let moved = false
  node.onpointermove = (ev) => {
    if (!drag || (!actor && !object.item && (page!=='pods'||current().items.length>=48)) || (erase && object)) return
    let dx = ev.clientX - e.clientX,
      dy = ev.clientY - e.clientY
    if (!moved && Math.hypot(dx, dy) < 5) return
    if (!moved && object) {
      object.drop?.cancel()
      object.base = null
      object.load = staged.filter(z => z.base === object).map(z => [z,z.x-x])
    }
    moved = true
    node.classList.add('held')
    a.x = clamp(x + dx / r.width, 0.032, 0.968)
    a.y = clamp(y + dy / r.height, Math.min(0.67, node.offsetHeight / stage.clientHeight + 0.05), 0.98)
    position(a)
    for (const [z,offset] of object?.load || []) {
      if (z.base !== object) continue
      z.x = a.x + offset
      z.y = restHeight(a)
      position(z)
    }
    if(sceneSpeech?.actor===a)positionSpeech()
  }
  node.onlostpointercapture = node.onpointerup = node.onpointercancel = (ev) => {
    node.onpointermove = node.onpointerup = node.onpointercancel = node.onlostpointercapture = null
    drag = null
    node.classList.remove('held')
    if (ev.type!=='pointerup') {
      a.x=x
      a.y=y
      if(object){
        object.base=base
        for(const [z,offset] of object.load||[]){
          if(z.base===object){z.x=x+offset;z.y=restHeight(object);position(z)}
        }
        object.load=null
        if(isAnimal(object.kind))petSleep(object,object.wasSleeping)
      }else schedule(actor)
      position(a)
      return
    }
    if (!moved) {
      if (actor) touch(actor)
      else {
        if (isAnimal(object.kind)) object.napping = object.wasSleeping
        activate(object)
      }
      return
    }
    if (actor) {
      wake(actor)
      const by = staged.find((p) => Math.abs(p.x - a.x) < 0.09 && Math.abs(p.y - a.y) < 0.22)
      if (by && isAnimal(by.kind)) {
        bond(actor, by, by.kind === 16 ? 'fetch' : 'petting')
        return
      }
      if(by && daily.perform(a,by,true))return
      const ground = clamp(a.y, 0.74, 0.96)
      const spot = landing(a, a.x, ground)
      walk(a, spot.x, ground, () => {
        animate(a, 'pet')
      })
    } else if (object.item || page==='pods') {
      if(!object.item){
        object.item={kind:object.kind,x:a.x,y:a.y,on:object.on}
        current().items.push(object.item)
        object.el.classList.add('placed')
      }
      if (object.item.virtual && current().items.length < 48) {
        delete object.item.virtual
        object.el.classList.remove("wallMount")
        delete current().noScreen
        current().items.push(object.item)
      }
      fallToFloor(object)
      for (const [z,offset] of object.load || []) {
        if (z.base !== object) continue
        z.x = a.x + offset
        z.y = restHeight(a)
        savePosition(z)
      }
      object.load = null
      Object.assign(object.item, { x: a.x, y: a.y })
      if (isAnimal(object.kind)) petLater(object)
      saveScene()
    }
  }
}
function startStage(stage) {
  const pod = page === 'pods'
  stage.dataset.view = page
  recap.mount(stage.parentElement)
  const room = pod ? current().room : state.common
  const list = pod ? [current()] : state.bots
  setSky()
  if(pod)for(const o of roomAnchors(room,current()))addProp(stage,o.kind,o.x,o.y)
  const inv=pod?podInventory(current()):habitatStore().items
  for(const item of inv)addProp(stage,item.kind,item.x,item.y,item,current())
  if(!isWidget&&!isPet&&!isEdge){
    const now=Date.now()
    let changed=false
    while(surprises.grow(null,now))changed=true
    if(changed)saveScene()
  }
  for(const o of staged){
    if (!o.item) continue
    o.base = supportAt(o)
    position(o)
  }
  list.forEach((bot, i) => {
    const cols = Math.min(4, list.length),
      row = Math.floor(i / cols)
    const count = Math.min(cols, list.length - row * cols)
    const gap = count === 4 ? 0.083 : 0.091
    const x = 0.5 + ((i % cols) - (count - 1) / 2) * gap
    const last = positions.get(bot)?.[page]
    const y = last?.y ?? (list.length > 4 ? 0.71 + row * 0.245 : 0.874 - (i % 2) * 0.069)
    const target = last ? landing({ bot }, last.x, y) : { x, y }
    addActor(stage, bot, target.x, target.y)
  })
  let initial = true
  observer = new ResizeObserver(() => {
    const w = stage.clientWidth,
      h = stage.clientHeight
    if(!stage.isConnected)return
    if (!initial) duets.clear(true)
    if (!initial)
      for (const a of actors)
        if (a.motion) {
          stop(a)
          schedule(a)
        }
    initial = false
    const size = Math.min(
      w * (pod ? 0.34 : list.length >= 4 ? 0.21 : 0.236),
      h * (list.length > 4 ? 0.33 : pod ? 0.62 : 0.47),
      pod ? 320 : 240,
    )
    stage.style.setProperty('--size', size + 'px')
    stage.style.setProperty('--item', Math.min(w * 0.18, h * 0.375) + 'px')
  })
  observer.observe(stage)
  setupCamera(stage)
  const focus = actors.find((a) => a.bot === current())
  if (focus && lens.follow && Math.abs(focus.x - lens.x) > lens.view * 0.4) lens.track(focus.x)
  stage.onpointermove = (e) => {
    if (drag || state.reduce || nextFrame) return
    nextFrame = requestAnimationFrame(() => {
      nextFrame = 0
      for (const a of actors) {
        if(!a.duet&&!a.scene&&!a.nap&&!a.bot.sleep)aim(a.pupils, e.clientX, e.clientY, 5)
      }
    })
  }
  stage.onclick = (e) => {
    if (e.target !== stage) return
    const r = stage.getBoundingClientRect(),
      a = actors.find((a) => a.bot === current())
    if (a) {
      wake(a)
      const target = landing(
        a,
        (e.clientX - r.left) / r.width,
        clamp((e.clientY - r.top) / r.height, 0.72, 0.96),
      )
      walk(a, target.x, target.y)
    }
  }
}

// Project the cursor into each eye's coordinates, including mirrored and rotated parts.
function aim(pupils, x, y, limit, radius=56) {
  const positions = []
  for (const eye of pupils) {
    const matrix = eye.parentNode.getScreenCTM()
    if (!matrix) continue
    const pt = new DOMPoint(x, y).matrixTransform(matrix.inverse())
    const box = eye.getBBox(),
      dx = pt.x - box.x - box.width / 2,
      dy = pt.y - box.y - box.height / 2
    const scale = limit / Math.max(radius, Math.hypot(dx, dy))
    if (Number.isFinite(scale)) positions.push([eye, dx * scale, dy * scale])
  }
  for (const [eye, dx, dy] of positions) eye.style.transform = 'translate(' + dx + 'px,' + dy + 'px)'
}
