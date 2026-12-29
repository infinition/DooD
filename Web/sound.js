'use strict'
// Only the active foreground habitat owns audio. No timers when a fade has finished.
const soundscape = (() => {
  let music,
    effect,
    fade,
    last = -Infinity
  const volume = () => clamp(Number(state.soundLevel ?? 28), 0, 100) / 100
  const allowed = () =>
    state &&
    !state.chatOnly &&
    visible &&
    appActive &&
    !isEdge &&
    !isPet &&
    !isWidget &&
    ['home', 'pods'].includes(page) &&
    volume() > 0
  function controls() {
    return `<div class="audioControls"><label>${t('worldMusic')}<input type="checkbox" class="musicToggle" ${state.music ? 'checked' : ''}></label>
   <label>${t('worldSounds')}<input type="checkbox" class="effectToggle" ${state.effects ? 'checked' : ''}></label>
   <label>${t('worldVolume')}<input type="range" min="0" max="100" step="1" value="${Math.round(volume() * 100)}"></label><small>${t('soundHint')}</small></div>`
  }
  function wire(root) {
    const el = root.querySelector('.audioControls')
    if (!el) return
    el.querySelector('.musicToggle').onchange = (e) => {
      state.music = e.target.checked
      sync()
      save()
    }
    el.querySelector('.effectToggle').onchange = (e) => {
      state.effects = e.target.checked
      sync()
      cue('bloom')
      save()
    }
    const slider = el.querySelector('input[type=range]')
    slider.oninput = () => {
      state.soundLevel = +slider.value
      sync()
    }
    slider.onchange = () => save()
  }
  function release(player) {
    if (!player) return
    player.pause()
    player.removeAttribute('src')
    player.load()
  }
  function sync() {
    const on = allowed()
    if (!on || !state.effects) {
      release(effect)
      effect = null
    } else if (effect) effect.volume = volume() * 0.5
    if (!on || !state.music) {
      cancelAnimationFrame(fade)
      release(music)
      music = null
      return
    }
    const key =
      (page === 'pods' && [2, 7, 10, 12, 13, 16].includes(current().room)) ||
      nimboSky.sample(nimboSky.time()).phase === 'late'
        ? 'tide'
        : 'nimbo'
    if (music?.dataset.track === key) {
      if (!music.paused) {
        if (!fade) music.volume = volume()
        return
      }
      if (music.readyState < 2) return
    }
    cancelAnimationFrame(fade)
    release(music)
    const next = (music = new Audio('audio/' + key + '.m4a'))
    next.dataset.track = key
    next.loop = true
    next.volume = 0
    next
      .play()
      .then(() => {
        if (next !== music) return
        const start = performance.now()
        function ramp() {
          if (next !== music) return
          const mix = Math.min(1, (performance.now() - start) / 1100)
          next.volume = mix * volume()
          fade = mix < 1 ? requestAnimationFrame(ramp) : 0
        }
        ramp()
      })
      .catch(() => {
        if (next === music) {
          release(next)
          music = null
          toast(t('soundError'))
        }
      })
  }
  function cue(name = 'bop') {
    if (!allowed() || !state.effects || performance.now() - last < 200) return
    last = performance.now()
    release(effect)
    const fx = (effect = new Audio('audio/' + name + '.wav'))
    fx.volume = volume() * 0.5
    fx.onended = () => {
      if (effect === fx) effect = null
    }
    fx.play().catch(() => {
      if (effect === fx) effect = null
    })
  }
  return { controls, wire, sync, cue }
})()
