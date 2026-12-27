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

function button(tree, label) {
  return find(tree, n => n.type === 'button' && (n.children.includes(label) ||
    find(n, child => child.props.className === 'ds-btn-label' && child.children.includes(label))))?.props
}

async function settingsForm({ render, routes, flush }, presets = []) {
  const { SettingsView } = await import('../lib/client/src/settings.js')
  const view = () => render(SettingsView)
  const config = { options: {}, capture: { width: 1440, height: 1700 }, autoDeleteWithSession: true, reviewStyle: 'strict' }
  routes['studio.config'] = () => ({ config, key: { supported: true, configured: true, writable: true } })
  routes['studio.presets'] = () => presets
  view()
  await flush()
  const field = label => find(find(view(), n => n.type === 'label' && n.children[0]?.children?.includes(label)),
    n => n.type === 'input' || n.type === 'select').props
  const change = (name, value) => field(name).onChange({ target: { value } })
  const select = id => find(view(), n => n.props.className === 'ds-preset-item' && n.props.key === id).props.onClick()
  return { view, config, field, change, select, click: label => button(view(), label).onClick() }
}

test('settings save sends only edited fields and preserves edits made during a save', () => withStudio(() =>
  withWorkspace(async workspace => {
    const { config, field, change, click, view } = await settingsForm(workspace)
    const gate = Promise.withResolvers()
    workspace.routes['studio.config.save'] = () => gate.promise
    change('Viewport width (px)', '1080')
    const saving = click('Save changes')
    change('Viewport width (px)', '1200')
    change('Review style', 'balanced')
    gate.resolve({ ...config, autoDeleteWithSession: false, capture: { width: 1080, height: 2000 } })
    await saving
    assert.deepEqual(workspace.calls.at(-1).args.patch, { capture: { width: 1080 } })
    assert.equal(field('Viewport width (px)').value, '1200')
    assert.equal(field('Viewport height (px)').value, '2000')
    assert.equal(field('Review style').value, 'balanced')
    assert.equal(button(view(), 'Save changes').disabled, false)
    await click('Save changes')
    assert.deepEqual(workspace.calls.at(-1).args.patch, { capture: { width: 1200 }, reviewStyle: 'balanced' })
    assert.equal(button(view(), 'Saved').disabled, true)
  })))

test('vision refresh and fallback key saves preserve drafts and newer credential input', () => withStudio(() =>
  withWorkspace(async workspace => {
    const { field, change, click, view } = await settingsForm(workspace)
    change('Review style', 'lenient')
    await click('Refresh status')
    assert.equal(field('Review style').value, 'lenient')
    const key = () => find(view(), n => n.props.type === 'password').props
    assert.equal(button(view(), 'Save key').disabled, true)
    const gate = Promise.withResolvers()
    workspace.routes['studio.config.setKey'] = () => gate.promise
    key().onChange({ target: { value: 'first' } })
    const saving = click('Save key')
    key().onChange({ target: { value: 'second' } })
    gate.resolve({ supported: true, configured: true })
    await saving
    assert.equal(key().value, 'second')
    await click('Save changes')
    assert.deepEqual(workspace.calls.at(-1).args.patch, { reviewStyle: 'lenient' })
  })))

test('preset edits preserve metadata and versions without refreshing the profile or walking every design', () => withStudio(() =>
  withWorkspace(async workspace => {
    const preset = { id: 'blue', name: 'Blue', colors: { bg: '#111', custom: '#222' }, logos: { small: 'mark.png' },
      components: { button: { size: 32 } }, fonts: { custom: 'Inter' }, version: 6, spacing: 0 }
    const { field, change, click, select } = await settingsForm(workspace, [preset])
    workspace.routes['studio.preset.save'] = ({ preset }) => ({ id: preset.id, version: preset.version + 1 })
    change('Review style', 'balanced')
    select('blue')
    change('Name', 'New blue')
    await click('Save preset')
    await click('Save preset')
    const saves = workspace.calls.filter(c => c.method === 'studio.preset.save')
    assert.deepEqual(saves[0].args.preset, { ...preset, name: 'New blue' })
    assert.equal(saves[1].args.preset.version, 7)
    assert.equal(field('Review style').value, 'balanced')
    assert.equal(workspace.calls.filter(c => c.method === 'studio.config').length, 1)
    assert.equal(workspace.calls.filter(c => c.method === 'studio.list').length, 0)
  })))

