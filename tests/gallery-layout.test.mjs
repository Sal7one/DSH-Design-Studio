import test from 'node:test'
import assert from 'node:assert/strict'
import { TemplatesView, TemplateDetail } from '../lib/client/src/templates.js'
import { StyleAtlas } from '../lib/client/src/style-atlas.js'

const flush = () => new Promise(resolve => setImmediate(resolve))

// One component instance, with mount effects and deferred host responses.
async function mount(t, component, handler) {
  const saved = { React: globalThis.React, h: globalThis.h, fetch: globalThis.fetch }
  const slots = [], effects = []
  let index = 0
  globalThis.h = (type, props, ...children) => ({ type, props: props || {}, children })
  globalThis.React = {
    createElement: globalThis.h,
    useState(value) {
      const n = index++
      if (!(n in slots)) slots[n] = value
      return [slots[n], next => { slots[n] = typeof next === 'function' ? next(slots[n]) : next }]
    },
    useEffect(fn) { effects.push(fn) },
    useRef(value) { return slots[index++] ??= { current: value } },
  }
  globalThis.fetch = async (url, { body }) => ({
    ok: true, json: async () => ({ ok: true, data: await handler(url.split('/').pop(), JSON.parse(body)) }),
  })
  function render() { index = 0; return component({ slug: 'demo' }) }
  render()
  const cleanups = effects.map(fn => fn()).filter(Boolean)
  t.after(() => {
    for (const cleanup of cleanups) cleanup()
    Object.assign(globalThis, saved)
  })
  await flush()
  return render
}

function find(node, match) {
  if (!node || typeof node !== 'object') return
  if (match(node)) return node.props
  for (const child of node.children.flat(Infinity)) {
    const props = find(child, match)
    if (props) return props
  }
}
const control = (render, cls) => find(render(), n => n.props.className?.split(' ').includes(cls))
const click = (render, label) => find(render(), n => n.props.onClick && n.children.flat().some(child => child === label || child?.children?.includes(label))).onClick()

const device = { id: 'pi-oled-256x64', label: 'Wide', w: 256, h: 64, round: false }
const pack = { id: 'wide', name: 'Wide board', device, pages: 1 }

test('template metadata stays at the selected resolution before and after the prompt arrives', async t => {
  const gate = Promise.withResolvers()
  const render = await mount(t, TemplatesView, route => route.endsWith('.list') ? { templates: [pack] } : gate.promise)
  control(render, 'ds-tpl-name').onClick()
  const detail = () => find(render(), n => n.type === TemplateDetail).detail
  assert.equal(detail().loading, true)
  const path = '/design-studio/__templates/wide/html/index.html'
  assert.equal(detail().pack.previewUrl, path)
  assert.equal(control(render, 'ds-tpl-open').href, path)
  gate.resolve({ device: device.id, pages: [{ id: 'index' }], prompt: 'Render a wide scoreboard.' })
  await flush()
  assert.equal(detail().loading, false)
  assert.deepEqual(detail().pack.device, device)
  assert.equal(detail().pack.pages, 1)
  assert.equal(detail().prompt, 'Render a wide scoreboard.')
})

test('refreshing templates keeps mounted cards and unsaved slugs, including after failure', async t => {
  let next = { templates: [pack] }
  const render = await mount(t, TemplatesView, () => next)
  control(render, 'ds-tpl-slug').onChange({ target: { value: 'my-board' } })
  const gate = Promise.withResolvers()
  next = gate.promise
  click(render, 'Reload')
  assert.equal(control(render, 'ds-tpl-slug').value, 'my-board')
  gate.reject(new Error('temporary error'))
  await flush()
  assert.equal(control(render, 'ds-tpl-slug').value, 'my-board')
  next = { templates: [pack] }
  await click(render, 'Reload')
  await flush()
  assert.equal(control(render, 'ds-tpl-slug').value, 'my-board')
})

test('a delayed font query cannot switch the gallery back to an earlier font', async t => {
  const gate = Promise.withResolvers()
  const render = await mount(t, StyleAtlas, (_, { fontMode }) =>
    fontMode === 'serif' ? gate.promise : { styles: [{ name: fontMode, id: fontMode }] })
  click(render, 'Serif')
  click(render, 'Mono')
  await flush()
  gate.resolve({ styles: [{ name: 'serif', id: 'serif' }] })
  await flush()
  assert.ok(find(render(), n => n.type === 'b' && n.children.includes('mono')))
  assert.equal(find(render(), n => n.children.includes('Mono'))['aria-pressed'], 'true')
})

test('the style gallery renders in batches and searches the complete collection', async t => {
  const styles = Array.from({ length: 40 }, (_, i) => ({ id: String(i), name: 'Style ' + i }))
  const render = await mount(t, StyleAtlas, () => ({ styles }))
  const hasStyle = name => Boolean(find(render(), n => n.type === 'b' && n.children.includes(name)))
  assert.ok(hasStyle('Style 11'))
  assert.equal(hasStyle('Style 12'), false)
  click(render, 'Show more styles')
  assert.ok(hasStyle('Style 12'))
  const search = value => find(render(), n => n.props['aria-label'] === 'Search styles, colors or products').onChange({ target: { value } })
  search('Style 39')
  assert.ok(hasStyle('Style 39'))
  search('')
  assert.equal(hasStyle('Style 12'), false)
})
