'use strict'
// One request per transition. The Rust process owns the transcript and pending calls.
function transition(turn, op, fields = {}) {
  const id = newID()
  return new Promise((resolve, reject) => {
    pendingTools.set(id, (result) => {
      pendingTools.delete(id)
      if (result?.error || !result?.action) return reject(new Error(t('engineError')))
      resolve(result)
    })
    post('engine', JSON.stringify({ id, turn, op, ...fields }))
  })
}
