'use strict'

// Only the detached view uses these poses. The native panel moves in screen
// coordinates while the rig preserves its individual eye and joint transforms.
window.desktopPet = (() => {
  let animations = []
  let angle = 0,
    speed = 0,
    target = 0,
    last = 0,
    frame = 0
  const actor = () => isPet && actors[0]
  function sync() {
    const a = actor()
    if (!a) return
    pose('idle')
    fit()
    bridge?.postMessage({
      action: 'petMotionReady',
      auto: state.auto ? '1' : '0',
      sleep: a.bot.sleep ? '1' : '0',
      reduce: state.reduce ? '1' : '0',
    })
  }
  // Measure the full SVG including accessories outside the nominal viewBox.
  // Leave the contact point of the feet in place when a tall rig needs scaling.
  function fit() {
    const a = actor()
    if (!a) return
    const svg = a.el.querySelector('.toon')
    const box = svg?.getBBox()
    if (!box || !box.height || !svg.clientWidth) return
    const unit = svg.clientWidth / 200
    const pivot = a.el.getBoundingClientRect().top + 186 * unit
    const scale = Math.min(1, (pivot - 0.14 * innerHeight) / (Math.max(1, 186 - box.y) * unit))
    svg.style.transformOrigin = '50% 93%'
    svg.style.scale = String(scale)
    a.headroom = pivot - (186 - box.y) * unit * scale
  }
  window.addEventListener('resize', () => {
    if (isPet) fit()
  })
  function jump(big) {
    const a = actor()
    if (!a) return
    const el = a.el.querySelector('.bounce')
    a.leap?.cancel()
    if (el.closest('[data-desktop="drag"],[data-desktop="fall"]')) return
    const room = Math.max(0, (a.headroom || 0) - innerHeight * 0.085 - 4)
    const lift = Math.min(room, innerHeight * (big ? 0.19 : 0.092))
    const lean = lift > 3 ? 3 : 0
    a.leap = el.animate(
      [
        { transform: 'none' },
        { transform: 'scale(1.05,.91)', offset: 0.15 },
        { transform: `translateY(-${lift}px) rotate(-${lean}deg)`, offset: 0.46 },
        { transform: 'scale(1.06,.9)', offset: 0.8 },
        { transform: 'none' },
      ],
      { duration: big ? 810 : 560, easing: 'ease-in-out' },
    )
  }
  function look(x, y) {
    const a = actor()
    if (!a) return
    if (Number.isFinite(x) && !a.bot.sleep) aim(a.pupils, x, y, 6, 42)
    else for (const eye of a.pupils) eye.style.removeProperty('transform')
  }
  function pose(mode, dx = 0) {
    const a = actor()
    if (!a) return
    cancelAnimationFrame(frame)
    frame = speed = angle = target = 0
    const el = a.el
    if (mode !== 'idle') a.leap?.cancel()
    el.querySelector('.bounce').style.rotate = ''
    for (const animation of animations) animation.cancel()
    animations = []
    const walking = mode === 'walk' || mode === 'rush'
    el.classList.toggle('walking', walking)
    if (dx) el.classList.toggle('left', dx < 0)
    el.dataset.desktop = mode
    if (state.reduce || a.bot.sleep) return
    const move = (selector, frames, duration, iterations = 1) => {
      for (const part of el.querySelectorAll(selector)) {
        animations.push(part.animate(frames, { duration, iterations, easing: 'ease-in-out' }))
      }
    }
    const sign = el.classList.contains('left') ? -1 : 1
    const tilt = (...values) => values.map((v) => ({ rotate: v * sign + 'deg' }))
    if (mode === 'fall') {
      move('.foot', [{ translate: '0 -6px' }, { translate: '0 3px' }, { translate: '0 0' }], 440)
      move('.arm', tilt(0, 55, 42, 0), 780)
    } else if (mode === 'land' || mode === 'brake') {
      move(
        '.torso',
        [
          { translate: '0 0' },
          { translate: '0 10px', offset: 0.19 },
          { translate: '0 -3px', offset: 0.57 },
          { translate: '0 0' },
        ],
        410,
      )
      move(
        '.foot',
        [{ scale: '1' }, { scale: '1.22 .63', offset: 0.19 }, { scale: '.96 1.1' }, { scale: '1' }],
        410,
      )
      move('.hat,.hair', tilt(0, 9, -4, 0), 480)
      if (mode === 'brake') move('.bounce', tilt(0, 12, -5, 2, 0), 570)
    } else if (mode === 'wave') {
      move('[data-rig="rightArm"] .arm', tilt(0, -95, -65, -105, -68, -95, 0), 1250)
      move('.torso', tilt(0, -5, -4, 0), 1250)
    } else if (mode === 'stretch') {
      move(
        '.torso',
        [
          { translate: '0 0' },
          { translate: '0 5px' },
          { translate: '0 -8px' },
          { translate: '0 -7px' },
          { translate: '0 0' },
        ],
        1660,
      )
      move('.arm', tilt(0, 18, 98, 93, 0), 1660)
    } else if (mode === 'peek') {
      move('.torso', tilt(0, -6, 5, 4, 0), 1470)
      move(
        '.face',
        [{ translate: '0 0' }, { translate: '-4px -3px' }, { translate: '4px 1px' }, { translate: '0 0' }],
        1470,
      )
    }
  }
  function pendulum(time) {
    const a = actor()
    if (!a || a.el.dataset.desktop !== 'drag') return
    const dt = Math.min(0.032, (time - last) / 1000)
    last = time
    speed += ((target - angle) * 180 - speed * 11) * dt
    angle = Math.max(-18, Math.min(18, angle + speed * dt))
    target *= Math.exp(-dt * 5)
    frame = Math.abs(angle) + Math.abs(speed) + Math.abs(target) > 0.06 ? requestAnimationFrame(pendulum) : 0
    a.el.querySelector('.bounce').style.rotate = frame ? angle + 'deg' : ''
  }
  function swing(force) {
    const a = actor()
    if (!a || state.reduce) return
    if (a.el.dataset.desktop !== 'drag') pose('drag')
    target = force * 17
    if (!frame) {
      last = performance.now()
      frame = requestAnimationFrame(pendulum)
    }
  }
  return { sync, pose, look, swing, jump }
})()
