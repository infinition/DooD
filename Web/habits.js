'use strict'
let trackingFrame
function releasePets() {
  petPairs.clear(false)
  cancelAnimationFrame(trackingFrame)
  $('.petActions')?.remove()
  for (const p of staged) {
    clearTimeout(p.timer)
    p.motion?.cancel()
    p.ball?.remove()
  }
}
function creaturePause(hidden) {
  if (hidden) petPairs.clear(false)
  for (const p of staged.filter((o) => isAnimal(o.kind))) {
    if (hidden) {
      if (p.base && p.locked) {
        releasePet(p)
        fallToFloor(p, false)
      }
      clearTimeout(p.timer)
      p.motion?.pause()
    } else if (p.motion) p.motion.play()
    else petLater(p)
  }
}
function petLater(p, ms) {
  clearTimeout(p.timer)
  if (!visible || (!appActive && !isWidget && !isPet && !isEdge) || !daily.enabled() || !state.auto || !staged.includes(p) || p === drag?.object || p.locked) return
  const pace = {sprint:.66,doze:1.55,shy:1.22}[daily.trait(p.item)] || 1
  p.timer = setTimeout(() => petStep(p), ms ?? (p.napping ? 14000 : (3100 + Math.random() * 4900)*pace*presenceFactor()))
}
function petSleep(p, nap) {
  p.napping = nap
  p.el.classList.toggle('dozing', nap)
  p.el.classList.remove('trotting')
  petLater(p)
}
function releasePet(p) {
  if (p.pair) petPairs.end(p.pair)
  for(const ride of p.ride||[])ride.cancel()
  p.ride=null
  p.perching=null
  p.base = null
  p.el.classList.remove('perched')
  clearTimeout(p.timer)
  if (p.motion) {
    const r = p.el.getBoundingClientRect(),
      box = p.el.parentNode.getBoundingClientRect()
    p.x = (r.left + r.width / 2 - box.left) / box.width
    p.y = (r.bottom - box.top) / box.height
    p.motion.onfinish = null
    p.motion.cancel()
    p.motion = null
    position(p)
  }
  p.locked = false
  p.goal = null
  p.ball?.remove()
  p.ball = null
  p.napping = false
  p.el.classList.remove('dozing', 'trotting')
}
// Scene pixels per millisecond and distance travelled in one complete cycle.
const petPaces = {
  15: ['stalk', .205, 72], 16: ['trot', .28, 84], 17: ['glide', .10, 79],
  19: ['scurry', .30, 65], 20: ['pulse', .14, 127], 21: ['jet', .26, 192],
  58: ['pulse', .18, 123], 59: ['flight', .245, 93], 60: ['hover', .18, 179],
  61: ['waddle', .19, 72], 62: ['glide', .095, 92], 63: ['waddle', .18, 62],
  64: ['swim', .22, 126], 65: ['march', .225, 65], 72: ['march', .29, 72],
  73: ['bound', .275, 113], 74: ['lumber', .145, 83], 75: ['flight', .21, 130],
  76: ['buzz', .26, 160], 77: ['scurry', .27, 49], 78: ['slither', .17, 116],
  79: ['pulse', .173, 109],
}
function petStride(kind, dx, dy, temperament) {
  const [gait, speed, stride] = petPaces[kind] || ['trot', .21, 72]
  const distance = Math.hypot(dx, dy)
  const factor = { sprint: 1.28, doze: .79, shy: .9 }[temperament] || 1
  const duration = clamp(distance / (speed * factor), 260, 8500)
  const cycles = Math.max(1, Math.min(Math.round(distance / stride), Math.floor(duration / 165)))
  // A planted foot travels backwards for half a beat. The 160 unit rig renders at 128px.
  const step = clamp(Math.abs(dx) / (4 * .8 * cycles), 1, 23)
  return { gait, duration, beat: duration / cycles, step, lift: clamp(distance / cycles * .14, 2, 13) }
}
function trot(p, x, y, done) {
  p.base = null
  clearTimeout(p.timer)
  if (!staged.includes(p)) return
  if(p.motion){
    const progress=p.motion.effect.getComputedTiming().progress??0
    if(p.goal){p.x+=(p.goal.x-p.x)*progress;p.y+=(p.goal.y-p.y)*progress}
    p.motion.onfinish=null
    p.motion.cancel()
    position(p)
  }
  const dx = (x - p.x) * 3000,
    dy = (y - p.y) * 560
  if (Math.abs(dx) > 4) p.el.classList.toggle('faceRight', dx > 0)
  p.el.classList.add('trotting')
  const { gait, duration, beat, step, lift } = petStride(p.kind, dx, dy, daily.trait(p.item))
  p.el.dataset.gait = gait
  p.el.style.setProperty('--beat', beat + 'ms')
  p.el.style.setProperty('--step', step + 'px')
  p.el.style.setProperty('--lift', lift + 'px')
  p.goal={x,y}
  p.motion=p.el.animate(groundFrames(p,dx,dy,y),{duration:state.reduce ? 75 : duration, easing:'cubic-bezier(.13,.095,.87,.905)'})
  p.motion.onfinish = () => {
    p.x = x
    p.y = y
    p.motion = null
    p.goal = null
    p.el.classList.remove('trotting')
    position(p)
    done?.()
    if (!p.motion && !p.locked && !p.napping) petLater(p)
  }
}
function petStep(p) {
  if([21,72].includes(p.kind)&&!p.napping&&actors[0]&&p.turn===2&&Math.random()<.54){
    p.turn++
    return chaseLight(p,actors[0])
  }
  if (p.napping) {
    petSleep(p, false)
    p.turn = 0
    return
  }
  p.turn = (p.turn || 0) + 1
  const temper=daily.trait(p.item)
  if (p.turn > 1 && p.turn < 5 && petPairs.start(p)) return
  if(actors.length&&p.turn===1){
    const owner=actors[0]
    const friends=actors.filter(a=>!a.bot.sleep&&!a.motion&&!a.scene&&!a.duet&&!a.busy&&!a.social&&!daily.working(a))
    const familiar=daily.learns(owner.bot)?friends.filter(z=>p.item.pal===z.bot.id||z.guest&&daily.bondType(z.bot,owner.bot)>1):[]
    const circle=familiar.length?familiar:friends
    const preferred=circle[daily.seed(p.item.name)%Math.max(1,circle.length)]
    if(temper==='cuddle'&&preferred&&Math.random()<.54)return liftPet(p,preferred)
    if(temper==='shy'&&owner&&Math.abs(owner.x-p.x)<.11)
      return trot(p,clamp(p.x+(p.x>owner.x ? .105 : -.105),.035,.965),.78)
    const favorite={snack:[29],doze:[36,40,6],nosy:[33,32,1,43],mischief:[10,8,7,9,35],sprint:[10,39]}[temper]
    const obj=favorite?.map(k=>staged.find(z=>z.kind===k&&z!==drag?.object&&!z.reserved)).find(Boolean)
    if(obj){
      if(obj.kind===29&&obj.on)return feedPet(p,obj)
      if(surfaceHeightFor(obj)>0&&['doze','nosy'].includes(temper))return liftPet(p,obj)
      trot(p,clamp(obj.x+(p.x<obj.x?-.038:.038),.035,.965),.91,()=>{
        if(!state.reduce&&!obj.reserved&&staged.includes(obj)&&obj!==drag?.object)
          obj.el.querySelector('svg')?.animate([{rotate:'0deg'},{rotate:'9deg'},{rotate:'-6deg'},{rotate:'0deg'}],570)
      })
      return
    }
  }
  if (p.turn===2) {
    const bowl=staged.find(z=>z.kind===BOWL&&z.on&&!z.base&&z!==drag?.object)
    if (bowl) return feedPet(p,bowl)
    const perch=staged.find(z=>z.kind===PERCH&&z!==drag?.object)
    if (perch) return liftPet(p,perch)
    const owner=actors[0]
    if(owner&&!owner.motion&&!owner.bot.sleep&&!owner.duet&&!owner.busy&&!owner.scene&&!daily.working(owner)&&Math.random()<.35)return liftPet(p,owner)
  }
  if (p.turn >= (state.night || temper==='doze' ? 2 : temper==='sprint'?7:5)) {
    const couch = nearestRest(p, [6,14,22,25,36,40], .28) || floorRest(p)
    if (couch) trot(p, couch.x, couch.y, () => petSleep(p,true))
    else petSleep(p, true)
    return
  }
  const object = pick(
    staged.filter(
      (o) => !o.reserved && o !== drag?.object && [2, 3, 7, 8, 9, 10, 11, 13, 23, 26].includes(o.kind) && Math.abs(o.x - p.x) < 0.28,
    ),
  )
  if (object && p.turn % 2 === 0) {
    trot(p, clamp(object.x + (p.x < object.x ? -0.046 : 0.046), 0.03, 0.97), 0.9, () => {
      if (staged.includes(object) && drag?.object !== object) toggleProp(object, false)
      if (!state.reduce) sparkle(p.el, 'pet')
    })
  } else {
    const owner = actors[0]
    const x = owner?.x ?? 0.5
    const side = Math.random() < 0.5 ? -1 : 1
    const desired = clamp(x + side * (0.08 + Math.random() * 0.076), 0.035, 0.965)
    const place = landing(p, desired, 0.93, true)
    trot(p, place.x, place.y)
  }
}
function landing(a, x, y, small = false) {
  const low = small ? 0.033 : 0.052
  const occupied = [...actors, ...staged].filter((z) => z !== a && z !== drag?.object)
  const candidates = [0, 0.024, -0.024, 0.048, -0.048, 0.072, -0.072, 0.1, -0.1, 0.135, -0.135]
  let best = Infinity,
    spot
  for (const shift of candidates) {
    const px = clamp(x + shift, low, 1 - low)
    const cost = occupied.reduce((score, z) => {
      const at = z.goal || z
      if (Math.abs(at.y - y) > 0.28) return score
      const gap = (small ? 0.021 : 0.04) + (z.bot ? 0.041 : 0.022)
      return score + Math.max(0, gap - Math.abs(at.x - px)) * 8
    }, Math.abs(shift))
    if (cost < best) {
      best = cost
      spot = { x: px, y }
    }
  }
  return spot
}
function nearPosition(actor, p) {
  const side = p.x < actor.x ? 1 : -1
  const gap = isAnimal(p.kind) ? 0.062 : clamp((actor.el.offsetWidth*.405+p.el.offsetWidth*.405)/actor.stage.clientWidth,.049,.107)
  const y = clamp(p.y - .01, .79, .9)
  for (const dir of [side, -side]) {
    const x = p.x + dir * gap
    if (x >= .046 && x <= .954 && roomFor(actor, x, y, p)) return { x, y }
  }
  return landing(actor, p.x + side * gap, y)
}
function petActions(p) {
  $('.petActions')?.remove()
  const overlay = document.createElement('div')
  overlay.className = 'petActions'
  overlay.innerHTML = `<div class="shade"></div><aside class="popup"><h3>${esc(p.item.name)}</h3>
 ${['petting', 'fetch', ...(staged.some(o=>o!==p&&isAnimal(o.kind))?['playTogether']:[]), ...([21,72].includes(p.kind)?['plugIn','chase']:[]), 'onDood', p.napping ? 'wake' : 'nap', 'run', 'change', 'close'].map((k) => btn('animal:' + k, t(k), k)).join('')}</aside>`
  document.body.append(overlay)
  const priorNap = p.napping
  releasePet(p)
  p.locked = true
  overlay.onclick = (e) => {
    const k = e.target.closest('button')?.dataset.action.split(':')[1] || 'close'
    overlay.remove()
    if (!staged.includes(p)) return
    p.locked = false
    if (k === 'playTogether') {
      if (!petPairs.start(p,true)) {
        toast(t('noPlaymate'))
        petSleep(p,priorNap)
      }
      return
    }
    if (k === 'change') {
      makeAnimal(p.kind, habitatStore().items.indexOf(p.item))
      petLater(p)
      return
    }
    if (k === 'nap' || (priorNap && k === 'close')) {
      petSleep(p, true)
      return
    }
    if (k === 'close' || k === 'wake') {
      petSleep(p, false)
      return
    }
    const a = actors.find(z=>z.bot===current())||actors[0]
    if(k==='plugIn'){
      const station=staged.find(o=>[1,18,47].includes(o.kind))
      trot(p,clamp((station?.x||a.x)+.05,.05,.95),.89,()=>{
        if(!state.reduce)sparkle(p.el,'power')
        petSleep(p,true)
      })
      return
    }
    if(k==='chase')return chaseLight(p,a)
    if (k === 'onDood') {
      wake(a)
      liftPet(p,a)
      return
    }
    if (k === 'run') {
      trot(p, clamp(a.x + (a.x > 0.5 ? -0.072 : 0.072), 0.03, 0.97), 0.9)
      return
    }
    if (lens) {
      lens.follow = true
      lens.command('focus')
    }
    bond(a, p, k)
  }
}
function bond(a, p, kind) {
  if (!p || !staged.includes(p) || p.locked) return
  wake(a)
  releasePet(p)
  p.locked = true
  const dest = nearPosition(a, p)
  walk(
    a,
    dest.x,
    dest.y,
    () => {
      a.partner = null
      if (!p.locked || drag?.object === p || !staged.includes(p)) return
      p.locked = false
      const left = p.x < a.x
      const side = left ? 'leftArm' : 'rightArm'
      const hand = a.el.querySelector(`[data-rig="${side}"] .arm,[data-rig="${side}"] .handmade`)
      if (hand && kind === 'fetch' && !state.reduce)
        hand.animate(
          [
            { transform: 'rotate(0)' },
            { transform: 'rotate(49deg) translate(-5px,0)' },
            { transform: 'rotate(28deg)' },
          ],
          { duration: 510, iterations: 1, direction: 'alternate' },
        )
      if (kind === 'fetch') {
        throwBall(a, p)
        express(a.el, 'laugh')
      } else {
        express(a.el, 'love')
        if (!state.reduce) {
          const reach = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
          reach.classList.add('reach')
          reach.setAttribute('viewBox', '0 0 200 200')
          const ratio = 200 / a.el.offsetWidth,
            tx = 100 + (p.x - a.x) * 3000 * ratio,
            ty = 200 + ((p.y - a.y) * 560 - p.el.offsetHeight * 0.83) * ratio
          const sx = left ? 54 : 146
          reach.innerHTML = `<path d="M${sx} 126Q${(sx + tx) / 2} ${ty - 42} ${tx} ${ty}" stroke="#121128" stroke-linecap="round" stroke-width="7" fill="none"/><ellipse cx="${tx}" cy="${ty}" rx="14" ry="7" fill="${colors[a.bot.color]}" stroke="#121128" stroke-width="4"/>`
          if (hand) hand.style.visibility = 'hidden'
          a.el.append(reach)
          a.el.classList.add('reaching')
          reach.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-13px) rotate(3deg)' }], {
            iterations: 6,
            direction: 'alternate',
            duration: 290,
          })
          a.finishReach=()=>{
            clearTimeout(a.reachTimer)
            a.finishReach=null
            reach.remove()
            a.el.classList.remove('reaching')
            if (hand) hand.style.visibility = ''
          }
          a.reachTimer=setTimeout(a.finishReach,1780)
          sparkle(p.el, 'pet')
          p.el
            .querySelector('svg')
            .animate(
              [
                { transform: 'rotate(0)' },
                { transform: 'translateY(-13px) rotate(9deg)' },
                { transform: 'rotate(0)' },
              ],
              { duration: 600, iterations: 3 },
            )
        }
        petLater(p, 3400)
      }
    },
    2200,
  )
  a.partner = p
}
function throwBall(a, p) {
  const stage = a.stage,
    dir = p.x > a.x ? 1 : -1
  const side = a.x > 0.77 ? -1 : a.x < 0.23 ? 1 : dir
  const ball = document.createElement('div')
  ball.className = 'thrown'
  const start = a.x + side * 0.04,
    finish = clamp(a.x + side * clamp((lens?.view ?? 0.4) * 0.36, 0.091, 0.171), 0.045, 0.955)
  const d = (finish - start) * 3000
  ball.style.left = start * 100 + '%'
  ball.style.top = (a.y - 0.24) * 100 + '%'
  stage.append(ball)
  p.ball = ball
  const h = (0.897 - a.y + 0.24) * 560
  const flight = ball.animate(
    [
      { transform: 'translate(0,0)' },
      { transform: `translate(${d * 0.35}px,-125px) rotate(175deg)`, offset: 0.33 },
      { transform: `translate(${d * 0.76}px,${h}px) rotate(360deg)`, offset: 0.69 },
      { transform: `translate(${d * 0.89}px,${h - 48}px) rotate(456deg)`, offset: 0.84 },
      { transform: `translate(${d}px,${h}px) rotate(555deg)` },
    ],
    { duration: state.reduce ? 0 : 1110, fill: 'forwards' },
  )
  trot(p, finish, 0.92, () => {
    flight.cancel()
    p.el.append(ball)
    ball.style.left = '48%'
    ball.style.top = '53%'
    trot(p, clamp(a.x + side * 0.067, 0.04, 0.96), 0.93, () => {
      ball.remove()
      p.ball = null
      if (!state.reduce) sparkle(p.el, 'pet')
    })
  })
}
function followActor(a) {
  if (state.reduce || a?.social || !lens?.follow || !visible || !daily.enabled() || !a || a.bot !== current() || !a.motion || a.guest) return
  cancelAnimationFrame(trackingFrame)
  const animation = a.motion
  const tick = () => {
    if (!daily.enabled() || !lens?.follow || a.motion !== animation || !a.el.isConnected) return
    const progress = animation.effect.getComputedTiming().progress ?? 0
    if (a.goal) lens.track(a.x + (a.goal.x - a.x) * progress)
    trackingFrame = requestAnimationFrame(tick)
  }
  trackingFrame = requestAnimationFrame(tick)
}

function chaseLight(p,a){
  releasePet(p)
  if(state.reduce)return trot(p,clamp(a.x+.07,.04,.96),.91)
  const dot=document.createElement('span')
  dot.className='laserDot'
  a.stage.append(dot)
  p.ball=dot
  let i=0
  function go(){
    if(!dot.isConnected || p.ball!==dot)return
    if(++i>4){
      dot.remove()
      p.ball=null
      sparkle(p.el,'power')
      return
    }
    const x=clamp(a.x+(i%2?.084:-.084)+Math.random()*.04,.045,.955)
    const y=.83+Math.random()*.11
    dot.style.left=x*100+'%'
    dot.style.top=(y-.016)*100+'%'
    trot(p,x,y,go)
  }
  go()
}
