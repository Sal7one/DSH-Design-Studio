// Target-aware Studio chrome.
//
// A design's target decides where it is verified:
//
//   web      a responsive mockup — Desktop/Tablet/Mobile viewports
//   device   a panel — the Screen viewport
//   android  a real Android app mirrored through Appium (its own view)
//   compose  a real Compose Desktop app through Compose Hot Reload
//
// The first two target-specific tabs stay visible on narrow panes.
// The remaining workflows move into the More views menu.
export const ALL_TABS = [
  ['preview', 'Preview'],
  ['use-case', 'Templates'],
  ['app', 'App'],
  ['pages', 'Pages'],
  ['styles', 'Styles'],
  ['agent', 'Agent'],
  ['assets', 'Assets'],
  ['history', 'History'],
  ['review', 'Review'],
  ['upload', 'Upload'],
]

const APP_TARGETS = ['android', 'compose']

export function appTabLabel(kind) {
  if (kind === 'compose') return 'Compose'
  if (kind === 'android') return 'Android'
  return 'App'
}

export function planTabs({ kind }) {
  const target = typeof kind === 'string' && kind ? kind : 'web'
  const tabs = ALL_TABS.map(([key, label]) => [key, key === 'app' ? appTabLabel(target) : label])
  const hiddenKeys = []
  // The App view only makes sense when the design mirrors an app.
  if (APP_TARGETS.indexOf(target) === -1) hiddenKeys.push('app')
  // Templates are finished panel screens only; they do not belong to web or
  // app projects.
  if (target !== 'device') hiddenKeys.push('use-case')
  return {
    tabs: tabs.filter(([key]) => hiddenKeys.indexOf(key) === -1),
    hidden: tabs.filter(([key]) => hiddenKeys.indexOf(key) !== -1),
  }
}

// The stored tab may now be hidden (a design retargeted while App was open).
// Fall back to Preview instead of rendering nothing.
export function resolveTab(tab, plan) {
  return plan.tabs.some(([key]) => key === tab) ? tab : 'preview'
}

// Viewports follow the same rule: the device viewport serves every panel size
// (466 round, 240 round, 256x64 wide), the responsive viewports everything else.
export function planViewports({ kind, sizes }) {
  const keys = Object.keys(sizes || {})
  const isDevice = (kind || 'web') === 'device'
  return keys.filter((key) => Boolean(sizes[key] && sizes[key].device) === isDevice)
}

// Match a built-in responsive viewport to the actual conversation column.
export function preferredViewport(width) {
  return width < 600 ? 'mobile' : width < 980 ? 'tablet' : 'desktop'
}
