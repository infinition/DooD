'use strict'
const TREE = 27,
  PEAR = 28,
  BOWL = 29,
  TABLE = 30,
  PERCH = 31
function orchardArt(n, on, item={}) {
  const pear = item.fruit ? fruitDrawing(item.fruit) : `<path d="M75 41Q68 16 92 10" fill="none" stroke="#624138" stroke-width="8"/><path d="M80 34Q90 2 128 23Q115 54 80 34" fill="#9bdd51"/><path d="M80 38C125 36 96 65 127 85C172 145 38 173 24 117C18 88 47 80 52 62Q57 33 80 38" fill="#ff7469"/><path d="M38 109Q40 99 53 94" stroke="#ffe0ab" stroke-width="9"/>`
  if (n === PEAR) return pear
  if (n === TREE)
    return `<path d="M57 146Q84 108 37 64L48 55L76 85L99 38L116 45L93 96L104 148Z" fill="#875153"/><path d="M77 128L82 112" stroke="#e9a364"/>${round(37, 131, 84, 20, '#686092', 9)}<g class="env-swaySlow">${point(43, 63, 36, '#1c9579')}${point(114, 58, 39, '#238464')}${point(80, 40, 36, '#73cc63')}${point(78, 69, 32, '#43b379')}${on ? point(39, 51, 7, '#fff2b0') + point(99, 73, 6, '#ffb8ed') : group(14, 32, pear, 0.31) + group(61, 1, pear, 0.28) + group(98, 47, pear, 0.32)}</g>`
  if (n === BOWL)
    return `<path d="M7 132L24 79Q81 56 136 79L153 132Q92 162 7 132" fill="#36aebe"/><ellipse cx="80" cy="79" rx="56" ry="15" fill="#124261"/>${on ? seq(9, (i) => point(39 + i * 10, 74 - (i % 3) * 6, 10, '#f3a955')) : ''}${point(81, 121, 10, '#ffe9b2')}${seq(3, (i) => point(68 + 13 * i, 108 - (i % 2) * 4, 4, '#ffe9b2'))}`
  if (n === TABLE)
    return `${[21, 119].map((x) => round(x, 76, 19, 71, '#625675') + round(x - 6, 137, 31, 12, '#b3b0d7')).join('')}${round(5, 63, 150, 26, '#9b6165', 11)}${round(4, 58, 152, 19, '#ffb973', 9)}${round(22, 63, 62, 7, '#ffda99', 3)}`
  if (n === PERCH)
    return `${round(16, 136, 128, 15, '#8068a8')}${round(72, 24, 24, 116, '#fdac75')}${seq(7, (i) => round(72, 36 + i * 14, 24, 6, '#99575e'))}${round(34, 84, 94, 58, '#995bab', 24)}${point(80, 116, 22, '#251f45')}<path fill="#cd85e2" d="M19 11Q80 28 142 11L135 37H28Z"/><g class="env-sway"><path d="M122 37V68"/>${point(122, 69, 11, '#ffdc62')}</g>`
  return ''
}

