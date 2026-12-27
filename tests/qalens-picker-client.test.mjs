import test from 'node:test'
import assert from 'node:assert/strict'
import { QaLensPicker } from '../lib/client/src/qalens-picker.js'

const frame = {
  width: 300, height: 600, scopeId: 'session', layoutId: 'first', route: 'home', png: 'AA==',
  nodes: [{ id: 'box', tag: 'save', label: 'Save', actions: ['tap'], bounds: { left: 50, top: 10, right: 250, bottom: 60 } }],
}

function find(node, test) {
  if (!node || typeof node !== 'object') return null
  if (test(node)) return node.props
  for (const child of node.children.flat(Infinity)) {
    const match = find(child, test)
    if (match) return match
  }
  return null
}

function picker(t) {
  const saved = { React: globalThis.React, h: globalThis.h, document: globalThis.document, fetch: globalThis.fetch }
  const calls = [], selected = [], slots = [], cleanups = []
  const page = new EventTarget()
  globalThis.document = page
  let index = 0, mounted = false
  globalThis.h = (type, props, ...children) => ({ type, props: props || {}, children })
  globalThis.React = {
    useState(initial) {
      const n = index++
      if (!(n in slots)) slots[n] = initial
      return [slots[n], value => { slots[n] = value }]
    },
    useRef(initial) { return slots[index++] ??= { current: initial } },
    useEffect(effect) { if (!mounted) cleanups.push(effect()) },
  }
  const model = { next: frame }
  globalThis.fetch = async (url, { body, signal }) => {
    calls.push({ method: url.split('/').pop(), body: JSON.parse(body), signal })
    const data = await model.next
    return { ok: true, json: async () => ({ ok: true, data: structuredClone(data) }) }
  }
  const render = () => {
    index = 0
    const tree = QaLensPicker({ slug: 'demo', onSelected: (id, signal) => selected.push({ id, signal }) })
    mounted = true
    return tree
  }
  const click = label => find(render(), n => n.props.label === label).onClick()
  const unmount = () => cleanups.splice(0).forEach(cleanup => cleanup?.())
  t.after(() => { unmount(); Object.assign(globalThis, saved) })
  render()
  return { model, render, click, unmount, calls, selected, page }
}

test('picker uses scaled coordinates, compares only matching screens and never taps the device', async t => {
  const { model, render, click, calls, selected } = picker(t)
  assert.equal(calls.length, 0)
  await click('Capture masked preview')
  const choose = () => find(render(), n => n.props.className === 'ds-qa-phone').onClick({
    clientX: 60, clientY: 30, currentTarget: { getBoundingClientRect: () => ({ left: 10, top: 20, width: 150, height: 300 }) },
  })
  await choose()
  assert.equal(selected[0].id, 'box')
  assert.deepEqual(calls.map(c => c.method), ['studio.qalens.preview', 'studio.qalens.pick'])
  assert.deepEqual(calls[1].body, { slug: 'demo', nodeId: 'box', layoutId: 'first', label: 'Save' })
  click('Set baseline')
  model.next = { ...frame, layoutId: 'second' }
  await click('Refresh')
  const baseline = () => find(render(), n => n.props.alt === 'Baseline')
  assert.ok(baseline())
  await choose()
  assert.equal(calls.length, 3, 'the comparison image cannot select a covered element')
  model.next = { ...frame, scopeId: 'other' }
  await click('Refresh')
  assert.equal(baseline(), null)
})

test('hiding or closing the inspector cancels reads and ignores late images or picks', async t => {
  const { model, render, click, unmount, calls, selected, page } = picker(t)
  const read = Promise.withResolvers()
  model.next = read.promise
  const pending = click('Capture masked preview')
  click('Close preview')
  assert.ok(calls[0].signal.aborted)
  read.resolve(frame)
  await pending
  const image = () => find(render(), n => n.type === 'img')
  assert.equal(image(), null)
  model.next = frame
  await click('Capture masked preview')
  const pick = Promise.withResolvers()
  model.next = pick.promise
  const inFlight = find(render(), n => n.type === 'button' && n.props.key === 'box').onClick()
  page.hidden = true
  page.dispatchEvent(new Event('visibilitychange'))
  assert.equal(image(), null)
  assert.ok(calls.at(-1).signal.aborted)
  pick.resolve({ id: 'box' })
  await inFlight
  assert.equal(selected.length, 0)
  page.hidden = false
  const latest = click('Capture masked preview')
  unmount()
  assert.ok(calls.at(-1).signal.aborted)
  await latest
})

test('a refresh keeps the button width stable while the next frame loads', async t => {
  const { model, render, click } = picker(t)
  await click('Capture masked preview')
  const next = Promise.withResolvers()
  model.next = next.promise
  const request = click('Refresh')
  assert.equal(render().props['aria-busy'], true)
  assert.equal(find(render(), n => n.props.label === 'Refresh').disabled, true)
  next.resolve(frame)
  await request
  assert.equal(render().props['aria-busy'], false)
})
