import assert from 'node:assert/strict'
import test from 'node:test'
import { apply } from '../lib/index.js'
import { makeHarness } from './support/harness.mjs'

function fixture(t) {
  const h = makeHarness()
  apply(h.ctx)
  t.after(async () => { for (const dispose of h.disposers) await dispose() })
  const tool = h.registeredTools.get('design_studio')
  const run = (action, slug, args) => tool.execute({ action, slug, ...args }, { agent: h.parent })
  const route = h.routes.find(r => r.path === '/design-studio')
  async function api(method, body) {
    const req = {
      method: 'POST', url: '/design-studio/__api/studio.' + method,
      on(event, fn) {
        if (event === 'data') fn(Buffer.from(JSON.stringify(body)))
        if (event === 'end') fn()
      },
    }
    const res = { setHeader() {}, end(data) { this.body = JSON.parse(String(data)) } }
    await route.handler(req, res)
    if (!res.body.ok) throw new Error(res.body.error)
    return res.body.data
  }
  return { ...h, run, api }
}

test('project, create, polling and handoff follow a live working directory change', async t => {
  const { parent, services, run, api } = fixture(t)
  const sessionId = parent.id
  let cwd = '/work/moved'
  services.workingDirectory = { get(session) { assert.equal(session, parent.session); return cwd } }
  services.workspaceRegistry = { resolveBySession() { throw new Error('live session takes precedence') } }
  await run('create', 'moved')
  assert.ok(services.fs.files.has(cwd + '/design-studio/moved/html/index.html'))
  assert.equal((await api('project', { sessionId })).defaultPath, cwd)
  assert.equal((await api('freeze', { sessionId, slug: 'moved' })).implementation, cwd)
  cwd = '/work/another'
  assert.deepEqual(await api('stamps', { sessionId }), [])
  assert.equal((await api('create', { sessionId, slug: 'another' })).root, cwd + '/design-studio')
  assert.deepEqual((await api('list', { sessionId })).map(d => d.slug), ['another'])
})

test('unloaded chats use their workspace environment, preserving the legacy short id', async t => {
  const { api, services } = fixture(t)
  services.workspaceRegistry = {
    resolveBySession(id) { return id === 'session-saved' ? { defaultEnvironmentId: 'workspace-env' } : undefined },
    environments: { mainDirectory(id) { assert.equal(id, 'workspace-env'); return '/work/saved' } },
  }
  const design = await api('create', { slug: 'saved', sessionId: 'saved' })
  assert.equal(design.root, '/work/saved/design-studio')
  assert.deepEqual((await api('stamps', { sessionId: 'session-saved' })).map(d => d.slug), ['saved'])
})

test('remote execution hosts cannot create, edit, or launch agents against local paths', async t => {
  const { services, run, api, parent, activations } = fixture(t)
  await run('create', 'local')
  const before = new Map(services.fs.files)
  services.workingDirectory = { host: () => ({ id: 'other-machine', cwd: '/work/project' }) }
  const sessionId = parent.id
  await assert.rejects(api('create', { sessionId, slug: 'remote' }), /local.*host/i)
  await assert.rejects(run('write', 'local', { path: 'css/style.css', content: 'changed' }), /local.*host/i)
  await assert.rejects(api('agent', { sessionId, slug: 'local', message: 'Change CSS' }), /local.*host/i)
  assert.deepEqual(services.fs.files, before)
  assert.deepEqual(activations, [])
})

test('design chat prefers the requested live session over an unrelated initiator and rejects stale callers', async t => {
  const { services, run, api, parent, activations } = fixture(t)
  await run('create', 'demo')
  const requested = { id: 'session-2', session: { header: { cwd: '/work/project' } } }
  services.agents.get = id => [parent, requested].find(a => a.id === id)
  services.agents.list = () => [parent, requested]
  const ask = sessionId => api('agent', { sessionId, slug: 'demo', message: 'Inspect' })
  assert.ok((await ask('2')).ok)
  assert.equal(activations[0].parent, requested)
  assert.equal((await ask('gone')).ok, false)
  assert.equal(activations.length, 1)
})

test('another remote chat cannot become a local handoff destination', async t => {
  const { services, parent, api } = fixture(t)
  const remote = { id: 'remote', session: { header: { cwd: '/work/remote' } } }
  const other = { id: 'other', session: { header: { cwd: '/work/old' } } }
  services.agents.list = () => [parent, remote, other]
  services.workingDirectory = {
    host: session => session === remote.session ? { id: 'other-machine', cwd: '/work/remote' } : undefined,
    get: session => session === other.session ? '/work/new' : session.header.cwd,
  }
  const { options } = await api('project', { sessionId: parent.id })
  const paths = options.map(o => o.path)
  assert.ok(paths.includes('/work/new'))
  assert.ok(!paths.includes('/work/remote') && !paths.includes('/work/old'))
})

test('the agent-scoped working directory takes precedence over the root service', async t => {
  const { parent, services, run } = fixture(t)
  services.workingDirectory = { get: () => '/work/default' }
  const scoped = { get: () => '/work/scoped' }
  parent.ctx = { get: name => name === 'workingDirectory' ? scoped : undefined }
  await run('create', 'scoped')
  assert.ok(services.fs.files.has('/work/scoped/design-studio/scoped/html/index.html'))
  scoped.host = () => ({ id: 'remote', cwd: '/work/scoped' })
  await assert.rejects(run('delete', 'scoped'), /local.*host/i)
  assert.ok(services.fs.files.has('/work/scoped/design-studio/scoped/html/index.html'))
})

test('a failed live projection never falls back to a stale header or global design folder', async t => {
  const { services, run } = fixture(t)
  services.workingDirectory = { get() { throw new Error('projection unavailable') } }
  await assert.rejects(run('create', 'broken'), /projection unavailable/)
  assert.equal(services.fs.files.size, 0)
})
