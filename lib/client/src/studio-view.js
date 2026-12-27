import { ReviewImage, studioDialog } from './dialogs-layout.js'
import { runtime, studioSession, queueStudioPrompt } from './runtime.js'
import { TemplatesView } from './templates.js'
import { useRetainedState } from './view-state.js'
import { call, pollWhileVisible, sameDesignStamps } from './api.js'
import { Err, Log, Btn, Field, Icon, listVal, readAsDataUrl, readAsText } from './primitives.js'
import { injectSelector } from './element-picker.js'
import { ScaledPreview, PREVIEW_SIZES, PREVIEW_DEVICES } from './scaled-preview.js'
import { AssetsModal } from './assets-modal.js'
import { HistoryPanel } from './history.js'
import { AppPanel } from './app-panel.js'
import { StyleAtlas } from './style-atlas.js'
import { planTabs, resolveTab, planViewports, preferredViewport } from './tabs.js'
import { describeAnimations, motionSummary, formatCycle, setAnimationsPaused, toggleAnimation } from './motion.js'

// There is exactly one Design Studio settings surface: the DeepSeek Settings
// modal. This opens that surface (the sidebar trigger) instead of mounting a
// second copy inside the conversation tab.
export function openDshSettings() {
  const navigation = runtime.ctx?.get?.('settingsNavigation')
  if (typeof navigation?.open === 'function') {
    navigation.open({ section: 'design-studio' })
    return true
  }
  // Older hosts only expose a settings trigger.
  if (typeof document === 'undefined') return false
  const buttons = Array.from(document.querySelectorAll('button[aria-haspopup="dialog"]'))
  const trigger = buttons.find(button => /settings|preferences|设置/i.test(button.getAttribute('aria-label') || ''))
  if (trigger) trigger.click()
  return Boolean(trigger)
}

function relHref(slug, rel) {
  const parts = String(rel || '').split('/').map(encodeURIComponent).join('/')
  return '/design-studio/' + encodeURIComponent(slug) + '/' + parts
}

function PageThumb({ slug, page, device }) {
  return h(
    'div',
    { className: 'ds-page-thumb' + (device ? ' is-screen' : '') },
    h('iframe', {
      src: relHref(slug, page.path),
      title: page.name + ' preview',
      loading: 'lazy',
      tabIndex: -1,
      scrolling: 'no',
    }),
  )
}

function assetHref(slug, asset) {
  const rel = String(asset.path || '').split('/').map(encodeURIComponent).join('/')
  return '/design-studio/' + encodeURIComponent(slug) + '/' + rel + '?v=' + String(asset.hash || '').slice(0, 12)
}

function styleColor(style, key) {
  const vars = (style && style.vars) || {}
  return vars[key] || vars['--accent'] || '#c9a227'
}

