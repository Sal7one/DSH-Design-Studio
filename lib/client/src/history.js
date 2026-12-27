import { Btn, Err, Log, Icon } from './primitives.js'
import { call } from './api.js'

function fmtTime(at) {
  const d = new Date(at)
  return isNaN(d.getTime()) ? String(at || '') : d.toLocaleString()
}

export function HistoryPanel({ slug, frozen, onChanged }) {
  const [data, setData] = React.useState(null)
  const [err, setErr] = React.useState('')
  const [busy, setBusy] = React.useState('')
  const [log, setLog] = React.useState('')
  const [confirmId, setConfirmId] = React.useState('')
  const pending = React.useRef(null)
  const mounted = React.useRef('')

  async function refresh() {
    if (mounted.current !== slug) return
    pending.current?.abort()
    const request = new AbortController()
    pending.current = request
    setErr('')
    setConfirmId('')
    const res = await call('studio.history.list', { slug }, request.signal)
    if (request.signal.aborted) return
    pending.current = null
    if (res.ok && Array.isArray(res.data?.snapshots)) setData(res.data)
    else setErr(res.error || 'Could not load history')
  }

  React.useEffect(() => {
    mounted.current = slug
    refresh()
    return () => {
      mounted.current = ''
      pending.current?.abort()
    }
  }, [slug])

  async function change(action, snapshot) {
    if (busy || (frozen && action !== 'save')) return
    if (action === 'restore' && confirmId !== snapshot.id) {
      setConfirmId(snapshot.id)
      setLog('')
      return
    }
    // Keep the last successful list painted. A slower, earlier read must
    // never move the current marker back after an undo or restore.
    pending.current?.abort()
    setConfirmId('')
    setBusy(action === 'save' ? 'Saving…' : action === 'undo' ? 'Undoing…' : 'Restoring #' + snapshot.seq + '…')
    setErr('')
    setLog('')
    try {
      const args = { slug }
      if (action === 'save') args.reason = 'manual'
      if (action === 'restore') args.snapshotId = snapshot.id
      const res = await call('studio.history.' + action, args)
      if (mounted.current !== slug) return
      if (!res.ok) {
        setErr(res.error || action + ' failed')
        return
      }
      setLog(action === 'save'
        ? (res.data?.duplicate ? 'No changes to save' : 'Snapshot saved')
        : 'Restored #' + (snapshot?.seq ?? res.data.seq))
      await refresh()
      if (mounted.current === slug && action !== 'save') await onChanged?.()
    } catch (e) {
      setErr(String(e?.message || e))
    } finally {
      setBusy('')
    }
  }

  const snapshots = data ? data.snapshots.slice().reverse() : []
  const current = data?.head
  const message = busy || log
  return h(
    'section',
    { className: 'ds-panel ds-history', 'aria-label': 'Edit history' },
    h(
      'div',
      { className: 'ds-panel-head' },
      h('div', { className: 'ds-history-heading' },
        h('strong', null, 'Edit history'),
        h('span', { className: 'ds-hint' }, data ? String(snapshots.length) : ''),
      ),
      h('div', { className: 'ds-history-buttons' },
        Btn({ label: 'Snapshot now', icon: 'camera', primary: true, onClick: () => change('save'), disabled: !!busy || !data }),
        Btn({ label: 'Undo last edit', icon: 'undo', onClick: () => change('undo'), disabled: !!busy || !current || !!frozen }),
        Btn({ label: 'Refresh', icon: 'refresh', ariaLabel: 'Refresh', title: 'Refresh history', className: 'ds-tools-refresh', onClick: () => { setLog(''); return refresh() }, disabled: !!busy }),
      ),
    ),
    h('div', { className: 'ds-history-note', role: 'status' },
      err ? Err({ text: err }) : message ? Log({ text: message }) :
        frozen ? 'This design is frozen. Thaw it to restore or undo changes.' :
        'Restoring keeps later snapshots available.',
    ),
    data === null
      ? err ? null : h('div', { className: 'ds-history-loading' }, 'loading snapshots…')
      : snapshots.length === 0
        ? h('div', { className: 'ds-empty' }, 'Save a snapshot now or wait for your next edit.')
        : h(
            'div',
            { className: 'ds-history-list' },
            snapshots.map((snap) =>
              h(
                'div',
                { key: snap.id, className: 'ds-history-item' + (snap.id === current ? ' on' : ''), 'aria-current': snap.id === current ? 'true' : undefined },
                h('div', { className: 'ds-history-main' },
                  h('div', { className: 'ds-history-title' },
                    h('span', { className: 'ds-history-number' }, '#' + snap.seq),
                    h('b', { title: snap.reason }, snap.reason || 'Snapshot'),
                  ),
                  h('span', { className: 'ds-hint', title: 'Tree ' + (snap.tree || '') },
                    fmtTime(snap.at) + ' · ' + (snap.files || 0) + (snap.files === 1 ? ' file' : ' files'),
                  ),
                ),
                h('div', { className: 'ds-history-actions' },
                  snap.id === current
                    ? h('span', { className: 'ds-history-current' }, h(Icon, { name: 'check', size: 15 }), 'Current')
                    : Btn({
                        label: confirmId === snap.id ? 'Confirm restore?' : 'Restore',
                        onClick: () => change('restore', snap),
                        disabled: !!busy || !!frozen,
                        primary: confirmId === snap.id,
                      }),
                  confirmId === snap.id
                    ? Btn({ label: 'Cancel', variant: 'ghost', onClick: () => setConfirmId('') })
                    : null,
                ),
              ),
            ),
          ),
  )
}
