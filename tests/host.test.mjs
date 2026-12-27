import test from 'node:test'
import assert from 'node:assert/strict'
import { apply, inject as injectedServices, name } from '../lib/index.js'
import { createNodeIo } from '../lib/host/node-io.js'
import { makeFs, makeSubprocess, makeHarness } from './support/harness.mjs'

test('host half registers current contracts and exercises the studio flow', async () => {
  const harness = makeHarness()
  apply(harness.ctx)

  assert.equal(name, 'dsh-design-studio')
  assert.ok(injectedServices.includes('fs'))
  assert.ok(injectedServices.includes('tools'))
  assert.ok(injectedServices.includes('attachments'), 'the attachment seam is injected for harness vision')

  assert.equal(harness.sections.length, 1)
  assert.equal(harness.sections[0].name, 'design-studio-routing')
  assert.match(harness.sections[0].text, /does NOT require Creator mode/)
  assert.match(harness.sections[0].text, /load `design-studio` before your first design action/)
  assert.ok(harness.registeredSkills.has('design-studio'), 'the bundled design-studio skill is registered in the global layer without Creator mode')
  const designSkill = harness.registeredSkills.get('design-studio')
  assert.equal(designSkill.source, 'bundled')
  assert.equal(designSkill.resourceBase.kind, 'directory')
  assert.ok(designSkill.resourceBase.path.replace(/\\/g, '/').endsWith('/skills/design-studio'))
  assert.ok(designSkill.path.replace(/\\/g, '/').endsWith('/skills/design-studio/SKILL.md'))
  assert.ok(designSkill.content.startsWith('# Design Studio'), 'frontmatter is stripped from the registered skill body')
  assert.match(designSkill.content, /Never invent file contents/)
  assert.ok(harness.registeredSkills.has('qalens-integration'), 'the optional QaLens skill is also discoverable globally')
  assert.match(harness.sections[0].text, /http:\/\/127\.0\.0\.1:4567\/design-studio\/<slug>\/html\/index\.html/)
  assert.match(harness.sections[0].text, /DESIGN PHASE IS THE DEFAULT/)
  assert.match(harness.sections[0].text, /LGTM/)
  assert.match(harness.sections[0].text, /defaults to this\s+conversation's project/)
  assert.match(harness.sections[0].text, /never ask the operator for a path/)
  assert.match(harness.sections[0].text, /freeze and implement/)
  assert.match(harness.sections[0].text, /ask_user_question/)
  assert.match(harness.sections[0].text, /Design ready/)
  assert.match(harness.sections[0].text, /Keep refining/)
  assert.match(harness.sections[0].text, /Freeze & implement/)
  assert.match(harness.sections[0].text, /Ask this gate once per completed revision/)
  assert.match(harness.sections[0].text, /call ask_user_question\s+again/)
  assert.match(harness.sections[0].text, /do not substitute a plain-chat question/)
  assert.match(harness.sections[0].text, /Skip the gate when the operator already approved/)

  const route = harness.routes.find((r) => r.path === '/design-studio')
  assert.ok(route, '/design-studio route registered')
  assert.equal(route.kind, 'prefix')

  const tool = harness.registeredTools.get('design_studio')
  assert.ok(tool, 'design_studio tool registered')
  assert.equal(Array.isArray(tool.output.schema.oneOf), true, 'output accepts a string or an attached image')
  assert.equal(typeof tool.output.render, 'function')
  assert.equal(typeof tool.execute, 'function')

  const exec = { agent: { id: 'session-1' } }
  assert.deepEqual(JSON.parse(await tool.execute({ action: 'list' }, exec)), [])

  const created = await tool.execute({ action: 'create', slug: 'demo' }, exec)
  assert.match(created, /created design system demo/)
  assert.match(created, /bound to this conversation \(session-1\)/)
  assert.ok(harness.services.fs.files.has('/work/project/design-studio/demo/html/index.html'))
  assert.ok(harness.services.fs.files.has('/work/project/design-studio/demo/design_prompts_forcoders.md'))
  const scaffoldBrief = await tool.execute({ action: 'read', slug: 'demo', path: 'design_prompts_forcoders.md' }, exec)
  assert.ok(scaffoldBrief.includes('# design_prompts_forcoders — demo'))
  assert.doesNotMatch(scaffoldBrief, /user_need|service-index|gen-service-index|M2 Pro|7th surface|wire to real endpoints/)
  const scaffoldJs = await tool.execute({ action: 'read', slug: 'demo', path: 'js/app.js' }, exec)
  assert.match(scaffoldJs, /DEMO DATA ONLY/)
  assert.doesNotMatch(scaffoldJs, /wire to real endpoints|fetch\(/)

  const initialPages = JSON.parse(await tool.execute({ action: 'page_list', slug: 'demo' }, exec))
  assert.equal(initialPages.pages.length, 1)
  assert.equal(initialPages.pages[0].id, 'index')
  const pageCreate = await tool.execute({ action: 'page_create', slug: 'demo', pageId: 'checkout', name: 'Checkout' }, exec)
  assert.match(pageCreate, /created page checkout/)
  assert.ok(harness.services.fs.files.has('/work/project/design-studio/demo/pages/checkout.html'))
  assert.ok(harness.services.fs.files.has('/work/project/design-studio/demo/css/pages/checkout.css'))
  assert.ok(harness.services.fs.files.has('/work/project/design-studio/demo/css/pages/checkout.tokens.css'))
  const pageListAfterCreate = JSON.parse(await tool.execute({ action: 'page_list', slug: 'demo' }, exec))
  assert.equal(pageListAfterCreate.pages.length, 2)
  const pageStyle = await tool.execute({ action: 'style_apply', slug: 'demo', styleId: 'minimalism-and-swiss-style', scope: 'page', pageId: 'checkout' }, exec)
  assert.match(pageStyle, /css\/pages\/checkout\.tokens\.css/)
  const pageHtml = await tool.execute({ action: 'read', slug: 'demo', path: 'pages/checkout.html' }, exec)
  assert.ok(pageHtml.includes('data-ds-page-tokens'))
  const zipped = await tool.execute({ action: 'zip', slug: 'demo' }, exec)
  assert.match(zipped, /_zips\/demo\.zip/)
  await tool.execute({ action: 'page_delete', slug: 'demo', pageId: 'checkout' }, exec)
  const pageListAfterDelete = JSON.parse(await tool.execute({ action: 'page_list', slug: 'demo' }, exec))
  assert.equal(pageListAfterDelete.pages.length, 1)

  const firstList = JSON.parse(await tool.execute({ action: 'list' }, exec))
  assert.equal(firstList.length, 1)
  assert.equal(firstList[0].slug, 'demo')
  assert.equal(firstList[0].root, '/work/project/design-studio')
  assert.equal(firstList[0].sessionId, 'session-1')
  const firstStamp = firstList[0].stamp.hash
  assert.match(firstStamp, /^[0-9a-f-]{36}$/)

  const opened = await tool.execute({ action: 'open', slug: 'demo' }, exec)
  assert.match(opened, /opened in the system browser: http:\/\/127\.0\.0\.1:4567\/design-studio\/demo\/html\/index\.html\?open=/)

  await tool.execute({ action: 'write', slug: 'demo', path: 'css/style.css', content: '.topbar { color: red; }\n' }, exec)
  const secondList = JSON.parse(await tool.execute({ action: 'list' }, exec))
  assert.notEqual(secondList[0].stamp.hash, firstStamp, 'a write bumps the freshness stamp')

  const snapHistory = JSON.parse(await tool.execute({ action: 'history', slug: 'demo' }, exec))
  assert.ok(snapHistory.count >= 1, 'creation seeds a baseline snapshot')
  assert.equal(snapHistory.snapshots[0].reason, 'initial')
  const snap = await tool.execute({ action: 'snapshot_save', slug: 'demo', reason: 'test checkpoint' }, exec)
  assert.match(snap, /snapshot (saved|unchanged)/)
  const snapHistory2 = JSON.parse(await tool.execute({ action: 'history', slug: 'demo' }, exec))
  assert.ok(snapHistory2.count >= snapHistory.count)
  assert.equal(snapHistory2.snapshots[snapHistory2.snapshots.length - 1].current, true)

  const styleList = JSON.parse(await tool.execute({ action: 'style_list' }, exec))
  assert.equal(styleList.count, 88)
  assert.equal(styleList.styles[0].id, 'minimalism-and-swiss-style')
  const styleApplied = await tool.execute({ action: 'style_apply', slug: 'demo', styleId: 'minimalism-and-swiss-style' }, exec)
  assert.match(styleApplied, /applied style minimalism-and-swiss-style/)

  const agentResult = await tool.execute({ action: 'agent', slug: 'demo', message: 'Make it blue' }, exec)
  assert.match(agentResult, /design agent \(harness-spawn-agent\): done/)

  assert.equal(harness.activations.length, 1)
  const activation = harness.activations[0]
  assert.equal(activation.provider, 'spawn')
  assert.equal(activation.delivery, 'caller')
  assert.equal(activation.label, 'design-agent:demo')
  assert.equal(activation.parent, harness.parent)
  assert.equal(activation.cwd, '/work/project/design-studio/demo')
  assert.equal(activation.maxDepth, 1, 'the child is depth 1; 1 allows it and blocks grandchildren')
  assert.ok(activation.signal instanceof AbortSignal)
  assert.equal(activation.prompt.length, 1)
  assert.match(activation.prompt[0].text, /You are the Design Studio design agent for design system "demo"/)
  assert.match(activation.prompt[0].text, /Make it blue/)
  assert.ok(!('request' in activation), 'DSH 0.3 task fields are flat; the removed nested request is not sent')
  assert.ok(!('persona' in activation), 'persona travels in the prompt, not a removed request field')

  // With a vision-capable harness model, selected images are attached to the
  // child prompt instead of being described by OpenRouter first.
  harness.services.fs.files.set('/work/project/design-studio/demo/assets/images/palette.png', { content: 'fake-png-bytes', rev: 500 })
  const imageAgentResult = await tool.execute(
    { action: 'agent', slug: 'demo', message: 'Use palette.png as the palette', images: ['assets/images/palette.png'] },
    exec,
  )
  assert.match(imageAgentResult, /design agent \(harness-spawn-agent\): done/)
  assert.equal(harness.activations.length, 2)
  const imageActivation = harness.activations[1]
  assert.equal(imageActivation.prompt.length, 2)
  assert.equal(imageActivation.prompt[0].type, 'text')
  assert.equal(imageActivation.prompt[1].type, 'image')
  assert.equal(imageActivation.prompt[1].attachment.attachmentId, 'att-1')

  const history = JSON.parse(await tool.execute({ action: 'agent_history', slug: 'demo' }, exec))
  assert.ok(history.some((entry) => entry.role === 'operator' && entry.text === 'Make it blue'))
  assert.ok(history.some((entry) => entry.role === 'design-agent' && entry.text === 'done'))

  const zipResult = await tool.execute({ action: 'zip', slug: 'demo' }, exec)
  assert.match(zipResult, /_zips\/demo\.zip/)

  const presets = JSON.parse(await tool.execute({ action: 'presets' }, exec))
  assert.deepEqual(presets, [])

  const presetSave = await tool.execute(
    { action: 'preset_save', preset: { id: 'warm', name: 'Warm sand', colors: { bg: '#efe1c8', text: '#2e2419' }, radius: '12px' } },
    exec,
  )
  assert.match(presetSave, /preset warm saved/)
  const afterPreset = JSON.parse(await tool.execute({ action: 'presets' }, exec))
  assert.equal(afterPreset.length, 1)
  assert.equal(afterPreset[0].id, 'warm')
  const applied = await tool.execute({ action: 'preset_apply', slug: 'demo', presetId: 'warm' }, exec)
  assert.match(applied, /applied preset warm to demo/)
  const appliedCss = await tool.execute({ action: 'read', slug: 'demo', path: 'css/token.css' }, exec)
  assert.match(appliedCss, /--bg: #efe1c8/)

  // A fresh profile has no _presets/ directory; listing must return [] instead
  // of failing the whole Settings page.
  const realListDir = harness.services.fs.listDir
  harness.services.fs.listDir = async (target) => {
    if (target.targetKey.endsWith('/_presets')) throw new Error('ENOENT')
    return realListDir(target)
  }
  assert.deepEqual(JSON.parse(await tool.execute({ action: 'presets' }, exec)), [])
  harness.services.fs.listDir = realListDir

  const config = JSON.parse(await tool.execute({ action: 'config' }, exec))
  assert.equal('codingModel' in config.config, false, 'the dead codingModel setting is gone')
  assert.equal(config.config.visionTransport, 'auto')
  assert.equal(config.harnessOpenRouterRoute, false)
  assert.equal(config.harnessVision.available, true, 'the current model advertises image input')
  assert.deepEqual([...config.harnessVision.modalities], ['text', 'image'])

  const onePixelPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
  const review = await tool.execute({ action: 'review', slug: 'demo', image: onePixelPng }, exec)
  assert.match(review, /VERDICT: GOOD/)
  assert.match(review, /transport: harness/)
  assert.equal(harness.streamed.length, 1)
  assert.equal(harness.streamed[0].provider, 'deepseek-account')
  assert.equal(harness.streamed[0].model, 'deepseek-flash')
  assert.equal(harness.streamed[0].messages[0].content[0].type, 'text')
  assert.equal(harness.streamed[0].messages[0].content[1].type, 'image')

  // Design freeze: read-only handoff, guard all mutating tool paths, and thaw.
  const froze = await tool.execute({ action: 'freeze', slug: 'demo', implementation: '/work/impl', note: 'handoff' }, exec)
  assert.match(froze, /design frozen: demo/)
  const frozenList = JSON.parse(await tool.execute({ action: 'list' }, exec))
  assert.equal(frozenList[0].frozen, true)
  assert.equal(frozenList[0].freeze.implementation, '/work/impl')
  assert.match(frozenList[0].freeze.finalSnapshot, /^[0-9a-f-]{36}$/)
  await assert.rejects(
    () => tool.execute({ action: 'write', slug: 'demo', path: 'css/style.css', content: 'x' }, exec),
    /DESIGN FROZEN/,
  )
  await assert.rejects(
    () => tool.execute({ action: 'style_apply', slug: 'demo', styleId: 'minimalism-and-swiss-style' }, exec),
    /DESIGN FROZEN/,
  )
  await assert.rejects(
    () => tool.execute({ action: 'agent', slug: 'demo', message: 'edit it' }, exec),
    /DESIGN FROZEN/,
  )
  await assert.rejects(
    () => tool.execute({ action: 'delete', slug: 'demo' }, exec),
    /DESIGN FROZEN/,
  )
  await assert.rejects(
    () => tool.execute({ action: 'asset_delete', slug: 'demo', path: 'assets/images/x.png' }, exec),
    /DESIGN FROZEN/,
  )
  await assert.rejects(
    () => tool.execute({ action: 'snapshot_undo', slug: 'demo' }, exec),
    /DESIGN FROZEN/,
  )
  await assert.rejects(
    () => tool.execute({ action: 'preset_apply', slug: 'demo', presetId: 'warm' }, exec),
    /DESIGN FROZEN/,
  )
  assert.match(await tool.execute({ action: 'read', slug: 'demo', path: 'css/token.css' }, exec), /:root/)
  assert.match(await tool.execute({ action: 'zip', slug: 'demo' }, exec), /_zips\/demo\.zip/)
  assert.match(await tool.execute({ action: 'freeze', slug: 'demo' }, exec), /already frozen/)
  assert.match(await tool.execute({ action: 'unfreeze', slug: 'demo', confirm: true }, exec), /design thawed: demo/)
  const thawedList = JSON.parse(await tool.execute({ action: 'list' }, exec))
  assert.equal(thawedList[0].frozen, false)
  await tool.execute({ action: 'write', slug: 'demo', path: 'css/style.css', content: '.topbar { color: blue; }\n' }, exec)
  assert.match(await tool.execute({ action: 'unfreeze', slug: 'demo', confirm: true }, exec), /already thawed/)
  assert.match(await tool.execute({ action: 'freeze', slug: 'demo' }, exec), /design frozen: demo/)
  const noTargetList = JSON.parse(await tool.execute({ action: 'list' }, exec))
  assert.equal(noTargetList[0].frozen, true)
  assert.equal(noTargetList[0].freeze.implementation, '/work/project')
  assert.match(await tool.execute({ action: 'unfreeze', slug: 'demo', confirm: true }, exec), /design thawed: demo/)

  await assert.rejects(() => tool.execute({ action: 'read', slug: 'demo', path: '../escape' }, exec), /invalid path/)
})

test('a screen design is born at panel size and stays a device design', async () => {
  const harness = makeHarness()
  apply(harness.ctx)
  const tool = harness.registeredTools.get('design_studio')
  const exec = { agent: { id: 'session-1' } }
  const files = harness.services.fs.files

  const created = await tool.execute({ action: 'create', slug: 'neo-face', device: 'esp32-466' }, exec)
  assert.match(created, /for the Neo 466 panel \(466x466 round\)/)

  const index = files.get('/work/project/design-studio/neo-face/html/index.html').content
  assert.match(index, /data-ds-device="esp32-466"/)
  assert.match(index, /class="screen"/)
  assert.match(index, /class="safe"/)

  const tokens = files.get('/work/project/design-studio/neo-face/css/token.css').content
  assert.match(tokens, /--screen: 466px/)
  assert.match(tokens, /--safe: 20px/)
  assert.match(tokens, /--bg: #000000/)
  assert.match(tokens, /--accent: #FFBE24/, 'the scaffold carries the board palette')
  assert.match(tokens, /--panel: #172E34/)

  const style = files.get('/work/project/design-studio/neo-face/css/style.css').content
  assert.match(style, /border-radius: 50%/, 'the mockup itself mirrors the round glass')
  assert.match(style, /min-height: 44px/, 'touch targets match the panel floor')

  const brief = files.get('/work/project/design-studio/neo-face/design_prompts_forcoders.md').content
  assert.match(brief, /## Device screen \(NON-NEGOTIABLE\)/)
  assert.match(brief, /466 x 466 px/)
  assert.match(brief, /20px inset circle/)
  assert.match(brief, /No hover and no scroll/)
  assert.match(brief, /Fixed 466 x 466 canvas/)
  assert.doesNotMatch(brief, /Responsive, keyboard-focusable/, 'a panel design is not a responsive web page')

  const listed = JSON.parse(await tool.execute({ action: 'list' }, exec))
  const neo = listed.find((s) => s.slug === 'neo-face')
  assert.ok(neo.device, 'list exposes the device target so the Studio can open the Screen viewport')
  assert.equal(neo.device.id, 'esp32-466')
  assert.equal(neo.device.w, 466)
  assert.equal(neo.device.h, 466)
  assert.equal(neo.device.round, true)
  assert.equal(neo.device.safe, 20)

  await tool.execute({ action: 'create', slug: 'web-page' }, exec)
  const webList = JSON.parse(await tool.execute({ action: 'list' }, exec))
  assert.equal(webList.find((s) => s.slug === 'web-page').device, null, 'a web design has no device target')
  const webBrief = files.get('/work/project/design-studio/web-page/design_prompts_forcoders.md').content
  assert.match(webBrief, /Responsive, keyboard-focusable/)
  assert.doesNotMatch(webBrief, /Device screen \(NON-NEGOTIABLE\)/)

  // A new page on a device design is another panel screen, never a web page.
  assert.match(await tool.execute({ action: 'page_create', slug: 'neo-face', pageId: 'clock', name: 'Clock' }, exec), /created page clock/)
  const clockPage = files.get('/work/project/design-studio/neo-face/pages/clock.html').content
  assert.match(clockPage, /data-ds-device="esp32-466"/)
  assert.match(clockPage, /class="screen"/)
  assert.match(clockPage, /class="safe"/)
  assert.doesNotMatch(clockPage, /class="masthead"/)
  assert.match(await tool.execute({ action: 'page_create', slug: 'web-page', pageId: 'checkout', name: 'Checkout' }, exec), /created page checkout/)
  const webPage = files.get('/work/project/design-studio/web-page/pages/checkout.html').content
  assert.match(webPage, /class="page"/)
  assert.doesNotMatch(webPage, /is-screen/)

  await assert.rejects(() => tool.execute({ action: 'create', slug: 'bad-device', device: 'nope' }, exec), /unknown device target/)
  assert.equal(files.has('/work/project/design-studio/bad-device/html/index.html'), false, 'a rejected create writes nothing')
})

test('the template kit installs a finished screen with its prompt pack', async () => {
  const harness = makeHarness()
  apply(harness.ctx)
  const tool = harness.registeredTools.get('design_studio')
  const exec = { agent: { id: 'session-1' } }
  const files = harness.services.fs.files

  const listed = JSON.parse(await tool.execute({ action: 'template_list' }, exec))
  assert.ok(listed.count >= 25, 'the kit ships the hand-built packs plus the imported deck')
  const ids = listed.templates.map((t) => t.id)
  for (const id of ['face-companion', 'clock-riyadh', 'sensor-climate', 'now-playing', 'menu-tiles']) {
    assert.ok(ids.includes(id), 'template listed: ' + id)
  }
  const weather = listed.templates.find((t) => t.id === 'tiny-weather')
  assert.ok(weather, 'an imported deck concept is listed')
  assert.equal(weather.device.id, 'esp32-240', 'the imported pack keeps its native 240 panel')
  assert.equal(weather.device.w, 240)
  assert.equal(weather.device.round, true)
  assert.equal(weather.source.deck, 'TINYDECK', 'provenance survives the list')
  const cold = listed.templates.find((t) => t.id === 'tiny-cold')
  assert.equal(cold.device.id, 'pi-oled-256x64')
  assert.equal(cold.device.round, false, 'the wide OLED is not round')

  const face = listed.templates.find((t) => t.id === 'face-companion')
  assert.equal(face.palette.colors.accent, '#FFBE24')
  assert.equal(face.device.id, 'esp32-466')
  assert.ok(face.tags.includes('face'))
  assert.equal(face.motion.length, 2, 'a pack declares its animation cycles')
  assert.deepEqual(face.motion.map((m) => m.name), ['breathe', 'blink'])
  assert.equal(face.motion[0].loops, true, 'loop state survives JSON as a boolean')
  assert.equal(face.motion[0].ms, 6400)
  const staticPack = listed.templates.find((t) => t.id === 'menu-tiles')
  assert.deepEqual(staticPack.motion, [], 'a static pack declares no cycles')

  // The old smart-tabs switch was retired with the two-row tab rail.
  const cfg = JSON.parse(await tool.execute({ action: 'config' }, exec))
  assert.equal('smartTabs' in cfg.config, false, 'the removed smart-tabs switch is no longer in config')
  const savedCfg = JSON.parse(await tool.execute({ action: 'config_save', patch: { smartTabs: false } }, exec))
  assert.equal('smartTabs' in savedCfg.config, false, 'an old smartTabs patch is ignored')
  const cfgAfter = JSON.parse(await tool.execute({ action: 'config' }, exec))
  assert.equal('smartTabs' in cfgAfter.config, false, 'the retired switch stays out of saved config')

  const got = JSON.parse(await tool.execute({ action: 'template_get', template: 'sensor-climate' }, exec))
  assert.match(got.prompt, /Copy-paste prompt/)
  assert.equal(got.pages[0].id, 'index')
  assert.match(got.previewUrl, /__templates\/sensor-climate\/html\/index\.html/)

  const created = await tool.execute({ action: 'template_create', slug: 'climate', template: 'sensor-climate' }, exec)
  assert.match(created, /from template sensor-climate/)
  assert.match(created, /466x466 round/)

  // An imported pack creates a design at its own panel resolution.
  const imported = await tool.execute({ action: 'template_create', slug: 'weather-240', template: 'tiny-weather' }, exec)
  assert.match(imported, /from template tiny-weather/)
  assert.match(imported, /240x240 round/)
  const importedRow = JSON.parse(await tool.execute({ action: 'list' }, exec)).find((s) => s.slug === 'weather-240')
  assert.equal(importedRow.target.kind, 'device')
  assert.equal(importedRow.target.device.id, 'esp32-240')
  assert.equal(importedRow.target.device.w, 240)
  assert.match(
    harness.services.fs.files.get('/work/project/design-studio/weather-240/css/token.css').content,
    /--screen: 240px/,
    'the imported palette is born at 240',
  )
  assert.match(
    harness.services.fs.files.get('/work/project/design-studio/weather-240/design_prompts_forcoders.md').content,
    /240 x 240/,
    'the prompt pack talks about the real panel',
  )

  const root = '/work/project/design-studio/climate';
  const index = files.get(root + '/html/index.html').content
  assert.match(index, /#thermometer/, 'the pack html was installed')
  assert.match(index, /css\/screen\.css/, 'the shared shell link survived')
  assert.ok(files.has(root + '/css/screen.css'), 'the shared screen shell is copied in')
  assert.ok(files.has(root + '/sprites/icons.svg'), 'the sprite sheet is copied in')
  assert.ok(files.has(root + '/sprites/README.md'), 'the sprite guide is copied in')
  assert.match(files.get(root + '/css/token.css').content, /--accent: #7BE0B0/, 'the pack palette, not the device scaffold palette')

  const brief = files.get(root + '/design_prompts_forcoders.md').content
  assert.match(brief, /Sensor climate — prompt pack/, 'prompt.md became the design brief')
  assert.doesNotMatch(brief, /<TBD>/, 'a template brief is complete, not a blank scaffold')

  const listedDesigns = JSON.parse(await tool.execute({ action: 'list' }, exec))
  const row = listedDesigns.find((s) => s.slug === 'climate')
  assert.equal(row.template, 'sensor-climate', 'list exposes the template a design came from')
  assert.equal(row.device.id, 'esp32-466')
  assert.equal(row.device.round, true)

  const pages = JSON.parse(await tool.execute({ action: 'page_list', slug: 'climate' }, exec))
  assert.equal(pages.pages.length, 1)
  assert.equal(pages.pages[0].name, 'Climate', 'the pack page name wins over the default Home')

  await assert.rejects(
    () => tool.execute({ action: 'template_create', slug: 'nope', template: 'missing-template' }, exec),
    /unknown template/,
  )
  assert.equal(files.has('/work/project/design-studio/nope/html/index.html'), false, 'a rejected template create writes nothing')
})

test('a design target is one decision, and binding an app creates one', async () => {
  const harness = makeHarness()
  apply(harness.ctx)
  const tool = harness.registeredTools.get('design_studio')
  const exec = { agent: { id: 'session-1' } }
  const rowOf = async (slug) => JSON.parse(await tool.execute({ action: 'list' }, exec)).find((s) => s.slug === slug)

  await tool.execute({ action: 'create', slug: 'targeted' }, exec)
  let row = await rowOf('targeted')
  assert.equal(row.target.kind, 'web', 'a plain design targets the web')
  assert.equal(row.target.device, null)
  assert.equal(row.target.app, null)

  assert.match(await tool.execute({ action: 'target_set', slug: 'targeted', target: 'device' }, exec), /is now Neo 466 466x466 round/)
  row = await rowOf('targeted')
  assert.equal(row.target.kind, 'device')
  assert.equal(row.target.device.round, true)
  assert.equal(row.target.device.w, 466)

  assert.match(await tool.execute({ action: 'target_set', slug: 'targeted', target: 'android' }, exec), /is now android/)
  row = await rowOf('targeted')
  assert.equal(row.target.kind, 'android', 'the App view becomes the target')
  assert.equal(row.target.device, null, 'switching the target clears the previous one')

  assert.match(await tool.execute({ action: 'target_set', slug: 'targeted', target: 'compose' }, exec), /is now compose/)
  assert.equal((await rowOf('targeted')).target.kind, 'compose')

  // Binding an Appium app promotes a web design to an Android target by itself.
  await tool.execute({ action: 'create', slug: 'mirror' }, exec)
  await tool.execute({
    action: 'android_config_save',
    slug: 'mirror',
    patch: { capabilities: { appPackage: 'com.example.mirror', appActivity: '.Main' } },
  }, exec)
  const mirror = await rowOf('mirror')
  assert.equal(mirror.target.kind, 'android', 'connecting an app defines the target')
  assert.equal(mirror.target.app.package, 'com.example.mirror')
  assert.equal(mirror.target.app.activity, '.Main')

  assert.match(await tool.execute({ action: 'target_set', slug: 'targeted', target: 'web' }, exec), /is now web/)
  const back = await rowOf('targeted')
  assert.equal(back.target.kind, 'web')
  assert.equal(back.target.app, null, 'a web target clears the app view')

  // Precedence: an explicit target is not re-derived from a stale Appium config.
  assert.match(await tool.execute({ action: 'target_set', slug: 'targeted', target: 'device' }, exec), /is now Neo 466/)
  await tool.execute({
    action: 'android_config_save',
    slug: 'targeted',
    patch: { capabilities: { appPackage: 'com.example.stale', appActivity: '.Main' } },
  }, exec)
  assert.equal((await rowOf('targeted')).target.kind, 'device', 'binding an app does not steal an explicit device target')

  assert.match(await tool.execute({ action: 'target_set', slug: 'mirror', target: 'web' }, exec), /is now web/)
  assert.equal((await rowOf('mirror')).target.kind, 'web', 'an explicit web target wins over the bound Appium config')
  await tool.execute({
    action: 'android_config_save',
    slug: 'mirror',
    patch: { capabilities: { appPackage: 'com.example.mirror', appActivity: '.Main' } },
  }, exec)
  assert.equal((await rowOf('mirror')).target.kind, 'android', 'saving Appium config promotes a web design back to android')

  await assert.rejects(() => tool.execute({ action: 'target_set', slug: 'targeted', target: 'nope' }, exec), /target must be one of/)

  // Deleting a design takes its app target with it (otherwise a re-created slug
  // would silently inherit the old Appium binding).
  const files = harness.services.fs.files;
  const appiumPath = '/work/temp_design_folder/_studio/appium/mirror.json';
  assert.ok(files.has(appiumPath), 'the Android binding is stored in the profile store')
  await tool.execute({ action: 'delete', slug: 'mirror' }, exec)
  assert.equal(files.has(appiumPath), false, 'deleting the design removes its app target config')
})

test('route serves the API and the live preview', async () => {
  const harness = makeHarness()
  apply(harness.ctx)
  const route = harness.routes.find((r) => r.path === '/design-studio')

  function fakeRes() {
    return {
      statusCode: 0,
      headers: {},
      body: '',
      setHeader(key, value) { this.headers[key] = value },
      end(body) { this.body = body === undefined ? '' : String(body) },
    }
  }
  function fakeReq(method, url, body) {
    return {
      method,
      url,
      on(event, callback) {
        if (event === 'data' && body !== undefined) callback(Buffer.from(JSON.stringify(body)))
        if (event === 'end') callback()
      },
    }
  }

  const apiRes = fakeRes()
  await route.handler(fakeReq('POST', '/design-studio/__api/studio.ping'), apiRes)
  assert.equal(apiRes.statusCode, 200)
  const apiBody = JSON.parse(apiRes.body)
  assert.equal(apiBody.ok, true)
  assert.equal(apiBody.data.studio, 'design-studio')
  assert.equal(apiBody.data.legacyStudio, 'temp_design_folder')

  const tool = harness.registeredTools.get('design_studio')
  await tool.execute({ action: 'create', slug: 'preview' }, { agent: { id: 'session-1' } })

  const pageRes = fakeRes()
  await route.handler(fakeReq('GET', '/design-studio/preview/html/index.html'), pageRes)
  assert.equal(pageRes.statusCode, 200)
  assert.match(pageRes.headers['content-type'], /text\/html/)
  assert.match(pageRes.body, /<!doctype html>/)

  const missingRes = fakeRes()
  await route.handler(fakeReq('GET', '/design-studio/preview/html/nope.html'), missingRes)
  assert.equal(missingRes.statusCode, 404)

  const freezeRes = fakeRes()
  await route.handler(fakeReq('POST', '/design-studio/__api/studio.freeze', { slug: 'preview', implementation: '/work/impl' }), freezeRes)
  assert.equal(freezeRes.statusCode, 200)
  const freezeBody = JSON.parse(freezeRes.body)
  assert.equal(freezeBody.ok, true)
  assert.equal(freezeBody.data.frozen, true)

  const projectRes = fakeRes()
  await route.handler(fakeReq('POST', '/design-studio/__api/studio.project', {}), projectRes)
  assert.equal(projectRes.statusCode, 200)
  const projectBody = JSON.parse(projectRes.body)
  assert.equal(projectBody.ok, true)
  assert.equal(projectBody.data.defaultPath, process.cwd())
  assert.ok(Array.isArray(projectBody.data.options))
  assert.equal(projectBody.data.options[0].label, 'This project')
  assert.ok(projectBody.data.options.some((option) => option.path === '/work/project'), 'freeze selector lists other live chat projects')

  const sessionProjectRes = fakeRes()
  await route.handler(fakeReq('POST', '/design-studio/__api/studio.project', { sessionId: 'session-1' }), sessionProjectRes)
  assert.equal(JSON.parse(sessionProjectRes.body).data.defaultPath, '/work/project')

  const frozenWriteRes = fakeRes()
  await route.handler(fakeReq('POST', '/design-studio/__api/studio.history.undo', { slug: 'preview' }), frozenWriteRes)
  assert.equal(frozenWriteRes.statusCode, 200)
  assert.equal(JSON.parse(frozenWriteRes.body).ok, false)
  assert.match(frozenWriteRes.body, /DESIGN FROZEN/)

  const noConfirmRes = fakeRes()
  await route.handler(fakeReq('POST', '/design-studio/__api/studio.unfreeze', { slug: 'preview' }), noConfirmRes)
  assert.equal(noConfirmRes.statusCode, 200)
  assert.equal(JSON.parse(noConfirmRes.body).ok, false)
  assert.match(noConfirmRes.body, /confirm:true/)

  const thawRes = fakeRes()
  await route.handler(fakeReq('POST', '/design-studio/__api/studio.unfreeze', { slug: 'preview', confirm: true }), thawRes)
  assert.equal(thawRes.statusCode, 200)
  assert.equal(JSON.parse(thawRes.body).data.frozen, false)

  const crossRes = fakeRes()
  const crossReq = Object.assign(fakeReq('POST', '/design-studio/__api/studio.ping', {}), { headers: { 'sec-fetch-site': 'cross-site' } })
  await route.handler(crossReq, crossRes)
  assert.equal(crossRes.statusCode, 403)
})

test('QaLens route hides session and refuses source claims for a different app', async () => {
  const { createServer } = await import('node:http')
  const secret = 'session-should-not-leave-host'
  let requests = 0
  const commands = []
  let screenshotReads = 0
  let title = 'Home'
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64')
  const server = createServer(async (req, res) => {
    requests++
    const send = (value) => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(value)) }
    if (req.url === '/api/bootstrap') return send({ ok: true, session: secret })
    if (req.headers['x-qalens-session'] !== secret) { res.statusCode = 401; return send({ ok: false }) }
    if (req.url === '/api/workbench') return send({ ok: true, connected: true, phase: 'connected', connectionId: 'connection-a', connection: { serial: 'phone-a', package: 'other.app' } })
    if (req.url === '/api/selection') return send({ ok: true, connectionId: 'connection-a', selectedId: 'node-a' })
    if (req.url === '/api/snapshot') return send({ ok: true, connectionId: 'connection-a',
      viewport: { width: 100, height: 100 }, screen: 'Main', nodes: [{
        id: 'node-a', tag: 'HOME', text: [title], sourceRef: 'a'.repeat(64), actions: ['tap'],
        bounds: { left: 10, top: 10, right: 90, bottom: 45 }, enabled: true,
      }] })
    if (req.url === '/api/screenshot') {
      screenshotReads++
      res.setHeader('content-type', 'image/png')
      return res.end(png)
    }
    if (req.url === '/api/command') {
      const chunks = []
      for await (const chunk of req) chunks.push(chunk)
      const command = JSON.parse(Buffer.concat(chunks).toString())
      commands.push(command)
      return send({ ok: true, accepted: true, id: command.id })
    }
    if (req.url === '/api/component') return send({ ok: true, document: { content: { package: 'other.app', component: { tag: 'HOME' } } } })
    res.statusCode = 404; send({ ok: false })
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const harness = makeHarness()
  apply(harness.ctx)
  const route = harness.routes.find(r => r.path === '/design-studio')
  const tool = harness.registeredTools.get('design_studio')
  const exec = { agent: { id: 'session-1' } }
  async function api(method, body) {
    const req = { method: 'POST', url: '/design-studio/__api/' + method, on(event, cb) { if (event === 'data') cb(Buffer.from(JSON.stringify(body))); if (event === 'end') cb() } }
    const res = { setHeader() {}, end(value) { this.body = String(value) } }
    await route.handler(req, res)
    return JSON.parse(res.body)
  }
  try {
    await tool.execute({ action: 'create', slug: 'fixture' }, exec)
    // The API creates a design from a template before that slug exists; the
    // design-root wrapper must not reject it as "unknown design system".
    const fromApi = await api('studio.templates.create', { slug: 'from-api', template: 'menu-tiles', sessionId: 'session-1' })
    assert.equal(fromApi.ok, true, 'api template create accepts a new slug')
    assert.equal(fromApi.data.slug, 'from-api')
    const listedAfterApi = await api('studio.list', {})
    assert.ok(JSON.stringify(listedAfterApi.data).includes('from-api'), 'the api-created design is listed')
    assert.equal((await api('studio.features', {})).data.qalensEnabled, false)
    const denied = await api('studio.qalens.attach', { url: `http://127.0.0.1:${server.address().port}` })
    assert.equal(denied.ok, false)
    assert.match(denied.error, /disabled/i)
    assert.equal(requests, 0, 'disabled integration must not contact the workbench')
    assert.equal((await api('studio.qalens.target', { slug: 'fixture' })).ok, false)
    assert.equal((await api('studio.qalens.devices', {})).ok, false)
    assert.equal((await api('studio.qalens.apps', { serial: 'emulator-5554' })).ok, false)
    await assert.rejects(() => tool.execute({ action: 'qalens_selection', slug: 'fixture' }, exec), /disabled/i)
    const badFlag = await api('studio.config.save', { patch: { qalens: { enabled: 'true' } } })
    assert.equal(badFlag.ok, false)
    await tool.execute({ action: 'config_save', patch: { qalens: { enabled: true } } }, exec)
    assert.equal((await api('studio.features', {})).data.qalensEnabled, true)
    await tool.execute({ action: 'android_config_save', slug: 'fixture', patch: { capabilities: { 'appium:appPackage': 'appium.original' }, projectRoot: '/work/appium', buildCommand: ['existing-build'] } }, exec)
    assert.deepEqual((await api('studio.qalens.target', { slug: 'fixture' })).data, { package: '', projectRoot: '' })
    const target = await api('studio.qalens.target.save', { slug: 'fixture', package: 'expected.app', projectRoot: '/work/source' })
    assert.equal(target.ok, true)
    assert.equal(target.data.package, 'expected.app')
    assert.equal(target.data.projectRoot, '/work/source')
    const appiumTarget = JSON.parse(await tool.execute({ action: 'android_config', slug: 'fixture' }, exec)).config
    assert.deepEqual(appiumTarget.buildCommand, ['existing-build'])
    assert.equal(appiumTarget.capabilities['appium:appPackage'], 'appium.original')
    assert.equal(appiumTarget.projectRoot, '/work/appium')
    const invalidTarget = await api('studio.qalens.target.save', { slug: 'fixture', package: 'https://example.com', projectRoot: '/work/source' })
    assert.equal(invalidTarget.ok, false)
    assert.equal((await api('studio.qalens.target.save', { slug: 'fixture', package: 'expected.app', projectRoot: 'relative/path' })).ok, false)
    assert.equal((await api('studio.qalens.target', { slug: 'fixture' })).data.package, 'expected.app')
    const attached = await api('studio.qalens.attach', { url: `http://127.0.0.1:${server.address().port}` })
    assert.equal(attached.ok, true)
    const result = await api('studio.qalens.selection', { slug: 'fixture' })
    assert.equal(result.ok, true)
    assert.equal(result.data.companion.selection, null)
    assert.equal(result.data.companion.component, null)
    assert.equal((await api('studio.qalens.preview', { slug: 'fixture' })).ok, false)
    assert.equal(screenshotReads, 0, 'a different package cannot be captured')
    assert.equal(result.data.claim.state, 'unavailable')
    assert.match(result.data.mismatch, /other\.app/)
    assert(!JSON.stringify(result).includes(secret))
    const phoneB = await api('studio.qalens.target.save', { slug: 'fixture', package: 'other.app', projectRoot: '', serial: 'phone-b' })
    assert.equal(phoneB.data.serial, 'phone-b')
    const wrongPhone = await api('studio.qalens.selection', { slug: 'fixture', fresh: true })
    assert.equal(wrongPhone.data.claim.state, 'unavailable')
    assert.match(wrongPhone.data.mismatch, /phone-b/)
    assert.equal(wrongPhone.data.companion.component, null)
    assert.equal((await api('studio.qalens.preview', { slug: 'fixture' })).ok, false)
    assert.equal(screenshotReads, 0, 'a different device cannot be captured')
    const phoneA = await api('studio.qalens.target.save', { slug: 'fixture', package: 'other.app', projectRoot: '', serial: 'phone-a' })
    assert.equal(phoneA.data.serial, 'phone-a')
    const selection = await api('studio.qalens.selection', { slug: 'fixture', fresh: true })
    assert.equal(selection.data.mismatch, '')
    assert.equal(selection.data.companion.selection.id, 'node-a')
    const frame = await api('studio.qalens.preview', { slug: 'fixture' })
    assert.equal(frame.ok, true, frame.error)
    assert.equal(frame.data.png, png.toString('base64'))
    assert.ok(!JSON.stringify(frame.data).includes(secret))
    assert.ok(!JSON.stringify(frame.data).includes('connection-a'))
    const pick = { slug: 'fixture', layoutId: frame.data.layoutId, nodeId: 'node-a', label: frame.data.nodes[0].label }
    assert.equal((await api('studio.qalens.pick', pick)).ok, true)
    assert.deepEqual(commands, [{ action: 'select', id: 'node-a' }], 'picking never taps the app')
    const unchanged = await api('studio.qalens.selection', { slug: 'fixture', fresh: true })
    assert.equal(unchanged.data.companion.selectionRevision, selection.data.companion.selectionRevision)
    title = 'Different row'
    const changed = await api('studio.qalens.selection', { slug: 'fixture', fresh: true })
    assert.ok(changed.data.companion.selectionRevision > unchanged.data.companion.selectionRevision)
    assert.equal((await api('studio.qalens.pick', pick)).ok, false)
    assert.equal(commands.length, 1, 'a stale frame cannot select a replacement row')
    assert.equal((await api('studio.qalens.target.save', { slug: 'fixture', package: 'other.app', projectRoot: '', serial: 'bad serial' })).ok, false)
    const rejected = await api('studio.qalens.attach', { url: 'http://localhost:1234' })
    assert.equal(rejected.ok, false)
    assert.equal((await api('studio.config.save', { patch: { qalens: { enabled: false } } })).ok, true)
    assert.equal((await api('studio.features', {})).data.qalensEnabled, false)
    const beforeDenied = requests
    assert.equal((await api('studio.qalens.selection', { slug: 'fixture' })).ok, false)
    assert.equal((await api('studio.qalens.attach', { url: `http://127.0.0.1:${server.address().port}` })).ok, false)
    assert.equal(requests, beforeDenied, 'disabled reads and attaches never reach the workbench')
    await tool.execute({ action: 'config_save', patch: { reviewStyle: 'balanced' } }, exec)
    assert.equal((await api('studio.features', {})).data.qalensEnabled, false, 'unrelated settings do not enable QaLens')
    await tool.execute({ action: 'config_save', patch: { qalens: { enabled: true } } }, exec)
    const detached = await api('studio.qalens.selection', { slug: 'fixture' })
    assert.equal(detached.data.companion.state, 'stopped', 're-enabling never silently reattaches')
    assert.equal(requests, beforeDenied, 'external workbench was detached, not contacted')
    let enteredWrite, releaseWrite
    const writing = new Promise(resolve => { enteredWrite = resolve })
    const holdWrite = new Promise(resolve => { releaseWrite = resolve })
    const fs = harness.services.fs
    const writeText = fs.writeText.bind(fs)
    fs.writeText = async (target, content) => {
      if (target.targetKey.endsWith('/_studio/qalens/fixture.json')) { enteredWrite(); await holdWrite }
      return writeText(target, content)
    }
    const saving = api('studio.qalens.target.save', { slug: 'fixture', package: 'old.app', projectRoot: '/work/old' })
    await writing
    const deleting = tool.execute({ action: 'delete', slug: 'fixture' }, exec)
    releaseWrite()
    await saving
    await deleting
    fs.writeText = writeText
    await tool.execute({ action: 'create', slug: 'fixture' }, exec)
    assert.deepEqual((await api('studio.qalens.target', { slug: 'fixture' })).data, { package: '', projectRoot: '' }, 'reusing a deleted slug must not reuse its old Android target')
    let deleteEntered, releaseDelete, configEntered, releaseConfig
    const deleteStarted = new Promise(resolve => { deleteEntered = resolve })
    const holdDelete = new Promise(resolve => { releaseDelete = resolve })
    const configStarted = new Promise(resolve => { configEntered = resolve })
    const holdConfig = new Promise(resolve => { releaseConfig = resolve })
    const stat = fs.stat.bind(fs), readText = fs.readText.bind(fs)
    let blockDelete = true, blockConfig = true
    fs.stat = async target => {
      if (blockDelete && target.targetKey.endsWith('/design-studio/fixture')) { blockDelete = false; deleteEntered(); await holdDelete }
      return stat(target)
    }
    fs.readText = async target => {
      if (blockConfig && target.targetKey.endsWith('/_studio/config.json')) { blockConfig = false; configEntered(); await holdConfig }
      return readText(target)
    }
    const deletingAgain = tool.execute({ action: 'delete', slug: 'fixture' }, exec)
    await deleteStarted
    const staleSave = api('studio.qalens.target.save', { slug: 'fixture', package: 'stale.app', projectRoot: '/work/stale' })
    await configStarted
    releaseDelete()
    await deletingAgain
    await tool.execute({ action: 'create', slug: 'fixture' }, exec)
    releaseConfig()
    assert.equal((await staleSave).ok, false, 'a save admitted during deletion must not affect a replacement design')
    fs.stat = stat; fs.readText = readText
    assert.deepEqual((await api('studio.qalens.target', { slug: 'fixture' })).data, { package: '', projectRoot: '' })
  } finally {
    for (const dispose of harness.disposers) dispose()
    await new Promise(resolve => server.close(resolve))
  }
})

test('disabling QaLens cancels an in-flight attach and leaves the external workbench running', async () => {
  const { createServer } = await import('node:http')
  let release, entered
  const waitForBootstrap = new Promise(resolve => { entered = resolve })
  const holdBootstrap = new Promise(resolve => { release = resolve })
  const server = createServer(async (req, res) => {
    if (req.url === '/api/bootstrap') { entered(); await holdBootstrap }
    res.setHeader('content-type', 'application/json')
    res.end(JSON.stringify({ ok: true, session: 'fixture-secret' }))
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const harness = makeHarness(); apply(harness.ctx)
  const route = harness.routes.find(r => r.path === '/design-studio')
  async function api(method, body) {
    const req = { method: 'POST', url: '/design-studio/__api/' + method, on(event, cb) { if (event === 'data') cb(Buffer.from(JSON.stringify(body))); if (event === 'end') cb() } }
    const res = { setHeader() {}, end(value) { this.body = String(value) } }
    await route.handler(req, res); return JSON.parse(res.body)
  }
  try {
    assert.equal((await api('studio.config.save', { patch: { qalens: { enabled: true } } })).ok, true)
    const attaching = api('studio.qalens.attach', { url: `http://127.0.0.1:${server.address().port}` })
    await waitForBootstrap
    assert.equal((await api('studio.config.save', { patch: { qalens: { enabled: false } } })).ok, true)
    release()
    assert.equal((await attaching).ok, false)
    assert.equal((await api('studio.features', {})).data.qalensEnabled, false)
    assert.equal(server.listening, true, 'an attached external server is not stopped')
    assert.equal((await api('studio.config.save', { patch: { qalens: { enabled: true } } })).ok, true)
    const tool = harness.registeredTools.get('design_studio')
    await tool.execute({ action: 'create', slug: 'race' }, { agent: { id: 'session-1' } })
    assert.equal((await api('studio.qalens.selection', { slug: 'race' })).data.companion.state, 'stopped')
  } finally {
    release()
    for (const dispose of harness.disposers) dispose()
    await new Promise(resolve => server.close(resolve))
  }
})

test('disabling QaLens stops an owned sidecar without affecting independent tools', async () => {
  const { mkdtemp, mkdir, writeFile, readFile, rm } = await import('node:fs/promises')
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  const checkout = await mkdtemp(join(tmpdir(), 'dsh-qalens-opt-in-'))
  await mkdir(join(checkout, 'tools', 'local-bridge'), { recursive: true })
  await writeFile(join(checkout, 'tools', 'local-bridge', 'server.py'), `
    const http = require('node:http'); const fs = require('node:fs');
    fs.writeFileSync('fixture.pid', String(process.pid));
    process.on('SIGTERM', () => { fs.writeFileSync('fixture.term', 'received'); setTimeout(() => process.exit(0), 200); });
    const server = http.createServer((req, res) => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ ok: true, session: 'fixture' })); });
    server.listen(0, '127.0.0.1', () => console.log('QaLens workbench: http://127.0.0.1:' + server.address().port));
  `)
  const oldCheckout = process.env.DSH_QALENS_CHECKOUT, oldPython = process.env.DSH_QALENS_PYTHON
  process.env.DSH_QALENS_CHECKOUT = checkout; process.env.DSH_QALENS_PYTHON = process.execPath
  const harness = makeHarness(); apply(harness.ctx)
  const route = harness.routes.find(r => r.path === '/design-studio')
  async function api(method, body) {
    const req = { method: 'POST', url: '/design-studio/__api/' + method, on(event, cb) { if (event === 'data') cb(Buffer.from(JSON.stringify(body))); if (event === 'end') cb() } }
    const res = { setHeader() {}, end(value) { this.body = String(value) } }
    await route.handler(req, res); return JSON.parse(res.body)
  }
  try {
    assert.equal((await api('studio.qalens.start', {})).ok, false)
    assert.equal((await api('studio.config.save', { patch: { qalens: { enabled: true } } })).ok, true)
    const started = await api('studio.qalens.start', {})
    assert.equal(started.ok, true); assert.equal(started.data.owned, true)
    const pid = Number(await readFile(join(checkout, 'fixture.pid'), 'utf8'))
    const switching = api('studio.qalens.attach', { url: 'http://127.0.0.1:1' })
    for (let i = 0; i < 200; i++) {
      try { await readFile(join(checkout, 'fixture.term')); break } catch (_) { await new Promise(resolve => setTimeout(resolve, 5)) }
      if (i === 199) throw new Error('sidecar did not receive SIGTERM')
    }
    assert.equal((await api('studio.config.save', { patch: { qalens: { enabled: false } } })).ok, true)
    assert.throws(() => process.kill(pid, 0), /ESRCH/)
    assert.equal((await switching).ok, false, 'disable cancels a connection change while it waits for the sidecar')
    assert.equal((await api('studio.ping', {})).ok, true, 'web/design APIs remain available')
  } finally {
    for (const dispose of harness.disposers) dispose()
    if (oldCheckout === undefined) delete process.env.DSH_QALENS_CHECKOUT; else process.env.DSH_QALENS_CHECKOUT = oldCheckout
    if (oldPython === undefined) delete process.env.DSH_QALENS_PYTHON; else process.env.DSH_QALENS_PYTHON = oldPython
    await rm(checkout, { recursive: true, force: true })
  }
})

// Exercise the storage domains through the same tool, including native DSH
// binary writes. Keep bytes exact in memory so restores cover non-text files.
async function storageFixture() {
  const harness = makeHarness()
  const { fs, subprocess } = harness.services
  const root = '/work/project/design-studio/'
  const design = root + 'sample/'
  const history = root + '_studio/history/sample/'
  const reads = []
  const writes = []
  const readBytes = fs.readBytes
  fs.readBytes = async (target, ...args) => {
    reads.push(target.targetKey)
    return readBytes(target, ...args)
  }
  fs.writeBytes = async (target, bytes, expected) => {
    writes.push(target.targetKey)
    const info = await fs.stat(target)
    if (expected?.kind === 'createIfAbsent') assert.equal(info, undefined)
    if (expected?.kind === 'replaceIfVersion') assert.equal(info?.version, expected.version)
    return fs.writeText(target, Buffer.from(bytes))
  }
  const spawn = subprocess.spawn
  subprocess.spawn = (spec) => {
    if (spec.argv[1] === '-e' && spec.argv[2].includes('base64')) {
      const target = { targetKey: spec.argv[3] }
      const bytes = Buffer.from(spec.stdio.stdin.data, 'base64')
      return { ...spawn(spec), done: fs.writeBytes(target, bytes).then(() => ({ exitCode: 0 })) }
    }
    return spawn(spec)
  }
  const readText = fs.readText
  fs.readText = async (target) => String(await readText(target))
  apply(harness.ctx)
  const tool = harness.registeredTools.get('design_studio')
  const call = (action, args = {}) => tool.execute({ action, slug: 'sample', ...args }, { agent: harness.parent })
  await call('create')
  const write = async (path, text) => fs.writeText(await fs.resolve(path), text)
  const read = async (path) => fs.readText(await fs.resolve(path))
  const json = async (path) => JSON.parse(await read(path))
  return { call, fs, subprocess, design, history, read, write, json, writes, reads }
}

test('binary writes prefer the native DSH method and never retry failed version guards', async () => {
  const fs = makeFs()
  const subprocess = makeSubprocess(fs)
  const io = createNodeIo({ fs, subprocess })
  const bytes = Buffer.from([0xff, 0, 1])
  const create = { kind: 'createIfAbsent' }
  fs.writeBytes = async (target, value, expected) => {
    assert.equal(target.targetKey, '/work/asset')
    assert.equal(value, bytes)
    assert.equal(expected, create)
    return { version: 'v1' }
  }
  assert.deepEqual(await io.writeBytes('/work/asset', bytes, create), { version: 'v1' })
  fs.writeBytes = async () => { throw Object.assign(new Error('stale'), { code: 'FS_STALE_VERSION' }) }
  await assert.rejects(() => io.writeBytes('/work/asset', bytes), /stale/)
  assert.equal(subprocess.calls.length, 0)
  delete fs.writeBytes
  await io.writeBytes('/work/asset', bytes, create)
  assert.equal(subprocess.calls[0].stdio.stdin.data, bytes.toString('base64'))
  assert.equal(subprocess.calls[0].argv.at(-1), 'wx')
})

test('history saves unchanged versions without re-reading files or rewriting the tree', async () => {
  const { call, fs, design, history, reads, writes, write, json } = await storageFixture()
  const [first] = (await json(history + 'index.json')).snapshots
  const tree = history + 'trees/' + first.tree + '.json'
  const version = fs.files.get(tree).rev
  reads.length = writes.length = 0
  await call('snapshot_save')
  assert.equal(fs.files.get(tree).rev, version)
  assert.deepEqual(reads.filter(path => path.startsWith(design)), [])
  assert.deepEqual(writes, [])
  await write(design + 'css/style.css', 'body { color: red }')
  await call('snapshot_save')
  assert.deepEqual(reads.filter(path => path.startsWith(design)), [design + 'css/style.css'])
  assert.equal(writes.length, 1)
})

test('undo restores only changed files, keeps the future branch and leaves previews alone', async () => {
  const { call, fs, design, writes, write, read } = await storageFixture()
  const css = design + 'css/style.css'
  const saved = await read(css)
  await write(css, 'body { color: red }')
  await write(design + 'assets/files/data.bin', Buffer.from([0, 0xff, 4]))
  await write(design + 'assets/images/preview-123.png', 'preview')
  await call('snapshot_save')
  const branch = JSON.parse(await call('history')).head
  writes.length = 0
  await call('snapshot_undo')
  assert.equal(await read(css), saved)
  assert.deepEqual(writes.filter(path => path.startsWith(design)), [css])
  assert.equal(fs.files.has(design + 'assets/files/data.bin'), false)
  assert.equal(await read(design + 'assets/images/preview-123.png'), 'preview')
  await call('snapshot_restore', { snapshotId: branch })
  assert.equal(await read(css), 'body { color: red }')
  assert.deepEqual(fs.files.get(design + 'assets/files/data.bin').content, Buffer.from([0, 0xff, 4]))
})

test('restore checks tree and blob integrity before overwriting or removing live files', async () => {
  const { call, fs, design, history, writes, write, read, json } = await storageFixture()
  const [first] = (await json(history + 'index.json')).snapshots
  const treePath = history + 'trees/' + first.tree + '.json'
  const tree = await json(treePath)
  const last = tree.entries.at(-1)
  await write(design + tree.entries[0].path, 'new first')
  await write(design + last.path, 'new last')
  await write(design + 'extra.txt', 'must survive')
  await call('snapshot_save')
  const head = JSON.parse(await call('history')).head
  const restore = () => call('snapshot_restore', { snapshotId: first.id })
  const blob = history + 'objects/' + last.hash
  writes.length = 0
  await write(treePath, JSON.stringify({ ...tree, entries: [] }))
  await assert.rejects(restore, /tree/i)
  await write(treePath, JSON.stringify(tree))
  await write(blob, 'x'.repeat(last.size))
  await assert.rejects(restore, /blob/i)
  fs.files.delete(blob)
  await assert.rejects(restore, /missing|ENOENT/i)
  assert.equal(await read(design + tree.entries[0].path), 'new first')
  assert.equal(await read(design + last.path), 'new last')
  assert.equal(await read(design + 'extra.txt'), 'must survive')
  assert.deepEqual(writes.filter(path => path.startsWith(design)), [])
  assert.equal(JSON.parse(await call('history')).head, head)
})

test('invalid history metadata is never silently overwritten with an empty baseline', async () => {
  const { call, history, write, read } = await storageFixture()
  const index = history + 'index.json'
  await write(index, '{"snapshots":"bad"}')
  await assert.rejects(() => call('snapshot_save'), /index/i)
  assert.equal(await read(index), '{"snapshots":"bad"}')
})

test('page creation preflights all paths and deletion cannot follow a modified manifest into shared files', async () => {
  const { call, fs, design, read, write, json } = await storageFixture()
  await write(design + 'js/pages/old.js', 'already written')
  await assert.rejects(() => call('page_create', { pageId: 'old' }), /exists/)
  assert.equal(await read(design + 'js/pages/old.js'), 'already written')
  assert.equal(fs.files.has(design + 'pages/old.html'), false)
  await call('page_create', { pageId: 'details' })
  const manifest = design + '_studio/pages.json'
  const data = await json(manifest)
  data.pages.find(p => p.id === 'details').css = 'css'
  await write(manifest, JSON.stringify(data))
  await assert.rejects(() => call('page_delete', { pageId: 'details' }), /invalid|unexpected/)
  assert.ok(fs.files.has(design + 'css/token.css'))
  assert.ok(fs.files.has(design + 'pages/details.html'))
})

test('asset deletes reject directories and uploads handle stale duplicates and reserved preview names', async () => {
  const { call, fs, design, read, write } = await storageFixture()
  const upload = (name, text) => call('asset_upload', { name, dataUrl: 'data:application/octet-stream;base64,' + Buffer.from(text).toString('base64') })
  await upload('photo.png', 'first')
  await assert.rejects(() => call('asset_delete', { path: 'assets/images' }), /file/)
  const path = design + 'assets/images/photo.png'
  assert.equal(await read(path), 'first')
  fs.files.delete(path)
  assert.match(await upload('photo.png', 'first'), /asset added: assets\/images\/photo.png/)
  await write(path, 'other')
  assert.match(await upload('photo.png', 'first'), /asset added: assets\/images\/photo-/)
  assert.equal(await read(path), 'other')
  await upload('preview.png', 'user image')
  const assets = JSON.parse(await call('asset_list'))
  assert.equal(assets.length, 3)
  assert.ok(assets.every(asset => !/^preview(-\d+)?\.png$/.test(asset.name)))
})

test('custom styles round-trip exact CSS without listing full token files', async () => {
  const { call, design, read, write } = await storageFixture()
  const path = design + 'css/token.css'
  const saved = ':root { --accent: blue; }\n'
  await write(path, saved)
  await call('style_save', { name: 'User Theme' })
  await write(path, ':root { --accent: red; }')
  await call('style_apply', { styleId: 'user-theme' })
  assert.equal(await read(path), saved)
  const list = JSON.parse(await call('style_list'))
  assert.equal(list.count, list.builtinCount + 1)
  assert.equal(list.styles.length, list.count)
})

test('asset scans reuse versioned files and fall back to reading when provider versions are absent', async () => {
  const { call, fs, design, write, reads } = await storageFixture()
  for (let i = 0; i < 200; i++) await write(design + 'assets/files/' + i + '.txt', 'one')
  const list = async () => {
    reads.length = 0
    const assets = JSON.parse(await call('asset_list'))
    assert.equal(assets.length, 200)
    return assets.find(asset => asset.name === '17.txt').hash
  }
  const before = await list()
  assert.equal(reads.length, 200)
  assert.equal(await list(), before)
  assert.equal(reads.length, 0)
  const changed = design + 'assets/files/17.txt'
  await write(changed, 'two')
  assert.notEqual(await list(), before)
  assert.deepEqual(reads, [changed])
  const listDir = fs.listDir
  fs.listDir = async target => (await listDir(target)).map(entry => ({ ...entry, version: undefined }))
  await list()
  assert.equal(reads.length, 200)
})

test('snapshot capture cannot traverse directory aliases or follow linked files outside the design', async () => {
  const { call, fs, design, reads } = await storageFixture()
  const listDir = fs.listDir
  const inject = (type, target) => {
    let injected = false
    fs.listDir = async dir => {
      const entries = await listDir(dir)
      if (!injected && dir.targetKey === design + 'css') {
        entries.push({ name: 'alias', type, target })
        injected = true
      }
      return entries
    }
  }
  inject('directory', await fs.resolve(design))
  await assert.rejects(() => call('snapshot_save'), /symbolic link/)
  inject('file', await fs.resolve('/work/outside'))
  await assert.rejects(() => call('snapshot_save'), /symbolic link/)
  assert.equal(reads.includes('/work/outside'), false)
})

test('vision distinguishes an explicit POOR verdict from invalid output and transport failures', async () => {
  const { createVision } = await import('../lib/host/vision.js')
  let output = 'VERDICT: POOR — Text overlaps.'
  let saved
  const vision = createVision({
    llm: { async *stream() { yield { type: 'text-delta', text: output } } },
    attachments: { async saveImage() { return {} } },
    harnessVisionInfo: async () => ({ available: true, model: 'fixture', provider: 'test' }),
    loadConfig: async () => ({ visionTransport: 'harness' }),
    writeJson: async (_path, review) => { saved = review },
  })
  const review = () => vision.visionReview({ slug: 'sample', image: 'data:image/png;base64,AQ==', brief: 'test' })
  const poor = await review()
  assert.equal(poor.ok, false)
  assert.equal(poor.verdict, 'POOR')
  assert.equal(poor.notes, 'Text overlaps.')
  assert.equal(saved.verdict, 'POOR')
  output = 'I cannot tell if the design is good.'
  assert.equal((await review()).verdict, undefined)
  output = ''
  assert.equal((await review()).verdict, undefined)
  assert.equal(saved.verdict, 'POOR')
  output = 'VERDICT: GOOD — Readable type.'
  assert.equal((await review()).verdict, 'GOOD')
})