// ================= workspace view (conversation.view tab) =================
export function StudioView(props) {
  // `sessionId` is a standard prop of conversation.view in the current
  // slot contract. The old conditional `useSession()` fallback violated
  // React's hook order and is gone.
  const sessionId = props && props.sessionId ? String(props.sessionId) : ''
  // The harness unmounts this view whenever another conversation tab is shown; these choices are
  // retained per conversation so returning restores the tab, design, page and unsent drafts.
  const viewScope = 'session:' + (sessionId || 'none')
  const [systems, setSystems] = React.useState(null)
  const [selected, setSelected] = useRetainedState(viewScope, 'selected', '')
  const [pages, setPages] = React.useState(null)
  const [activePage, setActivePage] = useRetainedState(viewScope, 'page', 'index')
  const [pageOpen, setPageOpen] = React.useState(false)
  const [pageName, setPageName] = React.useState('')
  const [pageSlug, setPageSlug] = React.useState('')
  const [pageBusy, setPageBusy] = React.useState(false)
  const [newSlug, setNewSlug] = React.useState('')
  const [newDevice, setNewDevice] = React.useState('')
  const [zipPath, setZipPath] = React.useState('')
  const [tick, setTick] = React.useState(0)
  const [busy, setBusy] = React.useState('')
  const [log, setLog] = React.useState('')
  const [err, setErr] = React.useState('')
  const [review, setReview] = React.useState(null)
  const [keyState, setKeyState] = React.useState(null)
  const [harnessState, setHarnessState] = React.useState(null)
  const [agentMsg, setAgentMsg] = useRetainedState(viewScope, 'agentDraft', '')
  const [agentHistory, setAgentHistory] = React.useState([])
  const [agentBusy, setAgentBusy] = React.useState(false)
  const [agentImage, setAgentImage] = React.useState('')
  const [selectMode, setSelectMode] = React.useState(false)
  const [selection, setSelection] = React.useState(null)
  const [workspaceTab, setWorkspaceTab] = useRetainedState(viewScope, 'tab', 'preview')
  const [requestedViewport, setPreviewViewport] = useRetainedState(viewScope, 'viewport', '')
  const [previewFit, setPreviewFit] = useRetainedState(viewScope, 'fit', true)
  const [previewGuides, setPreviewGuides] = useRetainedState(viewScope, 'guides', false)
  // Animation cycles found in the preview: null = not scanned yet.
  const [motionState, setMotionState] = React.useState(null)
  const [defaultStyleScope, setDefaultStyleScope] = React.useState('design')
  const [styleScope, setStyleScope] = React.useState('design')
  const [stylePreview, setStylePreview] = React.useState(null)
  const [styleApplied, setStyleApplied] = React.useState(null)
  const [styleTour, setStyleTour] = React.useState(null)
  const [freezeOpen, setFreezeOpen] = React.useState(false)
  const [thawOpen, setThawOpen] = React.useState(false)
  const [freezeTarget, setFreezeTarget] = React.useState('')
  const [freezeNote, setFreezeNote] = React.useState('')
  const [freezeCustom, setFreezeCustom] = React.useState(false)
  const [projectOptions, setProjectOptions] = React.useState([])
  const [projectLoading, setProjectLoading] = React.useState(false)
  const stylePreviewRef = React.useRef ? React.useRef(null) : { current: null }
  const stylePoolRef = React.useRef ? React.useRef([]) : { current: [] }
  const styleTourTrackRef = React.useRef ? React.useRef(null) : { current: null }
  const [assets, setAssets] = React.useState([])
  const [assetsOpen, setAssetsOpen] = React.useState(false)
  const stampRef = React.useRef(true)
  const listRevision = React.useRef(0)
  const configRevision = React.useRef(0)
  const pageRevision = React.useRef(0)
  const historyRevision = React.useRef(0)
  const reviewRevision = React.useRef(0)
  const agentRequest = React.useRef(null)
  const [editMsg, setEditMsg] = useRetainedState(viewScope, 'editDraft', '')
  const [dsReply, setDsReply] = React.useState('')
  const [outline, setOutline] = React.useState(null)
  let editInputEl = null
  const setEditInputRef = (el) => {
    editInputEl = el
  }
  const frameRef = React.useRef(null)
  const motionTimer = React.useRef(null)
  React.useEffect(() => () => clearTimeout(motionTimer.current), [selected, activePage, tick, workspaceTab])
  let imgInputEl = null
  let docInputEl = null
  const setImgInputRef = (el) => {
    imgInputEl = el
  }
  const setDocInputRef = (el) => {
    docInputEl = el
  }
  let agentBodyEl = null
  const setAgentBodyRef = (el) => {
    agentBodyEl = el
  }
  const [confirmDelete, setConfirmDelete] = React.useState(false)
  // Ask-DeepSeek run tracking: a live banner in this tab while DeepSeek
  // works (queued -> running -> finished), then auto-verify detection.
  const [dsRun, setDsRun] = React.useState(null)
  const [runTick, setRunTick] = React.useState(0)
  const [appOpenedSlug, setAppOpenedSlug] = React.useState('')
  const [appBusy, setAppBusy] = React.useState(false)
  const appBusyRef = React.useRef(false)
  const pendingStyleProjectRef = React.useRef('')
  function updateAppBusy(value) { appBusyRef.current = value; setAppBusy(value) }
  const selectedRef = React.useRef ? React.useRef(selected) : { current: selected }
  const scopeSeededRef = React.useRef ? React.useRef(false) : { current: false }

  const useBeforePaint = React.useLayoutEffect || React.useEffect
  const rootRef = React.useRef(null)
  const [autoViewport, setAutoViewport] = React.useState('desktop')
  useBeforePaint(() => {
    const root = rootRef.current
    if (!root) return
    function measure() {
      if (root.clientWidth) setAutoViewport(preferredViewport(root.clientWidth))
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(root)
    return () => observer.disconnect()
  }, [])

  // ---------- target-aware chrome ----------
  // A design's target decides where it is verified (web | device | android |
  // compose). The App view is that target's screen mirror and only exists for an
  // app target; the panel viewport and template kit only exist for a device.
  const selForPlan = (systems || []).find((s) => s.slug === selected) || null
  const targetInfo = (selForPlan && selForPlan.target) || null
  const planIsDevice = targetInfo ? targetInfo.kind === 'device' : Boolean(selForPlan && selForPlan.device)
  const targetKind = targetInfo ? targetInfo.kind : planIsDevice ? 'device' : 'web'
  const tabPlan = planTabs({ kind: targetKind })
  const activeTab = resolveTab(workspaceTab, tabPlan)
  const viewportKeys = planViewports({ kind: targetKind, sizes: PREVIEW_SIZES })

  // Derive the right viewport in the first render. Waiting for an effect here
  // briefly mounts a desktop iframe inside a round bezel (or the reverse).
  const previewViewport = selectedRef.current === selected && viewportKeys.includes(requestedViewport)
    ? requestedViewport : viewportKeys.includes(autoViewport) ? autoViewport : viewportKeys[0]

  const motionList = motionState && Array.isArray(motionState.list) ? motionState.list : null
  const motionPaused = Boolean(motionState && motionState.paused)

  React.useEffect(() => {
    // Until the list arrives, the default web plan cannot tell us whether
    // the retained App or Templates tab is available for this design.
    if (selForPlan && activeTab !== workspaceTab) setWorkspaceTab(activeTab)
  }, [selForPlan, activeTab, workspaceTab])

  // Changing the target retargets the whole Studio: the App view appears for an
  // app target, the Screen viewport for a panel. It is one decision, not a tab.
  async function setDesignTarget(kind) {
    if (!selected || busy !== '' || kind === targetKind) return
    setBusy('setting the target…')
    setErr('')
    try {
      const res = await call('studio.target.set', { slug: selected, target: kind })
      if (!res.ok) {
        setErr(res.error || 'could not set the target')
        return
      }
      await refreshCatalog()
      if (kind === 'device') {
        setPreviewViewport('screen')
        setWorkspaceTab('preview')
      } else if (kind === 'android' || kind === 'compose') {
        setWorkspaceTab('app')
      } else {
        setWorkspaceTab('preview')
      }
      const app = res.data && res.data.app && res.data.app.package ? ' · ' + res.data.app.package : ''
      setLog('target: ' + (kind === 'device' ? '466 panel' : kind) + app)
    } catch (e) {
      setErr(String((e && e.message) || e))
    } finally {
      setBusy('')
    }
  }

  function scanMotion() {
    const list = describeAnimations(frameRef.current?.contentDocument)
    setMotionState((current) => ({ list, paused: Boolean(current && current.paused) }))
    if (motionPaused) setAnimationsPaused(frameRef.current?.contentDocument, true)
  }

  function toggleMotionPaused() {
    const next = !motionPaused
    setAnimationsPaused(frameRef.current?.contentDocument, next)
    setMotionState((current) => ({ list: (current && current.list) || null, paused: next }))
    setLog(next ? 'motion paused — one frame is on screen' : 'motion running again')
  }

  function toggleOneCycle(item) {
    const paused = toggleAnimation(frameRef.current?.contentDocument, item.name, item.ms)
    if (paused === null) {
      scanMotion()
      return
    }
    setMotionState((current) => {
      const list = current && Array.isArray(current.list) ? current.list : []
      return {
        paused: Boolean(current && current.paused),
        list: list.map((entry) => (entry.name === item.name && entry.ms === item.ms ? Object.assign({}, entry, { state: paused ? 'paused' : 'running' }) : entry)),
      }
    })
  }

  React.useEffect(() => {
    if (activeTab === 'app' && selected) setAppOpenedSlug(selected)
  }, [activeTab, selected])

  React.useEffect(() => {
    if (appBusy || !pendingStyleProjectRef.current) return
    const slug = pendingStyleProjectRef.current
    pendingStyleProjectRef.current = ''
    handleStyleCreated(slug).catch((e) => setErr(String((e && e.message) || e)))
  }, [appBusy])

  // Keep the agent chat pinned to the newest entry while it works.
  React.useEffect(() => {
    if (agentBodyEl) agentBodyEl.scrollTop = agentBodyEl.scrollHeight
  }, [agentHistory, agentBusy, err])

  // Switching the selected design system always re-arms the delete confirm.
  React.useEffect(() => {
    setConfirmDelete(false)
  }, [selected])

  // ---- Ask-DeepSeek live banner: track the main conversation's turn state ----
  React.useEffect(() => {
    if (!dsRun || dsRun.phase === 'finished' || dsRun.phase === 'untracked') return
    const face = studioSession(sessionId)
    if (!face || typeof face.subscribe !== 'function') {
      setDsRun((prev) => (prev && prev.phase === 'queued' ? { ...prev, phase: 'untracked' } : prev))
      return
    }
    let lastRunning = false
    try {
      lastRunning = Boolean(face.getSnapshot().running)
    } catch (_) {}
    const unsub = face.subscribe(() => {
      let running = false
      try {
        running = Boolean(face.getSnapshot().running)
      } catch (_) {
        return
      }
      if (running && !lastRunning) {
        setDsRun((prev) => (prev && (prev.phase === 'queued' || prev.phase === 'untracked') ? { ...prev, phase: 'running' } : prev))
      } else if (!running && lastRunning) {
        setDsRun((prev) => (prev && prev.phase === 'running' ? { ...prev, phase: 'finished', finishedAt: Date.now() } : prev))
      }
      lastRunning = running
    })
    return unsub
  }, [dsRun ? dsRun.phase : null, sessionId])

  // While queued/running, tick the elapsed clock once per second.
  React.useEffect(() => {
    if (!dsRun || dsRun.phase === 'finished' || dsRun.phase === 'untracked') return
    const timer = setInterval(() => setRunTick((n) => n + 1), 1000)
    return () => clearInterval(timer)
  }, [dsRun ? dsRun.phase : null])

  // Subscription events are not guaranteed when the panel mounts after the
  // main turn already started (or when a turn ends without a final event).
  // Poll the binding so queued/running cannot stick forever, and give up on
  // an unobserved pickup after a short grace period.
  React.useEffect(() => {
    if (!dsRun || dsRun.phase === 'finished' || dsRun.phase === 'untracked') return
    const poll = () => {
      const face = studioSession(sessionId)
      if (!face || typeof face.getSnapshot !== 'function') return
      let running = false
      try {
        running = Boolean(face.getSnapshot().running)
      } catch (_) {
        return
      }
      if (running) {
        setDsRun((prev) => (prev && (prev.phase === 'queued' || prev.phase === 'untracked') ? { ...prev, phase: 'running' } : prev))
        return
      }
      setDsRun((prev) => {
        if (!prev) return prev
        if (prev.phase === 'running') return { ...prev, phase: 'finished', finishedAt: Date.now() }
        if (prev.phase === 'queued' && Date.now() - (prev.startedAt || 0) > 8000) return { ...prev, phase: 'untracked' }
        return prev
      })
    }
    const timer = setInterval(poll, 1000)
    return () => clearInterval(timer)
  }, [dsRun ? dsRun.phase : null, sessionId])

  // A finished/untracked run is information, not a permanent badge. Clear it
  // automatically; the × button is still available for immediate dismissal.
  React.useEffect(() => {
    if (!dsRun || (dsRun.phase !== 'finished' && dsRun.phase !== 'untracked')) return
    const timer = setTimeout(() => setDsRun(null), 8000)
    return () => clearTimeout(timer)
  }, [dsRun ? dsRun.phase : null])

  // After DeepSeek finishes, watch the design-agent history for the
  // AUTO-VERIFY reply so the banner can say the result was verified.
  React.useEffect(() => {
    if (!dsRun || dsRun.phase !== 'finished' || dsRun.verified) return
    const finishedAt = dsRun.finishedAt || Date.now()
    return pollWhileVisible(async signal => {
      const result = await call('studio.agent.history', { slug: selected }, signal)
      if (signal.aborted || !result.ok || !Array.isArray(result.data)) return
      const verified = result.data.some(e => e?.role === 'design-agent' && new Date(e.at).getTime() >= finishedAt - 3000)
      if (verified) setDsRun(prev => prev?.phase === 'finished' ? { ...prev, verified: true } : prev)
    }, 2000, false)
  }, [dsRun ? dsRun.phase : null, dsRun ? dsRun.verified : false, selected])

  async function deleteSelected() {
    if (appBusyRef.current || !selected) return
    if (!confirmDelete) {
      setConfirmDelete(true)
      return
    }
    setConfirmDelete(false)
    setBusy('deleting…')
    setErr('')
    try {
      const res = await call('studio.delete', { slug: selected })
      if (!res.ok) {
        setErr(res.error || 'delete failed')
        return
      }
      setLog('deleted ' + selected + ' (folder, zip, reviews, agent history)')
      await refreshCatalog()
    } catch (e) {
      setErr(String((e && e.message) || e))
    } finally {
      setBusy('')
    }
  }

  function openFreeze() {
    if (appBusyRef.current) return
    setErr('')
    setFreezeTarget('')
    setFreezeNote('')
    setFreezeCustom(false)
    setProjectOptions([])
    setFreezeOpen(true)
    setProjectLoading(true)
    call('studio.project', { sessionId })
      .then((res) => {
        if (!res.ok || !res.data) {
          setFreezeCustom(true)
          return
        }
        const options = Array.isArray(res.data.options) ? res.data.options : []
        setProjectOptions(options)
        setFreezeTarget(res.data.defaultPath || (options[0] && options[0].path) || '')
      })
      .catch(() => setFreezeCustom(true))
      .finally(() => setProjectLoading(false))
  }

  async function freezeDesign() {
    if (appBusyRef.current || !selected) return
    setBusy('freezing design…')
    setErr('')
    try {
      const res = await call('studio.freeze', {
        slug: selected,
        implementation: freezeTarget.trim(),
        note: freezeNote.trim(),
        sessionId,
      })
      if (!res.ok) {
        setErr(res.error || 'freeze failed')
        return
      }
      setFreezeOpen(false)
      if (stylePreviewRef.current) clearStylePreview(true)
      setLog('design frozen — ' + selected + ' is read-only; implementation target: ' + ((res.data && res.data.implementation) || freezeTarget.trim() || 'not recorded'))
      await refreshCatalog()
    } catch (e) {
      setErr(String((e && e.message) || e))
    } finally {
      setBusy('')
    }
  }

  async function thawDesign() {
    if (appBusyRef.current || !selected) return
    setBusy('thawing design…')
    setErr('')
    try {
      const res = await call('studio.unfreeze', { slug: selected, confirm: true })
      if (!res.ok) {
        setErr(res.error || 'thaw failed')
        return
      }
      setThawOpen(false)
      setLog('design thawed — ' + selected + ' is editable again')
      await refreshCatalog()
    } catch (e) {
      setErr(String((e && e.message) || e))
    } finally {
      setBusy('')
    }
  }

  async function refreshCatalog(checkExternal = false) {
    const listArgs = {}
    if (sessionId) listArgs.sessionId = sessionId
    const revision = ++listRevision.current
    const sys = await call('studio.list', listArgs)
    if (revision !== listRevision.current) return
    if (sys.ok && Array.isArray(sys.data) && !appBusyRef.current) {
      if (checkExternal && selForPlan && selectedRef.current === selected) {
        const next = sys.data.find(s => s.slug === selected)
        if (next && next.stamp?.hash !== selForPlan.stamp?.hash) setTick(t => t + 1)
      }
      setSystems(sys.data)
      setSelected((prev) => (prev && sys.data.some((s) => s.slug === prev) ? prev : sys.data.length ? sys.data[0].slug : ''))
    } else if (!sys.ok) {
      setErr(sys.error || 'list failed')
    }
  }

  // Credential and provider discovery can outlast the catalog read. Keep it
  // off the critical path and don't repeat it on every local edit.
  async function refreshPreferences() {
    const revision = ++configRevision.current
    const cfg = await call('studio.config')
    if (revision === configRevision.current && cfg.ok && cfg.data) {
      if (cfg.data.key) setKeyState(cfg.data.key)
      setHarnessState(cfg.data.harness || null)
      const configuredScope = cfg.data.config && cfg.data.config.defaultStyleScope
      if (configuredScope === 'design' || configuredScope === 'page') {
        setDefaultStyleScope(configuredScope)
        if (!scopeSeededRef.current) {
          setStyleScope(configuredScope)
          scopeSeededRef.current = true
        }
      }
    }
  }

  function refresh() {
    return Promise.all([refreshCatalog(true), refreshPreferences()])
  }

  React.useEffect(() => {
    refresh().catch((e) => setErr(String((e && e.message) || e)))
    return () => { listRevision.current++; configRevision.current++ }
  }, [])

  // The asset manager already reads the manifest. Only fetch it separately
  // when the sidebar is visible without a manager supplying its thumbnails.
  const showAssetSidebar = !assetsOpen && !['app', 'preview', 'pages', 'use-case', 'assets'].includes(activeTab)
  React.useEffect(() => {
    if (!showAssetSidebar || !selForPlan) return
    const controller = new AbortController()
    call('studio.assets', { slug: selected }, controller.signal).then(res => {
      if (controller.signal.aborted) return
      if (res.ok && Array.isArray(res.data)) setAssets(res.data)
      else setErr(res.error || 'could not load assets')
    })
    return () => controller.abort()
  }, [showAssetSidebar, selected, selForPlan?.slug, selForPlan?.stamp?.hash])

  function updateAssetSidebar(list) {
    if (selectedRef.current === selected) setAssets(list)
  }

  async function loadPages(signal) {
    if (!selected) {
      setPages(null)
      return
    }
    const slug = selected
    const revision = ++pageRevision.current
    const res = await call('studio.pages.list', { slug }, signal)
    if (signal.aborted || selectedRef.current !== slug || pageRevision.current !== revision) return
    if (!res.ok) {
      setErr(res.error || 'could not load pages')
      return
    }
    const data = res.data || {}
    const list = Array.isArray(data.pages) ? data.pages : []
    setPages(data)
    setActivePage((current) => (list.some((p) => p.id === current) ? current : data.default || 'index'))
  }

  React.useEffect(() => {
    const controller = new AbortController()
    loadPages(controller.signal)
    return () => controller.abort()
  }, [selected, tick])

  // Only explicit viewport choices persist. Keep following the Studio pane
  // while the user has not selected an override for this design.
  useBeforePaint(() => {
    if (selForPlan && requestedViewport && !viewportKeys.includes(requestedViewport)) setPreviewViewport('')
  }, [targetKind, requestedViewport, selForPlan])

  // Most ticks need only the catalog metadata. Periodically reconcile the
  // file list for out-of-band changes that did not produce a stamp.
  React.useEffect(() => {
    if (!systems || busy || pageBusy) return undefined
    const args = sessionId ? { sessionId } : {}
    let reconcileAt = Date.now() + 60000
    return pollWhileVisible(async signal => {
      if (appBusyRef.current) return
      const revision = listRevision.current
      const stale = () => signal.aborted || revision !== listRevision.current || appBusyRef.current
      if (stampRef.current && Date.now() < reconcileAt) {
        const stamps = await call('studio.stamps', args, signal)
        if (stale()) return
        if (!stamps.ok) {
          // An older host can still serve the complete design list.
          if (stamps.error !== 'unknown api method: studio.stamps') return
          stampRef.current = false
        } else if (Array.isArray(stamps.data) && sameDesignStamps(systems, stamps.data)) return
      }
      const res = await call('studio.list', args, signal)
      if (stale() || !res.ok || !Array.isArray(res.data)) return
      reconcileAt = Date.now() + 60000
      const next = res.data.find(s => s.slug === selected)
      // Legacy hosts and minute reconciliations send a complete listing.
      // Preserve references on identical reads to keep the active tree idle.
      if (sameDesignStamps(systems, res.data) && systems.every((system, i) => {
        const row = res.data[i]
        return system.zip?.at === row.zip?.at && system.hasPreview === row.hasPreview &&
          system.files?.length === row.files?.length &&
          (!system.files || system.files.every((file, j) => file.path === row.files[j].path && file.size === row.files[j].size))
      })) return
      setSystems(res.data)
      if (!next) {
        setSelected(res.data.length ? res.data[0].slug : '')
      } else if (next.stamp?.hash !== selForPlan?.stamp?.hash) {
        setTick(t => t + 1)
      }
    }, 1500, false)
  }, [systems, selected, sessionId, busy, pageBusy])

  React.useEffect(() => {
    if (activeTab !== 'preview' && selectMode) setSelectMode(false)
  }, [activeTab])

  React.useEffect(() => {
    if (!selectMode) {
      frameRef.current?.contentDocument?.__dsSelCleanup?.()
      return
    }
    // ONE click = one selection: capture the element, exit select mode,
    // and open the change popup (autofocus handled by the selection effect).
    injectSelector(frameRef.current, (sel) => {
      setErr('')
      setSelection(sel)
      setSelectMode(false)
      setDsReply('')
    }, () => setSelectMode(false))
  }, [selectMode, selected, tick])

  // When the change popup opens, put the cursor straight into the input.
  React.useEffect(() => {
    if (selection && editInputEl) editInputEl.focus()
  }, [selection])

  function closeSelection() {
    setSelection(null)
    setEditMsg('')
    setDsReply('')
  }

  async function saveSelection() {
    if (!selected || !selection) return
    setBusy('saving request…')
    setErr('')
    try {
      const req = editMsg.trim() || '(no request text — the operator will explain the desired change in chat)'
      const res = await call('studio.selection.save', { slug: selected, selection: selection, request: req })
      if (!res.ok) {
        setErr(res.error || 'save failed')
        return
      }
      setLog('edit request saved → ' + res.data.path + ' — not sent; press Ask DeepSeek when ready')
      setSelection(null)
      setEditMsg('')
      setDsReply('')
    } catch (e) {
      setErr(String((e && e.message) || e))
    } finally {
      setBusy('')
    }
  }

  async function clearSelectionRequest() {
    if (!selected) return
    setBusy('clearing…')
    setErr('')
    try {
      const res = await call('studio.selection.clear', { slug: selected })
      if (!res.ok) {
        setErr(res.error || 'clear failed')
        return
      }
      setSelection(null)
      setEditMsg('')
      setLog('edit request cleared for ' + selected)
    } catch (e) {
      setErr(String((e && e.message) || e))
    } finally {
      setBusy('')
    }
  }

  function quickRequest(text) {
    setEditMsg(text)
  }

  // DeepSeek flow: the MAIN conversation agent is the primary editor.
  // Save the element reference (EDIT_REQUEST.md), then hand the request to
  // the main chat through the retained Session binding. DeepSeek applies
  // the change itself and invokes the design agent on its own when it
  // needs a visual read (design_studio action agent reports back).
  async function askDeepSeek() {
    if (!selected || !selection) return
    const ask = editMsg.trim()
    if (!ask) return
    setBusy('saving request…')
    setErr('')
    try {
      const saveRes = await call('studio.selection.save', { slug: selected, selection: selection, request: ask, verifyAfter: true, sessionId })
      if (!saveRes.ok) {
        setErr(saveRes.error || 'save failed')
        return
      }
      setBusy('sending to DeepSeek…')
      const promptText =
        'Design Studio: in the "' + selected + '" mockup I selected element "' + (selection.cssPath || selection.tag) + '"' +
        (selection.classPath ? ' (classes: ' + selection.classPath + ')' : '') +
        ' and asked: ' + ask + '. ' +
        'The full element reference is saved at ' + ((sel && sel.root) ? sel.root : 'the design root') + '/' + selected + '/EDIT_REQUEST.md — read it and apply the change to the mockup files yourself with your file tools (you are the primary editor, not the design agent). ' +
        'When you need a visual read you cannot make yourself, invoke the design agent (design_studio action agent, slug "' + selected + '") with a precise question — it will inspect the files and report back to you, then you finish the edit. ' +
        'Reply with a short summary of what you changed.'
      const sent = await queueStudioPrompt(sessionId, promptText)
      if (!sent.ok) {
        setErr(sent.error + ' Use "Save only" and ask DeepSeek in the main conversation instead.')
        return
      }
      setDsRun({ phase: 'queued', request: ask, startedAt: Date.now(), finishedAt: null, verified: false })
      setRunTick(0)
      setLog('sent to DeepSeek in the main chat — it edits the files itself, and the studio auto-runs a design-agent verification after the edits settle')
      setSelection(null)
      setEditMsg('')
      setDsReply('')
    } catch (e) {
      setErr(String((e && e.message) || e))
    } finally {
      setBusy('')
    }
  }

  async function askDesignAgent() {
    if (!selected || !selection) return
    const ask = editMsg.trim()
    if (!ask) return
    setBusy('design agent working…')
    setErr('')
    setDsReply('')
    try {
      const msg =
        'The operator selected element "' + (selection.cssPath || selection.tag) + '"' +
        (selection.classPath ? ' (classes: ' + selection.classPath + ')' : '') +
        ' and asked: ' + ask +
        '. Edit the design files yourself to change that element (which css rules/classes to edit, values, layout notes). Also include any related cleanup needed to make the change coherent — e.g. when removing the element, also remove/clean its now-empty wrapper and styles that only served it. Then reply with a short summary of the edits.'
      const agentAskArgs = { slug: selected, message: msg }
      if (sessionId) agentAskArgs.sessionId = sessionId
      const res = await call('studio.agent', agentAskArgs)
      if (selectedRef.current !== selected) return
      historyRevision.current++
      if (!res.ok || !res.data || !res.data.ok) {
        if (res.data && Array.isArray(res.data.history)) setAgentHistory(res.data.history)
        setErr((res.data && res.data.notes) || res.error || 'design agent failed')
        return
      }
      const reply = String(res.data.reply || '')
      setDsReply(reply + '\n\n— design agent (' + (res.data.model || 'harness agent') + ') — files edited')
      setAgentHistory(res.data.history || [])
      setTick((t) => t + 1) // reload the live preview so the change is visible
      await refreshCatalog()
      setEditMsg('')
    } catch (e) {
      setErr(String((e && e.message) || e))
    } finally {
      setBusy('')
    }
  }

  React.useEffect(() => {
    if (!selected) return
    const controller = new AbortController()
    const { signal } = controller
    const reviewVersion = reviewRevision.current
    const historyVersion = historyRevision.current
    call('studio.review.get', { slug: selected }, signal).then(r => {
      if (!signal.aborted && reviewVersion === reviewRevision.current) setReview(r.ok && r.data ? r.data : null)
    })
    call('studio.agent.history', { slug: selected }, signal).then(r => {
      if (!signal.aborted && historyVersion === historyRevision.current) setAgentHistory(r.ok && Array.isArray(r.data) ? r.data : [])
    })
    return () => controller.abort()
  }, [selected])

  React.useEffect(() => {
    if (!selected) return
    const controller = new AbortController()
    const { signal } = controller
    call('studio.outline', { slug: selected }, signal).then(r => {
      if (!signal.aborted) setOutline(r.ok && r.data ? r.data : null)
    })
    return () => controller.abort()
  }, [selected, tick])

  // No late activity update may replace the final answer.
  React.useEffect(() => {
    if (!agentBusy || !selected || agentRequest.current?.slug !== selected) return
    const request = agentRequest.current
    return pollWhileVisible(async signal => {
      const r = await call('studio.agent.history', { slug: selected }, signal)
      if (!signal.aborted && agentRequest.current === request && r.ok && Array.isArray(r.data)) setAgentHistory(r.data)
    }, 1200, false)
  }, [agentBusy, selected])

  async function sendAgent() {
    const msg = agentMsg.trim()
    if (agentRequest.current || !selected || !msg || (sel && sel.frozen)) return
    const slug = selected
    const request = { slug }
    agentRequest.current = request
    historyRevision.current++
    setAgentBusy(true)
    setErr('')
    try {
      const agentArgs = { slug, message: msg }
      if (agentImage) agentArgs.images = [agentImage]
      if (sessionId) agentArgs.sessionId = sessionId
      const res = await call('studio.agent', agentArgs)
      if (agentRequest.current !== request || selectedRef.current !== slug) return
      historyRevision.current++
      if (!res.ok || !res.data || !res.data.ok) {
        if (res.data && Array.isArray(res.data.history)) setAgentHistory(res.data.history)
        setErr((res.data && res.data.notes) || res.error || 'design agent failed')
        return
      }
      setAgentHistory(res.data.history || [])
      setAgentMsg(current => current === agentMsg ? '' : current)
      await refreshCatalog()
      if (selectedRef.current !== slug) return
      setTick((t) => t + 1) // the agent edited the files itself — reload the preview
      setLog('design agent finished (harness engine) — preview reloaded with its edits')
    } catch (e) {
      setErr(String((e && e.message) || e))
    } finally {
      if (agentRequest.current === request) {
        agentRequest.current = null
        setAgentBusy(false)
      }
    }
  }

  function copyText(text) {
    return function () {
      try {
        if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(String(text)).then(
            () => setLog('copied to clipboard'),
            () => setLog('copy failed'),
          )
        } else {
          setLog('clipboard unavailable in this client')
        }
      } catch (_) {
        setLog('copy failed')
      }
    }
  }

  async function createSystem() {
    if (appBusyRef.current) return
    const slug = newSlug.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '')
    if (!slug) return
    setBusy('creating…')
    setErr('')
    try {
      const createArgs = { slug }
      if (sessionId) createArgs.sessionId = sessionId
      if (newDevice === 'android' || newDevice === 'compose') createArgs.target = newDevice
      else if (newDevice) createArgs.device = newDevice
      const res = await call('studio.create', createArgs)
      if (!res.ok) {
        setErr(res.error || 'create failed')
        return
      }
      await refreshCatalog()
      if (!appBusyRef.current) setSelected(slug)
      setNewSlug('')
      setCreating(false)
      const target = PREVIEW_DEVICES.find(d => d.id === newDevice)
      if (newDevice && newDevice !== 'android' && newDevice !== 'compose') {
        setPreviewViewport('screen')
      } else if (newDevice === 'android' || newDevice === 'compose') {
        setWorkspaceTab('app')
      }
      setLog(
        'created ' + slug +
          (newDevice && target ? ' for ' + target.label : '') +
          (res.data.sessionId ? ' (bound to this conversation)' : ''),
      )
    } catch (e) {
      setErr(String((e && e.message) || e))
    } finally {
      setBusy('')
    }
  }

  // A template lands as a finished screen: select it, open Preview on the panel
  // viewport, and say what happened. The pack's prompt is now the design brief.
  async function handleTemplateCreated(slug) {
    if (!slug) return
    await refreshCatalog()
    if (!appBusyRef.current) setSelected(slug)
    setWorkspaceTab('preview')
    setPreviewViewport('screen')
    setTick((t) => t + 1)
    setLog('created ' + slug + ' from a template — its prompt pack is now design_prompts_forcoders.md')
  }

  function openPageModal() {
    setErr('')
    setPageName('')
    setPageSlug('')
    setPageOpen(true)
  }

  async function createPageNow() {
    const name = pageName.trim()
    const id = (pageSlug.trim() || name)
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
    if (!selected || !name || !id) {
      setErr('page name and id are required')
      return
    }
    setPageBusy(true)
    setErr('')
    try {
      const res = await call('studio.pages.create', { slug: selected, pageId: id, name })
      if (selectedRef.current !== selected) return
      if (!res.ok) {
        setErr(res.error || 'page creation failed')
        return
      }
      // The write returns the canonical page. Publish it with the selection
      // so the frame can navigate directly, even if an older list is pending.
      pageRevision.current++
      setPages(current => ({
        ...current, default: current?.default || 'index',
        pages: [...(current?.pages || []).filter(page => page.id !== id), res.data],
      }))
      setPageOpen(false)
      setPageName('')
      setPageSlug('')
      setActivePage(id)
      setWorkspaceTab('preview')
      // Reconcile a previously pending manifest and the new file outline.
      // React batches this with the new page, so the frame navigates once.
      setTick(t => t + 1)
      await refreshCatalog()
      if (selectedRef.current !== selected) return
      setLog('created page ' + id + ' — ' + name)
    } catch (e) {
      setErr(String((e && e.message) || e))
    } finally {
      if (selectedRef.current === selected) setPageBusy(false)
    }
  }

  async function zipSelected() {
    if (appBusyRef.current || !selected) return
    setBusy('zipping…')
    setErr('')
    setZipPath('')
    try {
      const res = await call('studio.zip', { slug: selected })
      if (selectedRef.current !== selected) return
      if (!res.ok) {
        setErr(res.error || 'zip failed')
        return
      }
      setZipPath(res.data.zip)
      setLog('zip ready: ' + res.data.zip)
    } catch (e) {
      setErr(String((e && e.message) || e))
    } finally {
      setBusy('')
    }
  }

  async function revealZip() {
    if (appBusyRef.current || !selected || !zipPath) return
    setBusy('opening…')
    setErr('')
    try {
      const res = await call('studio.reveal', { slug: selected })
      if (!res.ok) {
        setErr(res.error || 'open failed')
        return
      }
      setLog('file manager opened for ' + res.data.revealed)
    } catch (e) {
      setErr(String((e && e.message) || e))
    } finally {
      setBusy('')
    }
  }

  async function capturePreview() {
    if (!selected || (sel && sel.frozen)) return
    setBusy('capturing preview…')
    setErr('')
    try {
      const res = await call('studio.snapshot', { slug: selected, pageId: activePageInfo?.id })
      if (selectedRef.current !== selected) return
      if (currentPage.current !== activePagePath) {
        if (res.ok) await refreshCatalog()
        return
      }
      if (!res.ok) {
        setErr(res.error || 'preview capture failed')
        return
      }
      const r = res.data || {}
      setAgentImage(r.dest || '')
      setLog(
        'preview captured → ' + r.dest +
        (r.w && r.h ? ' (' + r.w + '×' + r.h + ')' : '') +
        ' — it is selected for Review / the design agent',
      )
      await refreshCatalog()
    } catch (e) {
      if (selectedRef.current === selected && currentPage.current === activePagePath) setErr(String((e && e.message) || e))
    } finally {
      setBusy('')
    }
  }

  async function openInSystemBrowser(slug) {
    if (!slug) return
    setErr('')
    try {
      const res = await call('studio.openPreview', { slug, pageId: activePageInfo?.id })
      if (selectedRef.current !== slug) return
      if (!res.ok) {
        setErr(res.error || 'could not launch the system browser')
        return
      }
      setLog('opened in your system browser: ' + (res.data && res.data.url ? res.data.url : ''))
    } catch (e) {
      setErr(String((e && e.message) || e))
    }
  }

  async function reloadAfterHistory() {
    await refreshCatalog()
    setTick((t) => t + 1)
  }

  function applyStyleToFrame(style) {
    const root = frameRef.current?.contentDocument?.documentElement
    if (!style || !root) return false
    const vars = style.vars || {}
    for (const key of Object.keys(vars)) {
      if (vars[key] !== undefined && vars[key] !== null && vars[key] !== '') {
        root.style.setProperty(key, String(vars[key]))
      }
    }
    root.setAttribute('data-style-preview', style.id || '')
    return true
  }

  function previewStyle(style, pool) {
    if (!style) return
    stylePoolRef.current = Array.isArray(pool) && pool.length ? pool : [style]
    stylePreviewRef.current = style
    setStyleApplied(null)
    setStyleTour(null)
    setStylePreview(style)
    setWorkspaceTab('preview')
    applyStyleToFrame(style)
  }

  function tryAnotherStyle() {
    if (!stylePreview) return
    const pool = (stylePoolRef.current || []).filter((s) => s.id !== stylePreview.id)
    if (!pool.length) return
    const pick = Object.assign({}, pool[Math.floor(Math.random() * pool.length)], { fontMode: stylePreview.fontMode || 'auto' })
    stylePreviewRef.current = pick
    setStyleApplied(null)
    setStylePreview(pick)
    applyStyleToFrame(pick)
  }

  function startStyleTour(styles) {
    const pool = (Array.isArray(styles) ? styles : []).filter((s) => s && s.id)
    if (!pool.length) return
    const first = pool[0]
    stylePoolRef.current = pool
    stylePreviewRef.current = first
    setStyleApplied(null)
    setStyleTour({ styles: pool, index: 0 })
    setStylePreview(first)
    setWorkspaceTab('preview')
    applyStyleToFrame(first)
    try {
      if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') window.scrollTo({ top: 0, behavior: 'smooth' })
      if (typeof document !== 'undefined') {
        const root = document.querySelector('.ds-root')
        if (root) root.scrollTop = 0
      }
    } catch (_) {}
  }

  function goTour(index) {
    if (!styleTour || !styleTour.styles.length) return
    const count = styleTour.styles.length
    const next = ((index % count) + count) % count
    const style = styleTour.styles[next]
    stylePreviewRef.current = style
    setStyleApplied(null)
    setStylePreview(style)
    setStyleTour(Object.assign({}, styleTour, { index: next }))
    applyStyleToFrame(style)
  }

  function stepTour(delta) {
    if (!styleTour) return
    goTour(styleTour.index + delta)
  }

  function closeStyleTour() {
    setStyleTour(null)
    clearStylePreview(true)
  }

  React.useEffect(() => {
    if (!styleTour || activeTab !== 'preview') return undefined
    function onKey(event) {
      const tag = event.target && event.target.tagName ? String(event.target.tagName).toLowerCase() : ''
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || event.target?.closest?.('dialog')) return
      if (event.key === 'ArrowRight') {
        event.preventDefault()
        goTour(styleTour.index + 1)
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault()
        goTour(styleTour.index - 1)
      } else if (event.key === 'Escape') {
        event.preventDefault()
        closeStyleTour()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [styleTour, activeTab])

  React.useEffect(() => {
    if (!styleTour || !styleTourTrackRef.current) return
    const track = styleTourTrackRef.current
    const el = track.querySelector('[data-tour-index="' + styleTour.index + '"]')
    if (!el) return
    const left = el.offsetLeft - track.clientWidth / 2 + el.offsetWidth / 2
    if (typeof track.scrollTo === 'function') {
      track.scrollTo({ left: Math.max(0, left), behavior: 'smooth' })
    } else {
      track.scrollLeft = Math.max(0, left)
    }
  }, [styleTour])

  function clearStylePreview(reload) {
    stylePreviewRef.current = null
    setStylePreview(null)
    setStyleTour(null)
    if (reload !== false) {
      setStyleApplied(null)
      setTick((t) => t + 1)
    }
  }

  async function applyPreviewStyle(scopeOverride) {
    if (!stylePreview) return
    const targetScope = scopeOverride === 'design' || scopeOverride === 'page' ? scopeOverride : styleScope
    if (sel && sel.frozen) {
      setErr('design is frozen — thaw it before applying a style')
      return
    }
    setBusy('applying style…')
    setErr('')
    try {
      const res = await call('studio.styles.apply', {
        slug: selected,
        styleId: stylePreview.id,
        fontMode: stylePreview.fontMode,
        scope: targetScope,
        pageId: targetScope === 'page' ? activePage : undefined,
      })
      if (!res.ok) {
        setErr(res.error || 'style apply failed')
        return
      }
      setStyleScope(targetScope)
      setLog('applied style ' + stylePreview.name + ' — snapshot saved' + (targetScope === 'page' ? ' for ' + (activePageInfo ? activePageInfo.name : 'this page') : ' for all pages'))
      setStyleApplied({ name: stylePreview.name, beforeSnapshot: res.data && res.data.beforeSnapshot ? res.data.beforeSnapshot : null })
      stylePreviewRef.current = null
      setStylePreview(null)
      setStyleTour(null)
      await refreshCatalog()
      setTick((t) => t + 1)
    } catch (e) {
      setErr(String((e && e.message) || e))
    } finally {
      setBusy('')
    }
  }

  async function undoStyleApply() {
    if (!styleApplied || !styleApplied.beforeSnapshot) return
    setBusy('reverting style…')
    setErr('')
    try {
      const res = await call('studio.history.restore', { slug: selected, snapshotId: styleApplied.beforeSnapshot })
      if (!res.ok) {
        setErr(res.error || 'revert failed')
        return
      }
      setLog('reverted style ' + styleApplied.name)
      setStyleApplied(null)
      await refreshCatalog()
      setTick((t) => t + 1)
    } catch (e) {
      setErr(String((e && e.message) || e))
    } finally {
      setBusy('')
    }
  }

  async function reloadAfterStyle() {
    stylePreviewRef.current = null
    setStylePreview(null)
    setStyleApplied(null)
    setStyleTour(null)
    await refreshCatalog()
    setTick((t) => t + 1)
  }

  async function handleStyleCreated(slug) {
    stylePreviewRef.current = null
    setStylePreview(null)
    setStyleApplied(null)
    setStyleTour(null)
    await refreshCatalog()
    if (appBusyRef.current) { pendingStyleProjectRef.current = slug; return }
    setSelected(slug)
    setWorkspaceTab('preview')
    setTick((t) => t + 1)
  }

  React.useEffect(() => {
    if (activeTab === 'preview' && stylePreview && frameRef.current) applyStyleToFrame(stylePreview)
  }, [activeTab, stylePreview, tick])

  // Clear the previous design's draft, selection and sidebar before paint.
  useBeforePaint(() => {
    // A remount with a retained selection is not a design switch.
    if (selectedRef.current === selected) return
    selectedRef.current = selected
    setPreviewViewport('')
    agentRequest.current = null
    setAgentBusy(false)
    stylePreviewRef.current = null
    setStylePreview(null)
    setStyleApplied(null)
    setStyleTour(null)
    stylePoolRef.current = []
    setFreezeOpen(false)
    setThawOpen(false)
    setFreezeTarget('')
    setFreezeNote('')
    setActivePage('index')
    setPages(null)
    setPageOpen(false)
    setPageBusy(false)
    setSelection(null)
    setSelectMode(false)
    setEditMsg('')
    setDsReply('')
    setAgentImage('')
    setMotionState(null)
    setAgentMsg('')
    setAgentHistory([])
    setAssets([])
    setReview(null)
    setOutline(null)
    setZipPath('')
    setDsRun(null)
    setRunTick(0)
  }, [selected])

  async function postReviewNote(text) {
    try {
      const n = await call('studio.agent.note', { slug: selected, role: 'review', text: String(text) })
      if (selectedRef.current === selected && n.ok && Array.isArray(n.data)) {
        historyRevision.current++
        setAgentHistory(n.data)
      }
    } catch (_) {}
  }

  async function runReview() {
    if (!selected) return
    const effective = agentImage || selImages()[0] || ''
    const revision = ++reviewRevision.current
    setBusy('reviewing…')
    setErr('')
    setReview(null)
    try {
      const reviewArgs = { slug: selected }
      if (effective) reviewArgs.image = effective
      const res = await call('vision.review', reviewArgs)
      if (revision !== reviewRevision.current || selectedRef.current !== selected) return
      if (!res.ok) {
        setErr(res.error || 'review failed')
        postReviewNote('Vision review failed: ' + (res.error || 'unknown error'))
        return
      }
      if (!res.data.ok && res.data.verdict !== 'POOR') {
        setReview({ failed: true, notes: res.data.notes })
        postReviewNote('Vision review: NO VERDICT — ' + res.data.notes)
        return
      }
      setReview({
        ok: res.data.ok,
        notes: res.data.notes,
        model: res.data.model,
        transport: res.data.transport || null,
        harnessFallback: res.data.harnessFallback || null,
        at: new Date().toISOString(),
      })
      postReviewNote('Vision review: ' + (res.data.ok ? 'GOOD' : 'POOR') + ' — ' + res.data.notes + (res.data.model ? ' (model: ' + res.data.model + (res.data.transport ? ', via ' + res.data.transport : '') + ')' : ''))
      setLog('review complete via ' + (res.data.transport || 'unknown transport') + ' (soft signal — never a gate)')
    } catch (e) {
      setErr(String((e && e.message) || e))
    } finally {
      setBusy('')
    }
  }

  function selImages() {
    const sel = (systems || []).find((s) => s.slug === selected)
    if (!sel) return []
    // Only real, non-empty image files are listable — a 0-byte artifact
    // would render as a broken thumbnail ("review target" alt text).
    return sel.files.filter((f) => f.path.indexOf('assets/images/') === 0 && (f.size || 0) > 0).map((f) => f.path)
  }

  async function ingestFilesFrom(fileList) {
    if (!selected) {
      setLog('select a design system first')
      return
    }
    if (sel && sel.frozen) {
      setLog('design is frozen — thaw it before uploading files')
      return
    }
    if (!fileList || !fileList.length) return
    // A file input is cleared immediately after this handler returns. Keep
    // the whole selection before the first asynchronous read.
    const files = Array.from(fileList)
    setBusy('uploading…')
    setErr('')
    try {
      const items = []
      for (const f of files) {
        const isImage = f.type && f.type.indexOf('image/') === 0
        items.push(isImage
          ? { name: f.name, kind: 'image', dataUrl: await readAsDataUrl(f) }
          : { name: f.name, kind: 'code', text: await readAsText(f) })
      }
      const res = await call('studio.ingest', { slug: selected, files: items })
      if (selectedRef.current !== selected) return
      if (!res.ok) {
        setErr(res.error || 'ingest failed')
        return
      }
      const okItems = res.data.filter((r) => r.ok)
      const badItems = res.data.filter((r) => !r.ok)
      const img = okItems.find((r) => r.kind === 'image')
      if (img) setAgentImage(img.dest)
      setLog(
        'uploaded: ' + (okItems.map((r) => r.dest).join(', ') || '(nothing)') + (badItems.length ? ' — ' + badItems.length + ' rejected' : ''),
      )
      await refreshCatalog()
    } catch (e) {
      setErr(String((e && e.message) || e))
    } finally {
      setBusy('')
    }
  }

  const images = selImages()
  // Deletions and restores can remove the attachment without switching designs.
  React.useEffect(() => {
    if (selForPlan) setAgentImage(current => current && !images.includes(current) ? '' : current)
  }, [selForPlan])
  const sel = selForPlan
  // Small-screen target of the selected design (null for a web design).
  const previewDeviceInfo = (sel && sel.device) || null
  // A target is one decision with three visible consequences: which view is the
  // primary one (mirror / panel / web preview), which tabs exist, which viewports.
  const targetLabel = targetKind === 'device'
    ? (previewDeviceInfo ? previewDeviceInfo.label : 'Panel')
    : targetKind === 'android'
      ? 'Android app'
      : targetKind === 'compose'
        ? 'Compose app'
        : 'Web'
  const targetDetail = targetKind === 'device' && previewDeviceInfo
    ? String(previewDeviceInfo.w) + '×' + String(previewDeviceInfo.h) + (previewDeviceInfo.round ? ' round' : '')
    : targetKind === 'android' && targetInfo && targetInfo.app && targetInfo.app.package
      ? targetInfo.app.package
      : targetKind === 'compose'
        ? 'desktop'
        : 'responsive'
  const targetTitle = targetKind === 'device' && previewDeviceInfo
    ? previewDeviceInfo.title + ' — the preview renders the panel 1:1'
    : targetKind === 'android'
      ? 'This design mirrors an installed Android app through Appium'
      : targetKind === 'compose'
        ? 'This design drives a Compose Desktop app through Compose Hot Reload'
        : 'A responsive web mockup'
  const previewViewportInfo = PREVIEW_SIZES[previewViewport] || PREVIEW_SIZES.desktop
  const pageList = selectedRef.current === selected && pages && Array.isArray(pages.pages) ? pages.pages : []
  // When returning from Chat, the catalog can arrive before the manifest.
  // Use only the retained page's canonical file if confirmed by this design.
  const retainedPath = 'pages/' + activePage + '.html'
  const retainedPage = !pages && selectedRef.current === selected && activePage !== 'index' &&
    /^[a-z0-9][a-z0-9-]{0,63}$/.test(activePage) && sel?.files?.some(file => file.path === retainedPath)
    ? { id: activePage, path: retainedPath } : null
  const activePageInfo = pageList.find(p => p.id === activePage) || pageList.find(p => p.id === pages?.default) || pageList[0] || retainedPage
  const activePagePath = activePageInfo?.path || 'html/index.html'

  // Keep a visited preview mounted while browsing the same design. Loading
  // another design or closing Studio releases the old browsing context.
  const [previewOwner, setPreviewOwner] = React.useState('')
  useBeforePaint(() => {
    if (activeTab === 'preview') setPreviewOwner(selected)
    else if (previewOwner && previewOwner !== selected) setPreviewOwner('')
  }, [activeTab, selected, previewOwner])

  const [creating, setCreating] = React.useState(false)
  const showCreate = creating || systems?.length === 0
  const newName = React.useRef(null)
  const currentPage = React.useRef(activePagePath)
  useBeforePaint(() => { currentPage.current = activePagePath }, [activePagePath])
  const menuRef = React.useRef(null)
  React.useEffect(() => {
    if (creating) newName.current?.focus()
  }, [creating])
  React.useEffect(() => {
    if (menuRef.current) menuRef.current.open = false
  }, [selected])
  const otherTabs = tabPlan.tabs.slice(2)
  const otherTab = otherTabs.some(([key]) => key === activeTab) ? activeTab : ''
  const dsElapsedSec = dsRun ? Math.max(0, Math.round((((dsRun.phase === 'finished' && dsRun.finishedAt) || Date.now()) - dsRun.startedAt) / 1000)) : 0
  const dsElapsed = dsRun ? (dsElapsedSec ? Math.floor(dsElapsedSec / 60) + 'm ' + String(dsElapsedSec % 60).padStart(2, '0') + 's' : 'starting…') : ''
  const visionInfo = harnessState && harnessState.vision ? harnessState.vision : null
  const hasOpenRouterKey = !!(keyState && keyState.configured)
  const noVisionWarning = !!(visionInfo && visionInfo.available === false && !hasOpenRouterKey)
  const fallbackVisionNote = !!(visionInfo && visionInfo.available === false && hasOpenRouterKey)
  const dsRunText = !dsRun
    ? ''
    : dsRun.phase === 'queued'
      ? 'DeepSeek: request sent — waiting for it to pick up the edit…'
      : dsRun.phase === 'running'
        ? 'DeepSeek is working on your change…'
        : dsRun.phase === 'untracked'
          ? 'DeepSeek: request sent — watch the main chat for progress'
          : dsRun.verified
            ? 'DeepSeek finished — design agent verified the result'
            : 'DeepSeek finished — see the main chat'

  return h(
    'div',
    { className: 'ds-root', ref: rootRef, 'aria-label': runtime.t('title.designStudio') },
    dsRun
      ? h(
          'div',
          { className: 'ds-runbar' + (dsRun.phase === 'finished' ? ' done' : '') },
          h(
            'span',
            { className: 'ds-runbar-icon' },
            dsRun.phase === 'queued' || dsRun.phase === 'running'
              ? h('span', { className: 'ds-spinner' })
              : h(Icon, { name: 'check', size: 15 }),
          ),
          h('span', { className: 'ds-runbar-text', title: dsRun.request }, dsRunText),
          h('span', { className: 'ds-runbar-time' }, dsElapsed),
          h(
            'button',
            { className: 'ds-runbar-x', onClick: () => setDsRun(null), title: 'dismiss' },
            h(Icon, { name: 'x', size: 14 }),
          ),
        )
      : null,
    h('header', { className: 'ds-top' },
      h('div', { className: 'ds-top-row' },
        h('div', { className: 'ds-project' },
          h('span', { className: 'ds-brandmark', title: runtime.t('title.designStudio') }, h(Icon, { name: 'compass', size: 21 })),
          sel ? h('label', { className: 'ds-design-switcher', title: 'Switch design' },
            h('span', { className: 'ds-caps' }, 'Designs'),
            h('select', {
              className: 'ds-select',
              value: selected,
              'aria-label': 'Switch design',
              disabled: appBusy || busy !== '' || pageBusy,
              onChange: (e) => setSelected(e.target.value),
            }, systems.map((s) => h('option', { key: s.slug, value: s.slug }, s.slug + (s.frozen ? ' · frozen' : '')))),
          ) : h('strong', { className: 'ds-title' }, runtime.t('title.designStudio')),
          sel ? h('label', { className: 'ds-design-target', title: targetTitle },
            h('span', { className: 'ds-caps' }, 'Target'),
            h('select', {
              className: 'ds-select',
              value: targetKind,
              disabled: appBusy || busy !== '' || sel.frozen,
              onChange: (e) => setDesignTarget(e.target.value),
              'aria-label': 'Design target',
            },
              h('option', { value: 'web' }, 'Web'),
              h('option', { value: 'device' }, targetKind === 'device' ? targetLabel + ' · ' + targetDetail : '466 screen'),
              h('option', { value: 'android' }, 'Android app'),
              h('option', { value: 'compose' }, 'Compose app'),
            ),
          ) : null,
        ),
        h('div', { className: 'ds-actions' },
          sel ? Btn({ label: 'New', icon: 'plus', ariaLabel: 'New design', title: 'New design', className: 'ds-new-toggle', pressed: creating, onClick: () => setCreating(!creating), disabled: appBusy || !!busy }) : null,
          !sel ? null : sel.frozen
              ? h('span', { className: 'ds-freeze-state', title: 'Design Studio is read-only while frozen' }, h(Icon, { name: 'lock', size: 13 }), 'Design frozen')
              : h(
                  'button',
                  {
                    type: 'button',
                    className: 'ds-freeze-btn',
                    onClick: openFreeze,
                    disabled: appBusy || busy !== '',
                    'aria-label': 'Finish & freeze design',
                    title: 'Hand off this mockup as read-only and switch to implementation work',
                  },
                  h(Icon, { name: 'snow', size: 15 }),
                  h('span', { className: 'ds-wide-label' }, 'Finish & freeze design'),
                  h('span', { className: 'ds-short-label' }, 'Freeze'),
                ),
          Btn({ label: 'Settings', icon: 'sliders', variant: 'ghost', className: 'ds-settings-link', ariaLabel: 'Settings', onClick: () => { if (!openDshSettings()) setLog('Open Account menu → Settings → Design Studio to manage these settings.') }, title: 'Open the shared Design Studio settings page' }),
          h('details', {
            className: 'ds-more', ref: menuRef,
            onToggle: e => { if (!e.currentTarget.open) setConfirmDelete(false) },
            onBlur: e => { if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false },
            onKeyDown: e => {
              if (e.key === 'Escape') {
                e.currentTarget.open = false
                e.currentTarget.querySelector('summary').focus()
              }
            },
          },
            h('summary', { 'aria-label': 'Design actions', title: 'Design actions' }, h(Icon, { name: 'more', size: 18 })),
            h('div', { className: 'ds-project-actions' },
                Btn({ label: 'Refresh', icon: 'refresh', variant: 'ghost', onClick: () => refresh().catch((e) => setErr(String((e && e.message) || e))), disabled: appBusy || busy !== '' }),
                Btn({ label: 'Export zip', icon: 'archive', variant: 'ghost', onClick: zipSelected, disabled: appBusy || busy !== '' || !sel }),
                zipPath ? Btn({ label: 'Open folder', icon: 'folder', variant: 'ghost', onClick: revealZip, disabled: appBusy || busy !== '' }) : null,
                zipPath ? h('span', { className: 'ds-hint ds-export-path' }, zipPath) : null,
                Btn({
                  label: confirmDelete ? 'Confirm delete ' + (sel ? sel.slug : '') + '?' : 'Delete',
                  icon: confirmDelete ? 'alert' : 'trash',
                  variant: 'danger',
                  onClick: deleteSelected,
                  disabled: appBusy || busy !== '' || !sel || !!(sel && sel.frozen),
                  title: sel && sel.frozen ? 'Thaw the design before deleting it' : 'Delete this design',
                }),
                confirmDelete
                  ? Btn({
                      label: 'Cancel',
                      variant: 'ghost',
                      onClick: () => setConfirmDelete(false),
                      disabled: busy !== '',
                      title: 'Keep this design system and disarm the delete confirmation',
                    })
                  : null,
            ),
          ),
        ),
      ),
      h(
        'div',
        { className: 'ds-row ds-new-row', hidden: !showCreate, onKeyDown: e => { if (e.key === 'Escape') setCreating(false) } },
        h('span', { className: 'ds-new-label' }, h(Icon, { name: 'plus', size: 13 }), 'New design'),
        h('input', {
          className: 'ds-input',
          placeholder: 'new-project',
          ref: newName,
          'aria-label': 'New design slug',
          value: newSlug,
          disabled: appBusy,
          onChange: (e) => setNewSlug(e.target.value),
          onKeyDown: (e) => {
            const composing = e.isComposing || (e.nativeEvent && e.nativeEvent.isComposing)
            if (e.key === 'Enter' && !composing && !appBusyRef.current && !busy) createSystem()
          },
        }),
        h(
          'label',
          {
            className: 'ds-create-device',
            title: 'What the new design is for. A 466x466 round screen design is born at panel size and opens in the Screen viewport.',
          },
          h('span', { className: 'ds-caps' }, 'Target'),
          h(
            'select',
            {
              className: 'ds-select',
              value: newDevice,
              disabled: appBusy,
              onChange: (e) => setNewDevice(e.target.value),
            },
            PREVIEW_DEVICES.map((d) => h('option', { key: d.id, value: d.id }, d.label)),
          ),
        ),
        Btn({ label: 'Create', primary: true, onClick: createSystem, disabled: appBusy || !!busy || !newSlug.trim() }),
        sel ? Btn({ label: 'Cancel', onClick: () => setCreating(false), disabled: !!busy }) : null,
      ),
      (err || busy || log) && !(selection || pageOpen || thawOpen || freezeOpen) ? h('div', { className: 'ds-message', role: err ? 'alert' : 'status' },
        err ? Err({ text: err }) : Log({ text: busy || log }),
        !busy ? Btn({ label: '', icon: 'x', ariaLabel: 'Dismiss', variant: 'ghost', onClick: () => { setErr(''); setLog('') } }) : null,
      ) : null,
    ),
    sel
      ? h(
          'div',
          { className: 'ds-workspace-shell' },
          h(
            'div',
            { className: 'ds-workspace-bar' },
            h(
              'div',
              { className: 'ds-workspace-tabs', role: 'group', 'aria-label': 'Studio views' },
              tabPlan.tabs.map(([key, label]) =>
                h(
                  'button',
                  {
                    key,
                    type: 'button',
                    className: 'ds-seg' + (activeTab === key ? ' on' : ''),
                    'aria-pressed': activeTab === key ? 'true' : 'false',
                    disabled: appBusy && activeTab === 'app' && key !== 'app',
                    onClick: () => setWorkspaceTab(key),
                  },
                  label,
                ),
              ),
              h('select', {
                className: 'ds-select ds-other-tabs' + (otherTab ? ' on' : ''),
                'aria-label': 'More views',
                value: otherTab,
                disabled: appBusy && activeTab === 'app',
                onChange: e => setWorkspaceTab(e.target.value),
              },
                h('option', { value: '', disabled: true }, 'More views'),
                otherTabs.map(([key, label]) => h('option', { key, value: key }, label)),
              ),
            ),
          ),
          sel && sel.frozen
            ? h(
                'div',
                { className: 'ds-freeze-banner' },
                h('span', { className: 'ds-freeze-banner-icon', 'aria-hidden': 'true' }, h(Icon, { name: 'lock', size: 15 })),
                h(
                  'div',
                  { className: 'ds-freeze-banner-copy' },
                  h('b', null, 'Design frozen — implementation mode'),
                  h('span', null, sel.freeze && sel.freeze.implementation ? 'Edit: ' + sel.freeze.implementation : 'No implementation target recorded.'),
                  h('span', { className: 'ds-hint' }, 'Design Studio is read-only. AI write, style, asset, history-restore and design-agent actions are blocked until you thaw it.'),
                ),
                Btn({
                  label: 'Thaw design',
                  onClick: () => { setErr(''); setThawOpen(true) },
                  disabled: appBusy || busy !== '',
                  title: 'Re-enable Design Studio editing for this design',
                }),
              )
            : null,
          h(
            'div',
            { className: 'ds-main tab-' + activeTab },
            h(
              'details',
              { className: 'ds-library-col' },
              h('summary', null, h(Icon, { name: 'folder', size: 15 }), 'Project library', h('span', { className: 'ds-hint' }, sel.count + ' files')),
            h(
              'div',
              { className: 'ds-panel ds-library' },
              h(
                'div',
                { className: 'ds-panel-head' },
                h('span', { className: 'ds-caps' }, 'Designs'),
                h('span', { className: 'ds-hint' }, systems ? systems.length + ' total' : '—'),
              ),
              systems === null
                ? h('div', { className: 'ds-hint' }, 'loading…')
                : systems.length === 0
                  ? h('div', { className: 'ds-hint' }, 'No design systems yet.')
                  : h(
                      'div',
                      { className: 'ds-lib-list' },
                      systems.map((s) =>
                        h(
                          'button',
                          {
                            key: s.slug,
                            type: 'button',
                            className: 'ds-lib-item' + (s.slug === selected ? ' on' : ''),
                            disabled: appBusy || busy !== '' || pageBusy,
                            onClick: () => setSelected(s.slug),
                            title: s.slug + (s.stamp && s.stamp.at ? ' — modified ' + String(s.stamp.at).replace('T', ' ').slice(0, 19) : ''),
                          },
                          h('b', null, s.slug),
                          h(
                            'span',
                            { className: 'ds-lib-badges' },
                            s.hasPreview ? h('span', { className: 'ds-badge green' }, 'preview') : null,
                            s.hasPrompts ? h('span', { className: 'ds-badge blue' }, 'brief') : null,
                            s.hasTokenCss ? h('span', { className: 'ds-badge amber' }, 'tokens') : null,
                          ),
                        ),
                      ),
                    ),
            ),
            h(
              'div',
              { className: 'ds-panel ds-library' },
              h(
                'div',
                { className: 'ds-panel-head' },
                h('span', { className: 'ds-caps' }, 'Assets'),
                h('span', { className: 'ds-hint' }, assets.length + ' total'),
                h('span', { className: 'ds-toolbar-gap' }),
                Btn({ label: 'Manage', onClick: () => setAssetsOpen(true) }),
              ),
              assets.filter((a) => String(a.mime || '').startsWith('image/')).length === 0
                ? h('div', { className: 'ds-hint' }, 'No images yet — open Assets to upload, import or copy a path.')
                : h(
                    'div',
                    { className: 'ds-asset-mini' },
                    assets
                      .filter((a) => String(a.mime || '').startsWith('image/'))
                      .slice(0, 6)
                      .map((a) =>
                        h(
                          'button',
                          { key: a.path, type: 'button', className: 'ds-asset-mini-item', onClick: () => setAssetsOpen(true), title: a.path + ' — ' + (a.width || '?') + '×' + (a.height || '?') },
                          h('img', { src: assetHref(selected, a), alt: a.alt || a.name, loading: 'lazy' }),
                        ),
                      ),
                  ),
            ),
            h(
              'div',
              { className: 'ds-panel ds-outline' },
              h('div', { className: 'ds-panel-head' }, h('span', { className: 'ds-caps' }, 'Outline'), h('span', { className: 'ds-hint' }, sel.count + ' files' + (sel.stamp && sel.stamp.at ? ' · modified ' + String(sel.stamp.at).replace('T', ' ').slice(0, 19) : '')), h('span', { className: 'ds-hint ds-mono' }, sel.stamp && sel.stamp.hash ? 'stamp ' + String(sel.stamp.hash).slice(0, 8) : '')),
              h(
                'div',
                { className: 'ds-outline-body' },
                outline === null
                  ? h('div', { className: 'ds-hint' }, 'loading…')
                  : outline.sections.map((s) =>
                      h(
                        'div',
                        { key: s.file },
                        h('div', { className: 'ds-outline-file' }, s.file),
                        s.items.length
                          ? s.items.map((it, i) => h('div', { key: i, className: 'ds-outline-item' + (it.kind === 'section' ? ' section' : it.kind === 'heading' ? ' heading' : '') }, it.label))
                          : h('div', { className: 'ds-hint' }, '(no sections — add headings/comments)'),
                      ),
                    ),
              ),
            ),
          ),
          activeTab === 'pages'
            ? h(
                'div',
                { className: 'ds-col ds-pages-col' },
                h(
                  'div',
                  { className: 'ds-panel ds-pages-panel' },
                  h(
                    'div',
                    { className: 'ds-panel-head' },
                    h('span', { className: 'ds-caps' }, 'Pages'),
                    h('span', { className: 'ds-hint' }, pageList.length + ' page' + (pageList.length === 1 ? '' : 's') + ' · shared tokens/assets · page-scoped overrides'),
                    h('span', { className: 'ds-toolbar-gap' }),
                    Btn({ label: 'New page', icon: 'plus', primary: true, onClick: openPageModal, disabled: busy !== '' || !!(sel && sel.frozen) }),
                  ),
                  pageList.length === 0
                    ? h('div', { className: 'ds-hint' }, 'loading pages…')
                    : h(
                        'div',
                        { className: 'ds-page-grid' },
                        pageList.map((p) =>
                          h(
                            'article',
                            { key: p.id, className: 'ds-page-card' + (p.id === activePage ? ' on' : '') },
                            h(
                              'button',
                              {
                                type: 'button',
                                className: 'ds-page-open',
                                onClick: () => {
                                  setActivePage(p.id)
                                  setWorkspaceTab('preview')
                                },
                                title: 'Open ' + p.name,
                              },
                              h(PageThumb, { slug: selected, page: p, device: previewDeviceInfo }),
                              h('span', { className: 'ds-page-card-title' }, p.name),
                              h('span', { className: 'ds-hint ds-mono' }, p.path),
                            ),
                            h(
                              'div',
                              { className: 'ds-page-card-actions' },
                              p.id === (pages && pages.default) ? h('span', { className: 'ds-badge blue' }, 'default') : null,
                              p.id === activePage ? h('span', { className: 'ds-badge green' }, 'open') : null,
                              p.id !== (pages && pages.default)
                                ? Btn({
                                    label: 'Delete',
                                    onClick: async () => {
                                      if (typeof window !== 'undefined' && typeof window.confirm === 'function' && !window.confirm('Delete page "' + p.name + '"? All of its page files are removed.')) return
                                      const res = await call('studio.pages.delete', { slug: selected, pageId: p.id })
                                      if (selectedRef.current !== selected) return
                                      if (!res.ok) setErr(res.error || 'page delete failed')
                                      else {
                                        if (activePage === p.id) setActivePage((pages && pages.default) || 'index')
                                        setTick((t) => t + 1)
                                        setLog('deleted page ' + p.id)
                                      }
                                    },
                                    disabled: busy !== '' || !!(sel && sel.frozen),
                                  })
                                : null,
                            ),
                          ),
                        ),
                        h(
                          'button',
                          { type: 'button', className: 'ds-page-card ds-page-add', onClick: openPageModal, disabled: busy !== '' || !!(sel && sel.frozen) },
                          h('span', { className: 'glyph' }, h(Icon, { name: 'plus', size: 24 })),
                          h('b', null, 'Add a business page'),
                          h('span', { className: 'ds-hint' }, 'New screen or flow only — sidebars and modals stay on this page.'),
                        ),
                      ),
                ),
              )
            : activeTab === 'use-case'
            ? h(
                'div',
                { className: 'ds-col ds-templates-col' },
                h(TemplatesView, { sessionId, busy, onCreated: handleTemplateCreated, deviceId: previewDeviceInfo ? previewDeviceInfo.id : null }),
              )
            : null,
          activeTab === 'preview' || previewOwner === selected
            ? h(
                'div',
                { className: 'ds-col ds-preview-col', hidden: activeTab !== 'preview' },
                h(
                  'div',
                  { className: 'ds-panel ds-preview-card' },
              !styleTour && (stylePreview || styleApplied)
                ? h(
                    'div',
                    { className: 'ds-style-preview-bar' },
                    stylePreview
                      ? h(
                          'span',
                          { className: 'ds-caps' },
                          'Trying style',
                        )
                      : h('span', { className: 'ds-caps good' }, 'Applied'),
                    h('b', null, (stylePreview || styleApplied).name),
                    h('span', { className: 'ds-hint' }, stylePreview ? 'preview only — files unchanged' : 'snapshot saved'),
                    h('span', { className: 'ds-toolbar-gap' }),
                    h(
                      'div',
                      { className: 'ds-style-preview-actions' },
                      stylePreview
                        ? Btn({ label: 'Try another random', icon: 'sparkle', onClick: tryAnotherStyle, disabled: busy !== '' })
                        : null,
                      stylePreview
                        ? Btn({ label: 'Apply to this page', primary: true, onClick: () => applyPreviewStyle('page'), disabled: busy !== '' || !!(sel && sel.frozen) })
                        : null,
                      stylePreview
                        ? Btn({ label: 'Apply to all pages', onClick: () => applyPreviewStyle('design'), disabled: busy !== '' || !!(sel && sel.frozen) })
                        : null,
                      stylePreview
                        ? Btn({ label: 'Revert', onClick: () => clearStylePreview(true), disabled: busy !== '' })
                        : null,
                      !stylePreview && styleApplied && styleApplied.beforeSnapshot
                        ? Btn({ label: 'Undo apply', icon: 'undo', onClick: undoStyleApply, disabled: busy !== '' })
                        : null,
                      !stylePreview && styleApplied
                        ? Btn({ label: 'Dismiss', onClick: () => setStyleApplied(null), disabled: busy !== '' })
                        : null,
                    ),
                  )
                : null,
              h(
                'div',
                { className: 'ds-tools-bar' },
                h(
                  'label',
                  { className: 'ds-page-switcher', title: 'Switch business page — one page per screen/flow' },
                  h('span', { className: 'ds-caps' }, 'Page'),
                  h(
                    'select',
                    {
                      className: 'ds-select',
                      value: activePage,
                      disabled: pageBusy || pageList.length === 0,
                      'aria-label': 'Preview page',
                      onChange: (e) => {
                        setActivePage(e.target.value)
                      },
                    },
                    pageList.length ? pageList.map((p) => h('option', { key: p.id, value: p.id }, p.name)) : h('option', { value: activePage }, 'Page'),
                  ),
                ),
                h(
                  'div',
                  { className: 'ds-tools-group ds-tools-primary' },
                  Btn({
                    label: selectMode ? 'Done' : 'Select',
                    icon: selectMode ? 'x' : 'target',
                    pressed: selectMode,
                    onClick: () => { setSelectMode(!selectMode); setSelection(null) },
                    disabled: busy !== '' || !!(sel && sel.frozen),
                    title: sel && sel.frozen ? 'Design is frozen — thaw it before selecting changes' : 'Pick one element in the live preview',
                  }),
                  Btn({ label: 'Reload', ariaLabel: 'Reload', className: 'ds-reload', icon: 'refresh', onClick: () => setTick((t) => t + 1), title: 'Reload the live preview' }),
                ),
                h(
                  'div',
                  { className: 'ds-tools-group ds-tools-viewport' },
                  h(
                    'div',
                    { className: 'ds-segmented', role: 'group', 'aria-label': 'Preview viewport' },
                    viewportKeys.map((key) =>
                      h(
                        'button',
                        {
                          key,
                          type: 'button',
                          className: 'ds-seg' + (previewViewport === key ? ' on' : ''),
                          'aria-pressed': previewViewport === key ? 'true' : 'false',
                          onClick: () => setPreviewViewport(key),
                        },
                        PREVIEW_SIZES[key].label,
                      ),
                    ),
                  ),
                  previewViewportInfo.device
                    ? Btn({
                        label: 'Guides',
                        icon: 'grid',
                        pressed: previewGuides,
                        onClick: () => setPreviewGuides(!previewGuides),
                        title: 'Show the round-safe circle and the 16px panel grid over the screen preview',
                      })
                    : null,
                  h(
                    'div',
                    { className: 'ds-segmented', role: 'group', 'aria-label': 'Preview scale' },
                    h(
                      'button',
                      {
                        type: 'button',
                        className: 'ds-seg' + (previewFit ? ' on' : ''),
                        'aria-pressed': previewFit ? 'true' : 'false',
                        onClick: () => setPreviewFit(true),
                        title: 'Fit the preview to the pane width. Device screens fit both dimensions.',
                      },
                      'Fit',
                    ),
                    h(
                      'button',
                      {
                        type: 'button',
                        className: 'ds-seg' + (!previewFit ? ' on' : ''),
                        'aria-pressed': !previewFit ? 'true' : 'false',
                        onClick: () => setPreviewFit(false),
                        title: 'Show actual size; the pane scrolls horizontally and vertically',
                      },
                      '1:1',
                    ),
                  ),
                ),
                h(
                  'div',
                  { className: 'ds-tools-group ds-tools-actions' },
                  Btn({ label: 'Capture', ariaLabel: 'Capture', title: 'Capture this page', icon: 'camera', onClick: capturePreview, disabled: busy !== '' || !sel.hasPreview || sel.frozen }),
                  Btn({
                    label: 'Open', ariaLabel: 'Open',
                    icon: 'external',
                    onClick: () => openInSystemBrowser(sel.slug),
                    title: 'Open /design-studio/' + sel.slug + '/' + activePagePath,
                  }),
                ),
              ),
              // A round panel is judged over its loop: mark every animation cycle
              // in the preview and let the reviewer freeze them on one frame.
              activeTab === 'preview' && previewViewportInfo.device && motionList?.length > 0
                ? h(
                    'div',
                    { className: 'ds-motion' },
                    h(
                      'span',
                      {
                        className: 'ds-motion-label',
                        title: 'Animation cycles found in this screen. A round panel is reviewed over its loop, not on one frame.',
                      },
                      h(Icon, { name: 'motion', size: 13 }),
                      'Motion',
                    ),
                    motionList.map((item) =>
                            h(
                              'button',
                              {
                                key: item.name + ':' + item.ms,
                                type: 'button',
                                className: 'ds-motion-chip' + (item.state === 'paused' ? ' is-paused' : ''),
                                title:
                                  'Cycle ' + formatCycle(item.ms) +
                                  (item.iterations === Infinity ? ', loops forever' : item.iterations ? ', ' + item.iterations + ' runs' : '') +
                                  ' — click to pause or resume this one',
                                onClick: () => toggleOneCycle(item),
                              },
                              item.name + ' ' + formatCycle(item.ms),
                            ),
                          ),
                    h('span', { className: 'ds-toolbar-gap' }),
                    motionList && motionList.length
                      ? Btn({
                          label: motionPaused ? 'Play all' : 'Pause all',
                          icon: motionPaused ? 'play' : 'pause',
                          onClick: toggleMotionPaused,
                          title: 'Freeze every cycle on one frame to inspect placement and contrast',
                        })
                      : null,
                  )
                : null,
              styleTour
                ? h(
                    'div',
                    { className: 'ds-style-tour' },
                    h(
                      'div',
                      { className: 'ds-style-tour-head' },
                      h('span', { className: 'ds-caps' }, 'Style tour · ' + (styleTour.index + 1) + ' / ' + styleTour.styles.length),
                      h('b', null, (styleTour.styles[styleTour.index] || {}).name || ''),
                      h('span', { className: 'ds-hint' }, '← → auto-tries each style · files unchanged'),
                      h('span', { className: 'ds-toolbar-gap' }),
                      Btn({ label: 'Apply to this page', primary: true, onClick: () => applyPreviewStyle('page'), disabled: busy !== '' || !!(sel && sel.frozen) }),
                      Btn({ label: 'Apply to all pages', onClick: () => applyPreviewStyle('design'), disabled: busy !== '' || !!(sel && sel.frozen) }),
                      Btn({ label: 'Close', onClick: closeStyleTour, disabled: busy !== '' }),
                    ),
                    h(
                      'div',
                      { className: 'ds-style-tour-row' },
                      h('button', { type: 'button', className: 'ds-style-tour-nav', onClick: () => stepTour(-1), title: 'Previous style', 'aria-label': 'Previous style' }, h(Icon, { name: 'chevronLeft', size: 17 })),
                      h(
                        'div',
                        { className: 'ds-style-tour-track', ref: styleTourTrackRef },
                        styleTour.styles.map((tourStyle, index) =>
                          h(
                            'button',
                            {
                              key: tourStyle.id,
                              type: 'button',
                              className: 'ds-style-tour-card' + (index === styleTour.index ? ' on' : ''),
                              'data-tour-index': index,
                              title: tourStyle.name,
                              onClick: () => goTour(index),
                            },
                            h(
                              'span',
                              { className: 'ds-style-tour-swatches' },
                              h('i', { style: { background: styleColor(tourStyle, '--bg') } }),
                              h('i', { style: { background: styleColor(tourStyle, '--gold') } }),
                              h('i', { style: { background: styleColor(tourStyle, '--gold-soft') } }),
                            ),
                            h('b', null, tourStyle.name),
                            h('span', { className: 'ds-hint' }, tourStyle.zh || tourStyle.tag || ''),
                          ),
                        ),
                      ),
                      h('button', { type: 'button', className: 'ds-style-tour-nav', onClick: () => stepTour(1), title: 'Next style', 'aria-label': 'Next style' }, h(Icon, { name: 'chevronRight', size: 17 })),
                    ),
                  )
                : null,
              h(
                'div',
                { className: 'ds-frame-holder' },
                sel.hasPreview
                  ? h(ScaledPreview, {
                      slug: selected,
                      pagePath: activePagePath,
                      tick,
                      viewport: previewViewport,
                      screen: previewDeviceInfo,
                      fit: previewFit,
                      guides: previewGuides,
                      setFrameRef: frameRef,
                      onLoad: () => {
                        if (stylePreviewRef.current) applyStyleToFrame(stylePreviewRef.current)
                        if (selectMode) injectSelector(frameRef.current, (s) => { setErr(''); setSelection(s); setSelectMode(false); setDsReply('') }, () => setSelectMode(false))
                        scanMotion()
                        clearTimeout(motionTimer.current)
                        motionTimer.current = setTimeout(scanMotion, 120)
                      },
                    })
                  : h(
                      'div',
                      { className: 'ds-frame-ph' },
                      h('span', { className: 'glyph' }, h(Icon, { name: 'frame', size: 40 })),
                      h('p', { className: 'ds-mono' }, 'No html/index.html yet — the live preview appears once it exists.'),
                    ),
              ),
              selectMode
                ? h('div', { className: 'ds-hint', style: { padding: '0 16px 10px' } }, 'Hover to highlight — click ONE component. The selector closes and a change popup opens.')
                : null,
              selection
                ? h(
                    'dialog',
                    studioDialog('Change this element', closeSelection, busy !== ''),
                    h(
                      'div',
                      { className: 'ds-modal' },
                      h(
                        'div',
                        { className: 'ds-modal-title' },
                        h(Icon, { name: 'target', size: 18 }),
                        h('span', null, 'Change this element'),
                        Btn({ label: '', ariaLabel: 'Close', title: 'Close', icon: 'x', className: 'ds-dialog-close', variant: 'ghost', onClick: closeSelection, disabled: busy !== '' }),
                        selection.rect ? h('span', { className: 'ds-hint' }, selection.rect.w + ' × ' + selection.rect.h + ' px') : null,
                      ),
                      h('details', { className: 'ds-sel-styles' },
                        h('summary', null, selection.tag + (selection.text ? ' · ' + selection.text.slice(0, 52) : '') + ' · Inspect styles'),
                        h('code', { className: 'ds-sel-path' }, selection.cssPath || selection.tag),
                        'Radius ' + (selection.styles?.['border-radius'] || '—') +
                          ' · Background ' + (selection.styles?.['background-color'] || '—') +
                          ' · Padding ' + (selection.styles?.padding || '—') +
                          ' · Font ' + (selection.styles?.['font-size'] || '—'),
                        selection.text ? h('div', null, selection.text) : null,
                      ),
                      h('div', { className: 'ds-row' },
                        [['Radius', 'Change this radius to '], ['Color', 'Change this color to '], ['Restyle', 'Restyle this component: ']].map(([label, prompt]) =>
                          h('button', {
                            key: label, type: 'button', className: 'ds-chip', disabled: busy !== '',
                            onClick: () => { quickRequest(prompt); editInputEl?.focus() },
                          }, label),
                        ),
                      ),
                      noVisionWarning
                        ? h(
                            'div',
                            { className: 'ds-vision-warning' },
                            h('b', null, 'No image-capable model active. '),
                            'DeepSeek can edit files. Configure OpenRouter vision to check the rendered preview.',
                          )
                        : fallbackVisionNote
                          ? h(
                              'div',
                              { className: 'ds-vision-note' },
                              'Screenshot checks use your OpenRouter vision fallback.',
                            )
                          : null,
                      h('textarea', {
                        className: 'ds-modal-input',
                        ref: setEditInputRef,
                        'aria-label': 'Describe the change',
                        'data-first-focus': true,
                        readOnly: busy !== '',
                        placeholder: 'What should change? For example, use a 12px radius.',
                        value: editMsg,
                        onChange: (e) => setEditMsg(e.target.value),
                        onKeyDown: (e) => {
                          const composing = e.isComposing || (e.nativeEvent && e.nativeEvent.isComposing)
                          if (e.key === 'Enter' && !e.shiftKey && !composing && !e.repeat && !busy && editMsg.trim()) {
                            e.preventDefault()
                            askDeepSeek()
                          }
                        },
                      }),
                      h('span', { className: 'ds-hint' }, 'Enter sends to chat. Shift+Enter adds a new line.'),
                      err || busy ? h('span', { className: 'ds-dialog-status', role: err ? 'alert' : 'status' }, err || busy) : null,
                      dsReply ? h('div', { className: 'ds-modal-reply' }, String(dsReply)) : null,
                      h(
                        'div',
                        { className: 'ds-row ds-dialog-actions ds-selection-actions' },
                        Btn({ label: 'Ask DeepSeek', icon: 'sparkle', primary: true, onClick: askDeepSeek, disabled: busy !== '' || !editMsg.trim() }),
                        Btn({ label: 'Ask design agent', icon: 'compass', onClick: askDesignAgent, disabled: busy !== '' || !editMsg.trim() }),
                        Btn({ label: 'Save only', icon: 'save', onClick: saveSelection, disabled: busy !== '' || !editMsg.trim() }),
                      ),
                    ),
                  )
                : null,
            ),
          )
            : null,
          h(
            'div',
            { className: 'ds-col ds-side-col tab-' + activeTab },
            // design agent chat
            h(
              'div',
              { className: 'ds-panel ds-agent' },
              h(
                'div',
                { className: 'ds-panel-head' },
                h('span', { className: 'ds-caps' }, 'Design Agent'),
                h('span', { className: 'ds-toolbar-gap' }),
                h(
                  'select',
                  { className: 'ds-select', 'aria-label': 'Image for the design agent', value: agentImage, onChange: (e) => setAgentImage(e.target.value) },
                  h('option', { value: '' }, images.length ? 'No image attached' : 'No images uploaded yet'),
                  images.map((p) => h('option', { key: p, value: p }, p)),
                ),
              ),
              h(
                'div',
                { className: 'ds-agent-body', ref: setAgentBodyRef },
                agentImage
                  ? h('div', { className: 'ds-activity', style: { borderLeftColor: 'var(--ds-accent)' } }, 'Selected image: ' + agentImage + ' — "the image" in your message means this one. Choose "No image attached" to detach.')
                  : null,
                err
                  ? h('div', { className: 'ds-err ds-agent-inline' }, h(Icon, { name: 'alert', size: 13 }), ' ', String(err))
                  : null,
                agentBusy
                  ? h(
                      'div',
                      { className: 'ds-agent-working' },
                      h('span', { className: 'ds-spinner' }),
                      ' design agent is working on the files…',
                    )
                  : null,
                agentHistory.length === 0
                  ? h('div', { className: 'ds-empty' }, 'Describe a change and the agent will edit this design’s files.')
                  : agentHistory.map((e, i) => {
                      if (e.role === 'activity') {
                        return h('div', { key: i, className: 'ds-activity' }, h(Icon, { name: 'edit', size: 11 }), ' ', String(e.text || ''))
                      }
                      const me = e.role === 'operator'
                      return h(
                        'div',
                        { key: i, className: 'ds-msg' + (me ? ' me' : '') },
                        me
                          ? null
                          : h('span', { className: 'ds-ava ' + (e.role === 'review' ? 'review' : 'agent') }, h(Icon, { name: e.role === 'review' ? 'eye' : 'sparkle', size: 14 })),
                        h(
                          'div',
                          { className: 'ds-bubble' },
                          String(e.text || ''),
                          h(
                            'button',
                            {
                              className: 'ds-copy',
                              title: 'Copy message',
                              onClick: () => copyText(e.text)(),
                            },
                            'Copy',
                          ),
                        ),
                        me ? h('span', { className: 'ds-ava you' }, h(Icon, { name: 'user', size: 13 })) : null,
                      )
                    }),
              ),
              h(
                'div',
                { className: 'ds-agent-foot' },
                h('input', {
                  className: 'ds-input',
                  'aria-label': 'Message Design Agent',
                  placeholder: 'Message Design Agent…',
                  value: agentMsg,
                  readOnly: !!(sel && sel.frozen),
                  onChange: (e) => setAgentMsg(e.target.value),
                  onKeyDown: (e) => {
                    const composing = e.isComposing || (e.nativeEvent && e.nativeEvent.isComposing)
                    if (e.key === 'Enter' && !e.shiftKey && !composing && !agentBusy && !(sel && sel.frozen)) sendAgent()
                  },
                }),
                Btn({ label: agentBusy ? '…' : 'Send', primary: true, onClick: sendAgent, disabled: agentBusy || agentMsg.trim() === '' || !!(sel && sel.frozen), title: sel && sel.frozen ? 'Design is frozen — thaw it before asking the design agent to edit' : '' }),
              ),
            ),
            // file drop-ins
            h(
              'div',
              { className: 'ds-panel ds-side-upload', style: { padding: '14px' } },
              h('span', { className: 'ds-caps' }, 'File upload'),
              h('div', { className: 'ds-drops', style: { marginTop: '10px' } },
                h('button', { type: 'button', className: 'ds-drop', onClick: () => { if (imgInputEl) imgInputEl.click() } }, h('span', { className: 'glyph' }, h(Icon, { name: 'image', size: 22 })), 'Choose images → assets/images'),
                h('button', { type: 'button', className: 'ds-drop docs', onClick: () => { if (docInputEl) docInputEl.click() } }, h('span', { className: 'glyph' }, h(Icon, { name: 'fileText', size: 22 })), 'Choose .md / code → references'),
              ),
              h('input', {
                type: 'file',
                multiple: true,
                accept: 'image/*',
                className: 'ds-file-input',
                ref: setImgInputRef,
                onChange: (e) => {
                  const fl = e.target.files
                  ingestFilesFrom(fl)
                  e.target.value = ''
                },
              }),
              h('input', {
                type: 'file',
                multiple: true,
                accept: '.md,.txt,.json,.js,.css,.html,.csv,.log,.yaml,.yml',
                className: 'ds-file-input',
                ref: setDocInputRef,
                onChange: (e) => {
                  const fl = e.target.files
                  ingestFilesFrom(fl)
                  e.target.value = ''
                },
              }),
            ),
            // vision review
            h(
              'div',
              { className: 'ds-panel ds-side-review' },
              h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } },
                h('span', { className: 'ds-caps' }, 'Vision Review'),
                h('div', { className: 'ds-row' },
                  Btn({ label: 'Capture', icon: 'camera', onClick: capturePreview, disabled: busy !== '' || !selected || !!(sel && sel.frozen) }),
                  Btn({ label: 'Run review', icon: 'eye', primary: true, onClick: runReview, disabled: busy !== '' || !selected }),
                  h('span', { className: 'ds-caps' }, harnessState && harnessState.vision && harnessState.vision.available ? 'Harness vision' : 'OpenRouter'),
                ),
              ),
              images.length
                ? activeTab === 'review' && h(ReviewImage, {
                    key: selected + ':' + (agentImage || images[0]),
                    src: relHref(selected, agentImage || images[0]),
                  })
                : h('div', { className: 'ds-vision-thumb' },
                    h('span', { className: 'glyph' }, h(Icon, { name: 'image', size: 26 }))),
              images.length === 0 ? h('div', { className: 'ds-hint' }, 'Capture the preview or add an image in Assets.') : null,
              review && !review.failed ? h('div', { className: 'ds-verdict-row' },
                h('div', { className: 'ds-verdict-cell' + (review && !review.failed && review.ok ? ' on-good' : '') }, 'GOOD'),
                h('div', { className: 'ds-verdict-cell' + (review && !review.failed && !review.ok ? ' on-poor' : '') }, 'POOR'),
              ) : null,
              review
                ? review.failed
                  ? h('div', { className: 'ds-hint' }, 'no verdict — ' + String(review.notes || ''))
                  : h('div', { className: 'ds-hint' }, String(review.notes || '') + ' · ' + (review.model || 'model') + (review.transport ? ' · via ' + review.transport : ''))
                : null,
            ),
            activeTab === 'assets'
              ? h(
                  'div',
                  { className: 'ds-workspace-assets' },
                  h(AssetsModal, {
                    key: 'assets-embed-' + selected,
                    slug: selected,
                    frozen: !!(sel && sel.frozen),
                    embedded: true,
                    onAssets: updateAssetSidebar,
                    onClose: () => setWorkspaceTab('agent'),
                  }),
                )
              : null,
            activeTab === 'styles'
              ? h(
                  'div',
                  { className: 'ds-workspace-styles' },
                  h(
                    'div',
                    { className: 'ds-style-scope' },
                    h('span', { className: 'ds-caps' }, 'Style apply scope'),
                    h(
                      'div',
                      { className: 'ds-segmented', role: 'group', 'aria-label': 'Style apply scope' },
                      [['page', 'This page'], ['design', 'All pages']].map(([key, label]) =>
                        h(
                          'button',
                          {
                            key,
                            type: 'button',
                            className: 'ds-seg' + (styleScope === key ? ' on' : ''),
                            'aria-pressed': styleScope === key ? 'true' : 'false',
                            onClick: () => setStyleScope(key),
                          },
                          label,
                        ),
                      ),
                    ),
                    h('span', { className: 'ds-hint' }, styleScope === 'page' ? 'Page: ' + (activePageInfo ? activePageInfo.name : 'this page') + ' · writes css/pages/…/tokens.css' : 'Writes css/token.css for every page; existing page overrides still win'),
                  ),
                  h(StyleAtlas, {
                    key: 'styles-' + selected,
                    slug: selected,
                    frozen: !!(sel && sel.frozen),
                    sessionId,
                    scope: styleScope,
                    pageId: activePage,
                    pageName: activePageInfo ? activePageInfo.name : '',
                    onPreview: previewStyle,
                    onTour: startStyleTour,
                    onChanged: reloadAfterStyle,
                    onCreated: handleStyleCreated,
                  }),
                )
              : null,
            activeTab === 'history'
              ? h(
                  'div',
                  { className: 'ds-workspace-history' },
                  h(HistoryPanel, { key: 'history-' + selected, slug: selected, frozen: !!(sel && sel.frozen), onChanged: reloadAfterHistory }),
                )
              : null,
            activeTab === 'app' || appOpenedSlug === selected
              ? h(
                  'div',
                  { className: 'ds-workspace-app', hidden: activeTab !== 'app' },
                  h('fieldset', { className: 'ds-workspace-app-controls', disabled: busy !== '' },
                    h(AppPanel, { key: 'app-' + selected, slug: selected, sessionId, active: activeTab === 'app' && (busy === '' || appBusy), onBusyChange: updateAppBusy, onOpenSettings: () => { if (!openDshSettings()) setLog('Open Account menu → Settings → Design Studio to manage these settings.') } })),
                )
              : null,
          ),
        )
      )
      : h('div', { className: 'ds-empty', role: 'status' }, systems === null
          ? 'Loading designs…'
          : 'Choose a name and target to create your first design.'),
    sel && pageOpen
      ? h(
          'dialog',
          studioDialog('New business page', () => setPageOpen(false), pageBusy),
          h(
            'div',
            { className: 'ds-modal ds-freeze-modal' },
            h('div', { className: 'ds-modal-title' }, h(Icon, { name: 'plus', size: 18 }), h('span', null, 'New business page'), h('span', { className: 'ds-sel-path' }, sel.slug)),
            h('p', { className: 'ds-hint' }, 'Use a page for a new screen or flow. Keep dialogs and filters on the current page.'),
            h('label', { className: 'ds-field' }, h('span', null, 'Page name'), h('input', { className: 'ds-input', 'data-first-focus': true, placeholder: 'Checkout', value: pageName, onChange: (e) => setPageName(e.target.value) })),
            h('label', { className: 'ds-field' }, h('span', null, 'Page ID (optional)'), h('input', { className: 'ds-input', placeholder: 'Defaults to the page name', value: pageSlug, onChange: (e) => setPageSlug(e.target.value) })),
            err ? h('div', { className: 'ds-dialog-status', role: 'alert' }, err) : null,
            h('div', { className: 'ds-row ds-dialog-actions' },
              Btn({ label: pageBusy ? 'Creating…' : 'Create page', primary: true, onClick: createPageNow, disabled: pageBusy || !pageName.trim() }),
              Btn({ label: 'Cancel', onClick: () => setPageOpen(false), disabled: pageBusy }),
            ),
          ),
        )
      : null,
    sel && freezeOpen
      ? h(
          'dialog',
          studioDialog('Finish & freeze design', () => setFreezeOpen(false), busy !== ''),
          h(
            'div',
            { className: 'ds-modal ds-freeze-modal' },
            h('div', { className: 'ds-modal-title' }, h(Icon, { name: 'snow', size: 18 }), h('span', null, 'Finish & freeze design'), h('span', { className: 'ds-sel-path' }, sel.slug)),
            h('p', { className: 'ds-hint' }, 'Save a final snapshot and ZIP. All design edits are locked until you thaw the design. The implementation project stays unchanged.'),
            h(
              'label',
              { className: 'ds-field' },
              h('span', null, 'Implementation project'),
              projectLoading
                ? h('input', { className: 'ds-input', disabled: true, placeholder: 'Detecting project…' })
                : freezeCustom || !projectOptions.length
                  ? h('input', { className: 'ds-input', placeholder: 'Project path (optional — defaults to this project)', value: freezeTarget, onChange: (e) => setFreezeTarget(e.target.value) })
                  : h(
                      'select',
                      {
                        className: 'ds-select',
                        value: freezeTarget,
                        onChange: (e) => {
                          if (e.target.value === '__custom__') {
                            setFreezeCustom(true)
                            setFreezeTarget('')
                          } else {
                            setFreezeTarget(e.target.value)
                          }
                        },
                      },
                      projectOptions.map((option) => h('option', { key: option.path, value: option.path }, option.label + ' — ' + option.path)),
                      h('option', { value: '__custom__' }, 'Other path…'),
                    ),
              freezeCustom && projectOptions.length
                ? h('button', { type: 'button', className: 'ds-chip', onClick: () => { setFreezeCustom(false); setFreezeTarget(projectOptions[0].path) } }, 'Choose from projects')
                : null,
            ),
            h('label', { className: 'ds-field' }, h('span', null, 'Handoff note (optional)'), h('textarea', { className: 'ds-modal-input', placeholder: 'Constraints, branch, or what to implement first…', value: freezeNote, onChange: (e) => setFreezeNote(e.target.value) })),
            err ? h('div', { className: 'ds-dialog-status', role: 'alert' }, err) : null,
            h('div', { className: 'ds-row ds-dialog-actions' },
              Btn({ label: 'Freeze design', icon: 'snow', primary: true, onClick: freezeDesign, disabled: busy !== '' || projectLoading }),
              Btn({ label: 'Cancel', onClick: () => setFreezeOpen(false), disabled: busy !== '' }),
            ),
          ),
        )
      : null,
    sel && thawOpen
      ? h(
          'dialog',
          studioDialog('Thaw design?', () => setThawOpen(false), busy !== ''),
          h(
            'div',
            { className: 'ds-modal ds-freeze-modal' },
            h('div', { className: 'ds-modal-title' }, h(Icon, { name: 'unlock', size: 18 }), h('span', null, 'Thaw design?'), h('span', { className: 'ds-sel-path' }, sel.slug)),
            h('p', { className: 'ds-hint' }, 'Thawing allows you and the design agent to edit this design again. Keep it frozen if you only need to work on the implementation.'),
            err ? h('div', { className: 'ds-dialog-status', role: 'alert' }, err) : null,
            h('div', { className: 'ds-row ds-dialog-actions' },
              Btn({ label: 'Thaw design', icon: 'unlock', primary: true, onClick: thawDesign, disabled: busy !== '' }),
              Btn({ label: 'Keep frozen', onClick: () => setThawOpen(false), disabled: busy !== '' }),
            ),
          ),
        )
      : null,
    assetsOpen && selected
      ? h(AssetsModal, {
          key: 'assets-modal-' + selected,
          slug: selected,
          frozen: !!(sel && sel.frozen),
          onAssets: updateAssetSidebar,
          onClose: () => setAssetsOpen(false),
        })
      : null,
  )
}
