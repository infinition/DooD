const {test} = require('node:test')
const assert = require('node:assert/strict')
const vm = require('node:vm')
const fs = require('node:fs')

function room() {
  const ctx=vm.createContext({window:{},isAnimal:k=>k===15, RUG:22, MAT:25})
  vm.runInContext(fs.readFileSync(require.resolve('../Web/life.js'),'utf8'),ctx)
  return vm.runInContext('({actors,staged,restSpot,nearestRest,floorRest,roomFor})',ctx)
}

test('a rest place is claimed in transit, held at rest, and freed on departure',()=>{
  const {actors,staged,restSpot,nearestRest}=room()
  const a={bot:{},x:.3,y:.85},b={bot:{},x:.32,y:.85}
  actors.push(a,b)
  const sofa={kind:6,x:.45,y:.8},bed={kind:40,x:.74,y:.86}
  staged.push(sofa,bed)
  a.goal=nearestRest(a,[6,40])
  assert.equal(a.goal.x,sofa.x)
  assert.equal(restSpot(b,sofa),null)
  assert.equal(nearestRest(b,[6,40]).x,bed.x)
  Object.assign(a,a.goal,{goal:null,nap:true})
  assert.equal(restSpot(b,sofa),null)
  a.goal={x:.25,y:.85}
  assert.equal(restSpot(b,sofa).x,sofa.x)
})

test('pets and Doods share the same rest and perch occupancy checks',()=>{
  const {actors,staged,restSpot}=room()
  const a={bot:{},x:.2,y:.8},cat={kind:15,x:.37,y:.9},seat={kind:14,x:.45,y:.81}
  actors.push(a)
  staged.push(cat,seat)
  cat.perching=seat
  assert.equal(restSpot(a,seat),null)
  cat.perching=null
  cat.goal=restSpot(cat,seat)
  assert.equal(restSpot(a,seat),null)
  cat.goal=null
  a.goal=restSpot(a,seat)
  assert.equal(restSpot(cat,seat),null)
})
