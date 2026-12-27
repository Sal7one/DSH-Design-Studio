import test from 'node:test'
import assert from 'node:assert/strict'
import { apply } from '../lib/index.js'
import { makeHarness } from './support/harness.mjs'

function fixture(t) {
  const h = makeHarness()
  apply(h.ctx)
  t.after(() => { for (const dispose of h.disposers) dispose() })
  const tool = h.registeredTools.get('design_studio')
  const call = (action, slug, args) => tool.execute({ action, slug, ...args }, { agent: h.parent })
  const route = h.routes.find(r => r.path === '/design-studio')
  async function preview(path, status = 200) {
    const res = {
      setHeader() {},
      end(value) { this.body = Buffer.from(value ?? '').toString() },
    }
    await route.handler({ method: 'GET', url: '/design-studio/' + path }, res)
    assert.equal(res.statusCode, status, path)
    return res.body
  }
  const fs = h.services.fs
  const write = async (path, text) => fs.writeText(await fs.resolve('/work/project/design-studio/' + path), text)
  return { call, preview, write, fs }
}

test('every shipped pack serves the same screen and assets in the gallery and after installation', async t => {
  const { call, preview } = fixture(t)
  const { templates } = JSON.parse(await call('template_list'))
  assert.ok(templates.length >= 25)
  for (const { id, sprites } of templates) {
    await call('template_create', id, { template: id })
    const pack = JSON.parse(await call('template_get', null, { template: id }))
    assert.equal(await preview(id + '/design_prompts_forcoders.md'), pack.prompt)
    const paths = ['css/screen.css', 'css/token.css', 'css/style.css', 'js/app.js', ...pack.pages.map(p => p.path)]
    if (sprites) paths.push('sprites/icons.svg')
    for (const rel of paths) {
      const path = id + '/' + rel
      assert.equal(await preview(path), await preview('__templates/' + path), path)
    }
  }
  await preview('__templates/missing-pack/css/screen.css', 404)
  await preview('__templates/missing-pack/sprites/icons.svg', 404)
})

test('new pack pages inherit the panel shell and survive rename, style and delete', async t => {
  const { call, preview } = fixture(t)
  for (const slug of ['clock-riyadh', 'tiny-weather', 'tiny-league']) {
    await call('template_create', slug, { template: slug })
    const home = await preview(slug + '/html/index.html')
    const pageId = 'detail'
    await call('page_create', slug, { pageId, name: 'A & B */' })
    const html = await preview(slug + '/pages/detail.html')
    assert.match(html, /A &amp; B/)
    assert.match(html, /css\/screen\.css[\s\S]*css\/style\.css[\s\S]*css\/token\.css/)
    assert.equal(html.includes('is-wide'), home.includes('is-wide'))
    assert.doesNotMatch(await preview(slug + '/css/pages/detail.css'), /A & B/)
    await call('page_rename', slug, { pageId, name: 'New  Name' })
    await call('style_apply', slug, { pageId, scope: 'page', styleId: 'minimalism-and-swiss-style' })
    const { pages } = JSON.parse(await call('page_list', slug))
    const detail = pages.find(p => p.id === pageId)
    assert.equal(detail.name, 'New Name')
    assert.equal(await preview(slug + '/' + detail.path), html)
    assert.match(await preview(slug + '/' + detail.tokens), /--accent:/)
    await call('page_delete', slug, { pageId })
    for (const rel of [detail.path, detail.css, detail.js, detail.tokens]) await preview(slug + '/' + rel, 404)
    assert.equal(await preview(slug + '/html/index.html'), home)
    assert.deepEqual(JSON.parse(await call('page_list', slug)).pages.map(p => p.id), ['index'])
  }
})

test('wide OLED scaffolds use a compact rectangular layout and panel-specific instructions', async t => {
  const { call, preview } = fixture(t)
  await call('create', 'strip', { device: 'pi-oled-256x64' })
  await call('page_create', 'strip', { pageId: 'second' })
  for (const path of ['html/index.html', 'pages/second.html']) {
    const html = await preview('strip/' + path)
    assert.match(html, /class="is-screen is-wide"/)
    assert.doesNotMatch(html, /screen-bar|screen-foot|css\/screen\.css/)
  }
  const css = await preview('strip/css/style.css')
  assert.match(css, /border-radius: 8px/)
  assert.match(css, /padding: var\(--safe\)/)
  const brief = await preview('strip/design_prompts_forcoders.md')
  assert.match(brief, /one or two text rows/)
  assert.doesNotMatch(brief, /inset circle|Montserrat|44 x 44|AMOLED/)
})

