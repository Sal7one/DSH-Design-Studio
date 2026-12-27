import { call } from './api.js'
import { Btn, Err, Log, Icon } from './primitives.js'
import { formatCycle } from './motion.js'

// Keep cards lightweight. Only the details viewer mounts a live panel.
// The list API carries resolved panel metrics, whereas templates.get returns
// the raw manifest (device ID and an array of pages), plus a prompt and URL.
function previewUrl(pack) {
  return pack.previewUrl || '/design-studio/__templates/' + encodeURIComponent(pack.id) + '/html/index.html'
}
function slugify(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48)
}

function seedSlug(id) {
  return slugify(String(id) + '-' + (Math.floor(Math.random() * 900) + 100))
}

function Swatches({ palette }) {
  const colors = (palette && palette.colors) || {}
  const order = [
    ['bg', 'background'],
    ['panel', 'panel'],
    ['accent', 'accent'],
    ['text', 'text'],
  ]
  return h(
    'div',
    { className: 'ds-tpl-swatches' },
    order.map(([key, label]) =>
      h('i', {
        key,
        title: label + ' ' + String(colors[key] || ''),
        style: { background: String(colors[key] || '#000000') },
      }),
    ),
    h('span', { className: 'ds-tpl-palette' }, (palette && palette.name) || 'Custom'),
  )
}

