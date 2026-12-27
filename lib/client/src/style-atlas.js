import { Btn, Err, Log } from './primitives.js'
import { call } from './api.js'

const STYLE_BATCH = 12
const FONT_MODES = [
  ['auto', 'Auto'],
  ['serif', 'Serif'],
  ['sans', 'Sans'],
  ['mono', 'Mono'],
]

function swatch(style, key) {
  const vars = style.vars || {}
  return vars[key] || vars['--panel'] || '#888888'
}

export function StyleAtlas({ slug, frozen, sessionId, scope, pageId, pageName, onPreview, onTour, onChanged, onCreated }) {
  const [data, setData] = React.useState(null)
  const [query, setQuery] = React.useState('')
  const [category, setCategory] = React.useState('all')
  const [status, setStatus] = React.useState('active')
  const [fontMode, setFontMode] = React.useState('auto')
  const [busy, setBusy] = React.useState('')
  const [err, setErr] = React.useState('')
  const [log, setLog] = React.useState('')
  const [confirmId, setConfirmId] = React.useState('')
  const [confirmDelete, setConfirmDelete] = React.useState('')
  const [saveName, setSaveName] = React.useState('')
  const [saveDesc, setSaveDesc] = React.useState('')
  const [lastApply, setLastApply] = React.useState(null)

  const pending = React.useRef(null)
  const [loading, setLoading] = React.useState(false)
  const [limit, setLimit] = React.useState(STYLE_BATCH)

  async function refresh(mode = fontMode) {
    pending.current?.abort()
    const controller = new AbortController()
    pending.current = controller
    setLoading(true)
    setErr('')
    const res = await call('studio.styles.list', { fontMode: mode }, controller.signal)
    if (controller.signal.aborted) return
    setLoading(false)
    if (!res.ok) {
      setErr(res.error || 'Could not load the style atlas')
      return
    }
    // A failed or superseded request must never relabel the current swatches.
    setFontMode(mode)
    setData(res.data)
  }

  React.useEffect(() => {
    refresh()
    return () => pending.current?.abort()
  }, [slug])

  React.useEffect(() => {
    setConfirmId('')
    setConfirmDelete('')
  }, [slug, pageId, scope, fontMode, category, query, status])

  async function applyStyle(style) {
    if (confirmId !== style.id) {
      setConfirmId(style.id)
      setLog('')
      return
    }
    setConfirmId('')
    setBusy('applying ' + style.name + '…')
    setErr('')
    try {
      const res = await call('studio.styles.apply', { slug, styleId: style.id, fontMode, scope: scope || 'design', pageId })
      if (!res.ok) {
        setErr(res.error || 'apply failed')
        return
      }
      setLog('applied ' + style.name + ' — ' + (res.data && res.data.tokenCss ? res.data.tokenCss : 'token.css') + ' updated' + (scope === 'page' ? ' for ' + (pageName || pageId || 'this page') : ' for the whole design'))
      if (res.data && res.data.beforeSnapshot) {
        setLastApply({ name: style.name, snapshotId: res.data.beforeSnapshot })
      }
      if (typeof onChanged === 'function') await onChanged()
    } catch (e) {
      setErr(String((e && e.message) || e))
    } finally {
      setBusy('')
    }
  }

  async function undoApply() {
    if (!lastApply || !lastApply.snapshotId) return
    setBusy('undoing style apply…')
    setErr('')
    try {
      const res = await call('studio.history.restore', { slug, snapshotId: lastApply.snapshotId })
      if (!res.ok) {
        setErr(res.error || 'undo failed')
        return
      }
      setLog('reverted style ' + lastApply.name)
      setLastApply(null)
      if (typeof onChanged === 'function') await onChanged()
    } catch (e) {
      setErr(String((e && e.message) || e))
    } finally {
      setBusy('')
    }
  }

  async function createStyle(style) {
    setBusy('creating from ' + style.name + '…')
    setErr('')
    try {
      const res = await call('studio.styles.create', { styleId: style.id, fontMode, sessionId })
      if (!res.ok) {
        setErr(res.error || 'create failed')
        return
      }
      setLog('created ' + res.data.slug + ' from ' + style.name)
      if (typeof onCreated === 'function') await onCreated(res.data.slug)
    } catch (e) {
      setErr(String((e && e.message) || e))
    } finally {
      setBusy('')
    }
  }

  async function saveCurrent() {
    const name = saveName.trim()
    if (!name) {
      setErr('give the style a name first')
      return
    }
    setBusy('saving current style…')
    setErr('')
    try {
      const res = await call('studio.styles.save', { slug, name, description: saveDesc })
      if (!res.ok) {
        setErr(res.error || 'save failed')
        return
      }
      setLog('saved custom style ' + res.data.style.id)
      setSaveName('')
      setSaveDesc('')
      await refresh()
    } catch (e) {
      setErr(String((e && e.message) || e))
    } finally {
      setBusy('')
    }
  }

  async function deleteCustom(style) {
    if (confirmDelete !== style.id) {
      setConfirmDelete(style.id)
      return
    }
    setConfirmDelete('')
    setBusy('deleting ' + style.name + '…')
    setErr('')
    try {
      const res = await call('studio.styles.delete', { styleId: style.id })
      if (!res.ok) {
        setErr(res.error || 'delete failed')
        return
      }
      setLog('deleted custom style ' + style.id)
      await refresh()
    } catch (e) {
      setErr(String((e && e.message) || e))
    } finally {
      setBusy('')
    }
  }

  function randomStyle() {
    const list = (data && data.styles ? data.styles : []).filter((s) => !s.status || s.status !== 'deprecated')
    if (!list.length) return
    const pick = list[Math.floor(Math.random() * list.length)]
    if (typeof onPreview === 'function') onPreview(Object.assign({}, pick, { fontMode }), list)
  }

  const locked = !!busy || loading
  const styles = data && Array.isArray(data.styles) ? data.styles : []
  const categories = ['all'].concat(Array.from(new Set(styles.map((s) => s.category).filter(Boolean))))
  const q = query.trim().toLowerCase()
  const filtered = styles.filter((s) => {
    if (category !== 'all' && s.category !== category) return false
    if (status !== 'all' && (s.status || 'active') !== status) return false
    if (!q) return true
    return [s.id, s.name, s.zh, s.tag, s.category, s.description].join(' ').toLowerCase().includes(q)
  })

  function renderStyleCard(style) {
    return h(
      'div',
      { key: style.id, className: 'ds-style-card' },
      h(
        'div',
        { className: 'ds-style-swatches' },
        h('i', { style: { background: swatch(style, '--bg') } }),
        h('i', { style: { background: swatch(style, '--panel-2') } }),
        h('i', { style: { background: swatch(style, '--gold') } }),
        h('i', { style: { background: swatch(style, '--gold-soft') } }),
      ),
      h(
        'div',
        {
          className: 'ds-style-sample',
          style: {
            background: swatch(style, '--bg'),
            color: swatch(style, '--text'),
            borderColor: swatch(style, '--border'),
            fontFamily: swatch(style, '--font-body'),
            borderRadius: swatch(style, '--radius'),
          },
        },
        h('span', { className: 'ds-style-sample-title' }, 'Aa'),
        h('span', { className: 'ds-style-sample-chip', style: { background: swatch(style, '--gold'), color: swatch(style, '--bg') } }, 'Action'),
        h('span', { className: 'ds-style-sample-chip ghost', style: { borderColor: swatch(style, '--border') } }, 'Chip'),
      ),
      h(
        'div',
        { className: 'ds-style-head' },
        h('b', { title: style.zh || style.name }, style.name),

        style.source === 'custom' || style.status === 'deprecated'
          ? h('span', { className: 'ds-badge ' + (style.status === 'deprecated' ? 'amber' : 'blue') }, style.source === 'custom' ? 'custom' : style.status)
          : null,
      ),
      style.source === 'custom' && style.description ? h('p', { className: 'ds-style-tag' }, style.description) : null,
      h(
        'div',
        { className: 'ds-style-meta' },
        h('span', { title: [style.tag, style.complexity].filter(Boolean).join(' · ') },
          [style.category, style.theme?.font, style.theme?.radius != null ? style.theme.radius + 'px radius' : ''].filter(Boolean).join(' · ')),
      ),
      h(
        'div',
        { className: 'ds-style-actions' },
        Btn({
          label: 'Try',
          icon: 'eye',
          onClick: () => {
            if (typeof onPreview === 'function') onPreview(Object.assign({}, style, { fontMode }), filtered)
          },
          disabled: locked,
        }),
        Btn({
          label: confirmId === style.id ? 'Confirm apply?' : 'Apply',
          onClick: () => applyStyle(style),
          disabled: locked || frozen,
        }),
        Btn({ label: 'New', icon: 'plus', onClick: () => createStyle(style), disabled: locked || frozen }),
        style.source === 'custom'
          ? Btn({ label: confirmDelete === style.id ? 'Confirm delete?' : 'Delete', onClick: () => deleteCustom(style), disabled: locked || frozen })
          : null,
      ),
    )
  }

  return h(
    'div',
    { className: 'ds-panel ds-styles', 'aria-busy': locked },
    h(
      'div',
      { className: 'ds-panel-head' },
      h('span', { className: 'ds-caps' }, 'Style atlas'),
      h('span', { className: 'ds-hint' }, data ? data.count + ' looks · ' + (data.attribution ? data.attribution.license : 'MIT') : '—'),
      h('span', { className: 'ds-toolbar-gap' }),
      Btn({ label: 'Try them now', icon: 'sparkle', title: 'Preview the filtered styles on this design', disabled: locked || !filtered.length || typeof onTour !== 'function' || frozen, onClick: () => onTour(filtered) }),
      Btn({ label: 'Random style', onClick: randomStyle, disabled: locked || !styles.length }),
      Btn({ label: 'Refresh', icon: 'refresh', onClick: () => refresh(), disabled: locked }),
    ),
    Err({ text: err }),
    Log({ text: busy || log }),
    frozen ? h('div', { className: 'ds-vision-note' }, 'Design frozen — style Apply/New/Save/Delete and the style tour are disabled until it is thawed.') : null,
    lastApply && lastApply.snapshotId
      ? h(
          'div',
          { className: 'ds-style-apply-notice' },
          h('span', null, 'Applied ' + lastApply.name + ' — snapshot saved.'),
          h('span', { className: 'ds-toolbar-gap' }),
          Btn({ label: 'Undo apply', icon: 'undo', onClick: undoApply, disabled: locked }),
        )
      : null,
    h(
      'div',
      { className: 'ds-style-tools' },
      h('input', {
        className: 'ds-input',
        'aria-label': 'Search styles, colors or products',
        placeholder: 'Search styles, colors, products…',
        value: query,
        onChange: (e) => { setLimit(STYLE_BATCH); setQuery(e.target.value) },
      }),
      h(
        'select',
        { className: 'ds-select', 'aria-label': 'Style category', value: category, onChange: (e) => { setLimit(STYLE_BATCH); setCategory(e.target.value) } },
        categories.map((c) => h('option', { key: c, value: c }, c === 'all' ? 'All categories' : c)),
      ),
      h(
        'select',
        { className: 'ds-select', 'aria-label': 'Style status', value: status, onChange: (e) => { setLimit(STYLE_BATCH); setStatus(e.target.value) } },
        h('option', { value: 'active' }, 'Recommended'),
        h('option', { value: 'supplemental' }, 'Supplementary'),
        h('option', { value: 'deprecated' }, 'Deprecated'),
        h('option', { value: 'all' }, 'All statuses'),
      ),
      h(
        'div',
        { className: 'ds-segmented', role: 'group', 'aria-label': 'Font mood' },
        FONT_MODES.map(([key, label]) =>
          h(
            'button',
            {
              key,
              type: 'button',
              className: 'ds-seg' + (fontMode === key ? ' on' : ''),
              'aria-pressed': fontMode === key ? 'true' : 'false',
              onClick: () => refresh(key),
              disabled: !!busy,
            },
            label,
          ),
        ),
      ),
    ),
    h('details', { className: 'ds-style-save-panel' },
      h('summary', null, 'Save current style'),
      h(
        'div',
        { className: 'ds-style-save' },
        h('input', { className: 'ds-input', 'aria-label': 'Name for the custom style', placeholder: 'Save current token.css as…', value: saveName, onChange: (e) => setSaveName(e.target.value) }),
        h('input', { className: 'ds-input', 'aria-label': 'Description for the custom style', placeholder: 'Description (optional)', value: saveDesc, onChange: (e) => setSaveDesc(e.target.value) }),
        Btn({ label: 'Save current', icon: 'save', onClick: saveCurrent, disabled: locked || !saveName.trim() || frozen }),
      ),
    ),
    data === null
      ? (err ? null : h('div', { className: 'ds-hint' }, 'loading style atlas…'))
      : filtered.length === 0
        ? h('div', { className: 'ds-empty' }, 'No styles match those filters.')
        : h(
            'div',
            { className: 'ds-style-grid' },
            filtered.slice(0, limit).map(renderStyleCard),
          ),
    filtered.length > limit
      ? h('div', { className: 'ds-style-more' },
          h('span', { className: 'ds-hint' }, limit + ' of ' + filtered.length + ' styles'),
          Btn({ label: 'Show more styles', onClick: () => setLimit(n => n + STYLE_BATCH) }),
        )
      : null,
    data && data.attribution
      ? h(
          'p',
          { className: 'ds-hint ds-style-attribution' },
          'Style data adapted with attribution from ',
          h('a', { href: data.attribution.repository, target: '_blank', rel: 'noopener noreferrer' }, data.attribution.project),
          ' (MIT), originally from ',
          h('a', { href: data.attribution.upstream, target: '_blank', rel: 'noopener noreferrer' }, 'ui-ux-pro-max-skill'),
          '. Design Studio is independent and does not require that project.',
        )
      : null,
  )
}