test('deleting one preset leaves a later selection intact', () => withStudio(() =>
  withWorkspace(async workspace => {
    const presets = ['one', 'two'].map(id => ({ id, name: id }))
    const { field, select, click } = await settingsForm(workspace, presets)
    const gate = Promise.withResolvers()
    workspace.routes['studio.preset.delete'] = () => gate.promise
    select('one')
    const deleting = click('Delete preset')
    select('two')
    gate.resolve({ id: 'one', removed: true })
    await deleting
    assert.equal(field('Name').value, 'two')
  })))

test('history keeps the list while refreshing and ignores an earlier response', () => withStudio(() =>
  withWorkspace(async ({ render, routes, flush }) => {
    const { HistoryPanel } = await import('../lib/client/src/history.js')
    const view = () => render(HistoryPanel, { slug: 'demo' })
    const list = id => ({ head: id, snapshots: [{ id, reason: id, seq: 1 }] })
    routes['studio.history.list'] = () => list('baseline')
    view()
    await flush()
    const gate = Promise.withResolvers()
    routes['studio.history.list'] = () => gate.promise
    const stale = button(view(), 'Refresh').onClick()
    assert.match(JSON.stringify(view()), /baseline/)
    routes['studio.history.list'] = () => list('newest')
    await button(view(), 'Refresh').onClick()
    gate.resolve(list('obsolete'))
    await stale
    assert.match(JSON.stringify(view()), /newest/)
    assert.doesNotMatch(JSON.stringify(view()), /obsolete/)
  })))

test('history does not refresh a detached view after an undo finishes', () => withStudio(() =>
  withWorkspace(async ({ render, routes, flush, unmount, calls }) => {
    const { HistoryPanel } = await import('../lib/client/src/history.js')
    let reloads = 0
    const view = () => render(HistoryPanel, { slug: 'demo', onChanged() { reloads++ } })
    const gate = Promise.withResolvers()
    routes['studio.history.list'] = () => ({ head: 'new', snapshots: [{ id: 'new', seq: 2 }] })
    routes['studio.history.undo'] = () => gate.promise
    view()
    await flush()
    const undo = button(view(), 'Undo last edit').onClick()
    unmount()
    gate.resolve({ seq: 1, files: 1 })
    await undo
    assert.equal(reloads, 0)
    assert.equal(calls.filter(call => call.method === 'studio.history.list').length, 1)
  })))

test('asset refresh ignores stale responses and clears obsolete selections and delete prompts', () => withStudio(() =>
  withWorkspace(async ({ render, routes, flush }) => {
    const { AssetsModal } = await import('../lib/client/src/assets-modal.js')
    const view = () => render(AssetsModal, { slug: 'demo', onClose() {} })
    const current = { name: 'current.png', path: 'assets/current.png', mime: 'image/png' }
    const gate = Promise.withResolvers()
    routes['studio.assets'] = () => gate.promise
    view()
    routes['studio.assets'] = () => [current]
    await button(view(), 'Refresh').onClick()
    gate.resolve([])
    await flush()
    const card = find(view(), n => n.props.title === current.path)
    assert.ok(card)
    button(card, 'Delete').onClick()
    card.props.onClick()
    assert.ok(button(view(), 'Confirm delete?'))
    routes['studio.assets'] = () => []
    await button(view(), 'Refresh').onClick()
    assert.equal(find(view(), n => n.props.className === 'ds-asset-light'), null)
    routes['studio.assets'] = () => [current]
    await button(view(), 'Refresh').onClick()
    assert.ok(button(view(), 'Delete'))
  })))

