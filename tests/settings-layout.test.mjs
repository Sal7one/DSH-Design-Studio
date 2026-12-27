import assert from 'node:assert/strict'
import test from 'node:test'
import { SettingsView } from '../lib/client/src/settings.js'

// A single settings instance, including renders between edits and saves.
function fixture(t) {
  const config = { capture: { width: 1440, height: 1700 }, options: {} }
  const writes = []
  const state = [null, null, [], config, '', [], null, '', [], '', '', '']
  const old = { React: globalThis.React, h: globalThis.h, fetch: globalThis.fetch }
  t.after(() => Object.assign(globalThis, old))
  globalThis.fetch = async (url, options) => {
    const { patch } = JSON.parse(options.body)
    writes.push(patch)
    return { ok: true, json: async () => ({ ok: true, data: { ...config, ...patch } }) }
  }
  function render() {
    let index = 0
    globalThis.React = {
      useState(initial) {
        const n = index++
        if (!(n in state)) state[n] = initial
        return [state[n], next => { state[n] = typeof next === 'function' ? next(state[n]) : next }]
      },
      useEffect() {},
      createElement: (type, props, ...children) => ({ type, props: props || {}, children }),
    }
    globalThis.h = React.createElement
    return SettingsView()
  }
  function find(predicate, node = render()) {
    if (!node || typeof node !== 'object') return
    if (predicate(node)) return node
    for (const child of node.children.flat(Infinity)) {
      const match = find(predicate, child)
      if (match) return match
    }
  }
  const button = title => find(n => n.type === 'button' && n.children.includes(title)).props
  const width = () => {
    const label = find(n => n.type === 'label' && n.children[0]?.children?.includes('Viewport width (px)'))
    return find(n => n.type === 'input', label).props
  }
  return { button, width, writes, render, find }
}

test('navigating embedded settings keeps both drafts and the same preference groups', t => {
  const { width, button, render, find } = fixture(t)
  const structure = () => render().children.map(n => n?.props?.className)
  const original = structure()
  width().onChange({ target: { value: '1200' } })
  assert.deepEqual(structure(), original, 'the dirty state must not insert another banner above the fields')
  button('Presets').onClick()
  assert.equal(find(n => n.props.className === 'ds-pref-content').props.hidden, true)
  button('New preset').onClick()
  const name = () => find(n => n.type === 'input' && n.props.type === 'text' && n.props.value === 'My draft')
  const label = find(n => n.type === 'label' && n.children[0]?.children?.includes('Name'))
  find(n => n.type === 'input', label).props.onChange({ target: { value: 'My draft' } })
  button('Preferences').onClick()
  assert.equal(width().value, '1200')
  assert.equal(button('Save changes').disabled, false)
  button('Presets').onClick()
  assert.ok(name())
})

test('clearing a viewport field leaves it blank and never saves an unintended minimum', async t => {
  const { width, button, writes, find } = fixture(t)
  for (const invalid of ['', '300', '2000.25']) {
    width().onChange({ target: { value: invalid } })
    assert.equal(width().value, invalid)
    await button('Save changes').onClick()
    assert.ok(find(n => n.props.role === 'alert'))
    assert.equal(writes.length, 0)
  }
  width().onChange({ target: { value: '1280' } })
  await button('Save changes').onClick()
  assert.deepEqual(writes, [{ capture: { width: 1280 } }])
  assert.equal(button('Saved').disabled, true)
})
