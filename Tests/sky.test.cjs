const test = require('node:test')
const assert = require('node:assert/strict')
const vm = require('node:vm')
const fs = require('node:fs')
const state = { skyClock: true }
const sky = vm.runInNewContext(fs.readFileSync(require.resolve('../Web/sky.js'),'utf8')+'\nnimboSky', {
  state, clamp: (x,a,b)=>Math.max(a,Math.min(x,b)), point:()=>'', Date
})

test('real local clock, simulated days and tide stay independent of scheduler time',()=>{
  const now=new Date(2026,1,1,12).getTime()
  assert.equal(sky.sample(sky.time(now)).phase,'noon')
  Object.assign(state,{skyRate:240,skyEpoch:sky.time(now),skyStart:now})
  assert.equal(sky.sample(sky.time(now+180000)).phase,'late')
  for(let i=0;i<500;i++){
    const s=sky.sample(now+i*3600000)
    assert.ok(s.tide>=0&&s.tide<=1)
  }
})
test('weather is deterministic, local, and never rains underwater or in space',()=>{
  state.weather={grove:'snow',abyss:'rain',starship:'rain'}
  assert.equal(sky.weather('grove',0),'snow')
  assert.equal(sky.weather('abyss',0),'dry')
  assert.equal(sky.weather('starship',0),'dry')
  const variety=new Set()
  for(let i=0;i<200;i++){
    const stamp=i*1800000
    variety.add(sky.weather('honeyWood',stamp))
    assert.equal(sky.weather('honeyWood',stamp),sky.weather('honeyWood',stamp+12345))
  }
  assert.equal(variety.size,3)
})

test('precipitation batches equal drops and never rebuilds an unchanged layer', () => {
  let markup = '', writes = 0
  const rain = {
    dataset: {},
    set innerHTML(value) { markup = value; writes++ },
    replaceChildren() { markup = ''; writes++ },
  }
  const skyView = { childElementCount: 1, querySelector: () => ({ setAttribute() {} }) }
  const stage = {
    dataset: { view: 'pods' },
    querySelector: (q) => q === '.skyRain' ? rain : ['.scenery,.hall','.skyView'].includes(q) ? skyView : null,
  }
  const room = { skyClock: false, weather: { grove: 'rain' } }
  const scene = vm.runInNewContext(fs.readFileSync(require.resolve('../Web/sky.js'),'utf8')+'\nnimboSky', {
    state: room, visible: true, isPet: false, appActive: true, skyTimer: null, clearTimeout,
    document: { getElementById: () => stage, querySelector: () => null },
    page: 'pods', worlds: ['grove'], current: () => ({ room: 0 }),
    seq: (n, fn) => Array.from({length: n}, (_, i) => fn(i)).join(''),
    group: (x, y, body) => body, point: () => '', clamp: (x,a,b) => Math.max(a,Math.min(x,b)),
  })
  scene.update()
  scene.update()
  assert.equal(writes, 1)
  assert.equal(markup.match(/<path/g).length, 5)
  assert.equal(markup.match(/l-4 13/g).length, 490)
  room.weather.grove = 'snow'
  scene.update()
  assert.equal(markup.match(/<path/g).length, 15)
  assert.equal(markup.match(/v\.01/g).length, 350)
  room.weather.grove = 'dry'
  scene.update()
  assert.equal(markup, '')
})

test('all three bodies stay visible and separated on the map throughout the cycle', () => {
  const radii = [44, 30, 21]
  for (let i = 0; i < 24 * 100; i++) {
    const bodies = sky.positions(sky.sample(i * 3600000), true)
    assert.equal(bodies.map(b => b[0]).join(','), 'sun,pip,plo')
    for (const [j, [, x, y, scale, opacity]] of bodies.entries()) {
      const r = radii[j] * scale
      assert.equal(opacity, 1)
      assert.ok(x >= r && x <= 760 - r && y >= r && y <= 420 - r)
      assert.ok(Math.hypot(x - 380, y - 214) > 154 + r)
      for (let k = 0; k < j; k++) {
        const [, u, v, size] = bodies[k]
        assert.ok(Math.hypot(x - u, y - v) > r + radii[k] * size)
      }
    }
  }
})