test('the preview URL, Open and Capture all target the displayed business page', () => withStudio(() =>
  withWorkspace(async ({ scope, render, routes, calls, flush }) => {
    writeRetained(scope, 'page', 'cart')
    routes['studio.pages.list'] = () => ({ default: 'index', pages: [
      { id: 'index', path: 'html/index.html' }, { id: 'cart', path: 'pages/cart.html' },
    ] })
    routes['studio.snapshot'] = () => ({ dest: 'assets/images/preview.png' })
    render()
    await flush()
    const tree = render()
    assert.equal(find(tree, n => n.type.name === 'ScaledPreview').props.pagePath, 'pages/cart.html')
    await button(tree, 'Open').onClick()
    await button(tree, 'Capture').onClick()
    for (const method of ['studio.openPreview', 'studio.snapshot']) {
      assert.deepEqual(calls.find(call => call.method === method).args, { slug: 'demo', pageId: 'cart' })
    }
  })))

test('a late capture cannot attach a different design’s image after a catalog switch', () => withStudio(() =>
  withWorkspace(async ({ render, routes, flush, systems, timers }) => {
    const gate = Promise.withResolvers()
    routes['studio.snapshot'] = () => gate.promise
    render()
    await flush()
    const capture = button(render(), 'Capture').onClick()
    systems.shift()
    for (const [poll, interval] of timers) if (interval === 1500) poll()
    await flush()
    render()
    await flush()
    gate.resolve({ dest: 'assets/images/previous-design.png' })
    await capture
    assert.doesNotMatch(JSON.stringify(render()), /previous-design/)
  })))

test('removing an attached asset clears it from the next design agent request', () => withStudio(() =>
  withWorkspace(async ({ scope, render, routes, flush, systems, calls }) => {
    const image = 'assets/images/logo.png'
    systems[0].files.push({ path: image, size: 512 })
    writeRetained(scope, 'agentDraft', 'Check the layout')
    writeRetained(scope, 'tab', 'agent')
    routes['studio.agent'] = () => ({ ok: true, history: [] })
    render()
    await flush()
    const chooser = find(render(), n => n.type === 'select' && find(n, child => child.props.value === image))
    chooser.props.onChange({ target: { value: image } })
    assert.match(JSON.stringify(render()), /Selected image/)
    systems[0].files.length = 0
    await button(render(), 'Refresh').onClick()
    render()
    await button(render(), 'Send').onClick()
    assert.equal(calls.find(call => call.method === 'studio.agent').args.images, undefined)
  })))

test('legacy preset target discovery falls back to the design list and disables frozen targets', () => withStudio(() =>
  withWorkspace(async workspace => {
    workspace.routes['studio.stamps'] = () => { throw new Error('unknown api method: studio.stamps') }
    workspace.systems[0].frozen = true
    const { view } = await settingsForm(workspace)
    assert.equal(find(view(), n => n.type === 'option' && n.props.value === 'demo').props.disabled, true)
    assert.equal(find(view(), n => n.type === 'option' && n.props.value === 'other').props.disabled, false)
    assert.equal(workspace.calls.filter(c => c.method === 'studio.list').length, 1)
  })))

test('failed settings writes retain pending edits without exposing credential service errors', () => withStudio(() =>
  withWorkspace(async workspace => {
    const { field, view, change, click } = await settingsForm(workspace)
    workspace.routes['studio.config.save'] = () => { throw new Error('Offline') }
    workspace.routes['studio.config.setKey'] = ({ value }) => { throw new Error('Echoed ' + value) }
    change('Base URL', 'https://example.com')
    await click('Save changes')
    assert.equal(field('Base URL').value, 'https://example.com')
    assert.deepEqual(workspace.calls.at(-1).args.patch, { options: { baseUrl: 'https://example.com' } })
    assert.equal(button(view(), 'Save changes').disabled, false)
    find(view(), n => n.props.type === 'password').props.onChange({ target: { value: 'example-secret' } })
    await click('Save key')
    const banner = find(view(), n => n.props.className === 'ds-settings-banner')
    assert.match(JSON.stringify(banner), /Could not store/)
    assert.doesNotMatch(JSON.stringify(banner), /example-secret/)
  })))

