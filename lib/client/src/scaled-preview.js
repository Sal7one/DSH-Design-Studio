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

// The artboard keeps its native CSS dimensions. Tall web pages scroll down
// the canvas and panel previews stay wholly visible, including the bezel.
function previewScale(stage, size) {
  const style = window.getComputedStyle(stage)
  const width = stage.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
  const height = stage.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom)
  if (!(width > 0 && height > 0)) return null
  return Math.min(1, Math.floor(width) / size.w, size.device ? Math.floor(height) / size.h : 1)
}

export function ScaledPreview({ slug, pagePath, tick, viewport, fit, guides, screen, onLoad, setFrameRef }) {
  const base = SIZES[viewport] || SIZES.desktop
  const size = viewport === 'screen' ? screenSize(base, screen) : base
  const round = Boolean(size.round)
  const device = Boolean(size.device)
  const [fitScale, setFitScale] = React.useState(1)
  const [readyPage, setReadyPage] = React.useState(null)
  const wrapRef = React.useRef(null)
  const useLayout = React.useLayoutEffect || React.useEffect
  const pageKey = slug + ':' + pagePath
  const scale = fit ? fitScale : 1

  useLayout(() => {
    const stage = wrapRef.current
    if (!stage || !fit) return
    let pending
    let last
    function measure() {
      pending = undefined
      const next = previewScale(stage, size)
      // Hidden conversations have no layout. Retain their last useful scale.
      if (next !== null && next !== last) {
        last = next
        setFitScale(next)
      }
    }
    // Measure before first paint. Later updates run outside ResizeObserver's
    // delivery cycle, at most once per frame even during a sidebar drag.
    measure()
    function schedule() {
      if (pending === undefined) pending = window.requestAnimationFrame(measure)
    }
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule)
    if (observer) observer.observe(stage)
    else window.addEventListener('resize', schedule)
    return () => {
      if (observer) observer.disconnect()
      else window.removeEventListener('resize', schedule)
      if (pending !== undefined) window.cancelAnimationFrame(pending)
    }
  }, [fit, size.w, size.h, device])

  useLayout(() => {
    if (!wrapRef.current) return
    wrapRef.current.scrollLeft = 0
    wrapRef.current.scrollTop = 0
  }, [pageKey, viewport, fit])

  const width = Math.round(size.w * scale)
  const height = Math.round(size.h * scale)
  const frameClass = 'ds-device-frame' + (device ? ' is-screen-device' : '') + (round ? ' is-round' : '') + (device && !round ? ' is-wide' : '')
  const badgeKind = round ? ' round' : device ? ' wide' : ''

  const frame = h('iframe', {
    className: 'ds-scaled-frame',
    // Reload through src to keep the browsing context and the painted frame
    // in place while the browser fetches the next revision of the same page.
    key: pageKey,
    ref: setFrameRef,
    src: href(slug, pagePath, tick),
    title: slug + ' preview at ' + size.label,
    onLoad: (event) => {
      setReadyPage(pageKey)
      onLoad?.(event)
    },
    style: {
      visibility: readyPage === pageKey ? 'visible' : 'hidden',
      width: size.w + 'px',
      height: size.h + 'px',
      transform: 'scale(' + scale + ')',
      transformOrigin: 'top left',
    },
  })

  return h(
    'div',
    { className: 'ds-preview-canvas' },
    h(
      'div',
      { className: 'ds-preview-stage' + (fit ? ' is-fit' : ''), ref: wrapRef, tabIndex: 0, role: 'region', 'aria-label': 'Scrollable design preview' },
      h(
        'div',
        { className: frameClass, style: { width: width + 'px', height: height + 'px' } },
        // Keep the iframe under the same parent across viewport changes.
        h('div', { className: round ? 'ds-round-clip' : 'ds-frame-clip' }, frame),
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