// One pack in full: the real screen (scaled), palette, motion and prompt, so the
// kit can be explored without creating a design from every pack.
export function TemplateDetail({ detail, onClose, onPrev, onNext, onUse, slug, onSlug, locked }) {
  const pack = (detail && detail.pack) || {}
  const device = pack.device || {}
  const panelW = Number(device.w) || 466
  const panelH = Number(device.h) || 466
  // The outer stage is a constant box; only the screen inside it changes size, so
  // stepping through packs never reflows (and never "shakes") the dialog.
  const stageRef = React.useRef(null)
  React.useEffect(() => {
    const stage = stageRef.current
    if (!stage) return
    function fit() {
      const scale = Math.min(stage.clientWidth / panelW, stage.clientHeight / panelH, 1)
      stage.style.setProperty('--panel-scale', String(scale))
    }
    fit()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(fit)
    observer.observe(stage)
    return () => observer.disconnect()
  }, [panelW, panelH])

  React.useEffect(function () {
    function onKey(event) {
      const tag = (event.target && event.target.tagName) || ''
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
        event.preventDefault()
        if (typeof onNext === 'function') onNext()
      } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
        event.preventDefault()
        if (typeof onPrev === 'function') onPrev()
      } else if (event.key === 'Escape') {
        event.preventDefault()
        if (typeof onClose === 'function') onClose()
      }
    }
    if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return undefined
    window.addEventListener('keydown', onKey)
    return function () { window.removeEventListener('keydown', onKey) }
  }, [pack.id])
  const rows = [
    ['Archetype', String(pack.archetype || 'screen')],
    ['Panel', (device.label || 'panel') + (device.w ? ' · ' + panelW + ' × ' + panelH + (device.round ? ' round' : ' wide') : '')],
    ['Pages', String(pack.pages || 1)],
    ['Motion', (pack.motion || []).map((cycle) => cycle.name + ' ' + formatCycle(cycle.ms) + (cycle.loops ? ' loop' : '')).join(' · ') || 'static'],
    ['Deck', pack.source && pack.source.deck ? pack.source.deck + ' · concept ' + pack.source.concept : 'hand-built'],
  ]
  return h(
    'div',
    { className: 'ds-modal-backdrop', onClick: (e) => { if (e.target === e.currentTarget) onClose() } },
    h(
      'div',
      { className: 'ds-modal ds-tpl-detail', role: 'dialog', 'aria-label': 'Template details: ' + String(pack.name || '') },
      h(
        'div',
        { className: 'ds-tpl-detail-head' },
        h('div', null,
          h('h3', null, String(pack.name || '')),
          h('span', { className: 'ds-hint' }, (device.label || 'panel') + (device.w ? ' · ' + panelW + ' × ' + panelH : '')),
        ),
        h('span', { className: 'ds-toolbar-gap' }),
        Btn({ label: '', icon: 'chevronLeft', ariaLabel: 'Previous pack', onClick: onPrev, title: 'Previous pack (←)' }),
        Btn({ label: '', icon: 'chevronRight', ariaLabel: 'Next pack', onClick: onNext, title: 'Next pack (→)' }),
        h('span', { className: 'ds-hint' }, '← → to browse · Esc closes'),
        Btn({ label: 'Open screen ↗', onClick: () => { if (pack.previewUrl) window.open(pack.previewUrl, '_blank', 'noopener') } }),
        Btn({ label: 'Close', onClick: onClose }),
      ),
      h(
        'div',
        { className: 'ds-tpl-detail-body' },
        h(
          'div',
          { className: 'ds-tpl-stage', ref: stageRef },
          h(
            'div',
            {
              className: 'ds-tpl-screen',
              style: {
                width: panelW + 'px',
                height: panelH + 'px',
                transform: 'scale(var(--panel-scale, 1))',
                borderRadius: device.round ? '50%' : '8px',
              },
            },
            pack.previewUrl
              ? h('iframe', {
                  src: pack.previewUrl,
                  title: String(pack.name || '') + ' at native size',
                  scrolling: 'no',
                  style: { width: panelW + 'px', height: panelH + 'px', border: 0, borderRadius: device.round ? '50%' : '6px' },
                })
              : null,
          ),
        ),
        h(
          'div',
          { className: 'ds-tpl-detail-info' },
          h('p', { className: 'ds-tpl-detail-lede' }, String(pack.tagline || '')),
          pack.description ? h('p', { className: 'ds-hint' }, String(pack.description)) : null,
          h('div', { className: 'ds-tpl-detail-rows' },
            rows.map(([key, value]) => h('div', { key, className: 'ds-tpl-detail-row' },
              h('span', null, key),
              h('b', null, value || '—'),
            )),
          ),
          h('div', { className: 'ds-tpl-detail-palette' },
            h('span', { className: 'ds-hint' }, 'Palette'),
            Swatches({ palette: pack.palette }),
          ),
          h('div', { className: 'ds-tpl-tags' },
            (pack.tags || []).map((tag) => h('span', { key: tag, className: 'ds-tpl-tag' }, tag)),
          ),
          h('div', { className: 'ds-tpl-detail-actions' },
            h('input', {
              className: 'ds-input ds-tpl-slug',
              value: slug || '',
              placeholder: 'slug',
              'aria-label': 'slug for the new design',
              disabled: locked,
              onChange: (e) => onSlug(e.target.value),
            }),
            Btn({ label: locked ? 'Creating…' : 'Use template', primary: true, onClick: onUse, disabled: locked }),
          ),
          detail.error ? h('div', { className: 'ds-hint' }, detail.error) : null,
          h('div', { className: 'ds-tpl-detail-prompt' },
            h('span', { className: 'ds-hint' }, detail.loading ? 'reading the prompt pack…' : 'Prompt pack'),
            h('pre', { className: 'ds-prompt-text' }, detail.prompt || (detail.loading ? '' : '(this pack ships no prompt.md)')),
          ),
        ),
      ),
    ),
  )
}

