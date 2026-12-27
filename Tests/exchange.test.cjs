const { test } = require('node:test')
const assert = require('node:assert/strict')
const vm = require('node:vm')
const fs = require('node:fs')
const ctx = {
  window: {},
  colors: [0],
  worlds: [0],
  fields: { hat: [0] },
  objects: [0],
  pivots: { eyes: [0, 0] },
  isAnimal: () => false,
}
for (const name of ['vector', 'exchange'])
  vm.runInNewContext(fs.readFileSync(__dirname + '/../Web/' + name + '.js', 'utf8'), ctx)
function fixture() {
  return {
    name: 'Test',
    color: 0,
    hat: 0,
    room: 0,
    draw: [],
    items: [],
    id: 'private',
    workspace: 'private',
    model: 'private',
    prompt: 'private',
    packs: ['dev'],
    soul: { identity: 'demo', rules: 'private' },
    rig: {
      eyes: {
        piece: {
          name: 'Eye',
          frames: {
            basePose: [
              {
                pts: [
                  [0, 1],
                  [2, 3],
                ],
                kind: 'oval',
                c: '#000000',
                w: 1,
                gaze: true,
              },
            ],
          },
        },
      },
    },
  }
}
test('portable templates include poses without credentials, identity or permissions', () => {
  const b = ctx.portableBot(fixture(), true)
  assert.doesNotMatch(JSON.stringify(b), /private|dev/)
  assert.equal(b.soul.identity, 'demo')
  assert.equal(ctx.portableBot(b).soul, undefined)
  assert.equal(b.rig.eyes.piece.frames.basePose[0].gaze, true)
})
test('untrusted coordinates and rendering attributes must be numeric', () => {
  for (const key of ['w', 'pts', 'c', 'kind']) {
    const b = fixture()
    b.rig.eyes.piece.frames.basePose[0][key] = '"><svg>'
    assert.throws(() => ctx.portableBot(b))
  }
  assert.throws(() => ctx.portableBot({ ...fixture(), items: [{ kind: 999, x: 0, y: 0 }] }))
})
