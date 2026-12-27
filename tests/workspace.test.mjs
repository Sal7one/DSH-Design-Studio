import test from 'node:test'
import assert from 'node:assert/strict'
import { apply } from '../lib/index.js'
import { makeHarness } from './support/harness.mjs'

const profile = '/work/temp_design_folder/'
const root = '/work/project/design-studio/'
function fixture(t) {
  const h = makeHarness()
  apply(h.ctx)
  t.after(() => { for (const dispose of h.disposers) dispose() })
  const route = h.routes.find(r => r.path === '/design-studio')
  const tool = h.registeredTools.get('design_studio')
  const run = (action, slug, args) => tool.execute({ action, slug, ...args }, { agent: h.parent })
  const fs = h.services.fs
  async function request(method, name, body, prefix = '__api') {
    const req = {
      method, url: '/design-studio/' + prefix + '/' + name,
      on(event, fn) {
        if (event === 'data') fn(Buffer.from(JSON.stringify(body)))
        if (event === 'end') fn()
      },
    }
    const res = { setHeader() {}, end(body) { this.body = String(body) } }
    await route.handler(req, res)
    return res
  }
  async function api(name, body = {}) {
    const result = JSON.parse((await request('POST', 'studio.' + name, body)).body)
    assert.ok(result.ok, result.error)
    return result.data
  }
  return { ...h, fs, run, api, request }
}

test('simultaneous creates, stamps and deletes preserve unrelated designs across API and tool calls', async t => {
  const { run, api, parent } = fixture(t)
  const slugs = Array.from({ length: 24 }, (_, i) => 'card-' + String(i).padStart(2, '0'))
  await Promise.all(slugs.map((slug, i) => i % 2
    ? run('create', slug)
    : api('create', { slug, sessionId: parent.id, target: 'android' })))
  const initial = await api('list', { sessionId: parent.id })
  assert.deepEqual(initial.map(d => d.slug), slugs)
  assert.equal(initial[0].target.kind, 'android')
  await Promise.all(slugs.map((slug, i) => i % 2
    ? run('write', slug, { path: 'css/style.css', content: '/* change */' })
    : api('target.set', { slug, target: 'compose' })))
  const updated = await api('list', { sessionId: parent.id })
  assert.equal(updated.length, initial.length)
  updated.forEach((row, i) => {
    assert.notEqual(row.stamp.hash, initial[i].stamp.hash)
    assert.equal(row.target.kind, i % 2 ? 'web' : 'compose')
    assert.equal(row.sessionId, parent.id)
  })
  await Promise.all(slugs.slice(1).map(slug => run('delete', slug)))
  assert.deepEqual((await api('list')).map(d => d.slug), [slugs[0]])
})

test('the same slug has one creator, and a failed operation does not poison the queue', async t => {
  const { parent, api, run } = fixture(t)
  const slug = 'same'
  const created = await Promise.allSettled([run('create', slug), api('create', { slug, sessionId: parent.id })])
  assert.deepEqual(created.map(r => r.status).sort(), ['fulfilled', 'rejected'])
  assert.match(created.find(r => r.status === 'rejected').reason.message, /already exists/)
  const ids = ['first', 'second', 'third', 'fourth']
  await Promise.all(ids.map((pageId, i) => i % 2
    ? api('pages.create', { slug, pageId }) : run('page_create', slug, { pageId })))
  assert.deepEqual((await api('pages.list', { slug })).pages.map(p => p.id).sort(), ['index', ...ids].sort())
})

test('a freeze ordered before a competing tool write prevents the edit', async t => {
  const { run, api, fs } = fixture(t)
  const slug = 'locked'
  await run('create', slug)
  const css = root + slug + '/css/style.css'
  const original = fs.files.get(css)
  const [freeze, edit] = await Promise.allSettled([
    run('freeze', slug),
    run('write', slug, { path: 'css/style.css', content: 'changed' }),
  ])
  assert.equal(freeze.status, 'fulfilled')
  assert.equal(edit.status, 'rejected')
  assert.match(edit.reason.message, /FROZEN/)
  assert.equal(fs.files.get(css), original)
  assert.equal((await api('stamps'))[0].frozen, true)
  await api('unfreeze', { slug, confirm: true })
  assert.match(await run('write', slug, { path: 'css/style.css', content: 'عربي' }), /8 bytes/)
})

test('workspace visibility follows project cwd even when the chat id changes', async t => {
  const { run, api, services } = fixture(t)
  await run('create', 'shared')
  const get = services.agents.get
  services.agents.get = id => id === 'other' || id === 'neighbor'
    ? { id, session: { header: { cwd: id === 'other' ? '/work/project' : '/work/neighbor' } } }
    : get(id)
  assert.deepEqual((await api('list', { sessionId: 'other' })).map(d => d.slug), ['shared'])
  assert.deepEqual(await api('list', { sessionId: 'neighbor' }), [])
  assert.deepEqual((await api('stamps', { sessionId: 'other' })).map(d => d.slug), ['shared'])
  assert.deepEqual(await api('stamps', { sessionId: 'neighbor' }), [])
})

