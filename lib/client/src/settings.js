import { call } from './api.js'
import { Btn, Field, Err, Log, Icon, listVal } from './primitives.js'

// ================= settings section =================
// Keep the latest server snapshot separate from field edits. The host accepts
// partial nested patches, including capture, options and QaLens.
function applySettingEdits(base, edits) {
  const result = { ...base }
  for (const [path, value] of Object.entries(edits)) {
    const [name, field] = path.split('.')
    result[name] = field ? { ...result[name], [field]: value } : value
  }
  return result
}

export function SettingsView() {
  const [key, setKey] = React.useState(null)
  const [harness, setHarness] = React.useState(null)
  const [agentPresets, setAgentPresets] = React.useState([])
  const [base, setBase] = React.useState(null)
  const [keyValue, setKeyValue] = React.useState('')
  const [presets, setPresets] = React.useState(null)
  const [pf, setPf] = React.useState(null)
  const [applySlug, setApplySlug] = React.useState('')
  const [systems, setSystems] = React.useState([])
  const [log, setLog] = React.useState('')
  const [err, setErr] = React.useState('')
  const [busy, setBusy] = React.useState('')
  const [edits, setEdits] = React.useState({})
  const [saved, setSaved] = React.useState(false)
  const [panel, setPanel] = React.useState('preferences')
  const [reload, setReload] = React.useState(0)
  const [presetError, setPresetError] = React.useState('')
  const dirty = Object.keys(edits).length > 0
  const form = base && applySettingEdits(base, edits)

  function updateStatus(data) {
    setKey(data.key)
    setHarness(data.harness || null)
    setAgentPresets(Array.isArray(data.agentPresets) ? data.agentPresets : [])
    setBase(data.config)
    setSaved(false)
  }

  async function refreshPresets(signal) {
    setPresetError('')
    const res = await call('studio.presets', {}, signal)
    if (signal?.aborted) return
    if (res.ok && Array.isArray(res.data)) setPresets(res.data)
    else setPresetError(res.error || 'preset list failed')
  }

  async function refreshTargets(signal) {
    // Only the slug and freeze flag are needed here. Avoid enumerating files.
    let res = await call('studio.stamps', {}, signal)
    if (!signal.aborted && !res.ok && res.error === 'unknown api method: studio.stamps') {
      res = await call('studio.list', {}, signal)
    }
    if (signal.aborted) return
    if (res.ok && Array.isArray(res.data)) setSystems(res.data)
    else setErr(res.error || 'design list failed')
  }

  React.useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    call('studio.config', {}, signal).then(res => {
      if (signal.aborted) return
      if (res.ok && res.data?.config) updateStatus(res.data)
      else setErr(res.error || 'config load failed')
    })
    refreshPresets(signal)
    refreshTargets(signal)
    return () => controller.abort()
  }, [reload])

  function setFormValue(name, value) {
    setEdits(prev => ({ ...prev, [name]: value }))
    setSaved(false)
    setErr('')
    setLog('')
  }

  async function saveConfig() {
    if (!form || !dirty || busy) return
    setBusy('saving…')
    setErr('')
    try {
      const patch = applySettingEdits({}, edits)
      // Hold the text draft while typing. Coercing an empty field to zero
      // shifts the caret and used to save an unintended minimum viewport.
      for (const [field, min, max] of [['width', 640, 2560], ['height', 720, 3000]]) {
        if (patch.capture?.[field] === undefined) continue
        const value = Number(patch.capture[field])
        if (!Number.isInteger(value) || value < min || value > max) {
          throw new Error('Enter a viewport ' + field + ' between ' + min + ' and ' + max + ' px.')
        }
        patch.capture[field] = value
      }
      const res = await call('studio.config.save', { patch })
      if (!res.ok || !res.data?.options) {
        setErr(res.error || 'save failed')
        return
      }
      setBase(res.data)
      // Edits made while saving remain pending, even on the same field.
      setEdits(latest => Object.fromEntries(Object.entries(latest).filter(([name, value]) => !Object.is(edits[name], value))))
      try { window.dispatchEvent(new Event('design-studio-config-changed')) } catch (_) {}
      setSaved(true)
      setLog('')
      setErr('')
    } catch (e) {
      setErr(String((e && e.message) || e))
    } finally {
      setBusy('')
    }
  }

  async function refreshStatus() {
    setBusy('refreshing…')
    setErr('')
    try {
      const c = await call('studio.config', { refresh: true })
      if (!c.ok || !c.data?.config) {
        setErr(c.error || 'status refresh failed')
        return
      }
      updateStatus(c.data)
      setLog('vision status refreshed')
    } catch (e) {
      setErr(String((e && e.message) || e))
    } finally {
      setBusy('')
    }
  }

  async function saveKeyAction() {
    setBusy('saving key…')
    setErr('')
    try {
      const res = await call('studio.config.setKey', { value: keyValue })
      if (!res.ok) {
        // A credential service error can echo the submitted value.
        setErr('Could not store the fallback key. Check your credential service and try again.')
        return
      }
      setKey(res.data)
      setKeyValue(current => current === keyValue ? '' : current)
      setLog('Fallback key saved.')
    } catch (e) {
      setErr(String((e && e.message) || e))
    } finally {
      setBusy('')
    }
  }

  async function clearKeyAction() {
    setBusy('clearing key…')
    setErr('')
    try {
      const res = await call('studio.config.clearKey', {})
      if (!res.ok) {
        setErr(res.error || 'clear failed')
        return
      }
      setKey(res.data)
      setKeyValue(current => current === keyValue ? '' : current)
      setLog(res.data.configured ? 'A fallback key is still configured. Check the key source.' : 'Fallback key removed.')
    } catch (e) {
      setErr(String((e && e.message) || e))
    } finally {
      setBusy('')
    }
  }

  function blankPreset() {
    return {
      id: '',
      name: '',
      colors: { bg: '', panel: '', panel2: '', border: '', text: '', muted: '', accent: '', ok: '', warn: '', err: '', info: '' },
      radius: '',
      spacing: '',
      fonts: { body: '', display: '', mono: '' },
    }
  }

  function loadPreset(p) {
    const blank = blankPreset()
    setPf({
      ...blank,
      ...p,
      savedId: p.id,
      colors: { ...blank.colors, ...p.colors },
      fonts: { ...blank.fonts, ...p.fonts },
      radius: p.radius || '',
      spacing: String(p.spacing ?? ''),
    })
  }

  function setPfValue(name, value) {
    setPf(prev => applySettingEdits(prev, { [name]: value, changed: true }))
  }

  async function savePresetAction() {
    if (!pf) return
    setBusy('saving preset…')
    setErr('')
    try {
      const clean = {}
      for (const k of Object.keys(pf.colors)) {
        if (pf.colors[k] && pf.colors[k].trim()) clean[k] = pf.colors[k].trim()
      }
      const fonts = {}
      for (const k of Object.keys(pf.fonts)) {
        if (pf.fonts[k] && pf.fonts[k].trim()) fonts[k] = pf.fonts[k].trim()
      }
      const preset = { id: String(pf.id || '').trim(), name: String(pf.name || '').trim(), colors: clean }
      if (preset.id !== pf.savedId && presets.some(p => p.id === preset.id)) {
        throw new Error('That preset ID already exists. Select the saved preset to edit it or choose another ID.')
      }
      if (pf.logos) preset.logos = pf.logos
      if (pf.components) preset.components = pf.components
      if (pf.savedId === preset.id && pf.version != null) preset.version = pf.version
      if (pf.radius && pf.radius.trim()) preset.radius = pf.radius.trim()
      if (pf.spacing.trim()) {
        preset.spacing = Number(pf.spacing)
        if (!Number.isFinite(preset.spacing)) throw new Error('Spacing must be a number in pixels.')
      }
      if (Object.keys(fonts).length) preset.fonts = fonts
      const res = await call('studio.preset.save', { preset })
      if (!res.ok) {
        setErr(res.error || 'preset save failed')
        return
      }
      const { id, version } = res.data
      setPf(current => current?.id === pf.id ? { ...current, id, savedId: id, version, changed: current !== pf } : current)
      setLog('preset ' + id + ' saved (version ' + version + ')')
      await refreshPresets()
    } catch (e) {
      setErr(String((e && e.message) || e))
    } finally {
      setBusy('')
    }
  }

  async function deletePresetAction() {
    if (!pf || !pf.id) return
    setBusy('deleting…')
    setErr('')
    try {
      const res = await call('studio.preset.delete', { id: pf.id })
      if (!res.ok) {
        setErr(res.error || 'delete failed')
        return
      }
      setPf(current => current === pf ? null : current)
      setLog('preset removed')
      await refreshPresets()
    } catch (e) {
      setErr(String((e && e.message) || e))
    } finally {
      setBusy('')
    }
  }

  async function applyPresetAction() {
    if (!pf || !pf.id || !applySlug) return
    setBusy('applying…')
    setErr('')
    try {
      const res = await call('studio.preset.apply', { slug: applySlug, presetId: pf.id })
      if (!res.ok) {
        setErr(res.error || 'apply failed')
        return
      }
      setLog(
        'applied to ' + applySlug + ': ' + res.data.tokenCss +
          (res.data.copied.length ? ' + logos ' + res.data.copied.join(', ') : '') +
          (res.data.missing.length ? ' — missing (skipped honestly): ' + res.data.missing.join(', ') : ''),
      )
    } catch (e) {
      setErr(String((e && e.message) || e))
    } finally {
      setBusy('')
    }
  }

  const navigation = h(
    'nav',
    { className: 'ds-settings-nav', 'aria-label': 'Design Studio settings' },
    [['preferences', 'Preferences'], ['presets', 'Presets'], ['designs', 'All designs']].map(([id, title]) =>
      h('button', {
        key: id, type: 'button',
        className: 'ds-settings-nav-btn' + (id === panel ? ' on' : ''),
        'aria-pressed': id === panel,
        onClick: () => setPanel(id),
      }, title),
    ),
  )
  const shell = { className: 'ds-settings ds-settings-shell' }
  if (!form) {
    return h('div', shell, navigation,
      h('div', { className: 'ds-settings-loading', role: 'status' },
        err ? Err({ text: err }) : 'Loading preferences…',
        err ? Btn({ label: 'Retry', onClick: () => { setErr(''); setReload(n => n + 1) } }) : null,
      ),
    )
  }

  const vision = harness?.vision
  const harnessActive = Boolean(vision?.available)
  const model = [vision?.provider, vision?.model].filter(Boolean).join(' / ')
  const inputs = vision?.modalities?.join(' + ')
  const capture = form.capture || { width: 1440, height: 1700 }
  const fields = ['bg', 'panel', 'panel2', 'border', 'text', 'muted', 'accent', 'ok', 'warn', 'err', 'info']
  const keyLine = !key?.supported ? 'Credential storage is unavailable.'
    : key.configured ? 'Stored in ' + (key.source || 'credentials') + (key.writable ? '.' : ' (read-only).')
    : 'Add an OpenRouter API key to review images with a fallback model.'

  function choice(label, name, value, options) {
    return h('label', { className: 'ds-field' },
      h('span', { className: 'ds-field-label' }, label),
      h('select', { className: 'ds-select', value, onChange: e => setFormValue(name, e.target.value) },
        options.map(([id, title]) => h('option', { key: id, value: id }, title)),
      ),
    )
  }
  function toggle(title, name, checked, hint) {
    return h('label', { className: 'ds-toggle-row' },
      h('input', { type: 'checkbox', checked, onChange: e => setFormValue(name, e.target.checked) }),
      h('span', null, h('b', null, title), h('span', { className: 'ds-hint' }, hint)),
    )
  }

  const visionCard = h('section', { className: 'ds-section' },
    h('div', { className: 'ds-card-head' },
      h('h3', null, 'Vision'),
      h('span', { className: 'ds-pref-status' }, harnessActive ? 'Harness vision' : 'Fallback only'),
      Btn({ label: 'Refresh status', icon: 'refresh', className: 'ds-refresh-vision', variant: 'ghost',
        title: 'Refresh status', onClick: refreshStatus, disabled: !!busy }),
    ),
    model && h('p', { className: 'ds-hint' }, [model, inputs].filter(Boolean).join(' · ')),
    !harnessActive && h('p', { className: 'ds-hint' }, 'Choose an image-capable model in Models or configure OpenRouter below.'),
    h('div', { className: 'ds-grid ds-grid-3' },
      choice('Vision transport', 'visionTransport', form.visionTransport || 'auto', [
        ['auto', 'Auto'], ['harness', 'Harness'], ['openrouter', 'OpenRouter'],
      ]),
      choice('Review style', 'reviewStyle', form.reviewStyle || 'strict', [
        ['strict', 'Strict'], ['balanced', 'Balanced'], ['lenient', 'Lenient'],
      ]),
      choice('Reasoning effort', 'effort', form.effort || 'off', [
        ['auto', 'Auto'], ['off', 'Off'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['max', 'Max'],
      ]),
    ),
  )

  const captureCard = h('section', { className: 'ds-section' },
    h('h3', null, 'Web capture'),
    h('div', { className: 'ds-grid ds-grid-2' },
      Field({ label: 'Viewport width (px)', value: String(capture.width), type: 'number', onChange: v => setFormValue('capture.width', v) }),
      Field({ label: 'Viewport height (px)', value: String(capture.height), type: 'number', onChange: v => setFormValue('capture.height', v) }),
    ),
    h('p', { className: 'ds-hint' }, '640–2560 px wide, 720–3000 px tall. Device captures use the panel size.'),
  )

  const behaviorCard = h('section', { className: 'ds-section' },
    h('h3', null, 'Behavior'),
    h('div', { className: 'ds-grid ds-grid-2' },
      choice('Design agent preset', 'agentPreset', form.agentPreset || '', [
        ['', 'Inherit current agent'], ...agentPresets.map(p => [p.id, p.name || p.id]),
      ]),
      choice('Default style apply scope', 'defaultStyleScope', form.defaultStyleScope || 'design', [
        ['design', 'All pages'], ['page', 'This page only'],
      ]),
    ),
    toggle('Auto-verify after Ask DeepSeek', 'autoVerify', form.autoVerify !== false,
      'Ask the design agent to check completed edits.'),
    toggle('Delete designs when their chat is deleted', 'autoDeleteWithSession', !!form.autoDeleteWithSession,
      'Applies only to legacy profile designs. Workspace files stay in place.'),
    toggle('Enable QaLens companion', 'qalens.enabled', !!form.qalens?.enabled,
      'Inspect Android Compose with an installed QaLens workbench and an opted-in debug app.'),
  )

  const fallbackCard = h(
    'details',
    { className: 'ds-disclosure' },
    h(
      'summary',
      null,
      'OpenRouter fallback',
      h('span', { className: 'ds-hint' }, key && key.configured ? 'key configured' : 'no key'),
    ),
    h(
      'div',
      { className: 'ds-disclosure-body' },
      h('div', { className: 'ds-row' }, h('span', { className: 'ds-hint' }, keyLine)),
      h(
        'div',
        { className: 'ds-row' },
        h('input', {
          className: 'ds-input',
          type: 'password',
          'aria-label': 'OpenRouter fallback API key',
          placeholder: key && key.configured ? 'Paste replacement key' : 'Paste API key',
          value: keyValue,
          onChange: (e) => setKeyValue(e.target.value),
          autoComplete: 'off',
        }),
        Btn({ label: 'Save key', onClick: saveKeyAction, disabled: !!busy || !key?.supported || !keyValue.trim() }),
        Btn({ label: 'Clear key', onClick: clearKeyAction, disabled: !!busy || !key?.supported || !key.configured }),
      ),
      Field({
        label: 'Fallback models (comma-separated)',
        value: listVal(form.visionModels),
        onChange: (v) => setFormValue('visionModels', v),
        hint: 'Failed models pause for 10 minutes unless all models fail.',
      }),
      h(
        'details',
        { className: 'ds-disclosure ds-nested' },
        h('summary', null, 'Advanced request options'),
        h(
          'div',
          { className: 'ds-disclosure-body' },
          h(
            'div',
            { className: 'ds-grid ds-grid-2' },
            Field({ label: 'Temperature', value: String(form.options.temperature), type: 'number', onChange: (v) => setFormValue('options.temperature', Number(v)) }),
            Field({ label: 'Maximum tokens', value: String(form.options.maxTokens), type: 'number', onChange: (v) => setFormValue('options.maxTokens', Number(v)) }),
            Field({ label: 'Base URL', value: form.options.baseUrl, onChange: (v) => setFormValue('options.baseUrl', v) }),
            Field({ label: 'Quantizations (comma-separated)', value: listVal(form.options.quantizations), onChange: (v) => setFormValue('options.quantizations', v) }),
            Field({ label: 'Only providers (comma-separated, empty = any)', value: listVal(form.options.onlyProviders), onChange: (v) => setFormValue('options.onlyProviders', v) }),
          ),
          h(
            'div',
            { className: 'ds-field' },
            h('span', { className: 'ds-field-label' }, 'Provider routing'),
            h(
              'label',
              { className: 'ds-check' },
              h('input', { type: 'checkbox', checked: Boolean(form.options.providerRouting), onChange: (e) => setFormValue('options.providerRouting', e.target.checked) }),
              'Prioritize throughput',
            ),
            h(
              'label',
              { className: 'ds-check' },
              h('input', { type: 'checkbox', checked: Boolean(form.options.allowFallbacks), onChange: (e) => setFormValue('options.allowFallbacks', e.target.checked) }),
              'Allow fallback providers',
            ),
            h(
              'label',
              { className: 'ds-check' },
              h('input', { type: 'checkbox', checked: Boolean(form.options.includeUsage), onChange: (e) => setFormValue('options.includeUsage', e.target.checked) }),
              'Include usage',
            ),
            h(
              'label',
              { className: 'ds-check' },
              h('input', { type: 'checkbox', checked: Boolean(form.options.reasoningExclude), onChange: (e) => setFormValue('options.reasoningExclude', e.target.checked) }),
              'Exclude reasoning',
            ),
          ),
        ),
      ),
    ),
  )

  const presetsCard = h(
    'section',
    { className: 'ds-section', hidden: panel !== 'presets' },
    h('div', { className: 'ds-card-head' },
      h('h3', null, 'Identity presets'),
      Btn({ label: 'New preset', onClick: () => setPf(blankPreset()), disabled: !!busy || presets === null }),
    ),
    h(
      'div',
      { className: 'ds-pref-presets' },
      presetError ? h('div', { className: 'ds-row' }, Err({ text: presetError }),
        Btn({ label: 'Retry presets', onClick: () => refreshPresets(), disabled: !!busy })) : null,
      presets === null
        ? presetError ? null : h('div', { className: 'ds-hint' }, 'loading…')
        : presets.length === 0
          ? h('div', { className: 'ds-hint' }, 'Create a preset to reuse colors, fonts and spacing across designs.')
          : h(
              'div',
              { className: 'ds-preset-list' },
              presets.map((p) =>
                h(
                  'button',
                  { type: 'button', key: p.id, className: 'ds-preset-item', 'aria-pressed': pf?.savedId === p.id, onClick: () => loadPreset(p) },
                  h('span', null, p.name, h('span', { className: 'ds-hint' }, ' · ' + p.id)),
                  h(
                    'span',
                    null,
                    ['bg', 'panel', 'text', 'accent', 'ok', 'warn', 'err'].map((k) =>
                      p.colors && p.colors[k] && typeof p.colors[k] === 'string' && p.colors[k].indexOf('#') === 0
                        ? h('span', { key: k, className: 'ds-colorchip', style: { backgroundColor: p.colors[k] } })
                        : null,
                    ),
                  ),
                ),
              ),
            ),
      pf
        ? h(
            'div',
            { className: 'ds-grid ds-grid-2' },
            Field({ label: 'Preset id (slug)', value: pf.id, onChange: (v) => setPfValue('id', v) }),
            Field({ label: 'Name', value: pf.name, onChange: (v) => setPfValue('name', v) }),
            Field({ label: 'Radius (e.g. 12px)', value: pf.radius, onChange: (v) => setPfValue('radius', v) }),
            Field({ label: 'Spacing (px number)', value: pf.spacing, onChange: (v) => setPfValue('spacing', v) }),
            Field({ label: 'fonts.body', value: pf.fonts.body, onChange: (v) => setPfValue('fonts.body', v) }),
            Field({ label: 'fonts.display', value: pf.fonts.display, onChange: (v) => setPfValue('fonts.display', v) }),
            Field({ label: 'fonts.mono', value: pf.fonts.mono, onChange: (v) => setPfValue('fonts.mono', v) }),
          )
        : null,
      pf
        ? h(
            'details',
            { className: 'ds-disclosure ds-nested' },
            h('summary', null, 'Palette tokens'),
            h(
              'div',
              { className: 'ds-disclosure-body ds-grid ds-grid-2' },
              fields.map((k) =>
                Field({ key: k, label: 'colors.' + k, value: pf.colors[k] || '', placeholder: '#rrggbb', onChange: (v) => setPfValue('colors.' + k, v) }),
              ),
            ),
          )
        : null,
      h(
        'div',
        { className: 'ds-row', hidden: !pf },
        Btn({ label: 'Save preset', primary: true, onClick: savePresetAction, disabled: busy !== '' || !pf }),
        Btn({ label: 'Delete preset', onClick: deletePresetAction, disabled: !!busy || !pf?.id || pf.id !== pf.savedId }),
        h('span', { className: 'ds-toolbar-gap' }),
        h(
          'select',
          { className: 'ds-select', 'aria-label': 'Apply preset to', value: applySlug, onChange: (e) => setApplySlug(e.target.value) },
          h('option', { value: '' }, 'Choose a design…'),
          systems.map((s) => h('option', { key: s.slug, value: s.slug, disabled: !!s.frozen }, s.slug + (s.frozen ? ' (frozen)' : ''))),
        ),
        Btn({ label: 'Apply → token.css', onClick: applyPresetAction, disabled: !!busy || !pf?.id || pf.id !== pf.savedId || !!pf.changed || !applySlug }),
      ),
      pf && h('span', { className: 'ds-hint' }, pf.changed ? 'Save this preset before applying it.' : 'Applying replaces css/token.css and copies saved logos.'),
    ),
  )

  // Both forms stay mounted so draft fields and native disclosure state
  // survive navigation. The host modal owns the only scrolling surface.
  return h('div', shell,
    navigation,
    h('div', { className: 'ds-pref-content', hidden: panel !== 'preferences' },
      visionCard, fallbackCard, captureCard, behaviorCard,
    ),
    presetsCard,
    panel === 'designs' ? h(AllDesignsView, { embedded: true }) : null,
    panel !== 'designs' && (panel === 'preferences' || Boolean(err || log || busy)) && h('div', { className: 'ds-pref-footer' },
      h('div', { className: 'ds-settings-banner', role: err ? 'alert' : 'status' },
        err ? Err({ text: err }) : log || busy ? Log({ text: busy || log })
          : panel === 'preferences' && h('span', { className: 'ds-hint' },
              dirty ? 'Unsaved changes' : saved ? 'Changes saved' : 'Up to date',
            ),
      ),
      panel === 'preferences' && Btn({
        label: saved && !dirty ? 'Saved' : 'Save changes', primary: true,
        onClick: saveConfig, disabled: !!busy || !dirty,
      }),
    ),
  )
}

