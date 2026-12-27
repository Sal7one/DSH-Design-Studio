import test from 'node:test'
import assert from 'node:assert/strict'
import { makeFs } from './support/harness.mjs'
import { createHistory } from '../lib/host/history.js'

// Simulate a provider refusing one particular operation. The snapshots and
// byte paths use the actual history implementation, including its queue.
async function fixture({ legacy = false } = {}) {
  const fs = makeFs()
  const slug = 'demo'
  const prefix = '/work/demo/'
  const index = '_studio/history/demo/index.json'
  const write = async (path, data) => fs.writeText(await fs.resolve(path), Buffer.from(data))
  const read = path => fs.files.get(path)?.content
  const design = () => new Map([...fs.files].filter(([p]) => p.startsWith(prefix)).map(([p, f]) => [p, f.content]))
  let fault = () => {}
  let stamps = 0

  if (!legacy) {
    fs.deleteFile = async (target, guard) => {
      await fault('delete', target.targetKey)
      assert.equal(guard.version, (await fs.stat(target)).version)
      fs.files.delete(target.targetKey)
    }
  }

  const history = createHistory({
    fs,
    rootPath: async () => '/work',
    resolveSystem: async slug => fs.resolve(slug),
    readJson: async rel => JSON.parse(await fs.readText(await fs.resolve(rel))),
    writeJson: async (rel, value) => {
      if (rel === index) await fault('index', rel)
      await fs.writeText(await fs.resolve(rel), JSON.stringify(value))
      if (rel === index) await fault('published', rel)
    },
    writeBytes: async (path, bytes, guard) => {
      if (path.startsWith(prefix)) {
        await fault('write', path)
        if (guard?.kind === 'createIfAbsent') assert.equal(read(path), undefined)
        else if (!legacy) {
          assert.equal(guard.kind, 'replaceIfVersion')
          assert.equal(guard.version, (await fs.stat(await fs.resolve(path))).version)
        }
      }
      const result = await write(path, bytes)
      if (!legacy) return result
    },
    removePaths: async (paths, cwd, opts) => {
      assert.equal(opts.recursive, false)
      for (const path of paths) {
        await fault('delete', path)
        fs.files.delete(path)
      }
    },
    bumpDesignStamp: async () => { stamps++ },
  })

  await write('demo/a', 'old')
  await write('demo/b', 'new file in restore')
  await write('demo/c', 'old c')
  const first = await history.capture(slug, 'first')
  await write('demo/a', Buffer.from([0, 0xff, 0x81]))
  fs.files.delete(prefix + 'b')
  await write('demo/c', 'updated c')
  await write('demo/d', 'live only')
  await write('demo/e', 'also live only')
  const current = await history.capture(slug, 'current')
  return {
    fs, prefix, read, write, design, initial: design(), current: current.head,
    head: async () => (await history.list(slug)).head,
    restore: () => history.restore(slug, first.head),
    undo: () => history.undo(slug),
    fail: fn => { fault = fn },
    stamps: () => stamps,
  }
}

for (const [operation, name, method] of [
  ['write', 'c', 'restore'],
  ['delete', 'e', 'undo'],
  ['index', '', 'restore'],
]) {
  test(method + ' rolls back prior changes after a failed ' + operation + ' and allows a retry', async () => {
    const f = await fixture()
    f.fail((op, path) => {
      if (op === operation && path.endsWith(name)) throw new Error('disk fault')
    })
    await assert.rejects(f[method], /disk fault/)
    assert.deepEqual(f.design(), f.initial)
    assert.equal(await f.head(), f.current)
    assert.equal(f.stamps(), 0)
    f.fail(() => {})
    await f[method]()
    assert.equal(f.stamps(), 1)
    assert.equal(f.read(f.prefix + 'a').toString(), 'old')
    assert.equal(f.read(f.prefix + 'd'), undefined)
  })
}

test('rollback preserves a newer external version and continues recovering other paths', async () => {
  const f = await fixture()
  f.fail(async op => {
    if (op === 'index') {
      await f.write('demo/b', 'new file in restore') // same bytes, different version
      await f.write('demo/d', 'external replacement')
      throw new Error('provider disconnected')
    }
  })
  await assert.rejects(f.restore, error => {
    assert.match(error.message, /provider disconnected/)
    assert.match(error.message, /rollback incomplete/i)
    assert.ok(error.message.includes(f.current))
    return true
  })
  f.initial.set(f.prefix + 'b', Buffer.from('new file in restore'))
  f.initial.set(f.prefix + 'd', Buffer.from('external replacement'))
  assert.deepEqual(f.design(), f.initial)
  assert.equal(await f.head(), f.current)
  assert.equal(f.stamps(), 1)
})

test('a legacy provider without write versions checks restored bytes before rollback', async () => {
  const f = await fixture({ legacy: true })
  f.fail(async (op, path) => {
    if (op === 'delete' && path.endsWith('/e')) {
      await f.write('demo/b', 'external edit')
      throw new Error('delete failed')
    }
  })
  await assert.rejects(f.undo, /rollback incomplete/i)
  f.initial.set(f.prefix + 'b', Buffer.from('external edit'))
  assert.deepEqual(f.design(), f.initial)
  assert.equal(await f.head(), f.current)
})

test('a corrupt rollback blob fails preflight before changing the live design', async () => {
  const f = await fixture()
  const blob = [...f.fs.files.keys()].find(path => path.includes('/objects/') && f.read(path).toString() === 'live only')
  await f.write(blob, 'x'.repeat(f.read(blob).length))
  let attempts = 0
  f.fail(() => { attempts++ })
  await assert.rejects(f.restore, /corrupt snapshot blob/)
  assert.equal(attempts, 0)
  assert.deepEqual(f.design(), f.initial)
})

test('a persistent rollback fault identifies the recovery snapshot and other paths still recover', async () => {
  const f = await fixture()
  let failed = false
  f.fail((op, path) => {
    if (op === 'index') failed = true
    if (failed && (op === 'index' || path.endsWith('/d'))) throw new Error('disk unavailable')
  })
  await assert.rejects(f.restore, error => {
    assert.ok(error.message.includes(f.current))
    assert.match(error.message, /rollback incomplete for 1 file/i)
    return true
  })
  const partial = new Map(f.initial)
  partial.delete(f.prefix + 'd')
  assert.deepEqual(f.design(), partial)
  assert.equal(await f.head(), f.current)
})

test('a lost acknowledgement after index publication leaves the committed design intact', async () => {
  const f = await fixture()
  f.fail(op => { if (op === 'published') throw new Error('connection lost') })
  const { restored } = await f.restore()
  assert.equal(await f.head(), restored)
  assert.notEqual(restored, f.current)
  assert.equal(f.read(f.prefix + 'a').toString(), 'old')
  assert.equal(f.read(f.prefix + 'd'), undefined)
  assert.equal(f.stamps(), 1)
})
