const { test } = require('node:test')
const assert = require('node:assert/strict')
const vm = require('node:vm')
const fs = require('node:fs')
const path = require('node:path')

function loadDecorContext() {
  const en = JSON.parse(fs.readFileSync(path.join(__dirname, '../Web/locales/en.json'), 'utf8'))
  const fr = JSON.parse(fs.readFileSync(path.join(__dirname, '../Web/locales/fr.json'), 'utf8'))
  const state = { lang: 'en', bots: [], selected: 0, threads: {} }
  const ctx = {
    window: {},
    document: { querySelectorAll: () => [], getElementById: () => null },
    Math,
    Map,
    Set,
    Array,
    Object,
    JSON,
    Date,
    locales: { en, fr },
    state,
    t: (k) => (locales[state.lang] && locales[state.lang][k]) || k,
    esc: (s) =>
      String(s ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;'),
    clamp: (v, a, b) => Math.max(a, Math.min(v, b)),
    seq: (n, f) => Array.from({ length: n }, (_, i) => f(i)).join(''),
    round: (x, y, w, h, fill, r = 6) =>
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`,
    point: (cx, cy, r, fill) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}"/>`,
    shade: (c) => c,
    screenHTML: (b) => `<strong>${b.name}</strong><span>Active</span>`,
    colors: ['#57e86b'],
    fields: { hat: [0] },
    pivots: { eyes: [0, 0] },
  }
  ctx.locales = { en, fr }
  ctx.t = (k) => (ctx.locales[ctx.state.lang] && ctx.locales[ctx.state.lang][k]) || k
  const vmCtx = vm.createContext(ctx)
  for (const file of ['woods.js','surprises.js','frontier.js','inventions.js','behavior.js','worlds.js', 'decor.js', 'pods.js', 'vector.js', 'exchange.js', 'life.js', 'orchard.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../Web', file), 'utf8'), vmCtx)
  }
  vmCtx._objects = [...vm.runInContext('objects', vmCtx)]
  vmCtx._coats = [...vm.runInContext('coats', vmCtx)]
  vmCtx.isAnimal = vm.runInContext('isAnimal', vmCtx)
  return vmCtx
}

test('catalogue indices 0..17 stay unchanged and 18..26 are appended in order', () => {
  const ctx = loadDecorContext()
  assert.deepEqual(ctx._objects.slice(18, 27), [
    'crt',
    'lizard',
    'medusa',
    'minibot',
    'rug',
    'fridge',
    'stove',
    'mat',
    'bag',
  ])
  assert.equal(ctx._coats[8], '#16161d')
  assert.equal(ctx._coats[9], '#69db7c')
  assert.equal(ctx.isAnimal(15), true)
  assert.equal(ctx.isAnimal(17), true)
  assert.equal(ctx.isAnimal(18), false)
  assert.equal(ctx.isAnimal(19), true)
  assert.equal(ctx.isAnimal(20), true)
  assert.equal(ctx.isAnimal(21), true)
  assert.equal(ctx.isAnimal(22), false)
  assert.equal(ctx.isAnimal(26), false)
  assert.deepEqual(ctx._objects.slice(32, 40), [
    'bookshelf',
    'aquarium',
    'coffee',
    'synth',
    'beanbag',
    'jukebox',
    'globe',
    'skateboard',
  ])
  for (let k = 32; k <= 39; k++) {
    const offSvg = ctx.prop(k, false)
    const onSvg = ctx.prop(k, true)
    assert.ok(offSvg.startsWith('<svg ') && offSvg.length > 100 && !offSvg.includes('undefined'), `prop(${k}, false)`)
    assert.ok(onSvg.startsWith('<svg ') && onSvg.length > 100 && !onSvg.includes('undefined'), `prop(${k}, true)`)
  }
})

test('floorDepth places rug and exercise mat beneath characters and pets at every y', () => {
  const ctx = loadDecorContext()
  assert.equal(ctx.floorDepth({ kind: 22 }, 0.99), 5)
  assert.equal(ctx.floorDepth({ kind: 25 }, 0.99), 6)
  const actorTop = ctx.floorDepth({ kind: -1 }, 0.52)
  assert.ok(ctx.floorDepth({ kind: 22 }, 0.99) < actorTop)
  assert.ok(ctx.floorDepth({ kind: 25 }, 0.99) < actorTop)
  assert.ok(ctx.floorDepth({ kind: 23 }, 0.7) > ctx.floorDepth({ kind: 23 }, 0.6))
})