test('stamp polling skips all design subtrees, and outlines read only their requested design', async t => {
  const { run, api, fs } = fixture(t)
  await run('create', 'primary', { target: 'compose' })
  await run('create', 'secondary')
  for (let i = 0; i < 1000; i++) fs.files.set(root + 'secondary/assets/group-' + (i % 10) + '/' + i, { content: 'x', rev: i })
  const dirs = []
  const list = fs.listDir
  fs.listDir = async t => { dirs.push(t.targetKey); return list(t) }
  const full = await api('list')
  assert.equal(full[1].files.length, 1005)
  assert.equal(full[0].target.kind, 'compose')
  assert.ok(dirs.filter(p => p.startsWith(root)).length >= 18)
  dirs.length = 0
  const summaries = await api('stamps')
  assert.deepEqual(summaries, full.map(({ files, count, hasPrompts, hasPreview, hasTokenCss, ...summary }) => summary))
  assert.deepEqual(dirs.filter(p => p.startsWith(root)), [])
  await api('outline', { slug: 'primary' })
  assert.equal(dirs.some(p => p.startsWith(root + 'secondary')), false)
})

test('bad metadata blocks updates without overwriting damaged files', async t => {
  const { run, fs } = fixture(t)
  await run('create', 'preserve')
  const file = profile + '_studio/systems.json'
  const original = fs.files.get(file)
  fs.files.set(file, { content: '{', rev: 99 })
  await assert.rejects(() => run('create', 'later'), /invalid JSON/i)
  assert.equal(fs.files.get(file).content, '{')
  assert.equal(fs.files.has(root + 'later/html/index.html'), false)
  fs.files.set(file, original)
  const freeze = root + '_studio/freeze/preserve.json'
  fs.files.set(freeze, { content: '{"slug":"preserve","frozen":"true"}', rev: 100 })
  await assert.rejects(() => run('delete', 'preserve'), /invalid freeze/i)
  assert.ok(fs.files.has(root + 'preserve/html/index.html'))
})

test('profile reviews, agent history and recorded device flows are removed with their design', async t => {
  const { run, fs, api } = fixture(t)
  const slug = 'turnover'
  await run('create', slug)
  await api('agent.note', { slug, role: 'operator', text: 'old discussion' })
  const paths = ['agents/turnover.json', 'reviews/turnover.json', 'qalens/turnover.flow.json']
    .map(p => profile + '_studio/' + p)
  for (const path of paths.slice(1)) fs.files.set(path, { content: '{}', rev: 50 })
  assert.ok(paths.every(path => fs.files.has(path)))
  await run('delete', slug)
  assert.ok(paths.every(path => !fs.files.has(path)))
  await run('create', slug)
  assert.deepEqual(await api('agent.history', { slug }), [])
})

