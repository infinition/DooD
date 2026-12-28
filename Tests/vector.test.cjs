const assert = require('node:assert/strict')
const test = require('node:test')
const { runInNewContext } = require('node:vm')
const { readFileSync } = require('node:fs')
const { resolve } = require('node:path')
function sandbox() {
  const ctx = { clamp: (v, a, b) => Math.max(a, Math.min(v, b)) }
  for (const file of ['worlds', 'creatures', 'rig', 'vector']) {
    runInNewContext(readFileSync(resolve(__dirname, '../Web', file + '.js'), 'utf8'), ctx)
  }
  return { ...ctx, legacyFrames: runInNewContext('legacyFrames', ctx) }
}
const bot = () => ({ form: 0, eyes: 0, hat: 0, mouth: 1, color: 2, back: 0, draw: [], items: [] })
test('old pen strokes and silhouettes still render and import without mutation', () => {
  const api = sandbox(),
    b = bot()
  b.draw = [
    [32, 88],
    [98, 22],
    [140, 88],
    [94, 159],
  ]
  const piece = {
    kind: 'tail',
    lines: [
      {
        c: '#ff1166',
        w: 3,
        pts: [
          [30, 100],
          [20, 110],
        ],
      },
    ],
  }
  api.placePiece(b, piece)
  const snapshot = JSON.stringify(b)
  const xml = api.creature(b)
  assert.match(xml, /M32,88 L98,22/)
  assert.match(xml, /M30,100 L20,110/)
  assert.equal(api.legacyFrames(piece).basePose[0].kind, 'free')
  assert.equal(JSON.stringify(b), snapshot)
})
test('curves preserve endpoints and control handles', () => {
  const api = sandbox()
  const pts = api.makePoints('curve', [40, 50], [80, 50])
  assert.equal(api.shapePath({ kind: 'curve', pts }), 'M40 50 Q60 40 80,50')
  const ink = api.simplifyStroke([
    [0, 0],
    [1, 1],
    [2, 2],
    [5, 5],
    [6, 14],
  ])
  assert.equal(JSON.stringify(ink), '[[0,0],[5,5],[6,14]]')
})
test('custom states survive serialisation including gaze and expression fallbacks', () => {
  const api = sandbox(),
    b = bot()
  const iris = {
    kind: 'oval',
    pts: [
      [60, 95],
      [71, 106],
    ],
    gaze: true,
    fill: '#3366ff',
    c: '#000000',
    w: 2,
  }
  const line = {
    kind: 'stick',
    pts: [
      [73, 149],
      [120, 149],
    ],
    c: '#000000',
    w: 3,
  }
  api.placePiece(b, { kind: 'eyes', frames: { basePose: [iris], sleep: [line] } })
  api.placePiece(b, { kind: 'mouth', frames: { basePose: [line], speaking: [iris] } })
  const xml = api.creature(JSON.parse(JSON.stringify(b)))
  for (const marker of ['vectorPupil', 'pose-speaking', 'pose-sleep', 'laughMouth', 'loveEyes'])
    assert(xml.includes(marker))
  assert(!xml.includes('undefined'))
})
test('switching from a visor to a middle eye makes its slot visible', () => {
  const api = sandbox(),
    b = bot()
  b.eyes = 2
  api.placePiece(b, { kind: 'middleEye', frames: { basePose: [] } })
  assert.match(api.creature(b), /data-rig="middleEye"/)
})

test('smooth ink, stabilized input and split strokes preserve editable geometry',()=>{
 const api=sandbox()
 const s={kind:'free',pts:[[0,0],[20,0]],w:2}
 const pieces=api.cutInk(s,[10,0],3)
 assert.equal(pieces.length,2)
 assert.ok(Math.abs(pieces[0].pts.at(-1)[0]-7)<1e-8)
 assert.ok(Math.abs(pieces[1].pts[0][0]-13)<1e-8)
 assert.equal(api.cutInk({...s,closed:true},[10,0],3).length,1)
 assert.equal(api.lazyPoint([0,0],[20,0],4)[0],16)
 assert.equal(api.lazyPoint([0,0],[2,0],4)[0],0)
 assert.match(api.shapePath({...s,pts:[[0,0],[10,10],[20,0]],smooth:true}),/^M0,0 C.*20,0$/)
 const curve={kind:'curve',pts:[[0,50],[50,0],[100,50]],w:2}
 const curvePieces=api.cutInk(curve,[50,25],8)
 assert.equal(curvePieces.length,2)
 assert.equal(curvePieces[0].smooth,true)
 assert.equal(curvePieces[1].smooth,true)
})
