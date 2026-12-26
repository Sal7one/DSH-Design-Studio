// Animation cycles of the preview, marked for a round panel.
//
// A 466 x 466 screen is judged on what it does over a cycle, not only on one
// frame: a blink that lands every 9s, a breathe that never stops, a disc that
// spins once a turn. The Studio reads the preview document (same origin) and
// lists every running CSS animation with its cycle length and loop state, so a
// reviewer can pause on a frame or check that a loop is intended.
function ms(value) {
  const n = Number(value)
  return Number.isFinite(n) && n > 0 ? n : null
}

// 9000 -> '9s', 6400 -> '6.4s', 320 -> '320ms'
export function formatCycle(durationMs) {
  const value = ms(durationMs)
  if (value === null) return '?'
  if (value >= 1000) {
    const seconds = value / 1000
    const text = seconds >= 10 ? String(Math.round(seconds)) : String(Math.round(seconds * 10) / 10)
    return text + 's'
  }
  return Math.round(value) + 'ms'
}

function animationName(animation) {
  if (!animation) return 'animation'
  if (typeof animation.animationName === 'string' && animation.animationName) return animation.animationName
  if (typeof animation.transitionProperty === 'string' && animation.transitionProperty) return 'transition:' + animation.transitionProperty
  if (typeof animation.id === 'string' && animation.id) return animation.id
  return 'animation'
}

function timingOf(animation) {
  try {
    const effect = animation && animation.effect
    if (!effect || typeof effect.getComputedTiming !== 'function') return null
    return effect.getComputedTiming()
  } catch (_) {
    return null
  }
}

// Every distinct (name, duration) pair in the document, in document order.
export function describeAnimations(doc) {
  if (!doc || typeof doc.getAnimations !== 'function') return null
  let list = []
  try {
    list = doc.getAnimations()
  } catch (_) {
    return null
  }
  if (!Array.isArray(list)) return null
  const seen = new Map()
  for (const animation of list) {
    const timing = timingOf(animation)
    const duration = ms(timing && timing.duration)
    const iterations = timing && typeof timing.iterations === 'number' ? timing.iterations : null
    const name = animationName(animation)
    const key = name + ':' + String(duration)
    if (seen.has(key)) continue
    seen.set(key, {
      name,
      ms: duration,
      iterations,
      loops: iterations === Infinity || iterations === null ? iterations === Infinity : iterations > 1,
      state: (animation && animation.playState) || 'running',
    })
  }
  return [...seen.values()]
}

// 'breathe 6.4s loop · blink 9s loop'
export function motionSummary(animations) {
  if (!Array.isArray(animations) || !animations.length) return 'none running'
  return animations
    .map((item) => item.name + ' ' + formatCycle(item.ms) + (item.iterations === Infinity ? ' loop' : item.iterations && item.iterations > 1 ? ' ×' + item.iterations : ''))
    .join(' · ')
}

export function setAnimationsPaused(doc, paused) {
  if (!doc || typeof doc.getAnimations !== 'function') return false
  try {
    for (const animation of doc.getAnimations()) {
      if (paused) animation.pause()
      else animation.play()
    }
    return true
  } catch (_) {
    return false
  }
}

// Toggle one cycle by name and duration. Returns the new paused state, or null
// when the animation is gone (the preview reloaded).
export function toggleAnimation(doc, name, durationMs) {
  if (!doc || typeof doc.getAnimations !== 'function') return null
  try {
    const match = doc.getAnimations().find((animation) => {
      if (animationName(animation) !== name) return false
      const timing = timingOf(animation)
      return ms(timing && timing.duration) === ms(durationMs)
    })
    if (!match) return null
    const paused = match.playState === 'paused'
    if (paused) match.play()
    else match.pause()
    return !paused
  } catch (_) {
    return null
  }
}