test('preset drafts cannot overwrite another id or save nonnumeric spacing', () => withStudio(() =>
  withWorkspace(async workspace => {
    const { change, click, view } = await settingsForm(workspace, [{ id: 'blue', name: 'Blue' }])
    await click('New preset')
    change('Preset id (slug)', 'blue')
    await click('Save preset')
    assert.match(JSON.stringify(view()), /already exists/)
    assert.equal(button(view(), 'Delete preset').disabled, true)
    change('Preset id (slug)', 'green')
    change('Spacing (px number)', '12px')
    await click('Save preset')
    assert.match(JSON.stringify(view()), /Spacing must be a number/)
    assert.equal(workspace.calls.some(c => c.method === 'studio.preset.save'), false)
  })))

const studioFrame = tree => find(tree, node => node.type.name === 'ScaledPreview')?.props

test('the canvas mounts without waiting for a slow model configuration check', () => withStudio(() =>
  withWorkspace(async ({ routes, render, flush }) => {
    const gate = Promise.withResolvers()
    routes['studio.config'] = () => gate.promise
    render()
    await flush()
    const first = studioFrame(render())
    gate.resolve({ config: {} })
    await flush()
    assert.equal(first?.slug, 'demo')
    assert.equal(first.tick, studioFrame(render()).tick)
  })))

test('a retained page uses the same URL before and after its manifest arrives', () => withStudio(() =>
  withWorkspace(async ({ scope, routes, systems, render, flush }) => {
    const gate = Promise.withResolvers()
    systems[0].files = [{ path: 'pages/cart.html', size: 50 }]
    writeRetained(scope, 'page', 'cart')
    routes['studio.pages.list'] = () => gate.promise
    render()
    await flush()
    const first = studioFrame(render())
    gate.resolve({ default: 'index', pages: [{ id: 'index', path: 'html/index.html' }, { id: 'cart', path: 'pages/cart.html' }] })
    await flush()
    assert.equal(first.pagePath, 'pages/cart.html')
    assert.equal(studioFrame(render()).pagePath, first.pagePath)
  })))

test('the first frame uses the new target size, with fit enabled and guides hidden by default', () => withStudio(() =>
  withWorkspace(async ({ render, systems, flush }) => {
    systems[1].target = { kind: 'device' }
    systems[1].device = { id: 'esp32-466', w: 466, h: 466, round: true }
    render()
    await flush()
    const switchTo = (from, to) => {
      find(render(), n => n.type === 'select' && n.props.value === from).props.onChange({ target: { value: to } })
      return studioFrame(render())
    }
    const first = switchTo('demo', 'other')
    assert.equal(first.viewport, 'screen')
    assert.equal(first.fit, true)
    assert.equal(first.guides, false)
    assert.equal(switchTo('other', 'demo').viewport, 'desktop')
  })))

test('creating a page opens it directly and does not reload it again on the next stamp poll', () => withStudio(() =>
  withWorkspace(async ({ render, routes, systems, flush, timers }) => {
    const page = { name: 'Cart', id: 'cart', path: 'pages/cart.html' }
    routes['studio.pages.list'] = () => ({
      default: 'index', pages: [{ id: 'index', path: 'html/index.html' }, ...(systems[0].stamp.hash === 'added' ? [page] : [])],
    })
    routes['studio.pages.create'] = () => {
      systems[0].stamp = { hash: 'added' }
      systems[0].files = [{ path: page.path, size: 50 }]
      return page
    }
    render()
    await flush()
    button(render(), 'Pages').onClick()
    button(render(), 'New page').onClick()
    find(render(), n => n.type === 'input' && n.props.placeholder === 'Checkout').props.onChange({ target: { value: page.name } })
    await find(render(), n => n.props.onClick?.name === 'createPageNow').props.onClick()
    const first = studioFrame(render())
    await flush()
    render()
    for (const [fn, ms] of timers) if (ms === 1500) fn()
    await flush()
    const after = studioFrame(render())
    assert.equal(first.pagePath, page.path)
    assert.equal(after.pagePath, page.path)
    assert.equal(after.tick, first.tick)
  })))

