import { Btn, Err, Icon, readAsDataUrl } from './primitives.js'
import { call } from './api.js'

function assetUrl(slug, asset) {
  const rel = String(asset.path || '').split('/').map(encodeURIComponent).join('/')
  return '/design-studio/' + encodeURIComponent(slug) + '/' + rel + '?v=' + String(asset.hash || '').slice(0, 12)
}

function formatBytes(bytes) {
  if (typeof bytes !== 'number' || bytes < 0) return '—'
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'
  return (bytes / (1024 * 1024)).toFixed(2) + ' MB'
}

function escapeAttr(value) {
  return String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function htmlSnippet(asset) {
  const alt = escapeAttr(asset.alt || asset.name || '')
  const src = escapeAttr('../' + String(asset.path || ''))
  return '<img src="' + src + '" alt="' + alt + '" loading="lazy">'
}

export function AssetsModal({ slug, frozen, onClose, embedded, onAssets }) {
  const [assets, setAssets] = React.useState(null)
  const [err, setErr] = React.useState('')
  const [busy, setBusy] = React.useState('')
  const [copied, setCopied] = React.useState('')
  const [selected, setSelected] = React.useState(null)
  const [confirmPath, setConfirmPath] = React.useState('')
  const [drag, setDrag] = React.useState(false)
  const fileInput = React.useRef(null)
  const pending = React.useRef(null)
  const activeSlug = React.useRef('')
  const copyTimer = React.useRef(null)

  async function refresh() {
    if (activeSlug.current !== slug) return
    pending.current?.abort()
    const request = new AbortController()
    pending.current = request
    const res = await call('studio.assets', { slug }, request.signal)
    if (request.signal.aborted) return
    pending.current = null
    if (!res.ok || !Array.isArray(res.data)) {
      setErr(res.error || 'could not list assets')
      return
    }
    setAssets(res.data)
    onAssets?.(res.data)
    setSelected(prev => prev && (res.data.find(asset => asset.path === prev.path) || null))
    setConfirmPath('')
  }

  React.useEffect(() => {
    activeSlug.current = slug
    refresh()
    return () => {
      clearTimeout(copyTimer.current)
      activeSlug.current = ''
      pending.current?.abort()
    }
  }, [slug])

  React.useEffect(() => {
    function onKey(event) {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      if (selected) setSelected(null)
      else if (confirmPath) setConfirmPath('')
      else if (!embedded) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selected, confirmPath, embedded, onClose])

  async function copy(text, label) {
    try {
      await navigator.clipboard.writeText(text)
      if (activeSlug.current !== slug) return
      clearTimeout(copyTimer.current)
      setCopied(label)
      copyTimer.current = window.setTimeout(() => setCopied(''), 1600)
    } catch (_) {
      setErr('clipboard unavailable — select and copy the path manually')
    }
  }

  async function uploadFiles(fileList) {
    if (busy) return
    if (frozen) {
      setErr('design frozen — thaw it before changing assets')
      return
    }
    const files = Array.prototype.slice.call(fileList || []).filter((file) => file && /^image\//.test(file.type || ''))
    if (!files.length) {
      setErr('Drop image files (PNG, JPEG, WebP, GIF or SVG).')
      return
    }
    setBusy('uploading…')
    setErr('')
    try {
      for (const file of files) {
        const dataUrl = await readAsDataUrl(file)
        const res = await call('studio.asset.upload', { slug, name: file.name, dataUrl })
        if (!res.ok) {
          setErr(res.error || ('could not upload ' + file.name))
          break
        }
      }
    } catch (e) {
      setErr(String((e && e.message) || e))
    } finally {
      // A later file can fail to read after earlier uploads succeeded.
      await refresh()
      setBusy('')
      if (fileInput.current) fileInput.current.value = ''
    }
  }

  async function removeAsset(asset) {
    if (busy) return
    if (frozen) {
      setErr('design frozen — thaw it before deleting assets')
      return
    }
    if (confirmPath !== asset.path) {
      setConfirmPath(asset.path)
      return
    }
    setConfirmPath('')
    setBusy('deleting…')
    setErr('')
    try {
      const res = await call('studio.asset.delete', { slug, path: asset.path })
      if (!res.ok) {
        setErr(res.error || 'delete failed')
        return
      }
      setAssets(prev => prev?.filter(item => item.path !== asset.path))
      setSelected(prev => prev?.path === asset.path ? null : prev)
      await refresh()
    } catch (e) {
      setErr(String((e && e.message) || e))
    } finally {
      setBusy('')
    }
  }

  const selectedImage = String(selected?.mime || '').startsWith('image/')
  const list = assets || []
  const images = list.filter((asset) => String(asset.mime || '').startsWith('image/'))
  const files = list.filter((asset) => !String(asset.mime || '').startsWith('image/'))

  function assetCard(asset) {
    const isImage = String(asset.mime || '').startsWith('image/')
    const dims = asset.width && asset.height ? asset.width + ' × ' + asset.height + ' · ' : ''
    return h(
      'div',
      {
        key: asset.path,
        className: 'ds-asset-card',
        onClick: () => setSelected(asset),
        title: asset.path,
      },
      h(
        'button',
        { className: 'ds-asset-thumb', type: 'button', 'aria-label': 'Inspect ' + asset.name },
        isImage
          ? h('img', { src: assetUrl(slug, asset), alt: asset.alt || asset.name, loading: 'lazy' })
          : h('span', { className: 'ds-asset-glyph', 'aria-hidden': 'true' }, h(Icon, { name: 'fileText', size: 28 })),
      ),
      h(
        'div',
        { className: 'ds-asset-meta' },
        h('b', null, asset.name),
        h('span', { className: 'ds-hint' }, dims + formatBytes(asset.bytes)),
      ),
      h(
        'div',
        { className: 'ds-asset-actions' },
        Btn({
          label: copied === 'path:' + asset.path ? 'Copied ✓' : 'Copy path',
          onClick: (event) => {
            if (event) event.stopPropagation()
            copy('../' + asset.path, 'path:' + asset.path)
          },
        }),
        isImage ? Btn({
          label: copied === 'html:' + asset.path ? 'Copied ✓' : 'Copy <img>',
          onClick: (event) => {
            if (event) event.stopPropagation()
            copy(htmlSnippet(asset), 'html:' + asset.path)
          },
        }) : null,
        Btn({
          label: confirmPath === asset.path ? 'Confirm delete?' : 'Delete',
          icon: 'trash',
          variant: 'danger',
          className: confirmPath === asset.path ? '' : 'ds-asset-delete',
          ariaLabel: confirmPath === asset.path ? 'Confirm delete?' : 'Delete ' + asset.name,
          title: 'Delete ' + asset.name,
          onClick: (event) => {
            if (event) event.stopPropagation()
            removeAsset(asset)
          },
          disabled: !!frozen || !!busy,
        }),
        confirmPath === asset.path ? Btn({
          label: 'Cancel',
          onClick(event) { event?.stopPropagation(); setConfirmPath('') },
        }) : null,
      ),
    )
  }

  return h(
    'div',
    {
      className: embedded ? 'ds-assets-embedded' : 'ds-overlay ds-assets-modal',
      role: embedded ? undefined : 'dialog',
      'aria-modal': embedded ? undefined : 'true',
      'aria-label': 'Design assets',
    },
    h(
      'div',
      { className: 'ds-overlay-head' },
      h(
        'div',
        { className: 'ds-overlay-title' },
        h('strong', null, 'Asset library'),
        h('span', { className: 'ds-hint' }, assets ? String(list.length) : ''),
        embedded ? null : h('b', null, slug),
      ),
      h(
        'div',
        { className: 'ds-overlay-actions' },
        Btn({ label: 'Refresh', icon: 'refresh', ariaLabel: 'Refresh', title: 'Refresh assets', className: 'ds-tools-refresh', onClick: () => { setErr(''); return refresh() }, disabled: busy !== '' }),
        embedded ? null : Btn({ label: 'Close', icon: 'x', onClick: onClose }),
      ),
    ),
    h(
      'div',
      { className: 'ds-overlay-body ds-assets-body' },
      Err({ text: err }),
      h('input', {
        ref: fileInput,
        type: 'file',
        accept: 'image/*',
        multiple: true,
        disabled: !!frozen || !!busy,
        hidden: true,
        onChange: (event) => uploadFiles(event.target.files),
      }),
      frozen ? h('div', { className: 'ds-hint' }, 'This design is frozen. You can still inspect assets and copy paths.') :
      h(
        'button',
        {
          type: 'button',
          className: 'ds-drop' + (drag ? ' is-drag' : ''),
          disabled: !!busy,
          'aria-label': 'Upload images',
          onDragOver: (event) => {
            event.preventDefault()
            if (!busy && !frozen) setDrag(true)
          },
          onDragLeave: event => {
            if (!event.currentTarget.contains(event.relatedTarget)) setDrag(false)
          },
          onDrop: (event) => {
            event.preventDefault()
            setDrag(false)
            uploadFiles(event.dataTransfer.files)
          },
          onClick: () => fileInput.current?.click(),
        },
        h('span', { className: 'ds-asset-upload' }, h(Icon, { name: 'upload' }), busy || 'Upload images'),
        h('span', { className: 'ds-hint' }, drag ? 'Release to upload' : 'Drop images here · up to 12 MB each'),
      ),
      assets === null
        ? err ? null : h('div', { className: 'ds-hint' }, 'Loading assets…')
        : list.length === 0
          ? h('div', { className: 'ds-hint' }, 'No assets yet.')
          : h(
              'div',
              { className: 'ds-asset-grid' },
              images.map(assetCard),
              files.map(assetCard),
            ),
      selected
        ? h(
            'div',
            { className: 'ds-asset-light', role: 'dialog', 'aria-label': selected.name, onClick: () => setSelected(null) },
            h(
              'div',
              { className: 'ds-asset-light-inner', onClick: (event) => event.stopPropagation() },
              selectedImage ? h('img', { src: assetUrl(slug, selected), alt: selected.alt || selected.name }) : null,
              h(
                'div',
                { className: 'ds-asset-light-meta' },
                h('b', null, selected.name),
                h('code', null, selected.path),
                h('span', { className: 'ds-hint' }, (selected.width && selected.height ? selected.width + ' × ' + selected.height + ' · ' : '') + formatBytes(selected.bytes) + ' · ' + (selected.mime || 'file')),
                h(
                  'div',
                  { className: 'ds-row' },
                  Btn({ label: copied === 'path:' + selected.path ? 'Copied ✓' : 'Copy path', onClick: () => copy('../' + selected.path, 'path:' + selected.path) }),
                  selectedImage ? Btn({ label: copied === 'html:' + selected.path ? 'Copied ✓' : 'Copy <img>', onClick: () => copy(htmlSnippet(selected), 'html:' + selected.path) }) : null,
                  Btn({ label: 'Close', onClick: () => setSelected(null) }),
                ),
              ),
            ),
          )
        : null,
    ),
  )
}