export function TemplatesView({ sessionId, busy, onCreated, deviceId }) {
  const [packs, setPacks] = React.useState(null)
  const [err, setErr] = React.useState('')
  const [log, setLog] = React.useState('')
  const [slugs, setSlugs] = React.useState({})
  const [creating, setCreating] = React.useState('')
  const [prompt, setPrompt] = React.useState(null)
  // Full preview of one pack without creating a design from it.
  const [detail, setDetail] = React.useState(null)
  const [copied, setCopied] = React.useState('')
  // Packs are drawn for one panel. Default to the selected design's panel; the
  // toggle reveals packs for every display in the kit.
  const [scope, setScope] = React.useState('panel')
  const [loading, setLoading] = React.useState(false)

  React.useEffect(() => {
    const controller = new AbortController()
    reload(call('studio.templates.list', {}, controller.signal), controller.signal)
    return () => controller.abort()
  }, [])

  async function reload(request = call('studio.templates.list'), signal) {
    setErr('')
    setLog('')
    setLoading(true)
    const res = await request
    if (signal?.aborted) return
    setLoading(false)
    if (!res.ok || !Array.isArray(res.data?.templates)) {
      setErr(res.error || 'Could not load templates')
      setPacks(previous => previous || [])
      return
    }
    // Keep the grid and edited slugs in place while refreshing.
    const list = res.data.templates.map(pack => ({ ...pack, previewUrl: previewUrl(pack) }))
    const seed = Object.fromEntries(list.map(pack => [pack.id, seedSlug(pack.id)]))
    setSlugs(previous => ({ ...seed, ...previous }))
    setPacks(list)
  }

  async function openPrompt(pack) {
    const pending = { id: pack.id, name: pack.name, text: null, loading: true, error: '' }
    setPrompt(pending)
    const res = await call('studio.templates.get', { template: pack.id })
    setPrompt(current => current !== pending ? current : {
      ...pending,
      text: res.ok ? String((res.data && res.data.prompt) || '') : '',
      loading: false,
      error: res.ok ? '' : res.error || 'could not read the prompt',
    })
  }

  async function openDetail(pack) {
    const pending = { pack, loading: true, prompt: '', error: '' }
    setDetail(pending)
    const res = await call('studio.templates.get', { template: pack.id })
    const data = (res && res.data) || {}
    setDetail(current => current !== pending ? current : {
      pack,
      loading: false,
      prompt: String(data.prompt || ''),
      error: res && res.ok ? '' : String((res && res.error) || 'could not read the pack'),
    })
  }

  function stepDetail(delta) {
    if (!detail || !scoped.length) return
    const index = scoped.findIndex(pack => pack.id === detail.pack.id)
    const next = (index + delta + scoped.length) % scoped.length
    openDetail(scoped[next]).catch(function () {})
  }

  async function copyPrompt() {
    if (!prompt || !prompt.text) return
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(prompt.text)
        setCopied('Prompt copied')
        window.setTimeout(() => setCopied(''), 1600)
        return
      }
      setCopied('clipboard unavailable — select the text')
    } catch (_) {
      setCopied('copy failed')
    }
  }

  async function useTemplate(pack) {
    if (locked) return
    const slug = slugify(slugs[pack.id] || '')
    if (!slug) {
      setErr('pick a slug for the new design first')
      return
    }
    setCreating(pack.id)
    setErr('')
    setLog('')
    try {
      const args = { slug, template: pack.id }
      if (sessionId) args.sessionId = sessionId
      const res = await call('studio.templates.create', args)
      if (!res.ok) {
        setErr(res.error || 'template create failed')
        return
      }
      const createdSlug = String((res.data && res.data.slug) || slug)
      setLog('created ' + createdSlug + ' from ' + pack.name)
      if (typeof onCreated === 'function') {
        await onCreated(createdSlug)
      }
    } catch (e) {
      setErr(String((e && e.message) || e))
    } finally {
      setCreating('')
    }
  }

  const all = packs || []
  const DetailSlug = (pack) => (pack && slugs ? slugs[pack.id] : '')
  const matching = deviceId ? all.filter((pack) => pack.device && pack.device.id === deviceId) : all
  const scoped = scope === 'panel' && deviceId && matching.length ? matching : all
  const groups = groupByPanel(scoped)
  const locked = creating !== '' || Boolean(busy)

  function card(pack) {
    const colors = (pack.palette && pack.palette.colors) || {}
    const device = pack.device || {}
    const dw = Number(device.w) || 466
    const dh = Number(device.h) || 466
    const round = Boolean(device.round)
    const thumbScale = Math.min(204 / dw, 128 / dh, 1)
    const other = Boolean(deviceId && device.id && device.id !== deviceId)
    return h(
      'article',
      { key: pack.id, className: 'ds-tpl-card' + (other ? ' is-other' : '') },
      h('button', {
        type: 'button', className: 'ds-tpl-frame', 'aria-label': 'Preview ' + pack.name,
        onClick: () => openDetail(pack),
      },
        h('span', {
          className: 'ds-tpl-shot' + (round ? '' : ' is-wide'),
          style: {
            width: Math.round(dw * thumbScale) + 'px',
            height: Math.round(dh * thumbScale) + 'px',
            borderRadius: round ? '50%' : '6px',
            background: colors.bg || '#05070a',
            color: colors.accent || '#ffbe24',
          },
        }, h(Icon, {
          name: ({ clock: 'motion', character: 'user', menu: 'grid', media: 'play', sensor: 'target', rows: 'fileText', ring: 'motion', halo: 'eye', bars: 'sliders', lanes: 'grid' })[pack.archetype] || 'sparkle',
          size: round ? 38 : 28,
        })),
      ),
      h('div', { className: 'ds-tpl-body' },
        h('div', { className: 'ds-tpl-head' },
          h('button', {
            type: 'button',
            className: 'ds-tpl-name',
            title: 'Open the details viewer',
            onClick: () => { openDetail(pack).catch(function () {}) },
          }, pack.name),
          h('span', { className: 'ds-tpl-arch' }, pack.archetype),
        ),
        h('p', { className: 'ds-tpl-tagline' }, pack.tagline),
        Swatches({ palette: pack.palette }),
        h('div', { className: 'ds-tpl-actions' },
          Btn({ label: 'Details', onClick: () => openDetail(pack), title: 'Preview the panel and its motion' }),
          Btn({ label: 'Prompt pack', onClick: () => openPrompt(pack), disabled: locked }),
          h('a', {
            className: 'ds-tpl-open',
            href: pack.previewUrl,
            target: '_blank',
            rel: 'noreferrer',
            'aria-label': 'Open ' + pack.name + ' at native size',
            title: 'Open screen in a new tab',
          }, h(Icon, { name: 'external', size: 16 })),
        ),
        h('div', { className: 'ds-tpl-create' },
          h('input', {
            className: 'ds-input ds-tpl-slug',
            value: slugs[pack.id] || '',
            placeholder: 'slug',
            'aria-label': 'slug for the new design',
            disabled: locked,
            onChange: (e) => setSlugs(Object.assign({}, slugs, { [pack.id]: e.target.value })),
          }),
          Btn({
            label: creating === pack.id ? 'Creating…' : 'Use template',
            primary: true,
            onClick: () => useTemplate(pack),
            disabled: locked,
          }),
        ),
      ),
    )
  }

  function groupView(group) {
    return h(
      'section',
      { key: group.id, className: 'ds-tpl-group' },
      h('div', { className: 'ds-tpl-group-head' },
        h('b', null, group.label),
        group.w
          ? h('span', { className: 'ds-tpl-group-size' }, group.w + ' × ' + group.h + (group.round ? ' round' : ' wide'))
          : null,
        h('span', { className: 'ds-hint' },
          group.packs.length + (group.packs.length === 1 ? ' pack' : ' packs') +
            (group.id === deviceId ? ' · fits this design' : '')),
      ),
      h('div', { className: 'ds-tpl-grid' }, group.packs.map(card)),
    )
  }

  function gallery() {
    if (packs === null) {
      return h('div', { className: 'ds-tpl-loading' }, h('span', { className: 'ds-spinner' }), 'loading the template kit…')
    }
    if (all.length === 0) {
      return h('div', { className: 'ds-tpl-empty' },
        h('b', null, 'No template packs found.'),
        h('span', { className: 'ds-hint' },
          'The kit lives in the plugin package under lib/data/templates/. Create a blank design instead; ',
          'a template is only a finished starting point, not a requirement.'))
    }
    if (deviceId && scope === 'panel' && matching.length === 0) {
      return h('div', { className: 'ds-tpl-empty' },
        h('b', null, 'No packs for this panel yet.'),
        h('span', { className: 'ds-hint' }, 'The kit has packs for other panels.'),
        Btn({ label: 'Show all packs (' + all.length + ')', onClick: () => setScope('all') }))
    }
    return h('div', { className: 'ds-tpl-groups' }, groups.map(groupView))
  }

  return h(
    'div',
    { className: 'ds-templates' },
    h(
      'div',
      { className: 'ds-templates-head' },
      h('div', null,
        h('h3', null, 'Template kit'),
        h('p', { className: 'ds-hint' },
          h('a', { href: '/design-studio/__gallery', target: '_blank', rel: 'noreferrer' }, 'Open live gallery ↗')),
      ),
      h('div', { className: 'ds-templates-actions' },
        deviceId
          ? h('div', { className: 'ds-tpl-scope', role: 'group', 'aria-label': 'Template panel scope' },
              h('button', { type: 'button', className: 'ds-seg' + (scope === 'panel' ? ' on' : ''), 'aria-pressed': scope === 'panel' ? 'true' : 'false', onClick: () => setScope('panel') }, 'This panel (' + matching.length + ')'),
              h('button', { type: 'button', className: 'ds-seg' + (scope === 'all' ? ' on' : ''), 'aria-pressed': scope === 'all' ? 'true' : 'false', onClick: () => setScope('all') }, 'All packs (' + all.length + ')'),
            )
          : null,
        Btn({ label: 'Reload', icon: 'refresh', disabled: loading || locked || packs === null, onClick: () => reload() }),
      ),
    ),
    Err({ text: err }),
    Log({ text: log }),
    gallery(),
    detail
      ? h(TemplateDetail, {
          detail,
          onClose: () => setDetail(null),
          onPrev: () => stepDetail(-1),
          onNext: () => stepDetail(1),
          onUse: () => useTemplate(detail.pack),
          slug: (DetailSlug(detail.pack) || ''),
          onSlug: (value) => setSlugs(Object.assign({}, slugs, { [detail.pack.id]: value })),
          locked,
        })
      : null,
    prompt
      ? h(
          'div',
          { className: 'ds-modal-backdrop', onClick: (e) => { if (e.target === e.currentTarget) setPrompt(null) } },
          h(
            'div',
            { className: 'ds-modal ds-prompt-modal' },
            h('div', { className: 'ds-modal-title' },
              h('span', null, 'Prompt pack · ' + prompt.name),
              h('span', { className: 'ds-hint' }, copied || 'copy it into any coding agent'),
              h('span', { className: 'ds-toolbar-gap' }),
              Btn({ label: 'Copy', onClick: copyPrompt, disabled: prompt.loading || !prompt.text }),
              Btn({ label: 'Close', onClick: () => setPrompt(null) }),
            ),
            Err({ text: prompt.error || '' }),
            prompt.loading
              ? h('div', { className: 'ds-tpl-loading' }, h('span', { className: 'ds-spinner' }), 'reading the pack…')
              : h('pre', { className: 'ds-prompt-text' }, prompt.text || '(this pack ships no prompt.md)'),
          ),
        )
      : null,
  )
}

// Order panels the way the kit documents them: the 466 Neo, then the 240 round
// panel, then the 256x64 wide OLED. Unknown devices go last, alphabetically.
const PANEL_ORDER = ['esp32-466', 'esp32-240', 'pi-oled-256x64']

function groupByPanel(packs) {
  const groups = []
  for (const pack of packs) {
    const id = (pack.device && pack.device.id) || 'panel'
    let group = groups.find((entry) => entry.id === id)
    if (!group) {
      const info = pack.device || {}
      group = { id, label: info.label || id, w: info.w, h: info.h, round: Boolean(info.round), packs: [] }
      groups.push(group)
    }
    group.packs.push(pack)
  }
  groups.sort((a, b) => {
    const ai = PANEL_ORDER.indexOf(a.id)
    const bi = PANEL_ORDER.indexOf(b.id)
    return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi) || a.id.localeCompare(b.id)
  })
  for (const group of groups) group.packs.sort((a, b) => String(a.name).localeCompare(String(b.name)))
  return groups
}