test('freezing and thawing an unchanged canvas preserve the frame and skip provider discovery', () => withStudio(() =>
  withWorkspace(async ({ render, routes, systems, flush, calls }) => {
    routes['studio.freeze'] = () => { systems[0].frozen = true; return {} }
    routes['studio.unfreeze'] = () => { systems[0].frozen = false; return {} }
    render()
    await flush()
    const click = name => find(render(), n => n.props.onClick?.name === name).props.onClick()
    const original = studioFrame(render())
    click('openFreeze')
    await flush()
    await click('freezeDesign')
    assert.equal(studioFrame(render()).tick, original.tick)
    button(render(), 'Thaw design').onClick()
    await click('thawDesign')
    assert.equal(studioFrame(render()).tick, original.tick)
    assert.equal(calls.filter(row => row.method === 'studio.config').length, 1)
  })))

test('manual Refresh picks up an external edit exactly once even if it arrives before polling', () => withStudio(() =>
  withWorkspace(async ({ render, flush, systems, timers }) => {
    render()
    await flush()
    const before = studioFrame(render()).tick
    await button(render(), 'Refresh').onClick()
    assert.equal(studioFrame(render()).tick, before)
    systems[0].stamp = { hash: 'external-edit' }
    await button(render(), 'Refresh').onClick()
    assert.equal(studioFrame(render()).tick, before + 1)
    for (const [fn, ms] of timers) if (ms === 1500) fn()
    await flush()
    assert.equal(studioFrame(render()).tick, before + 1)
  })))

test('a late capture does not attach to the next page', () => withStudio(() =>
  withWorkspace(async ({ render, routes, flush }) => {
    const gate = Promise.withResolvers()
    routes['studio.snapshot'] = () => gate.promise
    routes['studio.pages.list'] = () => ({
      default: 'index', pages: [{ id: 'index', path: 'html/index.html' }, { id: 'cart', path: 'pages/cart.html' }],
    })
    render()
    await flush()
    render()
    await flush()
    const capture = button(render(), 'Capture').onClick()
    find(render(), n => n.props['aria-label'] === 'Preview page').props.onChange({ target: { value: 'cart' } })
    assert.equal(studioFrame(render()).pagePath, 'pages/cart.html')
    gate.resolve({ dest: 'snapshots/home.png' })
    await capture
    assert.equal(find(render(), n => n.props['aria-label'] === 'Image for the design agent').props.value, '')
  })))

test('Studio opens the native Design Studio settings section directly', () => withStudio(async () => {
  const { openDshSettings } = await import('../lib/client/src/studio-view.js')
  const opened = []
  runtime.ctx.get = service => service === 'settingsNavigation' ? { open: target => opened.push(target) } : undefined
  assert.equal(openDshSettings(), true)
  assert.deepEqual(opened, [{ section: 'design-studio' }])
}))

test('a narrow pane opens with a legible viewport and a retained secondary view stays reachable', () => withStudio(() =>
  withWorkspace(async ({ scope, render, flush }) => {
    const { preferredViewport } = await import('../lib/client/src/tabs.js')
    assert.deepEqual([358, 564, 790, 1220].map(preferredViewport), ['mobile', 'mobile', 'tablet', 'desktop'])
    writeRetained(scope, 'tab', 'upload')
    render()
    await flush()
    const menu = find(render(), n => n.props['aria-label'] === 'More views')
    assert.equal(menu.props.value, 'upload')
    menu.props.onChange({ target: { value: 'history' } })
    assert.equal(button(render(), 'History')['aria-pressed'], 'true')
    button(render(), 'Preview').onClick()
    button(render(), 'Mobile').onClick()
    assert.equal(studioFrame(render()).viewport, 'mobile')
    assert.equal(readRetained(scope, 'viewport'), 'mobile')
  })))

