import test from 'node:test'
import assert from 'node:assert/strict'
import { runtime } from '../lib/client/src/runtime.js'
import { readRetained, useRetainedState, writeRetained } from '../lib/client/src/view-state.js'

// A component instance: hook slots survive re-renders of the same mount, not a remount.
function mount(component, props) {
  const slots = []
  const effects = []
  const render = () => {
    let index = 0
    globalThis.React = {
      useState(initial) {
        const n = index++
        if (!(n in slots)) slots[n] = typeof initial === 'function' ? initial() : initial
        return [slots[n], (value) => { slots[n] = typeof value === 'function' ? value(slots[n]) : value }]
      },
      useRef(initial) { return { current: initial } },
      useEffect(fn) { effects.push(fn) },
      createElement(type, props, ...children) { return { type, props: props || {}, children } },
    }
    globalThis.h = globalThis.React.createElement
    return component(props)
  }
  return { render, effects }
}

function find(node, predicate) {
  if (!node || typeof node !== 'object') return null
  if (predicate(node)) return node
  for (const child of (node.children || []).flat(Infinity)) {
    const found = find(child, predicate)
    if (found) return found
  }
  return null
}

// Each test gets a plugin context and a private storage; Node's own global sessionStorage is restored after.
function withStudio(fn) {
  const saved = { ctx: runtime.ctx, React: globalThis.React, h: globalThis.h, sessionStorage: globalThis.sessionStorage, window: globalThis.window, fetch: globalThis.fetch }
  const store = new Map()
  globalThis.sessionStorage = {
    getItem: key => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => { store.set(key, String(value)) },
    removeItem: (key) => { store.delete(key) },
  }
  runtime.ctx = {}
  globalThis.window = { addEventListener() {}, removeEventListener() {} }
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ ok: true, data: { qalensEnabled: true } }) })
  return Promise.resolve().then(() => fn(store)).finally(() => {
    runtime.ctx = saved.ctx
    globalThis.React = saved.React; globalThis.h = saved.h; globalThis.window = saved.window; globalThis.fetch = saved.fetch
    globalThis.sessionStorage = saved.sessionStorage
  })
}

test('the App target and QaLens setting survive leaving and reopening the Studio tab', () => withStudio(async () => {
  const { AppPanel } = await import('../lib/client/src/app-panel.js?retained-target')
  const first = mount(AppPanel, { slug: 'demo' })
  let tree = first.render()
  assert.equal(find(tree, n => n.type === 'select').props.value, 'choose')
  // The feature check reports QaLens enabled, and the user picks it.
  const dispose = first.effects.find(fn => String(fn).includes('refreshFeatures'))()
  await new Promise(resolve => setImmediate(resolve))
  dispose()
  tree = first.render()
  find(tree, n => n.type === 'select').props.onChange({ target: { value: 'qalens' } })
  assert.equal(find(first.render(), n => n.type === 'select').props.value, 'qalens')

  // Switching to Chat unmounts the view; returning mounts a new instance with empty hook slots.
  const reopened = mount(AppPanel, { slug: 'demo' }).render()
  assert.equal(find(reopened, n => n.type === 'select').props.value, 'qalens')
  assert.ok(find(reopened, n => typeof n.type === 'function' && n.type.name === 'QaLensPanel'))

  // Another design keeps its own target.
  assert.equal(find(mount(AppPanel, { slug: 'other' }).render(), n => n.type === 'select').props.value, 'choose')
}))

test('a pending or failed feature check shows the chooser without forgetting the saved target', () => withStudio(async () => {
  const { AppPanel } = await import('../lib/client/src/app-panel.js?retained-pending')
  writeRetained('design:demo', 'appTarget', 'qalens')
  writeRetained('studio', 'qalensEnabled', false)
  const tree = mount(AppPanel, { slug: 'demo' }).render()
  assert.equal(find(tree, n => n.type === 'select').props.value, 'choose')
  assert.equal(readRetained('design:demo', 'appTarget', 'choose'), 'qalens')
  writeRetained('studio', 'qalensEnabled', true)
  assert.equal(find(mount(AppPanel, { slug: 'demo' }).render(), n => n.type === 'select').props.value, 'qalens')
}))

