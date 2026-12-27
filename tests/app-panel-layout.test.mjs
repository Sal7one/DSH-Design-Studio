import test from 'node:test'
import assert from 'node:assert/strict'
import { AppPanel } from '../lib/client/src/app-panel.js'

function harness(t, mode) {
  const saved = { React: globalThis.React, h: globalThis.h }
  t.after(() => Object.assign(globalThis, saved))
  const effects = []
  const states = []
  globalThis.React = {
    useState(initial) { return [states.length ? states.shift() : initial, () => {}] },
    useRef(value) { return { current: value } },
    useEffect(fn) { effects.push(fn) },
  }
  globalThis.h = (type, props, ...children) => ({ type, props: props || {}, children })
  return {
    effects,
    render(active) {
      states.push(mode)
      return AppPanel({ slug: 'fixture', active })
    },
  }
}

function find(node, match) {
  if (!node || typeof node !== 'object') return
  if (match(node)) return node
  for (const child of node.children.flat(Infinity)) {
    const hit = find(child, match)
    if (hit) return hit
  }
}

test('a paused Compose frame stays mounted offscreen without background requests', t => {
  const { render, effects } = harness(t, 'compose')
  const open = find(render(true), node => node.type.name === 'ComposePanel')
  const hidden = find(render(false), node => node.type.name === 'ComposePanel')
  assert.equal(hidden?.type, open.type)
  assert.equal(hidden.props.active, false)
  effects.length = 0
  hidden.type(hidden.props)
  let reads = 0
  const fetch = globalThis.fetch
  t.after(() => { globalThis.fetch = fetch })
  globalThis.fetch = async () => { reads++; throw new Error('unexpected read') }
  for (const effect of effects) effect()
  assert.equal(reads, 0)
})

test('an unresolved Compose status never flashes the unconfigured message', t => {
  const panel = find(harness(t, 'compose').render(true), node => node.type.name === 'ComposePanel')
  const tree = panel.type(panel.props)
  assert.doesNotMatch(JSON.stringify(tree), /No app is configured/)
  assert.match(JSON.stringify(tree), /loading/)
})

test('the Android inspector stays hidden until a device session is ready', t => {
  const panel = find(harness(t, 'android').render(true), node => node.type.name === 'AndroidPanel')
  const tree = panel.type(panel.props)
  assert.ok(find(tree, node => node.props.label === 'Connect Android app'))
  assert.equal(find(tree, node => node.props.className === 'ds-app-editor').props.hidden, true)
})
