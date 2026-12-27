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
      activeSlug.current = ''
      pending.current?.abort()
    }
  }, [slug])

  React.useEffect(() => {
    function onKey(event) {
      if (event.key !== 'Escape') return
      if (selected) setSelected(null)
      else onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selected, onClose])

  async function copy(text, label) {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(label)
      window.setTimeout(() => setCopied(''), 1600)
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
    const dims = asset.width && asset.height ? asset.width + ' × ' + asset.height : '—'
    return h(
      'div',
      {
        key: asset.path,
        className: 'ds-asset-card',
        onClick: () => setSelected(asset),
        title: asset.path,
      },
      h(
        'div',
        { className: 'ds-asset-thumb' },
        isImage
          ? h('img', { src: assetUrl(slug, asset), alt: asset.alt || asset.name, loading: 'lazy' })
          : h('span', { className: 'ds-asset-glyph', 'aria-hidden': 'true' }, h(Icon, { name: 'fileText', size: 28 })),
      ),
      h(
        'div',
        { className: 'ds-asset-meta' },
        h('b', null, asset.name),
        h('span', { className: 'ds-hint' }, dims + ' · ' + formatBytes(asset.bytes) + ' · ' + (asset.mime || 'file')),
        h('code', { className: 'ds-asset-path' }, asset.path),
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
          onClick: (event) => {
            if (event) event.stopPropagation()
            removeAsset(asset)
          },
          disabled: !!frozen || !!busy,
        }),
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
        h('span', { className: 'ds-caps' }, 'Asset library'),
        h('b', null, slug),
        h('span', { className: 'ds-hint' }, list.length + ' asset' + (list.length === 1 ? '' : 's') + ' · sha256 manifest'),
      ),
      h(
        'div',
        { className: 'ds-overlay-actions' },
        h(
          'label',
          { className: 'ds-btn ds-btn-primary' },
          busy || 'Upload images',
          h('input', {
            ref: fileInput,
            type: 'file',
            accept: 'image/*',
            multiple: true,
            disabled: !!frozen || !!busy,
            style: { display: 'none' },
            onChange: (event) => uploadFiles(event.target.files),
          }),
        ),
        Btn({ label: 'Refresh', icon: 'refresh', onClick: () => { setErr(''); return refresh() }, disabled: busy !== '' }),
        Btn({ label: 'Close', icon: 'x', onClick: onClose }),
      ),
    ),
    frozen ? h('div', { className: 'ds-vision-note' }, 'Design frozen — upload and delete are disabled until it is thawed. You can still copy paths and inspect assets.') : null,
    h(
      'div',
      { className: 'ds-overlay-body ds-assets-body' },
      Err({ text: err }),
      h(
        'div',
        {
          className: 'ds-drop' + (drag ? ' is-drag' : ''),
          onDragOver: (event) => {
            event.preventDefault()
            if (!busy && !frozen) setDrag(true)
          },
          onDragLeave: () => setDrag(false),
          onDrop: (event) => {
            event.preventDefault()
            setDrag(false)
            uploadFiles(event.dataTransfer.files)
          },
          onClick: () => {
            if (frozen) {
              setErr('design frozen — thaw it before uploading assets')
              return
            }
            if (!busy) fileInput.current?.click()
          },
        },
        h('b', null, drag ? 'Drop to upload' : 'Drop images here, or click to choose'),
        h('span', { className: 'ds-hint' }, 'PNG, JPEG, WebP, GIF or SVG · max 12MB · stored under assets/images/'),
      ),
      assets === null
        ? h('div', { className: 'ds-hint' }, 'loading assets…')
        : list.length === 0
          ? h('div', { className: 'ds-empty' }, 'No assets yet. Upload the first image — it will be deduplicated by sha256 and added to assets/assets.json.')
          : h(
              'div',
              { className: 'ds-asset-grid' },
              images.map(assetCard),
              files.map(assetCard),
            ),
      selected
        ? h(
            'div',
            { className: 'ds-asset-light', onClick: () => setSelected(null) },
            h(
              'div',
              { className: 'ds-asset-light-inner', onClick: (event) => event.stopPropagation() },
              selectedImage ? h('img', { src: assetUrl(slug, selected), alt: selected.alt || selected.name }) : null,
              h(
                'div',
                { className: 'ds-asset-light-meta' },
                h('b', null, selected.name),
                h('code', null, selected.path),
                h('span', { className: 'ds-hint' }, (selected.width && selected.height ? selected.width + ' × ' + selected.height + ' · ' : '') + formatBytes(selected.bytes)),
                h(
                  'div',
                  { className: 'ds-row' },
                  Btn({ label: 'Copy path', onClick: () => copy('../' + selected.path, 'path:' + selected.path) }),
                  selectedImage ? Btn({ label: 'Copy <img>', onClick: () => copy(htmlSnippet(selected), 'html:' + selected.path) }) : null,
                  Btn({ label: 'Close', onClick: () => setSelected(null) }),
                ),
              ),
            ),
          )
        : null,
    ),
  )
}