// ================= all-designs settings section =================
function designWorkspace(s) {
  const root = String(s.root || '')
  if (/[\\/]temp_design_folder[\\/]*$/i.test(root)) {
    return { key: 'legacy', label: 'Legacy profile designs', path: root }
  }
  const project = root.replace(/[\\/]design-studio[\\/]*$/i, '') || root
  return { key: project.toLowerCase(), label: project, path: project }
}

function designWhen(value) {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

export function AllDesignsView(props) {
  const embedded = Boolean(props && props.embedded)
  const [all, setAll] = React.useState(null)
  const [err, setErr] = React.useState('')
  const [busy, setBusy] = React.useState('')
  const [log, setLog] = React.useState('')
  const [confirmSlug, setConfirmSlug] = React.useState('')
  const [query, setQuery] = React.useState('')
  const [filter, setFilter] = React.useState('all')

  async function refresh() {
    setErr('')
    const a = await call('studio.list', {})
    if (a.ok) setAll(Array.isArray(a.data) ? a.data : [])
    else setErr(a.error || 'list failed')
  }

  React.useEffect(() => {
    refresh().catch((e) => setErr(String((e && e.message) || e)))
  }, [])

  async function run(label, fn) {
    setBusy(label)
    setErr('')
    try {
      await fn()
    } catch (e) {
      setErr(String((e && e.message) || e))
    } finally {
      setBusy('')
    }
  }

  async function doOpen(s) {
    await run('opening preview…', async () => {
      const res = await call('studio.openPreview', { slug: s.slug })
      if (!res.ok) throw new Error(res.error || 'could not open preview')
      setLog('opened ' + s.slug + ' in the OS browser')
    })
  }

  async function doZip(s) {
    await run('zipping ' + s.slug + '…', async () => {
      const res = await call('studio.zip', { slug: s.slug })
      if (!res.ok) throw new Error(res.error || 'zip failed')
      setLog('zip ready for ' + s.slug + ' — ' + (res.data && res.data.files ? res.data.files + ' files' : 'written'))
      await refresh()
    })
  }

  async function doReveal(s) {
    await run('revealing zip…', async () => {
      const res = await call('studio.reveal', { slug: s.slug })
      if (!res.ok) throw new Error(res.error || 'reveal failed')
      setLog('revealed ' + s.slug + ' zip in the file manager')
      await refresh()
    })
  }

  async function doDelete(s) {
    if (confirmSlug !== s.slug) {
      setConfirmSlug(s.slug)
      return
    }
    setConfirmSlug('')
    await run('deleting ' + s.slug + '…', async () => {
      const res = await call('studio.delete', { slug: s.slug })
      if (!res.ok) throw new Error(res.error || 'delete failed')
      setLog('deleted ' + s.slug + ' — folder, zip, reviews and history removed')
      setAll((prev) => (Array.isArray(prev) ? prev.filter((item) => item.slug !== s.slug) : prev))
      await refresh()
    })
  }

  async function doSweep() {
    await run('sweeping orphaned designs…', async () => {
      const res = await call('studio.sweep', {})
      if (!res.ok) throw new Error(res.error || 'sweep failed')
      setLog(res.data.note + (res.data.swept.length ? ' — removed: ' + res.data.swept.join(', ') : ''))
      await refresh()
    })
  }

  const rows = Array.isArray(all) ? all : []
  const q = query.trim().toLowerCase()
  const visible = rows.filter((s) => {
    if (filter === 'frozen' && !s.frozen) return false
    if (filter === 'active' && (s.frozen || s.orphan)) return false
    if (filter === 'orphaned' && !s.orphan) return false
    if (!q) return true
    return [s.slug, s.root, s.sessionId].filter(Boolean).join(' ').toLowerCase().includes(q)
  })
  const groups = new Map()
  for (const s of visible) {
    const meta = designWorkspace(s)
    if (!groups.has(meta.key)) groups.set(meta.key, { meta, designs: [] })
    groups.get(meta.key).designs.push(s)
  }
  const groupList = Array.from(groups.values())
    .map((g) => ({ ...g, designs: g.designs.slice().sort((a, b) => String(a.slug).localeCompare(String(b.slug))) }))
    .sort((a, b) => {
      if (a.meta.key === 'legacy') return 1
      if (b.meta.key === 'legacy') return -1
      return a.meta.label.localeCompare(b.meta.label)
    })
  const frozen = rows.filter((s) => s.frozen).length
  const orphan = rows.filter((s) => s.orphan).length
  const workspaceCount = new Set(rows.map((s) => designWorkspace(s).key)).size

  return h(
    'div',
    { className: 'ds-all' + (embedded ? ' ds-all-embedded' : '') },
    embedded
      ? null
      : h(
          'div',
          { className: 'ds-all-hero' },
          h(
            'div',
            null,
            h('span', { className: 'ds-caps' }, 'Library'),
            h('h3', null, 'All designs'),
            h('p', { className: 'ds-hint' }, 'Every design across every workspace, grouped by project. Open, export, reveal or clean up without digging through chats.'),
          ),
          Btn({ label: busy || 'Refresh', icon: 'refresh', onClick: () => refresh(), disabled: busy !== '' }),
        ),
    h(
      'div',
      { className: 'ds-all-stats' },
      [['designs', rows.length], ['workspaces', workspaceCount], ['frozen', frozen], ['orphaned', orphan]].map(([label, value]) =>
        h('div', { key: label, className: 'ds-all-stat' }, h('b', null, String(value)), h('span', null, label)),
      ),
    ),
    h(
      'div',
      { className: 'ds-all-toolbar' },
      h('input', {
        className: 'ds-input',
        type: 'search',
        value: query,
        placeholder: 'Filter by design, workspace or chat…',
        'aria-label': 'Filter designs',
        onChange: (e) => setQuery(e.target.value),
      }),
      h(
        'div',
        { className: 'ds-segmented', role: 'group', 'aria-label': 'Filter designs' },
        [['all', 'All'], ['active', 'Active'], ['frozen', 'Frozen'], ['orphaned', 'Orphaned']].map(([key, label]) =>
          h(
            'button',
            {
              key,
              type: 'button',
              className: 'ds-seg' + (filter === key ? ' on' : ''),
              'aria-pressed': filter === key ? 'true' : 'false',
              onClick: () => setFilter(key),
            },
            label,
          ),
        ),
      ),
      h('span', { className: 'ds-toolbar-gap' }),
      Btn({ label: 'Refresh', icon: 'refresh', onClick: () => refresh(), disabled: busy !== '' }),
    ),
    h(Err, { text: err }),
    h(Log, { text: busy || log }),
    all === null
      ? h('div', { className: 'ds-all-empty' }, 'Loading designs…')
      : all.length === 0
        ? h('div', { className: 'ds-empty' }, 'No design systems yet. Create one from any conversation.')
        : groupList.length === 0
          ? h('div', { className: 'ds-empty' }, 'No designs match this filter.')
          : groupList.map((group) =>
              h(
                'section',
                { key: group.meta.key, className: 'ds-all-group' },
                h(
                  'div',
                  { className: 'ds-all-group-head' },
                  h(
                    'div',
                    null,
                    h('h4', null, group.meta.label),
                    group.meta.label !== group.meta.path ? h('p', { className: 'ds-hint' }, group.meta.path) : null,
                  ),
                  h(
                    'div',
                    { className: 'ds-all-group-badges' },
                    h('span', { className: 'ds-badge blue' }, group.designs.length + ' design' + (group.designs.length === 1 ? '' : 's')),
                    group.designs.some((s) => s.frozen) ? h('span', { className: 'ds-badge amber' }, group.designs.filter((s) => s.frozen).length + ' frozen') : null,
                  ),
                ),
                h(
                  'div',
                  { className: 'ds-all-list' },
                  group.designs.map((s) =>
                    h(
                      'article',
                      { key: s.slug, className: 'ds-all-card' + (s.frozen ? ' is-frozen' : '') },
                      h(
                        'div',
                        { className: 'ds-all-card-main' },
                        h('span', { className: 'ds-all-mark', 'aria-hidden': 'true' }, s.frozen ? h(Icon, { name: 'lock', size: 14 }) : String(s.slug || '?').slice(0, 1).toUpperCase()),
                        h(
                          'div',
                          { className: 'ds-all-copy' },
                          h('div', { className: 'ds-all-title' }, h('b', null, s.slug), s.orphan ? h('span', { className: 'ds-badge amber' }, 'orphaned') : null, s.frozen ? h('span', { className: 'ds-badge amber' }, 'frozen') : null),
                          h('p', { className: 'ds-hint' }, s.count + ' file' + (s.count === 1 ? '' : 's') + (s.stamp && s.stamp.at ? ' · modified ' + designWhen(s.stamp.at) : '') + (s.createdAt ? ' · created ' + designWhen(s.createdAt) : '')),
                          h('p', { className: 'ds-all-zip' }, s.zip && s.zip.exists ? (s.zip.at ? 'ZIP · ' + designWhen(s.zip.at) + (s.zip.bytes ? ' · ' + Math.round(s.zip.bytes / 1024) + ' KB' : '') : 'ZIP · generated (date unavailable)') : 'ZIP · not generated yet'),
                          s.freeze && s.freeze.implementation ? h('p', { className: 'ds-all-implementation' }, '→ ' + s.freeze.implementation) : null,
                        ),
                      ),
                      h(
                        'div',
                        { className: 'ds-all-actions' },
                        confirmSlug === s.slug
                          ? h(
                              'span',
                              { className: 'ds-all-confirm' },
                              h('span', null, 'Delete this design?'),
                              Btn({ label: 'Cancel', onClick: () => setConfirmSlug(''), disabled: busy !== '' }),
                              Btn({ label: 'Delete', primary: true, onClick: () => doDelete(s), disabled: busy !== '' }),
                            )
                          : h(
                              'span',
                              { className: 'ds-all-action-row' },
                              Btn({ label: 'Preview', icon: 'external', onClick: () => doOpen(s), disabled: busy !== '' || s.hasPreview === false, title: 'Open the live preview in the OS browser' }),
                              Btn({ label: 'Zip', icon: 'archive', onClick: () => doZip(s), disabled: busy !== '' }),
                              Btn({ label: 'Show in folder', icon: 'folder', onClick: () => doReveal(s), disabled: busy !== '', title: 'Zip if needed, then reveal it in Explorer/Finder/file manager' }),
                              Btn({ label: 'Delete', icon: 'trash', variant: 'danger', onClick: () => doDelete(s), disabled: busy !== '' || !!s.frozen, title: s.frozen ? 'Thaw this design before deleting it' : 'Delete this design and its local artifacts' }),
                            ),
                      ),
                    ),
                  ),
                ),
              ),
            ),
    h(
      'div',
      { className: 'ds-all-footer' },
      h('div', null, h('b', null, 'Orphan cleanup'), h('p', { className: 'ds-hint' }, 'Sweep only deletes designs whose creating chat is gone, and only when auto-delete is enabled in Design Studio → Behavior. Default is off.')),
      Btn({ label: 'Sweep orphans', icon: 'trash', onClick: doSweep, disabled: busy !== '' }),
    ),
  )
}
