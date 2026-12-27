import test from 'node:test'
import assert from 'node:assert/strict'
import { ScaledPreview } from '../lib/client/src/scaled-preview.js'

// Exercise the stage's real layout effects without a browser dependency.
function mount(t, props) {
  const stage = { clientWidth: 1240, clientHeight: 400, scrollLeft: 9, scrollTop: 20 }
  const state = []
  const effects = []
  const callbacks = new Map()
  const saved = new Map(['window', 'React', 'h', 'ResizeObserver'].map(k => [k, globalThis[k]]))
  let next = 0
  let resize
  let index
  let disconnected = false
  globalThis.h = (type, props, ...children) => ({ type, props, children })
  globalThis.React = {
    useRef: () => ({ current: stage }),
    useState(initial) {
      const n = index++
      if (!(n in state)) state[n] = initial
      return [state[n], value => { state[n] = value }]
    },
    useLayoutEffect: setup => effects.push(setup),
  }
  globalThis.ResizeObserver = class {
    constructor(fn) { resize = fn }
    observe(el) { assert.equal(el, stage) }
    disconnect() { disconnected = true }
  }
  globalThis.window = {
    getComputedStyle: () => ({ paddingTop: '20px', paddingBottom: '20px', paddingLeft: '20px', paddingRight: '20px' }),
    requestAnimationFrame: fn => { callbacks.set(++next, fn); return next },
    cancelAnimationFrame: id => callbacks.delete(id),
  }
  function render(changes = {}) {
    index = 0
    const tree = ScaledPreview({ slug: 'demo', pagePath: 'html/index.html', tick: 1, fit: true, ...props, ...changes })
    const box = tree.children[0].children[0]
    return { box, iframe: box.children[0].children[0], badge: tree.children[1].children[0] }
  }
  render()
  const cleanups = effects.map(effect => effect())
  t.after(() => {
    for (const cleanup of cleanups) cleanup?.()
    for (const [key, value] of saved) {
      if (value === undefined) delete globalThis[key]
      else globalThis[key] = value
    }
    assert.equal(callbacks.size, 0)
    if (resize) assert.ok(disconnected)
  })
  const flush = () => {
    for (const fn of callbacks.values()) fn()
    callbacks.clear()
  }
  return { stage, render, resize, flush, callbacks }
}

test('desktop fits the pane width, preserves its CSS layout and coalesces resizes', t => {
  const { stage, render, resize, flush, callbacks } = mount(t, { viewport: 'desktop' })
  const { box, iframe, badge } = render()
  assert.equal(stage.scrollLeft, 0)
  assert.equal(stage.scrollTop, 0)
  assert.equal(box.props.style.width, '1200px')
  assert.equal(box.props.style.height, '1333px')
  assert.equal(iframe.props.style.width, '1440px')
  assert.match(badge, /83%/)
  stage.clientWidth = 0
  resize()
  flush()
  assert.equal(render().badge, badge, 'a hidden tab retains its previous size')
  stage.clientWidth = 760
  resize()
  resize()
  resize()
  assert.equal(callbacks.size, 1)
  flush()
  assert.match(render().badge, /50%/)
  resize() // unmount must cancel this queued measurement
})

test('device fitting uses both dimensions and keeps overlays on the same pixel grid', t => {
  const { stage, render, resize, flush } = mount(t, { viewport: 'screen', guides: true })
  const { box, iframe } = render()
  assert.equal(box.props.style.width, '360px')
  assert.equal(box.props.style.height, '360px')
  assert.equal(iframe.props.style.width, '466px')
  assert.equal(box.children[1].props.style['--ds-safe'], '15px')
  assert.equal(box.children[1].props.style['--ds-grid'], '12px')
  stage.clientHeight = 700
  resize()
  flush()
  assert.equal(render().box.props.style.width, '466px')
})

test('a revision updates the iframe URL in place without flashing the initial empty frame', t => {
  const { render } = mount(t, { viewport: 'desktop', fit: false })
  const { iframe } = render()
  assert.equal(iframe.props.style.visibility, 'hidden')
  iframe.props.onLoad()
  const next = render({ tick: 2 }).iframe
  assert.equal(next.props.style.visibility, 'visible')
  assert.equal(iframe.props.key, next.props.key)
  assert.notEqual(iframe.props.src, next.props.src)
  assert.equal(render({ slug: 'other' }).iframe.props.style.visibility, 'hidden')
})