test('retained values restore from sessionStorage after a plugin reload', () => withStudio((store) => {
  writeRetained('session:s1', 'tab', 'app')
  assert.equal(store.get('dsh-design-studio:session:s1:tab'), '"app"')
  runtime.ctx = {}
  assert.equal(readRetained('session:s1', 'tab', 'preview'), 'app')
  writeRetained('session:s1', 'tab', undefined)
  assert.equal(store.has('dsh-design-studio:session:s1:tab'), false)
}))

test('consecutive functional updates compose before a re-render', () => withStudio(() => {
  const view = mount(() => useRetainedState('design:demo:qalens', 'pins', []), {})
  const [, setPins] = view.render()
  setPins(pins => [...pins, 'first'])
  setPins(pins => [...pins, 'second'])
  assert.deepEqual(view.render()[0], ['first', 'second'])
  assert.deepEqual(mount(() => useRetainedState('design:demo:qalens', 'pins', []), {}).render()[0], ['first', 'second'])
}))

test('without a plugin context nothing is retained', () => withStudio((store) => {
  runtime.ctx = null
  writeRetained('session:none', 'tab', 'app')
  assert.equal(readRetained('session:none', 'tab', 'preview'), 'preview')
  assert.equal(store.size, 0)
}))

// Run effects and their cleanups as well as rendering. A render-only mock misses
// resets during bootstrap and responses that arrive after a dependency changes.
async function withWorkspace(run) {
  const { StudioView } = await import('../lib/client/src/studio-view.js')
  const saved = { document: globalThis.document, setInterval: globalThis.setInterval, clearInterval: globalThis.clearInterval }
  const timers = new Map()
  globalThis.document = Object.assign(new EventTarget(), { hidden: false })
  globalThis.setInterval = (fn, ms) => { timers.set(fn, ms); return fn }
  globalThis.clearInterval = fn => timers.delete(fn)
  const demo = { slug: 'demo', files: [], stamp: { hash: 'a' }, target: { kind: 'android' }, hasPreview: true }
  const other = { slug: 'other', files: [], stamp: { hash: 'b' }, target: { kind: 'web' }, hasPreview: true }
  const systems = [demo, other]
  const calls = []
  const routes = {
    'studio.list': () => structuredClone(systems),
    'studio.stamps': () => systems.map(({ files, hasPreview, ...stamp }) => stamp),
    'studio.pages.list': () => ({ pages: [{ id: 'index' }, { id: 'cart' }], default: 'index' }),
    'studio.assets': () => [],
    'studio.agent.history': ({ slug }) => [{ role: 'operator', text: slug + ' message' }],
    'studio.review.get': ({ slug }) => ({ ok: true, notes: slug + ' review' }),
    'studio.outline': ({ slug }) => ({ sections: [{ file: slug + '.html', items: [] }] }),
  }
  globalThis.fetch = async (url, options) => {
    const method = String(url).split('/').pop()
    const args = JSON.parse(options.body)
    calls.push({ method, args })
    const data = routes[method] ? await routes[method](args) : {}
    return { ok: true, json: async () => ({ ok: true, data }) }
  }
  const flush = () => new Promise(resolve => setImmediate(resolve))
  const slots = []
  const effects = []
  const refs = []
  const scope = 'session:chat'
  writeRetained(scope, 'selected', 'demo')
  function render(component = StudioView, props = { sessionId: 'chat' }) {
    let si = 0, ri = 0, ei = 0
    const pending = []
    globalThis.React = {
      useState(initial) {
        const i = si++
        if (!(i in slots)) slots[i] = typeof initial === 'function' ? initial() : initial
        return [slots[i], next => { slots[i] = typeof next === 'function' ? next(slots[i]) : next }]
      },
      useRef(initial) { return refs[ri++] ||= { current: initial } },
      useEffect(fn, deps) {
        const i = ei++, last = effects[i]
        if (last && deps && deps.every((v, n) => Object.is(v, last.deps[n]))) return
        pending.push(() => { last?.dispose?.(); effects[i] = { deps, dispose: fn() } })
      },
      createElement(type, props, ...children) { return { type, props: props || {}, children } },
    }
    globalThis.h = React.createElement
    const tree = component(props)
    pending.forEach(effect => effect())
    return tree
  }
  function unmount() {
    for (const effect of effects.splice(0)) effect.dispose?.()
  }
  try {
    await run({ scope, calls, routes, render, flush, unmount, systems, timers })
  } finally {
    unmount()
    Object.assign(globalThis, saved)
  }
}

