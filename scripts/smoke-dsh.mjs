#!/usr/bin/env node
// Optional integration test against an installed DSH CLI. The caller supplies
// its JS entry so this never downloads a harness or modifies a real profile.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

if (!process.argv[2]) throw new Error('Usage: node scripts/smoke-dsh.mjs /path/to/@deepseek-ai/dsh/lib/bin.js [--capture]')
const cli = resolve(process.argv[2])
const repo = fileURLToPath(new URL('../', import.meta.url))
const base = mkdtempSync(join(tmpdir(), 'studio-smoke-'))
const home = join(base, 'home')
const dsh = join(home, '.dsh')
const cwd = join(base, 'project')
const env = {
  HOME: home, USERPROFILE: home, DSH_HOME: dsh, DSH_AGENTS_HOME: join(home, '.agents'),
  DSH_TELEMETRY_DISABLED: '1', PATH: dirname(process.execPath) + delimiter + process.env.PATH,
  ...(process.platform === 'win32' ? { SystemRoot: process.env.SystemRoot, TEMP: base, TMP: base } : {}),
}
const options = { cwd, env, encoding: 'utf8', timeout: 60_000 }
let server
let closed
try {
  mkdirSync(home)
  mkdirSync(cwd)
  const version = execFileSync(process.execPath, [cli, '--version'], options).trim()
  console.log('Testing DSH', version, 'with Node', process.version)
  execFileSync(process.execPath, [cli, '--profile', 'web', '--dump-config'], options)
  const profile = join(dsh, 'profiles/web')
  const file = join(profile, 'package.json')
  const manifest = JSON.parse(readFileSync(file, 'utf8'))
  const name = '@sal7one/dsh-design-studio'
  manifest.dependencies[name] = 'link:' + repo
  manifest.dsh.profile.bundles.push(name)
  mkdirSync(join(profile, 'node_modules/@sal7one'), { recursive: true })
  symlinkSync(repo, join(profile, 'node_modules', name), 'junction')
  writeFileSync(file, JSON.stringify(manifest, null, 2))

  server = spawn(process.execPath, [cli, '--profile', 'web', '--no-open', '--port', '0'], {
    cwd, env, stdio: ['ignore', 'pipe', 'pipe'],
  })
  closed = once(server, 'close')
  server.stderr.pipe(process.stderr, { end: false })
  const url = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('DSH startup timed out')), 60_000)
    let log = ''
    server.stdout.setEncoding('utf8').on('data', chunk => {
      log += chunk
      const found = /dsh web: (http:\/\/[^\s]+)/u.exec(log)
      if (found) {
        clearTimeout(timer)
        resolve(new URL(found[1]))
      }
    })
    server.once('close', code => {
      clearTimeout(timer)
      reject(new Error('DSH exited during startup, code ' + code))
    })
  })
  const auth = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(10000) })
  const cookie = auth.headers.get('set-cookie')?.split(';', 1)[0]
  assert.ok(cookie, 'DSH web authentication')
  async function request(path, args) {
    const response = await fetch(new URL(path, url), {
      headers: { cookie, origin: url.origin, 'content-type': 'application/json' },
      ...(args ? { method: 'POST', body: JSON.stringify(args) } : {}),
      signal: AbortSignal.timeout(30_000),
    })
    assert.equal(response.status, 200, path)
    return response
  }
  const page = await (await request('/')).text()
  assert.ok(page.includes(name), 'Design Studio client registered')
  async function studio(method, args = {}) {
    return (await request('/design-studio/__api/studio.' + method, args)).json()
  }
  async function call(method, args) {
    const result = await studio(method, args)
    assert.ok(result.ok, method + ' failed: ' + result.error)
    return result.data
  }
  const slug = 'test-design'
  assert.deepEqual(await call('list'), [])
  await call('create', { slug, target: 'android' })
  const desktop = 'test-compose'
  await call('create', { slug: desktop, target: 'compose' })
  const expectedTargets = { [slug]: 'android', [desktop]: 'compose' }
  for (const method of ['list', 'stamps']) {
    const rows = await call(method)
    assert.equal(rows.length, 2)
    assert.deepEqual(Object.fromEntries(rows.map(row => [row.slug, row.target.kind])), expectedTargets, method)
    if (method === 'stamps') assert.ok(rows.every(row => !('files' in row)))
  }
  const compose = await call('app.status')
  assert.equal(compose.configured, false)
  assert.equal(compose.state, 'stopped')
  await call('delete', { slug: desktop })

  // Only inspect configuration in this disposable profile. Do not discover
  // workbenches, enumerate devices, start Appium or launch a Gradle build.
  async function expectQaLensDisabled() {
    const features = await call('features')
    assert.equal(features.qalensEnabled, false)
    assert.equal(features.qalensSidecar, false)
    for (const method of ['qalens.target', 'qalens.selection', 'qalens.preview', 'qalens.pick']) {
      const denied = await studio(method, { slug })
      assert.equal(denied.ok, false, method)
      assert.match(denied.error, /QaLens is disabled/i, method)
    }
  }
  await expectQaLensDisabled()
  await call('config.save', { patch: { qalens: { enabled: true } } })
  assert.equal((await call('features')).qalensEnabled, true)
  const target = { package: 'com.example.fixture', serial: 'fixture-1', projectRoot: cwd }
  await call('qalens.target.save', { slug, ...target })
  const selection = await call('qalens.selection', { slug })
  assert.deepEqual(selection.target, target)
  assert.equal(selection.companion.state, 'stopped')
  assert.equal(selection.companion.connected, false)
  await call('config.save', { patch: { qalens: { enabled: false } } })
  await expectQaLensDisabled()
  console.log('PASS: Android and Compose targets, QaLens default, offline opt-in and disable')

  const preview = await (await request('/design-studio/' + slug + '/html/index.html')).text()
  assert.match(preview, /<!doctype html>/i)
  const initial = (await call('history.list', { slug })).head
  assert.ok(initial)
  await call('pages.create', { slug, pageId: 'two', name: 'Second' })
  if (process.argv.includes('--capture')) {
    const shot = await call('snapshot', { slug, pageId: 'two' })
    const png = await request('/design-studio/' + slug + '/' + shot.dest)
    const bytes = Buffer.from(await png.arrayBuffer())
    assert.equal(bytes.length, shot.bytes)
    assert.equal(bytes.readUInt32BE(0), 0x89504e47)
    assert.equal(bytes.readUInt32BE(16), shot.w)
    assert.equal(bytes.readUInt32BE(20), shot.h)
    console.log('PASS: selected-page capture', shot.w + 'x' + shot.h)
  }
  const saved = await call('history.save', { slug })
  await call('history.restore', { slug, snapshotId: initial })
  assert.equal((await call('pages.list', { slug })).pages.length, 1)
  await call('history.restore', { slug, snapshotId: saved.snapshot.id })
  assert.equal((await call('pages.list', { slug })).pages.length, 2)
  const preset = { id: 'warm', name: 'Warm', colors: { bg: '#ffedd5' } }
  await call('preset.save', { preset })
  assert.deepEqual((await call('preset.get', { id: preset.id })).colors, preset.colors)
  await call('preset.apply', { slug, presetId: preset.id })
  assert.match(await (await request('/design-studio/' + slug + '/css/token.css')).text(), /#ffedd5/)
  await call('preset.delete', { id: preset.id })

  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
  const upload = { slug, name: 'logo.png', dataUrl: 'data:image/png;base64,' + png }
  const { asset, duplicate } = await call('asset.upload', upload)
  assert.equal(duplicate, false)
  assert.ok((await call('asset.upload', upload)).duplicate)
  const image = await request('/design-studio/' + slug + '/' + asset.path)
  assert.deepEqual(Buffer.from(await image.arrayBuffer()), Buffer.from(png, 'base64'))

  const frozen = await call('freeze', { slug })
  assert.ok(frozen.frozen && frozen.zip && frozen.finalSnapshot)
  const archive = readFileSync(frozen.zip)
  assert.equal(archive.readUInt32LE(0), 0x04034b50)
  assert.equal(archive.readUInt32LE(archive.length - 22), 0x06054b50)
  assert.ok(archive.includes(Buffer.from(png, 'base64')))
  const blocked = await studio('pages.create', { slug, pageId: 'three' })
  assert.equal(blocked.ok, false)
  assert.match(blocked.error, /FROZEN/)
  await call('unfreeze', { slug, confirm: true })
  await call('asset.delete', { slug, path: asset.path })
  await call('delete', { slug })
  assert.deepEqual(await call('list'), [])
  const template = 'menu-tiles'
  await call('templates.create', { slug, template })
  assert.equal((await call('history.list', { slug })).count, 1)
  assert.equal((await call('stamps'))[0].target.kind, 'device')
  await call('config.save', { patch: { qalens: { enabled: true } } })
  assert.deepEqual(await call('qalens.target', { slug }), { package: '', projectRoot: '' },
    'reusing a deleted slug must not inherit its phone or project binding')
  await call('config.save', { patch: { qalens: { enabled: false } } })
  const installed = await request('/design-studio/' + slug + '/html/index.html')
  const gallery = await request('/design-studio/__templates/' + template + '/html/index.html')
  assert.equal(await installed.text(), await gallery.text())
  await call('delete', { slug })
  assert.deepEqual(await call('list'), [])
  console.log('PASS: client, preview, target, stamps, pages, restore, presets, binary assets, freeze, ZIP, thaw, templates and cleanup')
} finally {
  if (server) {
    server.kill('SIGTERM')
    const timer = setTimeout(() => server.kill('SIGKILL'), 5000)
    try { await closed } finally { clearTimeout(timer) }
  }
  rmSync(base, { recursive: true, force: true })
}
