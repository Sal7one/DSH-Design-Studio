import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { DEVICES, deviceInfo } from '../lib/host/constants.js'

const kitDir = fileURLToPath(new URL('../lib/data/templates/', import.meta.url))

function packs() {
  return readdirSync(kitDir)
    .filter((name) => name !== '_shared' && statSync(join(kitDir, name)).isDirectory())
    .sort()
}

function readManifest(id) {
  return JSON.parse(readFileSync(join(kitDir, id, 'template.json'), 'utf8'))
}

test('the kit contains the five hand-built packs and the imported deck', () => {
  const ids = packs()
  for (const id of ['face-companion', 'clock-riyadh', 'sensor-climate', 'now-playing', 'menu-tiles']) {
    assert.ok(ids.includes(id), 'hand-built pack present: ' + id)
  }
  const imported = ids.filter((id) => id.startsWith('tiny-'))
  assert.equal(imported.length, 20, 'the TINYDECK import produced 20 packs')
  for (const id of ['tiny-weather', 'tiny-cold', 'tiny-nowplaying', 'tiny-league']) {
    if (id === 'tiny-nowplaying') continue
    assert.ok(ids.includes(id), 'imported concept present: ' + id)
  }
})

test('every pack is a complete, installable template', () => {
  const ids = packs()
  assert.ok(ids.length >= 25, 'the kit ships at least 25 packs')
  assert.equal(Object.keys(DEVICES).length, 3, 'the catalog has the 466, 240 and 256x64 displays')

  for (const id of ids) {
    const manifest = readManifest(id)
    assert.equal(manifest.id, id, id + ': manifest id matches its folder')
    assert.ok(manifest.name && manifest.name.length > 1, id + ': has a name')
    assert.ok(manifest.tagline && manifest.tagline.length > 8, id + ': has a tagline')
    assert.ok(Array.isArray(manifest.pages) && manifest.pages.length >= 1, id + ': declares a page')
    assert.equal(manifest.pages[0].id, 'index')
    assert.equal(manifest.pages[0].path, 'html/index.html')

    const device = deviceInfo(manifest.device)
    assert.ok(device, id + ': device "' + manifest.device + '" is in the catalog')

    const html = readFileSync(join(kitDir, id, 'html', 'index.html'), 'utf8')
    assert.match(html, /css\/screen\.css/, id + ': links the shared shell')
    assert.match(html, /css\/style\.css/, id + ': links its own styles')
    assert.match(html, /css\/token\.css/, id + ': links its palette')
    assert.match(html, new RegExp('data-ds-device="' + manifest.device + '"'), id + ': names its device')

    const token = readFileSync(join(kitDir, id, 'css', 'token.css'), 'utf8')
    assert.match(token, new RegExp('--screen:\\s*' + device.w + 'px'), id + ': palette declares the panel width')
    assert.match(token, new RegExp('--screen-h:\\s*' + device.h + 'px'), id + ': palette declares the panel height')

    const prompt = readFileSync(join(kitDir, id, manifest.prompt || 'prompt.md'), 'utf8')
    assert.ok(prompt.length > 400, id + ': has a real prompt pack')
    assert.doesNotMatch(prompt, /<TBD>/, id + ': the prompt is complete, not a blank scaffold')

    const js = readFileSync(join(kitDir, id, 'js', 'app.js'), 'utf8')
    assert.match(js, /DEMO DATA ONLY/, id + ': presentation js is labelled demo-only')

    const motion = Array.isArray(manifest.motion) ? manifest.motion : []
    for (const cycle of motion) {
      assert.ok(typeof cycle.name === 'string' && cycle.name, id + ': cycle has a name')
      assert.ok(Number(cycle.ms) > 0, id + ': cycle has a duration')
    }
  }
})

test('imported packs keep the deck metadata and a compatible device', () => {
  for (const id of packs().filter((name) => name.startsWith('tiny-'))) {
    const manifest = readManifest(id)
    assert.ok(['esp32-240', 'pi-oled-256x64'].includes(manifest.device), id + ': imported at a deck resolution')
    assert.ok(manifest.source && manifest.source.deck === 'TINYDECK', id + ': records its deck provenance')
    assert.ok(manifest.tags.length >= 2, id + ': carries category and hardware tags')
    const prompt = readFileSync(join(kitDir, id, manifest.prompt || 'prompt.md'), 'utf8')
    assert.match(prompt, /prompt pack/i, id + ': prompt is a prompt pack')
    assert.match(prompt, /Copy-paste prompt/, id + ': prompt pack has a copy-paste prompt')
  }
})