test('Studio keeps the target tab, page and unsent drafts until a different design is selected', () => withStudio(() =>
  withWorkspace(async ({ scope, render, flush }) => {
    const retained = { tab: 'app', page: 'cart', agentDraft: 'unsent', editDraft: 'new color', viewport: 'mobile' }
    for (const [key, value] of Object.entries(retained)) writeRetained(scope, key, value)
    render()
    await flush()
    const ready = render()
    for (const [key, value] of Object.entries(retained)) assert.equal(readRetained(scope, key), value, key)
    assert.equal(find(ready, n => n.type.name === 'AppPanel').props.active, true)
    find(ready, n => n.type === 'select' && n.props.value === 'demo').props.onChange({ target: { value: 'other' } })
    render()
    assert.equal(readRetained(scope, 'tab'), 'preview')
    assert.equal(readRetained(scope, 'agentDraft'), '')
    assert.equal(readRetained(scope, 'editDraft'), '')
    assert.equal(readRetained(scope, 'page'), 'index')
  })))

test('delayed review, outline and history from a previous design cannot replace the active design', () => withStudio(() =>
  withWorkspace(async ({ render, routes, flush }) => {
    const gate = Promise.withResolvers()
    for (const method of ['studio.review.get', 'studio.outline', 'studio.agent.history']) {
      const reply = routes[method]
      routes[method] = async args => {
        if (args.slug === 'demo') await gate.promise
        return reply(args)
      }
    }
    render()
    await flush()
    find(render(), n => n.type === 'select' && n.props.value === 'demo').props.onChange({ target: { value: 'other' } })
    render()
    await flush()
    gate.resolve()
    await flush()
    const text = JSON.stringify(render())
    for (const suffix of [' review', '.html', ' message']) {
      assert.ok(text.includes('other' + suffix), suffix)
      assert.ok(!text.includes('demo' + suffix), suffix)
    }
  })))

test('an unmounted Studio cannot reset a newer draft or page in retained state', () => withStudio(() =>
  withWorkspace(async ({ scope, render, routes, unmount, flush }) => {
    const gate = Promise.withResolvers()
    routes['studio.pages.list'] = () => gate.promise
    render()
    unmount()
    writeRetained(scope, 'page', 'later')
    gate.resolve({ pages: [{ id: 'index' }], default: 'index' })
    await flush()
    assert.equal(readRetained(scope, 'page'), 'later')
  })))

test('live refresh skips background work and scans files only when stamps or design metadata change', () => withStudio(() =>
  withWorkspace(async ({ render, routes, systems, calls, timers, flush, unmount }) => {
    const count = name => calls.filter(row => row.method === name).length
    render()
    await flush()
    render()
    const poll = async () => {
      for (const [fn, ms] of timers) if (ms === 1500) fn()
      await flush()
    }
    const hide = hidden => {
      document.hidden = hidden
      document.dispatchEvent(new Event('visibilitychange'))
    }
    hide(true)
    await poll()
    assert.equal(count('studio.list'), 1)
    assert.equal(count('studio.stamps'), 0)
    hide(false)
    await flush()
    assert.equal(count('studio.stamps'), 1)
    assert.equal(count('studio.list'), 1)
    const gate = Promise.withResolvers()
    const stamps = routes['studio.stamps']
    routes['studio.stamps'] = () => gate.promise
    await poll()
    await poll()
    assert.equal(count('studio.stamps'), 2, 'only one poll at a time')
    systems[0] = { ...systems[0], stamp: { hash: 'changed' } }
    gate.resolve(stamps())
    await flush()
    assert.equal(count('studio.list'), 2)
    const preview = find(render(), n => n.type.name === 'ScaledPreview')
    assert.equal(preview.props.tick, 1)
    routes['studio.stamps'] = stamps
    await poll()
    assert.equal(count('studio.list'), 2)
    systems[0] = { ...systems[0], frozen: true }
    await poll()
    assert.equal(count('studio.list'), 3)
    for (const call of calls.filter(row => row.method === 'studio.stamps')) assert.equal(call.args.sessionId, 'chat')
    unmount()
    assert.equal(timers.size, 0)
  })))