test('saved styles preserve destination panel metrics across designs and pages', async t => {
  const { call, preview } = fixture(t)
  await call('create', 'web')
  await call('style_save', 'web', { name: 'Website' })
  await call('template_create', 'wide', { template: 'tiny-league' })
  await call('style_save', 'wide', { name: 'Wide' })
  await call('style_apply', 'wide', { styleId: 'website' })
  const wide = await preview('wide/css/token.css')
  for (const token of ['--screen: 256px', '--screen-h: 64px', '--screen-radius: 8px', '--safe: 4px']) {
    assert.ok(wide.includes(token), token)
  }
  await call('template_create', 'round', { template: 'clock-riyadh' })
  await call('style_apply', 'round', { styleId: 'wide', scope: 'page', pageId: 'index' })
  const tokens = await preview('round/css/pages/index.tokens.css')
  for (const key of ['--screen', '--screen-h', '--screen-radius', '--safe']) {
    const values = [...tokens.matchAll(new RegExp(key + ':\\s*([^;]+);', 'g'))]
    assert.equal(values.at(-1)?.[1], key === '--safe' ? '20px' : key === '--screen-radius' ? '50%' : '466px')
  }
})

test('identity presets and atlas styles keep panel dimensions and ignore commented tokens', async t => {
  const { call, preview, write } = fixture(t)
  await call('template_create', 'panel', { template: 'tiny-league' })
  const path = 'panel/css/token.css'
  await write(path, await preview(path) + '\n:root { --safe: 6px } /* --screen: 100px; */')
  await call('preset_save', null, { preset: { id: 'night', name: 'Night', colors: { bg: '#181818' } } })
  await call('preset_apply', 'panel', { presetId: 'night' })
  const preset = await preview(path)
  assert.match(preset, /--bg: #181818/)
  await call('style_apply', 'panel', { styleId: 'minimalism-and-swiss-style' })
  for (const css of [preset, await preview(path)]) {
    for (const token of ['--screen: 256px', '--screen-h: 64px', '--screen-radius: 8px', '--safe: 6px']) {
      assert.ok(css.includes(token), token)
    }
  }
})

test('a stale page token marker does not prevent a working stylesheet link', async t => {
  const { call, preview, write } = fixture(t)
  await call('create', 'web')
  const path = 'web/html/index.html'
  await write(path, '<HEAD><!-- <link rel="stylesheet" href="../css/pages/index.tokens.css" data-ds-page-tokens> </head> --></HEAD><body></body>')
  for (let i = 0; i < 2; i++) await call('style_apply', 'web', { scope: 'page', styleId: 'minimalism-and-swiss-style' })
  const html = (await preview(path)).replace(/<!--.*?-->/g, '')
  assert.equal(html.match(/css\/pages\/index\.tokens\.css/g)?.length, 1)
  assert.match(html, /index.tokens.css.*>\s*<\/head>/i)
})

test('invalid custom styles and aliased page paths fail before creating or renaming', async t => {
  const { call, fs, write } = fixture(t)
  await call('create', 'web')
  await call('style_save', 'web', { name: 'Example' })
  const record = [...fs.files.keys()].find(path => path.endsWith('/_studio/styles/example.json'))
  await fs.writeText(await fs.resolve(record), JSON.stringify({ id: 'example', tokenCss: {} }))
  await assert.rejects(call('style_create', 'bad', { styleId: 'example' }), /style/)
  assert.ok(!fs.files.has('/work/project/design-studio/bad/html/index.html'))
  const manifest = { pages: [{ id: 'other', path: 'pages/real.html' }] }
  await write('web/_studio/pages.json', JSON.stringify(manifest))
  await assert.rejects(call('page_rename', 'web', { pageId: 'other', name: 'Test' }), /invalid page/)
})
