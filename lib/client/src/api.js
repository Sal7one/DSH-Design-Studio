// Same-origin JSON API on the bundle's own route. Read effects can pass a signal
// to cancel an obsolete request without interrupting a user's write.
export async function call(method, args, signal) {
  try {
    const res = await fetch('/design-studio/__api/' + method, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(args || {}),
      signal,
    })
    if (!res.ok) return { ok: false, error: 'HTTP ' + res.status }
    const result = await res.json()
    return typeof result?.ok === 'boolean' ? result : { ok: false, error: 'Invalid Design Studio response' }
  } catch (err) {
    return { ok: false, error: String((err && err.message) || err) }
  }
}

// One pending read per poller. Resume immediately after a background tab
// becomes visible, then return to the normal interval. Return an effect cleanup.
export function pollWhileVisible(task, interval, immediate = true) {
  const controller = new AbortController()
  const { signal } = controller
  const page = typeof document === 'undefined' ? null : document
  let pending = false
  let timer
  async function poll() {
    if (pending || signal.aborted || page?.hidden) return
    pending = true
    try {
      await task(signal)
    } catch (error) {
      if (!signal.aborted) console.error('Design Studio refresh failed', error)
    } finally {
      pending = false
    }
  }
  function schedule(runNow) {
    clearInterval(timer)
    if (page?.hidden || signal.aborted) return
    timer = setInterval(poll, interval)
    if (runNow) poll()
  }
  function onVisibility() { schedule(true) }
  page?.addEventListener('visibilitychange', onVisibility)
  schedule(immediate)
  return () => {
    clearInterval(timer)
    page?.removeEventListener('visibilitychange', onVisibility)
    controller.abort()
  }
}

// Both host lists are sorted by slug. Compare only summary fields that affect
// this view so the 1.5s tick never walks, serializes or compares file arrays.
export function sameDesignStamps(systems, rows) {
  return systems.length === rows.length && systems.every((item, i) => {
    const row = rows[i]
    return item.slug === row.slug && item.stamp?.hash === row.stamp?.hash &&
      item.frozen === row.frozen && item.freeze?.at === row.freeze?.at &&
      item.device?.id === row.device?.id && item.target?.kind === row.target?.kind &&
      item.target?.app?.package === row.target?.app?.package
  })
}
