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
