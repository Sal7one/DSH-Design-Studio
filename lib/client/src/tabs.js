// Target-aware Studio chrome.
//
// A design's target decides where it is verified:
//
//   web      a responsive mockup — Desktop/Tablet/Mobile viewports
//   device   a panel — the Screen viewport
//   android  a real Android app mirrored through Appium (its own view)
//   compose  a real Compose Desktop app through Compose Hot Reload
//
// The App tab is not a permanent tab any more: it exists only for a design whose
// target is an app, and it *is* that app's screen mirror. UseCase is the ready-made
// screen library; it is always in this plan, not part of the Show-all group.
// Nothing is removed permanently: Show all tabs returns everything.
export const ALL_TABS = [
  ['preview', 'Preview'],
  ['use-case', 'UseCase'],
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

export function planTabs({ kind, showAll }) {
  const target = typeof kind === 'string' && kind ? kind : 'web'
  const tabs = ALL_TABS.map(([key, label]) => [key, key === 'app' ? appTabLabel(target) : label])
  if (showAll) return { tabs, hidden: [], smart: false }
  // The App view only makes sense when the design mirrors an app.
  const hideApp = APP_TARGETS.indexOf(target) === -1
  // Review, Agent and Upload are secondary workflows: they stay one click away
  // behind Show all instead of crowding the default tab bar.
  const hiddenKeys = ['review', 'agent', 'upload']
  if (hideApp) hiddenKeys.push('app')
  return {
    tabs: tabs.filter(([key]) => hiddenKeys.indexOf(key) === -1),
    hidden: tabs.filter(([key]) => hiddenKeys.indexOf(key) !== -1),
    smart: true,
  }
}

// The stored tab may now be hidden (a design retargeted while App was open).
// Fall back to Preview instead of rendering nothing.
export function resolveTab(tab, plan) {
  return plan.tabs.some(([key]) => key === tab) ? tab : 'preview'
}

// Viewports follow the same rule: the device viewport serves every panel size
// (466 round, 240 round, 256x64 wide), the responsive viewports everything else.
export function planViewports({ kind, showAll, sizes }) {
  const keys = Object.keys(sizes || {})
  if (showAll) return keys
  const isDevice = (kind || 'web') === 'device'
  return keys.filter((key) => Boolean(sizes[key] && sizes[key].device) === isDevice)
}
