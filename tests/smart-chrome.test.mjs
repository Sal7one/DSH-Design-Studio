import test from 'node:test'
import assert from 'node:assert/strict'

// Target-aware chrome: a design's target (web | device | android | compose)
// decides the tabs, the labels and the viewports; and the motion marker reads a
// preview's animation cycles for the round panel.
const tabs = await import('../lib/client/src/tabs.js')
const motion = await import('../lib/client/src/motion.js')

const SIZES = {
  screen: { label: 'Screen', w: 466, h: 466, round: true, safe: 20, device: true },
  desktop: { label: 'Desktop', w: 1440, h: 1600 },
  tablet: { label: 'Tablet', w: 834, h: 1180 },
  mobile: { label: 'Mobile', w: 390, h: 844 },
}

function keys(plan) {
  return plan.tabs.map(([key]) => key)
}

test('tabs follow the target and every applicable workflow is visible', () => {
  const web = tabs.planTabs({ kind: 'web' })
  assert.ok(!keys(web).includes('app'), 'a web design has no App view')
  assert.ok(!keys(web).includes('use-case'), 'a web project never shows panel templates')
  for (const key of ['preview', 'pages', 'styles', 'agent', 'assets', 'history', 'review', 'upload']) {
    assert.ok(keys(web).includes(key), 'web tab is visible without a toggle: ' + key)
  }
  assert.deepEqual(web.hidden.map(([k]) => k), ['use-case', 'app'])

  const android = tabs.planTabs({ kind: 'android' })
  assert.ok(keys(android).includes('app'), 'an Android target gets its own view')
  assert.equal(android.tabs.find(([k]) => k === 'app')[1], 'Android', 'the view is labelled Android')
  assert.ok(!keys(android).includes('use-case'), 'panel templates are hidden for an app target')
  for (const key of ['agent', 'review', 'upload']) assert.ok(keys(android).includes(key), 'app workflow is visible: ' + key)
  assert.deepEqual(android.hidden.map(([k]) => k), ['use-case'])

  const compose = tabs.planTabs({ kind: 'compose' })
  assert.equal(compose.tabs.find(([k]) => k === 'app')[1], 'Compose')
  assert.ok(keys(compose).includes('app'))
  assert.ok(!keys(compose).includes('use-case'), 'panel templates are hidden for a Compose target')
})

test('a device target keeps the panel viewport and the template kit', () => {
  const device = tabs.planTabs({ kind: 'device' })
  assert.deepEqual(keys(device).filter((k) => k === 'app'), [], 'a panel design has no App view')
  assert.ok(keys(device).includes('use-case'))
  for (const key of ['agent', 'review', 'upload']) assert.ok(keys(device).includes(key), 'panel workflow is visible: ' + key)
  assert.equal(keys(device).length, 9, 'a panel target shows Preview, Templates, Pages, Styles, Agent, Assets, History, Review and Upload')
  assert.deepEqual(device.hidden.map(([k]) => k), ['app'])
  assert.equal(tabs.appTabLabel('device'), 'App', 'a generic App label when shown manually')
})

test('a stored tab that becomes hidden falls back to Preview', () => {
  const web = tabs.planTabs({ kind: 'web' })
  const android = tabs.planTabs({ kind: 'android' })
  assert.equal(tabs.resolveTab('app', web), 'preview')
  assert.equal(tabs.resolveTab('use-case', web), 'preview')
  assert.equal(tabs.resolveTab('app', android), 'app')
  assert.equal(tabs.resolveTab('use-case', android), 'preview')
  assert.equal(tabs.resolveTab('review', android), 'review')
  assert.equal(tabs.resolveTab('nonsense', android), 'preview')
})

test('viewports follow the target', () => {
  assert.deepEqual(tabs.planViewports({ kind: 'device', sizes: SIZES }), ['screen'])
  assert.deepEqual(tabs.planViewports({ kind: 'web', sizes: SIZES }), ['desktop', 'tablet', 'mobile'])
  assert.deepEqual(tabs.planViewports({ kind: 'android', sizes: SIZES }), ['desktop', 'tablet', 'mobile'])
})

test('the motion marker formats a cycle the way a panel reviewer reads it', () => {
  assert.equal(motion.formatCycle(9000), '9s')
  assert.equal(motion.formatCycle(6400), '6.4s')
  assert.equal(motion.formatCycle(24000), '24s')
  assert.equal(motion.formatCycle(320), '320ms')
  assert.equal(motion.formatCycle(undefined), '?')
  assert.equal(motion.motionSummary([]), 'none running')
  assert.equal(
    motion.motionSummary([
      { name: 'blink', ms: 9000, iterations: Infinity },
      { name: 'fade', ms: 400, iterations: 3 },
      { name: 'pulse', ms: 1200, iterations: 1 },
    ]),
    'blink 9s loop · fade 400ms ×3 · pulse 1.2s',
  )
})

test('animation cycles are read from the preview document, deduped and kept in document order', () => {
  function animation(name, duration, iterations, state) {
    return {
      animationName: name,
      playState: state || 'running',
      effect: { getComputedTiming: () => ({ duration, iterations }) },
    }
  }
  const doc = {
    getAnimations: () => [
      animation('blink', 9000, Infinity),
      animation('blink', 9000, Infinity),
      animation('breathe', 6400, Infinity, 'paused'),
      animation('fade', 300, 2),
    ],
  }
  const list = motion.describeAnimations(doc)
  assert.equal(list.length, 3, 'duplicate name+duration pairs collapse to one cycle')
  assert.deepEqual(list.map((item) => item.name), ['blink', 'breathe', 'fade'])
  assert.equal(list[1].state, 'paused')
  assert.equal(list[0].iterations, Infinity)
  assert.equal(motion.describeAnimations(null), null, 'a cross-origin or missing document is unknown, not empty')
  assert.equal(motion.describeAnimations({}), null)
})

test('pause, resume and single-cycle toggles drive the preview animations', () => {
  function animation(name, duration, state) {
    const entry = {
      animationName: name,
      playState: state || 'running',
      effect: { getComputedTiming: () => ({ duration, iterations: Infinity }) },
      pause() { entry.playState = 'paused' },
      play() { entry.playState = 'running' },
    }
    return entry
  }
  const blink = animation('blink', 9000)
  const breathe = animation('breathe', 6400)
  const doc = { getAnimations: () => [blink, breathe] }

  assert.equal(motion.setAnimationsPaused(doc, true), true)
  assert.equal(blink.playState, 'paused')
  assert.equal(breathe.playState, 'paused')
  assert.equal(motion.setAnimationsPaused(doc, false), true)
  assert.equal(blink.playState, 'running')

  assert.equal(motion.toggleAnimation(doc, 'blink', 9000), true, 'toggling a running cycle pauses it')
  assert.equal(blink.playState, 'paused')
  assert.equal(motion.toggleAnimation(doc, 'blink', 9000), false, 'toggling a paused cycle resumes it')
  assert.equal(blink.playState, 'running')
  assert.equal(motion.toggleAnimation(doc, 'gone', 1000), null, 'a missing cycle reports null after a reload')
})