test('podInventory injects virtual CRT for legacy pods, avoids duplicates and respects noScreen', () => {
  const ctx = loadDecorContext()
  const legacy = { id: 'b1', name: 'Ooze', items: [{ kind: 6, x: 0.25, y: 0.72 }] }
  const inv = ctx.podInventory(legacy)
  assert.equal(inv.length, 2)
  assert.equal(inv[1].kind, 18)
  assert.equal(inv[1].virtual, true)

  const withCrt = { id: 'b1', name: 'Ooze', items: [{ kind: 18, x: 0.4, y: 0.55, on: true }] }
  assert.equal(ctx.podInventory(withCrt).length, 1)

  const removed = { id: 'b1', name: 'Ooze', noScreen: true, items: [] }
  assert.equal(ctx.podInventory(removed).length, 0)

  const full = {
    id: 'b1',
    name: 'Ooze',
    items: Array.from({ length: 48 }, (_, i) => ({ kind: 8, x: 0.1 + i * 0.01, y: 0.7 })),
  }
  assert.equal(ctx.podInventory(full).length, 48)
})

test('portableBot preserves noScreen, CRT, new pets, new coats and new furniture', () => {
  const ctx = loadDecorContext()
  const bot = {
    name: 'Zor',
    color: 0,
    hat: 0,
    room: 0,
    noScreen: true,
    draw: [],
    items: [
      { kind: 15, x: 0.3, y: 0.8, coat: 8, pattern: 0, collar: 0, name: 'Noir' },
      { kind: 19, x: 0.4, y: 0.8, coat: 9, pattern: 0, collar: 0, name: 'Zek' },
      { kind: 20, x: 0.5, y: 0.8, coat: 5, pattern: 1, collar: 2, name: 'Luma' },
      { kind: 21, x: 0.6, y: 0.8, coat: 6, pattern: 0, collar: 0, name: 'Bip' },
      { kind: 22, x: 0.5, y: 0.75 },
      { kind: 23, x: 0.2, y: 0.65 },
      { kind: 24, x: 0.28, y: 0.65 },
      { kind: 25, x: 0.7, y: 0.75 },
      { kind: 26, x: 0.8, y: 0.7 },
    ],
  }
  const exported = ctx.portableBot(bot)
  assert.equal(exported.noScreen, true)
  assert.equal(exported.items.length, 9)
  assert.equal(exported.items[0].coat, 8)
  assert.equal(exported.items[1].kind, 19)
  assert.equal(exported.items[1].coat, 9)
})