// Heights refer to the painted shelf, measured up from its floor contact in stage pixels.
const shelfHeights = { 5: 82, 6: 66, 9: 144, 23: 143, 24: 94, 30: 140, 31: 167, 32: 146, 33: 132, 40: 82, 42: 145, 43: 56, 68: 145 }
const canRest = (k) => [7, 8, 10, 11, 18, 28, 29, 34, 38, 49, 55, 69, 71].includes(k) || isAnimal(k)
function surfaceHeightFor(z) {
  if (!z) return 0
  const custom = Number(z.item?.surfaceHeight)
  if (Number.isFinite(custom) && custom > 12 && custom < 260) return custom
  return shelfHeights[z.kind] || 0
}
function supportAt(o, x = o.x, y = o.y, snap = 0.024) {
  if (!canRest(o.kind)) return null
  return staged
    .filter(
      (z) =>
        z !== o &&
        surfaceHeightFor(z) > 0 &&
        z !== drag?.object &&
        Math.abs(z.x - x) < (z.kind === TABLE || z.kind === 24 || z.kind === 5 ? 0.033 : 0.019) &&
        Math.abs(z.y - surfaceHeightFor(z) / 560 - y) < snap,
    )
    .sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0]
}
function restHeight(base) {
  return base.y - surfaceHeightFor(base) / 560
}
function savePosition(o) {
  if (o.item && !isAnimal(o.kind)) Object.assign(o.item, { x: o.x, y: o.y })
  position(o)
}
function fallToFloor(o, allowShelf = true) {
  const before = o.y
  const base = allowShelf && supportAt(o, o.x, o.y, 0.118)
  o.base = base || null
  o.y = base ? restHeight(base) : o.y < 0.715 ? 0.826 : clamp(o.y, 0.735, 0.965)
  if (base) o.x = clamp(o.x, base.x - 0.019, base.x + 0.019)
  savePosition(o)
  const drop = (o.y - before) * 560
  if (state.reduce || Math.abs(drop) < 3) return
  o.drop?.cancel()
  o.drop = o.el.animate(
    [
      { translate: `0 ${-drop}px`, easing: 'cubic-bezier(.45,0,.8,.5)' },
      { translate: '0 0', offset: 0.73 },
      { translate: `0 ${-Math.min(14, Math.abs(drop) * 0.11)}px`, offset: 0.87 },
      { translate: '0 0' },
    ],
    { duration: clamp(Math.sqrt(Math.abs(drop)) * 32, 200, 600) },
  )
}
function detachShelf(base) {
  for (const z of staged.filter((z) => z.base === base)) {
    if (isAnimal(z.kind)) {
      releasePet(z)
      petLater(z)
    }
    fallToFloor(z, false)
  }
}
function liftPet(p, base) {
  if (!base || !staged.includes(p) || p.locked || base === drag?.object) return
  if (staged.some(z => z !== p && (z.perching === base || z.base === base)) ||
      (!base.bot && daily.restKinds.includes(base.kind) && !restSpot(p, base))) {
    petLater(p)
    return
  }
  releasePet(p)
  p.perching = base
  p.locked = true
  const actor = !!base.bot
  const x = base.x + (actor ? (base.x > 0.5 ? -0.035 : 0.035) : 0)
  const y = actor ? base.y - 0.344 : restHeight(base)
  const jump = () => {
    if (!staged.includes(p) || !p.locked) return
    if (
      (actor ? !actors.includes(base) || base.motion : !staged.includes(base)) ||
      base === drag?.object ||
      base === drag?.actor ||
      Math.abs(x - base.x) > 0.045
    ) {
      releasePet(p)
      petLater(p)
      return
    }
    const dx = (x - p.x) * 3000,
      dy = (y - p.y) * 560
    const frame = (u, v) => ({
      transform: `translate(calc(-50% + ${dx * u}px),calc(-100% + ${dy * u - v}px))`,
      zIndex: floorDepth(base) + 4,
    })
    p.motion = p.el.animate([frame(0, 0), frame(0.25, 65), frame(0.65, 103), frame(1, 0)], {
      duration: state.reduce ? 1 : 610,
      easing: 'ease-in-out',
    })
    p.motion.onfinish = () => {
      p.motion = null
      if (!staged.includes(p)) return
      if (!(actor ? actors : staged).includes(base) || base === drag?.object || base === drag?.actor || base.motion || Math.abs(base.x - x) > 0.045 || Math.abs((actor ? base.y - .344 : restHeight(base)) - y) > .02) {
        releasePet(p)
        petLater(p)
        return
      }
      p.x = x
      p.y = y
      p.base = base
      position(p)
      p.el.classList.add('perched')
      if (actor) {
        if(!isWidget&&!isPet&&!isEdge&&base.guest&&daily.learns(current())&&daily.learns(base.bot)&&p.item.pal!==base.bot.id){
          p.item.pal=base.bot.id
          saveScene()
        }
        animate(base,'pet',state.tales?.[base.bot.id]?.mode==='off'?'':t('onShoulder'))
      }
      else if(base.kind===43&&!state.reduce){
        const d=base.x>.5?-118:118
        const ride=[{translate:'0px'},{translate:d+'px'},{translate:'0px'}]
        p.ride=[base,p].map(z=>z.el.animate(ride,{duration:3400,easing:'ease-in-out'}))
      }else p.el.classList.add('dozing')
      p.timer = setTimeout(
        () => {
          if (!staged.includes(p)) return
          releasePet(p)
          fallToFloor(p, false)
          petLater(p)
        },
        actor ? 3300 : 6000,
      )
    }
  }
  trot(p, clamp(base.x + (p.x < base.x ? -0.05 : 0.05), 0.04, 0.96), 0.87, jump)
}
function feedPet(p, bowl) {
  if (!p || p.locked || !bowl?.on) return
  releasePet(p)
  p.locked = true
  const start = bowl.x
  trot(
    p,
    clamp(start + (p.x < start ? -0.032 : 0.032), 0.03, 0.97),
    clamp(bowl.y + 0.008, 0.74, 0.96),
    () => {
      p.locked = false
      if (!staged.includes(bowl) || !bowl.on || Math.abs(start - bowl.x) > 0.01) return
      if (!state.reduce)
        p.el
          .querySelector('.petHead')
          ?.animate([{ translate: '0 0' }, { translate: '0 20px' }, { translate: '0 0' }], {
            duration: 420,
            iterations: 3,
          })
      toggleProp(bowl)
      if (!state.reduce) sparkle(p.el, 'pet')
    },
  )
}
function interactOrchard(obj, choice, targetPet = null) {
  const a = actors.find(z=>z.bot===current())||actors[0]
  if (!a) return
  if(choice==='watchBees')return surprises.play(a,14,obj)
  if (choice === 'climb') {
    liftPet(
      targetPet || staged.find((z) => isAnimal(z.kind) && !z.locked),
      obj,
    )
    return
  }
  if (choice === 'feedPet') {
    feedPet(
      targetPet || staged.find((z) => isAnimal(z.kind) && !z.locked),
      obj,
    )
    return
  }
  wake(a)
  const near = nearPosition(a, obj)
  walk(a, near.x, near.y, () => {
    if (!staged.includes(obj) || obj === drag?.object || Math.abs(a.x - obj.x) > 0.112) return
    a.el.classList.toggle('left', obj.x < a.x)
    const hand = a.el.querySelector('[data-rig="rightArm"] .arm')
    if (!state.reduce)
      hand?.animate(
        [{ transform: 'rotate(0)' }, { transform: 'rotate(-73deg)' }, { transform: 'rotate(0)' }],
        { duration: 730 },
      )
    if (choice === 'harvest'||choice==='gatherHoney') {
      if (habitatStore().items.length + (obj.item ? 1 : 2) > 48) {
        toast(t('limit'))
        return
      }
      if (obj.on) return
      const item = {
        kind: obj.kind===70?71:PEAR,
        pickedAt:Date.now(),fruit:obj.item?.fruit||0,
        x: clamp(obj.x + (obj.x > a.x ? -0.039 : 0.039), 0.035, 0.965),
        y: obj.y - 0.29,
      }
      habitatStore().items.push(item)
      addProp(a.stage, item.kind, item.x, item.y, item)
      fallToFloor(staged.at(-1), false)
      if (!obj.item) {
        obj.item={kind:obj.kind,x:obj.x,y:obj.y,fruit:0}
        habitatStore().items.push(obj.item)
        obj.el.classList.add('placed')
      }
      obj.item.bloomAt=Date.now()+1000*(75+Math.floor(Math.random()*105))
      toggleProp(obj)
    } else if (choice === 'eatPear'||choice==='tasteHoney') {
      habitatStore().items = habitatStore().items.filter((i) => i !== obj.item)
      staged.splice(staged.indexOf(obj), 1)
      obj.el.remove()
    } else if (choice === 'waterTree' || choice === 'fillBowl') {
      if(choice==='waterTree'&&obj.item){obj.item.fruit=surprises.fruit(obj.item.fruit);delete obj.item.bloomAt}
      if (obj.on === (choice === 'waterTree')) toggleProp(obj)
    } else if (choice === 'shakeTree' && !state.reduce) {
      obj.el.animate([{ rotate: '0deg' }, { rotate: '-6deg' }, { rotate: '5deg' }, { rotate: '0deg' }], {
        duration: 490,
      })
    }
    refreshContext()
    saveScene()
    animate(a, 'pet', t('use' + obj.kind))
  })
}
function objectChoices(obj) {
  if ([TREE,70].includes(obj.kind) && obj.on && obj.item?.bloomAt<=Date.now() && !isWidget && surprises.grow(actors[0],Date.now(),obj))saveScene()
  const freePets = staged.filter((z) => isAnimal(z.kind) && !z.locked)
  const pet = freePets.length > 0
  const hasSurface = surfaceHeightFor(obj) > 0
  let choices = {
    [TREE]: [obj.on ? 'waterTree' : 'harvest', 'shakeTree'],
    [PEAR]: ['eatPear'],
    70:obj.on?['watchBees']:['watchBees','gatherHoney'],
    71:['tasteHoney'],
    [BOWL]: obj.on ? (pet ? ['feedPet'] : []) : ['fillBowl'],
    [TABLE]: pet ? ['climb'] : [],
    [PERCH]: pet ? ['climb'] : [],
    5: pet ? ['climb'] : [],
    6: pet ? ['climb'] : [],
    9: pet ? ['climb'] : [],
    23: pet ? ['climb'] : [],
    24: pet ? ['climb'] : [],
  }[obj.kind] || (hasSurface && pet ? ['climb'] : null)
  const shortcut={0:'goMemory',13:'goWatch',32:bridge&&!isEdge?'readIndex':'seeFiles',52:'goAgenda',53:'goInbox',54:'goInbox',55:'goInbox',56:'seeFiles',57:'goAgenda',68:'goMemory',69:'goAgenda'}[obj.kind]
  if(shortcut)choices=['useObject',shortcut,...(choices||[])]
  if (!choices?.length) return false
  if (!shortcut && ![TREE,PEAR,BOWL,70,71].includes(obj.kind)) choices.unshift('useObject')
  const buttons = []
  for (const k of choices) {
    if ((k === 'climb' || k === 'feedPet') && freePets.length > 1) {
      freePets.forEach((p, idx) => {
        const petName = p.item?.name || t('animal' + p.kind)
        buttons.push(btn(`podOption:${k}:${idx}`, `${esc(t(k))} · ${esc(petName)}`, k))
      })
    } else {
      buttons.push(btn('podOption:' + k, t(k), k))
    }
  }
  buttons.push(btn('podOption:close', t('close'), 'close'))
  const dialog = document.createElement('dialog')
  dialog.className = 'objectChoice'
  dialog.setAttribute('aria-label', obj.el.title)
  dialog.innerHTML = `<strong>${esc(obj.el.title)}</strong>${buttons.join('')}`
  document.body.append(dialog)
  dialog.addEventListener('close', () => dialog.remove(), { once: true })
  dialog.onclick = (e) => {
    const raw = e.target.closest('button')?.dataset.action
    const parts = raw ? raw.split(':') : []
    const k = parts[1]
    const petIdx = parts[2] !== undefined ? Number(parts[2]) : -1
    if (!k && e.target !== dialog) return
    dialog.close()
    if (!staged.includes(obj) || !k || k === 'close') return
    if(k===shortcut){
      if(k==='readIndex')return openDocuments(current())
      if(k==='goAgenda')return pageTo('timeline')
      if(k==='goInbox')return enterChat()
      detailView=k==='goMemory'?'memory':k==='goWatch'?'activity':'library'
      recipients=[current().id]
      searchText=''
      compose='conversation'
      agendaOpen=true
      if(k==='goMemory')requestMemories(current().id)
      return pageTo('chat')
    }
    if (k === 'useObject') activate(obj, true)
    else interactOrchard(obj, k, petIdx >= 0 ? freePets[petIdx] : null)
  }
  dialog.showModal()
  const r = obj.el.getBoundingClientRect()
  dialog.style.left =
    clamp(r.left + r.width / 2 - dialog.offsetWidth / 2, 8, innerWidth - dialog.offsetWidth - 8) + 'px'
  dialog.style.top = clamp(r.top - dialog.offsetHeight - 8, 8, innerHeight - dialog.offsetHeight - 8) + 'px'
  return true
}
