// One small stroke icon set for every Studio surface. Icons are decorative:
// buttons keep their text label, and svg is hidden from the accessibility tree.
const ICON_PATHS = {
  more: ['M5 12h.1', 'M12 12h.1', 'M19 12h.1'],
  sliders: ['M4 21v-7', 'M4 10V3', 'M12 21v-9', 'M12 8V3', 'M20 21v-5', 'M20 12V3', 'M2 14h4', 'M10 8h4', 'M18 16h4'],
  external: ['M15 3h6v6', 'M10 14 21 3', 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6'],
  archive: ['M21 8v13H3V8', 'M1 3h22v5H1z', 'M10 12h4'],
  trash: ['M3 6h18', 'M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2', 'M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6', 'M10 11v6', 'M14 11v6'],
  plus: ['M12 5v14', 'M5 12h14'],
  refresh: ['M21 12a9 9 0 1 1-2.64-6.36', 'M21 3v6h-6'],
  target: ['M12 2v4', 'M12 18v4', 'M2 12h4', 'M18 12h4', 'M12 7a5 5 0 1 0 0 10a5 5 0 1 0 0-10'],
  eye: ['M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z', 'M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6'],
  camera: ['M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z', 'M12 17a4 4 0 1 0 0-8a4 4 0 0 0 0 8'],
  image: ['M3 3h18v18H3z', 'M3 16l5-5 4 4 3-3 6 6', 'M15.5 7.5a1 1 0 1 0 0 2a1 1 0 0 0 0-2'],
  folder: ['M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z'],
  lock: ['M5 11h14v10H5z', 'M8 11V7a4 4 0 0 1 8 0v4'],
  unlock: ['M5 11h14v10H5z', 'M8 11V7a4 4 0 0 1 7-2.6'],
  snow: ['M12 2v20', 'M4 6l16 12', 'M20 6 4 18', 'M9 4l3 2 3-2', 'M9 20l3-2 3 2', 'M3 11l3 1-5 1', 'M21 11l-3 1 5 1'],
  check: ['M20 6 9 17l-5-5'],
  alert: ['M12 9v4', 'M12 17h.01', 'M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z'],
  play: ['M7 4l13 8-13 8z'],
  pause: ['M8 5v14', 'M16 5v14'],
  copy: ['M9 9h11v11H9z', 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1'],
  chevronLeft: ['M15 18l-6-6 6-6'],
  chevronRight: ['M9 18l6-6-6-6'],
  grid: ['M3 3h7v7H3z', 'M14 3h7v7h-7z', 'M14 14h7v7h-7z', 'M3 14h7v7H3z'],
  upload: ['M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4', 'M17 8l-5-5-5 5', 'M12 3v12'],
  sparkle: ['M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z', 'M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z'],
  frame: ['M3 4h18v16H3z', 'M3 9h18'],
  link: ['M10 13a5 5 0 0 0 7.5.5l2-2a5 5 0 0 0-7-7l-1.2 1.2', 'M14 11a5 5 0 0 0-7.5-.5l-2 2a5 5 0 0 0 7 7l1.2-1.2'],
  compass: ['M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20', 'M16.2 7.8l-2.3 6.1-6.1 2.3 2.3-6.1z'],
  motion: ['M3 12a9 9 0 1 0 3-6.7', 'M3 4v5h5', 'M12 8v4l3 2'],
  save: ['M5 3h11l3 3v15H5z', 'M8 3v6h8V3', 'M8 21v-7h8v7'],
  fileText: ['M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z', 'M14 2v6h6', 'M8 13h8', 'M8 17h6'],
  edit: ['M12 20h9', 'M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z'],
  user: ['M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2', 'M12 11a4 4 0 1 0 0-8a4 4 0 0 0 0 8'],
  undo: ['M3 7v6h6', 'M3 13a9 9 0 1 0 2.6-6.4L3 9'],
  x: ['M6 6l12 12', 'M18 6 6 18'],
}

export function Icon(props) {
  const size = props.size || 16
  return h(
    'svg',
    {
      className: 'ds-icon' + (props.className ? ' ' + props.className : ''),
      width: size,
      height: size,
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: props.name === 'more' ? 3 : 1.7,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      'aria-hidden': 'true',
      focusable: 'false',
    },
    (ICON_PATHS[props.name] || []).map((d, index) => h('path', { key: index, d })),
  )
}

export function Err(props) {
  return props.text ? h('div', { className: 'ds-err' }, String(props.text)) : null
}

export function Log(props) {
  return props.text ? h('div', { className: 'ds-log' }, String(props.text)) : null
}

export function Btn(props) {
  const classes = ['ds-btn']
  if (props.primary) classes.push('ds-btn-primary')
  if (props.variant) classes.push('ds-btn-' + props.variant)
  if (props.className) classes.push(props.className)
  if (props.pressed === true) classes.push('ds-btn-on')
  const attrs = {
    type: props.type || 'button',
    className: classes.join(' '),
    onClick: props.onClick,
    disabled: props.disabled === true,
    title: props.title || '',
  }
  if (typeof props.pressed === 'boolean') attrs['aria-pressed'] = props.pressed ? 'true' : 'false'
  if (props.ariaLabel) attrs['aria-label'] = props.ariaLabel
  const children = props.icon
    ? [
        h(Icon, { key: 'icon', name: props.icon, size: props.iconSize || 15 }),
        h('span', { key: 'label', className: 'ds-btn-label' }, props.label),
      ]
    : props.label
  return h(
    'button',
    attrs,
    children,
  )
}

export function Field(props) {
  const attrs = {
    className: 'ds-input',
    value: props.value,
    onChange: (e) => props.onChange(e.target.value),
    placeholder: props.placeholder || '',
    type: props.type || 'text',
  }
  return h(
    'label',
    { className: 'ds-field' },
    h('span', { className: 'ds-field-label' }, props.label),
    h('input', attrs),
    props.hint ? h('span', { className: 'ds-hint' }, props.hint) : null,
  )
}

export function listVal(x) {
  if (Array.isArray(x)) return x.join(', ')
  return typeof x === 'string' ? x : ''
}

export function readAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    if (typeof FileReader === 'undefined') {
      reject(new Error('FileReader unavailable in this client'))
      return
    }
    const fr = new FileReader()
    fr.onload = () => resolve(String(fr.result))
    fr.onerror = () => reject(new Error('read failed'))
    fr.readAsDataURL(file)
  })
}

export function readAsText(file) {
  return new Promise((resolve, reject) => {
    if (typeof FileReader === 'undefined') {
      reject(new Error('FileReader unavailable in this client'))
      return
    }
    const fr = new FileReader()
    fr.onload = () => resolve(String(fr.result))
    fr.onerror = () => reject(new Error('read failed'))
    fr.readAsText(file)
  })
}