test('solid black cat and dog have true solid coats and new species render animated parts', () => {
  const ctx = loadDecorContext()
  const blackCat = ctx.animalSVG(15, { coat: 8, pattern: 0, collar: 0 })
  assert.match(blackCat, /#16161d/)
  assert.doesNotMatch(blackCat, /#ffefda/)
  assert.doesNotMatch(blackCat, /#ffb5af/)

  const blackDog = ctx.animalSVG(16, { coat: 8, pattern: 0, collar: 0 })
  assert.match(blackDog, /#16161d/)
  assert.doesNotMatch(blackDog, /#693e42/)
  assert.doesNotMatch(blackDog, /#fff1d2/)

  const lizard = ctx.animalSVG(19, { coat: 9, pattern: 0, collar: 0 })
  assert.match(lizard, /class="flick"/)
  const medusa = ctx.animalSVG(20, { coat: 5, pattern: 0, collar: 0 })
  assert.match(medusa, /class="floatBell"/)
  assert.match(medusa, /class="tendril"/)
  const minibot = ctx.animalSVG(21, { coat: 6, pattern: 0, collar: 0 })
  assert.match(minibot, /class="jet"/)
})

test('objectCue avoids consecutive repeats and falls back to useN when quips are missing', () => {
  const ctx = loadDecorContext()
  const seen = new Set()
  let prev = null
  for (let i = 0; i < 8; i++) {
    const line = ctx.objectCue(18)
    assert.notEqual(line, prev)
    seen.add(line)
    prev = line
  }
  assert.ok(seen.size >= 2)
  assert.equal(ctx.objectCue(0), ctx.t('use0'))
})

test('furnitureArt renders CRT, rug, fridge, stove, mat and punching bag cleanly', () => {
  const ctx = loadDecorContext()
  assert.match(ctx.prop(18, true), /#09242a/)
  assert.match(ctx.prop(22, false), /scale\(1 \.3\)/)
  assert.match(ctx.prop(23, true), /#fae49e/)
  assert.match(ctx.prop(24, true), /class="drift"/)
  assert.match(ctx.prop(25, false), /#6fdba4/)
  assert.match(ctx.prop(26, false), /class="punchBag"/)
})

test('new pod worlds 3..5 and presence levels work cleanly without shifting 0..2', () => {
  const ctx = loadDecorContext()
  const worlds = [...vm.runInContext('worlds', ctx)]
  assert.equal(worlds.length,29)
  assert.deepEqual(worlds.slice(0,6), ['lab', 'grove', 'abyss', 'workshop', 'dome', 'nightKitchen'])
  for (let i = 0; i < worlds.length; i++) {
    assert.match(ctx.landscape(i), /<svg class="scenery"/)
  }
  ctx.state.presence = 'calm'
  assert.ok(ctx.presenceFactor() > 1)
  ctx.state.presence = 'lively'
  assert.ok(ctx.presenceFactor() < 1)
  ctx.state.presence = 'balanced'
  assert.equal(ctx.presenceFactor(), 1)
})

test('new Forge hats and backs preserve existing indices', () => {
  const vmCtx = vm.createContext({
    state: { lang: 'en' },
    locales: { en: {} },
    rigPart: (_b, _s, a) => a,
    inkColor: (x, d) => x || d,
  })
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../Web/creatures.js'), 'utf8'), vmCtx)
  const hats = [...vm.runInContext('hats', vmCtx)]
  const backs = [...vm.runInContext('backs', vmCtx)]
  const hairStyles = [...vm.runInContext('hairStyles', vmCtx)]
  const eyeTypes = [...vm.runInContext('eyeTypes', vmCtx)]
  assert.deepEqual(hats.slice(7, 9), ['visorCap', 'halo'])
  assert.deepEqual(hats.slice(9), ['beanie', 'glasses', 'shades', 'beret', 'astroHelmet', 'bunnyEars', 'chefHat'])
  assert.deepEqual(backs.slice(4, 6), ['jetpack', 'cape'])
  assert.deepEqual(backs.slice(6), ['fairyWings', 'backpack', 'mechArms', 'starAura', 'shell'])
  assert.equal(hairStyles[0], 'hairNone')
  assert.equal(hairStyles.length, 24)
  assert.deepEqual(eyeTypes.slice(6,11), ['starry', 'anime', 'catEyes', 'cyber', 'sleepy'])
  assert.match(vmCtx.hatArtwork(7, '#a1f944'), /<path/)
  assert.match(vmCtx.hatArtwork(8, '#a1f944'), /<ellipse/)
  assert.match(vmCtx.hatArtwork(13, '#a1f944'), /<circle/)
  assert.match(vmCtx.wingArtwork(4, '#a1f944'), /<rect/)
  assert.match(vmCtx.wingArtwork(5, '#a1f944'), /<path/)
  assert.match(vmCtx.wingArtwork(10, '#a1f944'), /<ellipse/)
  assert.match(vmCtx.hairArtwork(1, {}, '#121128'), /<path/)
  assert.match(vmCtx.eyesArtwork(6, {}, '#121128', false), /class="pupil"/)
})

test('panoramas share one floor, props rest on a table and fall on removal', () => {
  const ctx=loadDecorContext()
  for(let n=0;n<6;n++){
    const art=ctx.landscape(n,true)
    assert.match(art,/viewBox="0 0 3000 560"/)
    assert.equal(art.match(/<svg /g).length,1)
  }
  ctx.state.reduce=true
  const result=vm.runInContext(`
    const base={kind:TABLE,x:.4,y:.9}
    const fruit={kind:PEAR,x:.41,y:.58,item:{},el:{style:{}}}
    staged=[base,fruit]
    fallToFloor(fruit)
    const landed=fruit.item.y
    const above=floorDepth(fruit)>floorDepth(base)
    detachShelf(base)
    ;[landed,above,fruit.item.y]
  `,ctx)
  assert.equal(result[0],.65)
  assert.equal(result[1],true)
  assert.ok(result[2]>.73)
  const customSupport=vm.runInContext(`
    const customShelf={kind:24,x:.5,y:.88,item:{surfaceHeight:112}}
    const lamp={kind:7,x:.5,y:.66,item:{},el:{style:{}}}
    staged=[customShelf,lamp]
    fallToFloor(lamp)
    ;[surfaceHeightFor(customShelf), Number(lamp.item.y.toFixed(3))]
  `,ctx)
  assert.equal(customSupport[0],112)
  assert.equal(customSupport[1],0.68)
})

function nimboWorld(){
  const ctx=loadDecorContext()
  for (const script of ['commons','tales','atlas','duets'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../Web',script+'.js'),'utf8'),ctx)
  ctx.pick=xs=>xs[0]
  ctx.byID=id=>ctx.state.bots.find(b=>b.id===id)
  return ctx
}

test('map and Doodpedia cover the catalogue, both languages and all the room previews',()=>{
  const ctx=nimboWorld()
  const {atlas,groups,worlds,objects}=vm.runInContext('({atlas,groups,worlds,objects})',ctx)
  assert.deepEqual([...new Set(groups.flat())].sort((a,b)=>a-b),Array.from(objects,(_,i)=>i))
  assert.equal(worlds.length,29)
  assert.equal(objects.length,80)
  for(const lang of ['en','fr']){
    ctx.state.lang=lang
    ctx.t=k=>{assert.ok(ctx.locales[lang][k],k);return ctx.locales[lang][k]}
    const pages=atlas.entries()
    assert.equal(pages.filter(e=>e.part===1).length,33)
    assert.equal(pages.filter(e=>e.part===2).length,22)
    assert.equal(pages.filter(e=>e.part===3).length,58)
    for(const entry of pages){
      assert.ok(entry.name&&entry.body)
      if(entry.picture)assert.doesNotMatch(entry.picture(),/undefined|NaN|Infinity/)
    }
  }
  for(let i=0;i<objects.length;i++)assert.doesNotMatch(ctx.prop(i,true),/undefined|NaN|Infinity/)
})
test('orchard and household actions stay local, preserve slots and respect cooldowns',()=>{
  const ctx=nimboWorld()
  const {surprises,daily,roomAnchors}=vm.runInContext('({surprises,daily,roomAnchors})',ctx)
  const now=100000000
  const inv=[{kind:15},{kind:70,x:.5},{kind:28,pickedAt:now}]
  const pool=surprises.available(16,inv,true,{lastAccident:now-6000},now,true,true)
  for(const n of [13,14,15,16,17,21,38])assert.ok(pool.includes(n))
  for(const n of [10,19,20])assert.ok(!pool.includes(n))
  assert.ok(!roomAnchors(16,{items:inv}).some(z=>z.kind===70))
  assert.ok(!surprises.available(16,inv,false,{},now,false,true).includes(19))
  assert.ok(surprises.available(16,inv,false,{},now+10800001,true).includes(19))
  for(let i=0;i<12;i++) assert.notEqual(surprises.fruit(i),i)
  const furniture=[23,24,30].map(kind=>({kind}))
  assert.deepEqual([...daily.pathFor(furniture[0],furniture)],furniture)
  furniture[1].reserved=true
  assert.deepEqual([...daily.pathFor(furniture[0],furniture)],[furniture[0],furniture[2]])
  assert.equal(daily.trait({kind:79}),'cuddle')
})
test('a prank survives a reload, resolves once and leaves the conversation unchanged',()=>{
  const ctx=nimboWorld()
  const {nimbo,duets,surprises,daily}=vm.runInContext('({nimbo,duets,surprises,daily})',ctx)
  const [a,b]=ctx.state.bots=[{id:'one',name:'Pip',mood:1,room:2},{id:'two',name:'Plo',mood:3,room:1}]
  ctx.state.auto=true
  duets.remember(a,b,'hat',false)
  ctx.state.tales=JSON.parse(JSON.stringify(ctx.state.tales))
  assert.equal(duets.pending(a,b),null)
  assert.equal(duets.pending(b,a),'hat')
  assert.equal(daily.bondType(b,a),1)
  assert.match(nimbo.text(nimbo.record(a).log[0]),/Plo/)
  duets.remember(b,a,'socks',true)
  assert.equal(duets.pending(b,a),null)
  assert.equal(duets.pending(a,b),null)
  assert.equal(surprises.record(a,32).author,b.id)
  nimbo.record(b).learn=false
  assert.equal(daily.bondType(a,b),0)
  assert.equal(surprises.record(a,32).author,undefined)
  for(let i=0;i<80;i++)surprises.record(a,i%40)
  assert.equal(nimbo.record(a).log.length,40)
  assert.deepEqual(ctx.state.threads,{})
  assert.equal(ctx.state.lastTaleAt,undefined)
})

test('each biome preserves furniture and pet positions through an export round trip',()=>{
  const ctx=loadDecorContext()
  let b={name:'Zor',color:0,hat:0,room:2,draw:[],noScreen:true,items:[
    {kind:42,x:.32,y:.88,on:true},{kind:15,x:.6,y:.92,name:'Minou',coat:8}
  ]}
  ctx.switchBiome(b,16)
  assert.equal(b.items.length,1)
  assert.equal(b.items[0].name,'Minou')
  assert.equal(b.noScreen,false)
  b.items[0].x=.47
  b.items.push({kind:42,x:.81,y:.86})
  b=ctx.portableBot(JSON.parse(JSON.stringify(b)))
  ctx.switchBiome(b,2)
  assert.equal(b.items.find(o=>o.kind===42).x,.32)
  assert.equal(b.items.find(o=>o.kind===15).x,.6)
  assert.equal(b.noScreen,true)
  b.items.pop()
  ctx.switchBiome(b,16)
  assert.equal(b.items.length,1)
  assert.equal(b.items[0].x,.81)
  assert.equal(b.layouts[16],undefined)
  ctx.switchBiome(b,2)
  assert.equal(b.items.length,1)
  b.layouts[16].items[0].kind=15
  assert.throws(()=>ctx.portableBot(b))
})

test('each common venue keeps independent objects, including deletion of a fixture',()=>{
 const ctx=nimboWorld()
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../Web/furnish.js'),'utf8'),ctx)
 ctx.page='home'
 ctx.state.common=1
 const train=ctx.habitatStore()
 train.items.splice(0,1)
 train.items.push({kind:42,x:.36,y:.87})
 ctx.state.common=3
 assert.ok(!ctx.habitatStore().items.some(o=>o.kind===42))
 ctx.state=JSON.parse(JSON.stringify(ctx.state))
 ctx.state.common=1
 assert.equal(ctx.habitatStore().items.length,2)
 assert.equal(ctx.habitatStore().items.at(-1).x,.36)
 const bot={room:0,items:[]}
 ctx.current=()=>bot
 ctx.page='pods'
 assert.equal(ctx.habitatStore(),bot)
})

test('each panorama has one sky outside the scrolling layers, with jointed ceiling fixtures', () => {
  const ctx = loadDecorContext()
  for (const name of ['commons', 'sky'])
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../Web', name + '.js'), 'utf8'), ctx)
  for (let i = 0; i < 17; i++) {
    const live = ctx.landscape(i, true)
    assert.equal(live.match(/class="skyView"/g)?.length, 1)
    if ([0, 3, 4, 5, 6, 10, 11, 16].includes(i)) assert.match(live, /class="pendant /)
    const preview = ctx.landscape(i, false)
    for (const name of ['sun', 'pip', 'plo'])
      assert.equal(preview.split('class="' + name + 'Disc"').length - 1, [2, 12].includes(i) ? 0 : 1)
  }
  for (let i = 0; i < 4; i++) {
    const scene = ctx.commonRoom(i)
    assert.equal(scene.match(/class="skyView"/g)?.length, 1)
    assert.doesNotMatch(scene, /url\(#neon\)/)
    if (i === 0) assert.match(scene, /class="pendant lamp /)
    if (i === 1) {
      assert.ok(scene.indexOf('class="skyView"') < scene.indexOf('class="passing"'))
      assert.match(scene, /class="pendant strap /)
    }
  }
})

test('companion faces and locomotion cover the full catalogue', () => {
  const ctx = loadDecorContext()
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../Web/habits.js'), 'utf8'), ctx)
  const species = ctx._objects.map((_, i) => i).filter(ctx.isAnimal)
  assert.equal(species.length, 22)
  for (const k of species) {
    const art = ctx.animalSVG(k, { pattern: 1, collar: 0 })
    assert.doesNotMatch(art, /<circle cx="5[57]" cy="(66|68|74)" r="2[12]"/)
    if (k !== 72) assert.equal((art.match(/class="petEyes"/g) || []).length, 1)
    if ([15, 16, 19, 72, 74].includes(k)) assert.equal((art.match(/class="paw /g) || []).length, 4)
    if (k === 77) assert.equal((art.match(/class="spiderLeg /g) || []).length, 8)
    if (k === 58) assert.equal((art.match(/class="tendril"/g) || []).length, 8)
    for (const dx of [0, 5, 120, 2700]) {
      const stride = ctx.petStride(k, dx, 0, 'sprint')
      assert.ok(stride.beat >= 165 && stride.duration <= 8500 && stride.step <= 23)
      const cycles = stride.duration / stride.beat
      assert.ok(Math.abs(cycles - Math.round(cycles)) < 1e-6)
      assert.deepEqual(ctx.petStride(k, -dx, 0, 'sprint'), stride)
    }
  }
})