test('the final agent reply wins over a late poll without erasing the next draft', () => withStudio(() =>
  withWorkspace(async ({ scope, render, routes, flush, calls, timers }) => {
    writeRetained(scope, 'agentDraft', 'first request')
    writeRetained(scope, 'tab', 'agent')
    render()
    await flush()
    const gate = Promise.withResolvers(), activity = Promise.withResolvers()
    routes['studio.agent'] = () => gate.promise
    routes['studio.agent.history'] = () => activity.promise
    const send = find(render(), n => n.type === 'button' && n.children.includes('Send')).props.onClick
    const request = send()
    send()
    assert.equal(calls.filter(row => row.method === 'studio.agent').length, 1)
    const input = find(render(), n => n.props['aria-label'] === 'Message Design Agent')
    input.props.onChange({ target: { value: 'next draft' } })
    for (const [fn, ms] of timers) if (ms === 1200) fn()
    gate.resolve({ ok: true, history: [{ role: 'design-agent', text: 'final message' }] })
    await request
    activity.resolve([{ role: 'activity', text: 'in progress' }])
    await flush()
    assert.equal(readRetained(scope, 'agentDraft'), 'next draft')
    assert.match(JSON.stringify(render()), /final message/)
  })))

test('a POOR verdict is displayed separately from a failed vision call', () => withStudio(() =>
  withWorkspace(async ({ render, routes, flush, calls }) => {
    render()
    await flush()
    const review = () => find(render(), n => n.props.onClick?.name === 'runReview').props.onClick()
    routes['vision.review'] = () => ({ ok: false, verdict: 'POOR', notes: 'overlap' })
    await review()
    assert.match(JSON.stringify(render()), /on-poor/)
    assert.match(calls.find(c => c.method === 'studio.agent.note').args.text, /POOR/)
    routes['vision.review'] = () => ({ ok: false, notes: 'provider unavailable' })
    await review()
    assert.match(JSON.stringify(render()), /no verdict — provider unavailable/)
  })))

test('Compose renders, polls live frames, labels changes and keeps a pause across remounts', () => withStudio(() =>
  withWorkspace(async ({ render, routes, flush, timers, unmount }) => {
    const { AppPanel } = await import('../lib/client/src/app-panel.js')
    writeRetained('design:demo', 'appTarget', 'compose')
    const shell = mount(AppPanel, { slug: 'demo' }).render()
    const child = find(shell, n => n.type.name === 'ComposePanel')
    const pane = () => render(child.type, child.props)
    const click = label => find(pane(), n => n.props.label === label).props.onClick()
    routes['studio.app.status'] = () => ({ configured: true, project: 'demo', state: 'ready' })
    routes['studio.app.frame'] = () => ({ path: 'live.png', w: 7, h: 5 })
    routes['studio.app.tree'] = () => ({ text: JSON.stringify({ label: 'card', bounds: { x: 0, y: 0, w: 7, h: 5 } }) })
    routes['studio.app.logs'] = () => ({ text: 'connected to app' })
    pane()
    await flush()
    pane()
    assert.deepEqual([...timers.values()], [1600])
    await flush()
    await click('Tree')
    await click('Logs')
    await flush()
    const image = find(pane(), n => n.type === 'img')
    let color = 0
    document.createElement = () => ({ getContext: () => ({
      drawImage() {},
      getImageData() { return { data: new Uint8Array(7 * 5 * 4).fill(color) } },
    }) })
    const load = () => image.props.onLoad({ currentTarget: { naturalWidth: 7, naturalHeight: 5 } })
    load()
    color = 255
    load()
    const text = JSON.stringify(pane())
    assert.match(text, /connected to app/)
    assert.match(text, /card · 100(?:\.0)?% × 100(?:\.0)?%/)
    click('Pause live')
    pane()
    assert.equal(timers.size, 0)
    unmount()
    const reopened = mount(child.type, child.props)
    reopened.render()
    reopened.effects.find(fn => String(fn).includes('refresh()'))()
    await flush()
    assert.ok(find(reopened.render(), n => n.props.label === 'Go live'))
  })))

