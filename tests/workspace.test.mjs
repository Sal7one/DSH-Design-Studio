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

test('DSH stale file versions trigger a registry reread with a new write intent', async t => {
  const { fs, run } = fixture(t)
  const path = profile + '_studio/design-registry.json'
  const write = fs.writeText
  let attempts = 0
  fs.writeText = async (target, content, intent) => {
    if (target.targetKey === path) {
      if (++attempts === 1) {
        assert.deepEqual(intent, { kind: 'createIfAbsent' })
        await write(target, JSON.stringify({ designs: { parallel: { root: '/another' } } }))
        throw Object.assign(new Error('another writer'), { code: 'FS_STALE_VERSION' })
      }
      assert.deepEqual(intent, { kind: 'replaceIfVersion', version: (await fs.stat(target)).version })
    }
    return write(target, content)
  }
  await run('create', 'ours')
  assert.equal(attempts, 2)
  const saved = JSON.parse(fs.files.get(path).content).designs
  assert.equal(saved.parallel.root, '/another')
  assert.equal(saved.ours.root, root.slice(0, -1))
})

test('a filesystem permission denial cannot be retried via a workspace helper', async t => {
  const { fs, run, services } = fixture(t)
  await run('create', 'locked-file')
  const before = services.subprocess.calls.length
  fs.writeText = async () => { throw Object.assign(new Error('access denied'), { code: 'FS_PERMISSION_DENIED' }) }
  await assert.rejects(run('write', 'locked-file', { path: 'css/style.css', content: 'edit' }), /access denied/)
  assert.equal(services.subprocess.calls.length, before)
})

test('failed history or ZIP writes leave a design editable for retry', async t => {
  const { fs, run, api } = fixture(t)
  const slug = 'handoff'
  await run('create', slug)
  const history = root + '_studio/history/' + slug + '/index.json'
  const original = fs.files.get(history)
  fs.files.set(history, { content: '{', rev: 900 })
  await assert.rejects(run('freeze', slug), /invalid/i)
  assert.equal((await api('stamps'))[0].frozen, false)
  fs.files.set(history, original)
  fs.writeBytes = async (target, data) => {
    if (target.targetKey.endsWith('.zip')) throw new Error('failed write ' + target.targetKey)
    return fs.writeText(target, Buffer.from(data).toString())
  }
  await assert.rejects(run('freeze', slug), /failed write .*_zips\/handoff.zip/)
  assert.equal((await api('stamps'))[0].frozen, false)
  delete fs.writeBytes
  await run('write', slug, { path: 'css/style.css', content: 'retry' })
  assert.equal((await api('freeze', { slug })).frozen, true)
})

test('invalid styles do not mutate a page and its first style change is fully reversible', async t => {
  const { fs, api, run } = fixture(t)
  fs.writeBytes = (target, data) => fs.writeText(target, Buffer.from(data).toString())
  const slug = 'style-page'
  await run('create', slug)
  const html = root + slug + '/html/index.html'
  const token = root + slug + '/css/pages/index.tokens.css'
  const original = fs.files.get(html)
  const args = { scope: 'page', pageId: 'index' }
  await assert.rejects(run('style_apply', slug, { ...args, styleId: 'no-such-style' }), /style/i)
  assert.equal(fs.files.get(html), original)
  assert.equal(fs.files.has(token), false)
  const styleId = 'minimalism-and-swiss-style'
  const result = await api('styles.apply', { ...args, slug, styleId })
  assert.match(fs.files.get(html).content, /index.tokens.css/)
  await api('history.restore', { slug, snapshotId: result.beforeSnapshot })
  assert.equal(fs.files.get(html).content, original.content)
  assert.equal(fs.files.has(token), false)
  await api('styles.create', { slug: 'round', styleId, device: 'esp32-466' })
  assert.equal((await api('stamps')).find(s => s.slug === 'round').device.id, 'esp32-466')
})

test('template creation writes each file once and starts at the installed snapshot', async t => {
  const { fs, api, run } = fixture(t)
  const write = fs.writeText
  const seen = new Set()
  const slug = 'tile-demo'
  fs.writeText = async (target, content, intent) => {
    if (target.targetKey.startsWith(root + slug + '/')) {
      assert.equal(seen.has(target.targetKey), false, target.targetKey)
      seen.add(target.targetKey)
      assert.equal(intent.kind, 'createIfAbsent')
    }
    return write(target, content)
  }
  await run('template_create', slug, { template: 'menu-tiles' })
  assert.ok(seen.has(root + slug + '/html/index.html'))
  const history = await api('history.list', { slug })
  assert.equal(history.count, 1)
  assert.equal(history.snapshots[0].reason, 'template: menu-tiles')
})

test('opening or capturing a preview resolves a selected page from its manifest', async t => {
  const { run, api, services } = fixture(t)
  const slug = 'preview-page'
  await run('create', slug)
  await run('page_create', slug, { pageId: 'details' })
  const { url } = await api('openPreview', { slug, pageId: 'details' })
  assert.equal(new URL(url).pathname, '/design-studio/preview-page/pages/details.html')
  assert.ok(services.subprocess.calls.at(-1).argv.includes(url))
  assert.match(await run('open', slug), /html\/index.html/)
  for (const action of ['snapshot', 'open']) {
    await assert.rejects(run(action, slug, { pageId: 'missing' }), /unknown page/)
  }
})
