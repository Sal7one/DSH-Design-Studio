import test from 'node:test'
import assert from 'node:assert/strict'
import { withCaptureServer } from '../lib/host/preview.js'
import { makeZip } from '../lib/host/util.js'

test('a capture serves the selected page and its relative assets for a single render', async () => {
  let entry
  const seen = []
  const serve = async (req, res, slug, rel) => {
    assert.equal(slug, 'sample')
    seen.push(rel)
    res.end(rel)
  }
  const result = await withCaptureServer('sample', 'pages/two.html', serve, async url => {
    entry = new URL(url)
    assert.equal(entry.hostname, '127.0.0.1')
    assert.equal(await (await fetch(url)).text(), 'pages/two.html')
    assert.equal(await (await fetch(new URL('../css/style.css?v=2', url))).text(), 'css/style.css')
    assert.equal((await fetch(url, { method: 'POST' })).status, 404)
    assert.equal((await fetch(new URL('/design-studio/__api/studio.list', url))).status, 404)
    assert.equal((await fetch(new URL('../../other/html/index.html', url))).status, 404)
    return 'captured'
  })
  assert.equal(result, 'captured')
  assert.deepEqual(seen, ['pages/two.html', 'css/style.css'])
  await assert.rejects(fetch(entry), /fetch failed/)
})

test('capture rejects a PNG if the browser never loaded the requested page', async () => {
  const serve = (req, res) => res.writeHead(404).end()
  await assert.rejects(withCaptureServer('sample', 'pages/two.html', serve, async url => {
    await fetch(url)
    return Buffer.from('screenshot of error page')
  }), /did not load/)
  let entry
  await assert.rejects(withCaptureServer('sample', 'pages/two.html', serve, url => {
    entry = url
    throw new Error('browser crashed')
  }), /browser crashed/)
  await assert.rejects(fetch(entry), /fetch failed/)
})

test('ZIP stores exactly the selected byte range and rejects oversized directory fields', () => {
  const bytes = new Uint8Array([10, 20, 30, 40]).subarray(1, 3)
  const zip = makeZip([{ name: 'file', bytes }])
  assert.deepEqual([...zip.subarray(34, 36)], [20, 30])
  assert.equal(zip.readUInt32LE(36), 0x02014b50)
  assert.throws(() => makeZip(new Array(65536)), /65535 files/)
  assert.throws(() => makeZip([{ name: 'λ'.repeat(32768), bytes }]), /65535 bytes/)
})