test('slow template reads cannot reopen a closed viewer or replace a newer choice', () => withStudio(() =>
  withWorkspace(async ({ render, routes, flush }) => {
    const { TemplatesView } = await import('../lib/client/src/templates.js')
    const gallery = () => render(TemplatesView, { sessionId: 'chat' })
    const gate = Promise.withResolvers()
    const packs = ['first', 'second'].map(id => ({ id, name: id, device: { id: 'esp32-466' } }))
    routes['studio.templates.list'] = () => ({ templates: packs })
    routes['studio.templates.get'] = ({ template }) => template === 'first' ? gate.promise : { prompt: 'second' }
    gallery()
    await flush()
    const open = id => find(gallery(), n => n.props.className === 'ds-tpl-name' && n.children.includes(id)).props.onClick()
    const details = () => find(gallery(), n => n.type.name === 'TemplateDetail')
    open('first')
    open('second')
    await flush()
    assert.equal(details().props.detail.prompt, 'second')
    details().props.onClose()
    gate.resolve({ prompt: 'first' })
    await flush()
    assert.equal(details(), null)
  })))

test('the chat bridge resolves the current conversation and handles a missing or rejected binding', () => withStudio(async () => {
  const { queueStudioPrompt } = await import('../lib/client/src/runtime.js')
  const sent = []
  runtime.ctx = { get: () => ({ binding: sessionId => ({ session: {
    async prompt(content, mode) {
      sent.push({ sessionId, content, mode })
      return sessionId === 'new' ? { ok: true, data: { accepted: true } } : { ok: false, error: { message: 'closed' } }
    },
  } }) }) }
  assert.equal((await queueStudioPrompt('', 'missing')).ok, false)
  assert.match((await queueStudioPrompt('old', 'first')).error, /closed/)
  assert.equal((await queueStudioPrompt('new', 'second')).ok, true)
  assert.deepEqual(sent, [
    { sessionId: 'old', content: [{ type: 'text', text: 'first' }], mode: 'queue' },
    { sessionId: 'new', content: [{ type: 'text', text: 'second' }], mode: 'queue' },
  ])
  runtime.ctx = null
  assert.equal((await queueStudioPrompt('new', 'detached')).ok, false)
}))

test('upload reads the complete file selection before the input is cleared', () => withStudio(() =>
  withWorkspace(async ({ render, routes, calls, flush }) => {
    const savedReader = globalThis.FileReader
    globalThis.FileReader = class {
      readAsText(file) { this.result = file.content; queueMicrotask(() => this.onload()) }
    }
    try {
      render()
      await flush()
      routes['studio.ingest'] = ({ files }) => files.map(file => ({ ok: true, dest: file.name }))
      const picker = find(render(), n => n.type === 'input' && n.props.accept?.includes('.md'))
      const files = [{ name: 'one.md', content: 'one' }, { name: 'two.md', content: 'two' }]
      picker.props.onChange({ target: { files, set value(v) { if (!v) files.length = 0 } } })
      await flush()
      assert.deepEqual(calls.find(c => c.method === 'studio.ingest').args.files.map(f => f.text), ['one', 'two'])
    } finally {
      globalThis.FileReader = savedReader
    }
  })))
