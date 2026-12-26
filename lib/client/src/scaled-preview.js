// Fixed-viewport preview used inside the Studio's optional Preview tab.
// The iframe renders at a real desktop/tablet/mobile CSS width and is scaled
// to the available column, so the design never falls into its mobile layout
// just because the DSH panel is narrow.
//
// `screen` is the device viewport: the panel's own pixel grid (1 CSS px = 1
// panel px), rendered inside a bezel. Its real size comes from the design's
// device (466 round AMOLED, 240 round GC9A01, 256x64 wide OLED, ...), so one
// Screen viewport serves every panel. The numbers mirror DEVICES in
// lib/host/constants.js; the client test keeps both in sync.
const SIZES = {
  screen: { label: 'Screen', w: 466, h: 466, round: true, safe: 20, device: true },
  desktop: { label: 'Desktop', w: 1440, h: 1600 },
  tablet: { label: 'Tablet', w: 834, h: 1180 },
  mobile: { label: 'Mobile', w: 390, h: 844 },
}

// Targets offered when creating a design. '' is an ordinary responsive web
// design; device ids must match deviceInfo() ids in the host; 'android' and
// 'compose' create an app-targeted design whose App view is that app's mirror.
const CREATE_TARGETS = [
  { id: '', label: 'Web (responsive)' },
  { id: 'esp32-466', label: 'Neo 466 screen' },
  { id: 'esp32-240', label: 'Round 240 screen' },
  { id: 'pi-oled-256x64', label: 'Wide 256×64 OLED' },
  { id: 'android', label: 'Android app' },
  { id: 'compose', label: 'Compose app' },
]

function href(slug, pagePath, tick) {
  const rel = String(pagePath || 'html/index.html').split('/').map(encodeURIComponent).join('/')
  return '/design-studio/' + encodeURIComponent(slug) + '/' + rel + '?v=' + tick
}

function screenSize(base, screen) {
  if (!screen) return base
  const width = Number(screen.w)
  const height = Number(screen.h)
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return base
  return {
    label: base.label,
    device: true,
    w: width,
    h: height,
    round: Boolean(screen.round),
    safe: Number.isFinite(Number(screen.safe)) ? Number(screen.safe) : base.safe,
  }
}

export function ScaledPreview({ slug, pagePath, tick, viewport, fit, guides, screen, onLoad, setFrameRef }) {
  const base = SIZES[viewport] || SIZES.desktop
  const size = viewport === 'screen' ? screenSize(base, screen) : base
  const round = Boolean(size.round)
  const device = Boolean(size.device)
  const [scale, setScale] = React.useState(1)
  const wrapRef = React.useRef ? React.useRef(null) : { current: null }

  React.useEffect(() => {
    function measure() {
      const el = wrapRef.current
      if (!el) return
      const availableW = Math.max(1, (el.clientWidth || 1) - 36)
      const availableH = fit ? Math.max(1, (el.clientHeight || 1) - 36) : Infinity
      setScale(fit ? Math.max(0.1, Math.min(1, availableW / size.w, availableH / size.h)) : 1)
    }
    measure()
    window.addEventListener('resize', measure)
    let observer = null
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(measure)
      if (wrapRef.current) observer.observe(wrapRef.current)
    }
    return () => {
      window.removeEventListener('resize', measure)
      if (observer) observer.disconnect()
    }
  }, [viewport, fit, pagePath, size.w, size.h])

  React.useEffect(() => {
    // Keep the left edge reachable when 1:1 is wider than the conversation
    // pane (for example with the DeepSeek sidebar open).
    if (wrapRef.current) wrapRef.current.scrollLeft = 0
  }, [slug, pagePath, viewport, fit])

  const width = Math.round(size.w * scale)
  const height = Math.round(size.h * scale)
  const frameClass = 'ds-device-frame' + (device ? ' is-screen-device' : '') + (round ? ' is-round' : '') + (device && !round ? ' is-wide' : '')
  const badgeKind = round ? ' round' : device ? ' wide' : ''

  const frame = h('iframe', {
    className: 'ds-scaled-frame',
    key: slug + ':' + pagePath + ':' + tick,
    ref: setFrameRef,
    src: href(slug, pagePath, tick),
    title: slug + ' preview at ' + size.label,
    onLoad,
    style: {
      width: size.w + 'px',
      height: size.h + 'px',
      transform: 'scale(' + scale + ')',
      transformOrigin: 'top left',
    },
  })

  return h(
    'div',
    { className: 'ds-preview-stage' + (fit ? ' is-fit' : ''), ref: wrapRef },
    h(
      'div',
      { className: frameClass, style: { width: width + 'px', height: height + 'px' } },
      round ? h('div', { className: 'ds-round-clip' }, frame) : frame,
      device && guides
        ? h('div', {
            className: 'ds-round-guides' + (round ? '' : ' is-rect'),
            'aria-hidden': 'true',
            style: {
              '--ds-safe': Math.max(1, Math.round((size.safe || 0) * scale)) + 'px',
              '--ds-grid': Math.max(4, Math.round(16 * scale)) + 'px',
            },
          })
        : null,
    ),
    h(
      'span',
      { className: 'ds-scaled-badge' },
      size.w + ' \u00d7 ' + size.h + badgeKind + ' \u00b7 ' + Math.round(scale * 100) + '%',
    ),
  )
}

export const PREVIEW_SIZES = SIZES
export const PREVIEW_DEVICES = CREATE_TARGETS