test('a visited preview stays mounted behind other views and is released on project change', () => withStudio(() =>
  withWorkspace(async ({ render, flush }) => {
    render()
    await flush()
    const first = studioFrame(render())
    button(render(), 'Pages').onClick()
    const pages = render()
    assert.equal(studioFrame(pages).slug, first.slug)
    assert.equal(find(pages, n => n.props.className === 'ds-col ds-preview-col').props.hidden, true)
    button(pages, 'Styles').onClick()
    assert.equal(studioFrame(render()).tick, first.tick)
    find(render(), n => n.type === 'select' && n.props.value === 'demo').props.onChange({ target: { value: 'other' } })
    assert.equal(studioFrame(render()), undefined)
  })))

test('review images enlarge on demand and return to the thumbnail on Escape', () => withStudio(async () => {
  const { ReviewImage } = await import('../lib/client/src/dialogs-layout.js')
  const { render } = mount(ReviewImage, { src: '/design-studio/demo/assets/images/capture.png' })
  const dialog = () => find(render(), n => n.type === 'dialog')
  assert.equal(dialog(), null)
  find(render(), n => n.props['aria-label'] === 'Enlarge review image').props.onClick()
  assert.equal(button(dialog(), 'Fit')['aria-pressed'], 'true')
  button(dialog(), '1:1').onClick()
  assert.equal(button(dialog(), '1:1')['aria-pressed'], 'true')
  dialog().props.onCancel({ preventDefault() {} })
  assert.equal(dialog(), null)
}))

test('QaLens keeps a reviewed draft in its original chat and disables it off target', () => withStudio(async () => {
  const { AppPanel } = await import('../lib/client/src/app-panel.js')
  const target = { package: 'ex.app', projectRoot: '/app', serial: 'A' }
  const companion = {
    connected: true, connectionInstance: 'local', connectionRevision: 4, connectedTarget: { ...target },
    selection: { id: 'one', screen: 'Home', actions: ['tap'] },
    component: { content: { package: target.package, component: { tag: 'HOME', role: 'Button' } } },
  }
  writeRetained('design:demo', 'appTarget', 'qalens')
  writeRetained('studio', 'qalensEnabled', true)
  function render(sessionId, active = true) {
    const shell = mount(AppPanel, { slug: 'demo', sessionId, active }).render()
    const panel = find(shell, n => n.type?.name === 'QaLensPanel')
    // Seed only the initial connection and project fields. The draft must be
    // restored by the same retained hooks used when the harness remounts it.
    const fields = ['', { target, companion }, '', '', false, target.package, target.projectRoot, '', target]
    const useState = React.useState
    React.useState = initial => useState(fields.length ? fields.shift() : initial)
    const tree = panel.type(panel.props)
    const button = label => find(tree, n => n.props.label === label)?.props
    return {
      key: panel.props.key, pin: button('Pin selection'), send: button('Ask DeepSeek to investigate'),
      intent: find(tree, n => n.type === 'textarea').props,
      review: find(tree, n => n.props.className === 'ds-qa-review').props,
    }
  }
  const a = render('chat-A')
  a.pin.onClick()
  a.intent.onChange({ target: { value: 'Request A' } })
  a.review.onToggle({ currentTarget: { open: true } })
  const b = render('chat-B')
  assert.notEqual(a.key, b.key)
  assert.equal(b.intent.value, '')
  assert.equal(b.review.open, false)
  assert.equal(b.send.disabled, true)
  assert.equal(render('chat-A').send.disabled, false)
  assert.equal(render('chat-A', false).send.disabled, true)
  companion.connectedTarget.serial = 'B'
  assert.equal(render('chat-A').send.disabled, true)
}))
