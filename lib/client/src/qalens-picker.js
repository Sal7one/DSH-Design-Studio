import { Btn, Err } from './primitives.js'
import { call } from './api.js'

export function qaHit(frame, x, y) {
  const area = b => (b.right - b.left) * (b.bottom - b.top)
  const rank = n => (n.tag ? 4 : 0) + (n.actions.length ? 2 : 0) + (n.label ? 1 : 0)
  let best = null
  for (const node of frame.nodes) {
    const b = node.bounds
    if (x < b.left || x >= b.right || y < b.top || y >= b.bottom) continue
    if (!best || area(b) < area(best.bounds) || (area(b) === area(best.bounds) && rank(node) > rank(best))) best = node
  }
  return best
}

export function qaComparable(a, b) {
  return !!a?.scopeId && !!b && a.scopeId === b.scopeId && a.width === b.width && a.height === b.height &&
    a.route === b.route && a.screen === b.screen
}

function qaCaption(node) {
  const label = node.label === node.id ? '' : node.label
  const identity = node.tag || node.role || node.actions.join(', ')
  return [identity, label !== identity ? label : ''].filter(Boolean).join(' · ') || node.id
}

// Keep both images in component memory only. Closing the picker, changing the
// target, hiding the App tab or disconnecting discards the captures.
export function QaLensPicker({ slug, selectedId, onSelected, disabled }) {
  const [frame, setFrame] = React.useState(null)
  const [before, setBefore] = React.useState(null)
  const [split, setSplit] = React.useState(50)
  const [watch, setWatch] = React.useState(false)
  const [hover, setHover] = React.useState(null)
  const [filter, setFilter] = React.useState('')
  const [pending, setPending] = React.useState(false)
  const [error, setError] = React.useState('')
  const request = React.useRef(null)
  const busy = pending || disabled
  function clear() {
    request.current?.abort()
    request.current = null
    setPending(false); setFrame(null); setBefore(null); setWatch(false); setHover(null); setFilter(''); setError('')
  }
  const useBeforePaint = React.useLayoutEffect || React.useEffect
  useBeforePaint(() => {
    function visibility() { if (document.hidden) clear() }
    document.addEventListener('visibilitychange', visibility)
    return () => { request.current?.abort(); document.removeEventListener('visibilitychange', visibility) }
  }, [])
  async function run(node) {
    if (request.current || disabled || document.hidden) return
    request.current = new AbortController()
    const { signal } = request.current
    setPending(true); setError('')
    if (node) setWatch(false)
    try {
      const result = node
        ? await call('studio.qalens.pick', { slug, layoutId: frame.layoutId, nodeId: node.id, label: node.label }, signal)
        : await call('studio.qalens.preview', { slug }, signal)
      if (signal.aborted) return
      if (!result.ok) {
        clear()
        setError(result.error || 'Cannot read the app. Check the connection and refresh.')
        return
      }
      if (node) await onSelected(node.id, signal)
      else {
        if (!qaComparable(before, result.data)) setBefore(null)
        setFrame(result.data); setHover(null)
      }
    } finally {
      if (!signal.aborted) { request.current = null; setPending(false) }
    }
  }
  // Do not let an unfinished pick replace the selection under review.
  useBeforePaint(() => {
    if (!disabled || !request.current) return
    request.current.abort()
    request.current = null
    setPending(false)
  }, [disabled])
  React.useEffect(() => {
    if (!watch || busy || !frame || hover) return undefined
    const timer = setTimeout(() => run(null), 2200)
    return () => clearTimeout(timer)
  }, [watch, busy, frame, hover])
  function hit(e) {
    const r = e.currentTarget.getBoundingClientRect()
    if (!r.width || !r.height) return null
    return qaHit(frame, (e.clientX - r.left) * frame.width / r.width, (e.clientY - r.top) * frame.height / r.height)
  }
  const current = frame && frame.nodes.find(n => n.id === selectedId)
  const focus = hover || current
  const b = focus && focus.bounds
  const needle = filter.trim().toLowerCase()
  const priority = n => n.tag ? 0 : n.actions.length || n.role ? 1 : n.label && n.label !== n.id ? 2 : 3
  const matches = frame ? frame.nodes.filter(n => [n.id, qaCaption(n), n.role, ...n.actions].join(' ').toLowerCase().includes(needle))
    .sort((a, b) => priority(a) - priority(b)) : []
  const comparing = before && before !== frame
  return h('section', { className: 'ds-panel ds-qa-card', 'aria-label': 'Phone inspector', 'aria-busy': pending },
    h('div', { className: 'ds-qa-card-head' },
      h('h3', null, frame ? frame.route || frame.screen || 'App preview' : 'Pick from the app'),
      h('div', { className: 'ds-qa-actions' },
        h(Btn, { label: frame ? 'Refresh' : pending ? 'Reading…' : 'Capture masked preview', primary: !frame, onClick: () => run(null), disabled: busy }),
        frame ? h(Btn, { label: watch ? 'Pause updates' : 'Auto-refresh', onClick: () => setWatch(!watch), disabled: busy }) : null,
        frame ? h(Btn, { label: before ? 'Clear baseline' : 'Set baseline', onClick: () => { setBefore(before ? null : frame); setSplit(50) }, disabled: busy }) : null,
        frame || pending ? h(Btn, { label: 'Close preview', onClick: clear }) : null)),
    h('p', { className: 'ds-qa-help' }, frame
      ? 'Select an element to inspect it without tapping the app. Hover to pause updates.'
      : 'Captures stay in memory and out of chat. SDK masking can miss private content.'),
    error ? h(Err, { text: error }) : null,
    frame ? h('div', { className: 'ds-qa-pick-grid' },
      h('div', { className: 'ds-qa-stage' },
        h('div', { className: 'ds-qa-phone', style: { '--ds-picker-ratio': frame.width / frame.height },
          onPointerMove: e => setHover(hit(e)), onPointerLeave: () => setHover(null),
          onClick: e => { const n = hit(e); if (n && !comparing) return run(n) } },
          h('img', { src: 'data:image/png;base64,' + frame.png, alt: 'Current masked app window', draggable: false }),
          comparing ? h('img', { className: 'ds-qa-before', src: 'data:image/png;base64,' + before.png, alt: 'Baseline', style: { clipPath: 'inset(0 ' + (100 - split) + '% 0 0)' } }) : null,
          comparing ? h('i', { className: 'ds-qa-divider', style: { left: split + '%' } }) : null,
          b && !comparing ? h('i', { className: 'ds-qa-outline', style: {
            left: 100 * b.left / frame.width + '%', top: 100 * b.top / frame.height + '%',
            width: 100 * (b.right - b.left) / frame.width + '%', height: 100 * (b.bottom - b.top) / frame.height + '%',
          } }) : null)),
      h('div', { className: 'ds-qa-browser' },
        comparing ? h('label', { className: 'ds-field' }, h('strong', null, 'Baseline / Current'),
          h('input', { type: 'range', value: split, min: 0, max: 100, onChange: e => setSplit(Number(e.target.value)) }),
          h('span', { className: 'ds-qa-help' }, 'Clear the baseline to pick on the image. The list shows current elements.')) :
          before ? h('p', { className: 'ds-qa-help' }, 'Baseline held in memory. Refresh on the same screen to compare.') : null,
        h('strong', null, focus ? qaCaption(focus) : 'Visible elements'),
        h('span', { className: 'ds-qa-help' }, (b ? (b.right - b.left) + ' × ' + (b.bottom - b.top) + ' px · ' : '') +
          matches.length + ' matches' + (frame.omittedNodes ? ' · ' + frame.omittedNodes + ' omitted' : '')),
        h('input', { className: 'ds-input', value: filter, placeholder: 'Filter by tag, label, role or action', 'aria-label': 'Filter Compose elements', onChange: e => setFilter(e.target.value) }),
        h('div', { className: 'ds-qa-elements' }, matches.map(n => h('button', {
          key: n.id, type: 'button', disabled: busy, 'aria-pressed': selectedId === n.id, 'data-highlight': focus?.id === n.id,
          onClick: () => run(n), onFocus: () => setHover(n), onBlur: () => setHover(null),
          onPointerEnter: () => setHover(n), onPointerLeave: () => setHover(null),
        }, qaCaption(n)))))) : null)
}
