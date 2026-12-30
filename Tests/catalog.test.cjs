const assert = require('node:assert/strict')
const test = require('node:test')
const { runInNewContext } = require('node:vm')
const { readFileSync } = require('node:fs')
const { resolve } = require('node:path')

function sandbox() {
  const state = { lang: 'en', library: [] }
  const draft = { form: 0, eyes: 0, hat: 0, mouth: 0, color: 0, back: 0, mood: 0, draw: [], items: [] }
  const ctx = {
    state,
    locales: { en: {} },
    draft,
    partKey: 'eyes',
    editorTab: 'appearance',
    clamp: (v, a, b) => Math.max(a, Math.min(v, b)),
    clone: (v) => JSON.parse(JSON.stringify(v)),
    t: (k) => k,
    esc: (s) => String(s),
    btn: (a, c) => `<button data-action="${a}">${c}</button>`,
    ib: (k, a) => `<button data-action="${a || k}">${k}</button>`,
    icon: (k) => `<i class="${k}"></i>`,
    save() {},
    render() {},
    toast() {},
  }
  for (const file of ['worlds', 'creatures', 'rig', 'vector', 'catalog']) {
    runInNewContext(readFileSync(resolve(__dirname, '../Web', file + '.js'), 'utf8'), ctx)
  }
  const defs = runInNewContext('({ forms, eyeTypes, mouths, hairStyles, hats, backs, moods })', ctx)
  Object.assign(ctx, defs)
  ctx.fields = {
    form: defs.forms.map((_, i) => 'shape' + i),
    eyes: defs.eyeTypes,
    mouth: defs.mouths,
    hair: defs.hairStyles,
    hat: defs.hats,
    back: defs.backs,
    mood: defs.moods,
  }
  return ctx
}

test('catalog combines built-in and custom parts and steps across all of them', () => {
  const api = sandbox()
  const customHat = {
    id: 'hat-star',
    kind: 'hat',
    name: 'Star cap',
    frames: {
      basePose: [{ kind: 'oval', pts: [[80, 20], [120, 50]], c: '#121128', w: 4, fill: '#ffdd55' }],
    },
  }
  api.state.library.push(customHat)

  const entries = api.catalogEntries('hat', api.draft)
  assert.equal(entries.length, api.hats.length + 1)
  assert.equal(entries.at(-1).source, 'custom')
  assert.equal(entries.at(-1).label, 'Star cap')

  api.draft.hat = api.hats.length - 1
  api.stepField(api.draft, 'hat', 1)
  assert.equal(api.draft.rig?.hat?.piece?.id, 'hat-star')
  assert.equal(api.activeCatalogIndex(api.draft, 'hat'), api.hats.length)

  api.stepField(api.draft, 'hat', 1)
  assert.equal(api.draft.hat, 0)
  assert.equal(api.draft.rig?.hat?.piece, undefined)
})

test('setFieldIndex equips custom bodies and reverts cleanly to built-in silhouettes', () => {
  const api = sandbox()
  const customBody = {
    id: 'body-hex',
    kind: 'bodyPiece',
    name: 'Hex',
    frames: {
      basePose: [{ kind: 'boxShape', pts: [[50, 50], [150, 150]], c: '#121128', w: 4, skin: true }],
    },
  }
  api.state.library.push(customBody)
  const total = api.forms.length + 1
  api.setFieldIndex(api.draft, 'form', total - 1)
  assert.equal(api.draft.rig?.bodyPiece?.piece?.id, 'body-hex')
  assert.equal(api.activeCatalogIndex(api.draft, 'bodyPiece'), total - 1)

  api.setFieldIndex(api.draft, 'form', 3)
  assert.equal(api.draft.form, 3)
  assert.equal(api.draft.rig?.bodyPiece?.piece, undefined)
})

test('builtinGlyph renders valid SVG previews for every built-in slot', () => {
  const api = sandbox()
  for (const [slot, count] of [
    ['bodyPiece', api.forms.length],
    ['eyes', api.eyeTypes.length],
    ['mouth', api.mouths.length],
    ['hair', api.hairStyles.length],
    ['hat', api.hats.length],
    ['back', api.backs.length],
  ]) {
    for (let i = 0; i < count; i++) {
      const svg = api.builtinGlyph(slot, i, api.draft)
      assert(svg.startsWith('<svg '), `${slot}[${i}] should render SVG`)
      assert(!svg.includes('undefined'), `${slot}[${i}] should not contain undefined`)
    }
  }
  assert.equal(api.forms.length, 13)
  assert.equal(api.mouths.length, 20)
  assert.equal(api.hairStyles.length, 24)
  assert.equal(api.eyeTypes.length, 24)
  assert.equal(api.hats.length, 16)
  assert.equal(api.backs.length, 11)
})