test('a preset saved through the JSON API is available at the same id, and constructor is a valid slug', async t => {
  const { api, run } = fixture(t)
  await api('preset.save', { preset: { id: 'sun', name: 'Sun', colors: { bg: '#ffaa00' } } })
  assert.equal((await api('preset.get', { id: 'sun' })).name, 'Sun')
  await run('create', 'constructor')
  await api('preset.apply', { slug: 'constructor', presetId: 'sun' })
  assert.match(await run('read', 'constructor', { path: 'css/token.css' }), /#ffaa00/)
})

test('resolved aliases cannot redirect a design deletion or metadata writes', async t => {
  const { run, fs } = fixture(t)
  await run('create', 'demo')
  const resolve = fs.resolve
  const alias = root + '_studio/requests/demo.json'
  fs.resolve = async (...args) => {
    const target = await resolve(...args)
    return target.targetKey === alias ? resolve('/work/other/file.json') : target
  }
  await assert.rejects(() => run('delete', 'demo'), /invalid design path/)
  assert.ok(fs.files.has(root + 'demo/html/index.html'))
})

test('API routing rejects non-POST methods after decoding the path', async t => {
  const { request } = fixture(t)
  assert.equal((await request('GET', 'studio.list', {})).statusCode, 405)
  assert.equal((await request('GET', 'studio.list', {}, '%5f%5fapi')).statusCode, 405)
  assert.equal((await request('POST', 'studio.list', [])).statusCode, 400)
})

test('automatic cleanup preserves closed chats and skips deletion when persistence is unavailable', async t => {
  const { services, fs, api } = fixture(t)
  const slug = 'legacy'
  const sessionId = 'session-closed'
  const page = profile + slug + '/html/index.html'
  await api('create', { slug, sessionId })
  assert.ok(fs.files.has(page))
  await assert.rejects(() => api('config.save', { patch: { autoDeleteWithSession: 'false' } }), /boolean/)
  await api('config.save', { patch: { autoDeleteWithSession: true } })
  assert.deepEqual((await api('sweep')).swept, [])
  services.sessionPersistence = { stat() { throw new Error('unavailable') } }
  assert.deepEqual((await api('sweep')).swept, [])
  services.sessionPersistence.stat = async id => id === sessionId ? { id } : undefined
  assert.equal((await api('list'))[0].orphan, false)
  assert.ok(fs.files.has(page))
  services.sessionPersistence.stat = async () => undefined
  assert.deepEqual((await api('sweep')).swept, [slug])
  assert.equal(fs.files.has(page), false)
})

test('asset inspection of a frozen design leaves its files untouched', async t => {
  const { run, fs } = fixture(t)
  const slug = 'handed-off'
  await run('create', slug)
  fs.files.set(root + slug + '/assets/files/note.txt', { content: 'test', rev: 42 })
  await run('freeze', slug)
  const before = new Map(fs.files)
  assert.match(await run('asset_list', slug), /note.txt/)
  assert.deepEqual(fs.files, before)
})

test('a POOR review reaches the agent tool with its verdict and provider information', async t => {
  const { run, services } = fixture(t)
  await run('create', 'reviewed')
  services.llm.stream = async function* () { yield { type: 'text-delta', text: 'VERDICT: POOR — Empty layout' } }
  const response = await run('review', 'reviewed', { image: 'data:image/png;base64,AQ==' })
  assert.match(response, /^VERDICT: POOR .*Empty layout.*transport: harness/)
})

test('simultaneous style saves allocate distinct profile ids', async t => {
  const { run, api } = fixture(t)
  await run('create', 'one')
  await run('create', 'two')
  const results = await Promise.all(['one', 'two'].map(slug => api('styles.save', { slug, name: 'Summer' })))
  assert.equal(new Set(results.map(r => r.style.id)).size, 2)
})

test('one synchronous burst of observed edits publishes a single new stamp', async t => {
  const { run, api, fs, listeners } = fixture(t)
  await run('create', 'watch')
  const [before] = await api('list')
  const write = fs.writeText
  let writes = 0
  fs.writeText = async (target, content) => {
    if (target.targetKey.endsWith('/_studio/systems.json')) writes++
    return write(target, content)
  }
  const observed = listeners.get('fs/observed')
  const target = await fs.resolve(root + 'watch/css/style.css')
  for (let i = 0; i < 100; i++) observed(target, { kind: 'present', version: 'change-' + i }, {})
  const [after] = await api('stamps')
  assert.notEqual(after.stamp.hash, before.stamp.hash)
  assert.equal(writes, 1)
})

test('the design agent remembers its final stamp and recognizes the next external edit', async t => {
  const { run, activations } = fixture(t)
  await run('create', 'chat')
  const ask = () => run('agent', 'chat', { message: 'Check the current state' })
  await ask()
  await ask()
  assert.match(activations[1].prompt[0].text, /DESIGN CACHE: UNCHANGED/)
  await run('write', 'chat', { path: 'css/style.css', content: '/* external */' })
  await ask()
  assert.match(activations[2].prompt[0].text, /DESIGN CACHE: CHANGED/)
})

test('active agent can edit without deadlock, prevents premature handoff and stops on plugin disposal', async t => {
  const { run, services, disposers } = fixture(t)
  await run('create', 'chat')
  const entered = Promise.withResolvers()
  let disposed = 0
  services.subagents.startActivation = async ({ signal }) => {
    entered.resolve(signal)
    return { result: new Promise(() => {}), dispose: () => { disposed++ } }
  }
  const ask = run('agent', 'chat', { message: 'Update the design' })
  const signal = await entered.promise
  await assert.rejects(() => run('freeze', 'chat'), /agent to finish/)
  await assert.rejects(() => run('delete', 'chat'), /agent to finish/)
  await run('write', 'chat', { path: 'css/style.css', content: '/* agent edit */' })
  for (const dispose of disposers.splice(0)) dispose()
  assert.match(await ask, /Design Studio stopped/)
  assert.ok(signal.aborted)
  assert.equal(disposed, 1)
})

test('disposing during activation releases a late child exactly once', async () => {
  const { runActivation } = await import('../lib/host/activation.js')
  const lifetime = new AbortController()
  const starting = Promise.withResolvers()
  let disposed = 0
  const pending = runActivation(() => starting.promise, lifetime.signal, 30000)
  lifetime.abort()
  assert.equal((await pending).kind, 'shutdown')
  starting.resolve({ dispose() { disposed++ } })
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(disposed, 1)
})
