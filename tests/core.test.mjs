import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createKeyedQueue } from '../lib/core/queue.js'
import { createDesignCatalog } from '../lib/core/catalog.js'
import { scaffoldFiles } from '../lib/core/scaffold.js'
import { listDesignFiles } from '../lib/core/design-files.js'

test('queued tasks release on failure and different designs progress independently', async () => {
  const run = createKeyedQueue()
  const gate = Promise.withResolvers()
  const first = run('a', async () => { await gate.promise; throw new Error('write failed') })
  const events = []
  const later = run('a', () => events.push('a'))
  await run('b', () => events.push('b'))
  assert.deepEqual(events, ['b'])
  gate.resolve()
  await assert.rejects(first, /write failed/)
  await later
  assert.deepEqual(events, ['b', 'a'])
})

test('preview requests share in-flight catalog reads up to the next update', async () => {
  const disk = new Map()
  let reads = 0
  const { registry } = createDesignCatalog({
    readDocument: async path => { reads++; return { value: structuredClone(disk.get(path) ?? null) } },
    writeDocument: async (path, doc) => { disk.set(path, structuredClone(doc)); return true },
  })
  const original = Array.from({ length: 64 }, () => registry.read())
  const change = registry.update('demo', () => ({ root: 'new' }))
  const next = registry.read()
  for (const doc of await Promise.all(original)) assert.equal(doc.demo, undefined)
  await change
  assert.equal((await next).demo.root, 'new')
  assert.equal(reads, 3)
  disk.clear()
  assert.equal((await registry.read()).demo, undefined)
})

test('the core can create and list a design with opaque directory handles and no DSH context', async () => {
  const files = scaffoldFiles('sample', null)
  const tree = new Map()
  const root = Symbol()
  tree.set(root, [])
  for (const [path, body] of Object.entries(files)) {
    const [first, second] = path.split('/')
    let parent = root
    if (second) {
      const target = Symbol()
      const existing = tree.get(root).find(entry => entry.name === first)
      if (!existing) {
        tree.get(root).push({ name: first, target, type: 'directory' })
        tree.set(target, [])
      }
      parent = existing?.target || target
    }
    tree.get(parent).push({ name: second || first, type: 'file', target: Symbol(), size: body.length })
  }
  const result = await listDesignFiles(root, async handle => tree.get(handle))
  assert.deepEqual(result.files.map(entry => entry.path), Object.keys(files).sort())
  assert.ok(result.hasPreview && result.hasPrompts && result.hasTokenCss)
  assert.equal(result.count, 5)
})

test('independent catalogs retry from the latest version without losing another workspace', async () => {
  let disk = { value: null, version: null }
  let writes = 0
  const adapter = {
    readDocument: async () => structuredClone(disk),
    async writeDocument(path, value, expected) {
      writes++
      if (disk.version !== expected) return false
      disk = { value, version: 'v' + writes }
      return true
    },
  }
  const a = createDesignCatalog(adapter)
  const b = createDesignCatalog(adapter)
  await Promise.all([
    a.registry.update('first', () => ({ root: 'one' })),
    b.registry.update('second', () => ({ root: 'two' })),
  ])
  assert.equal(writes, 3)
  assert.equal((await a.registry.read()).second.root, 'two')
  assert.equal((await b.registry.read()).first.root, 'one')
})

test('a busy document stops retrying and releases its queue', async () => {
  let attempts = 0
  const { systems } = createDesignCatalog({
    readDocument: async () => ({ value: null, version: null }),
    writeDocument: async () => ++attempts > 5,
  })
  await assert.rejects(systems.update('project', () => ({})), /Concurrent changes/)
  assert.equal(attempts, 5)
  assert.deepEqual(await systems.update('project', () => ({ ok: true })), { ok: true })
})
