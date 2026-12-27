import { Btn } from './primitives.js'

// Keep the callback identity stable through controlled input changes. The
// native dialog owns focus, Escape and the top layer above the DSH composer.
function mountStudioDialog(node) {
  if (!node || node.open) return
  node.showModal()
  node.querySelector('[data-first-focus]')?.focus({ preventScroll: true })
  // React 19 runs ref cleanup before removal, while focus can still return.
  if (parseInt(React.version, 10) >= 19) return () => node.close()
}

export function studioDialog(label, dismiss, pending = false) {
  return {
    className: 'ds-studio-dialog',
    'aria-label': label,
    'aria-busy': pending,
    ref: mountStudioDialog,
    onCancel: e => {
      e.preventDefault()
      if (!pending) dismiss()
    },
    onClick: e => {
      if (e.target === e.currentTarget && !pending) dismiss()
    },
  }
}

// The review panel stays compact. The dialog can show an entire capture
// or the original pixels, including a scrollable tall page on small screens.
export function ReviewImage({ src }) {
  const [mode, setMode] = React.useState('')
  const close = () => setMode('')
  return h('div', { className: 'ds-review-image' },
    h('button', {
      className: 'ds-vision-thumb', type: 'button', 'aria-label': 'Enlarge review image',
      'aria-haspopup': 'dialog', onClick: () => setMode('fit'),
    },
      h('img', { src, alt: 'Review target' }),
      h('span', { className: 'ds-enlarge' }, 'Enlarge'),
    ),
    mode ? h('dialog', studioDialog('Review image', close),
      h('div', { className: 'ds-modal ds-image-modal' },
        h('div', { className: 'ds-row' },
          h('strong', null, 'Review image'),
          Btn({ label: 'Fit', pressed: mode === 'fit', onClick: () => setMode('fit') }),
          Btn({ label: '1:1', pressed: mode === 'actual', onClick: () => setMode('actual') }),
          Btn({ label: '', icon: 'x', title: 'Close', ariaLabel: 'Close', variant: 'ghost', onClick: close }),
        ),
        h('div', {
          className: 'ds-image-scroll ' + mode,
          tabIndex: 0, role: 'region', 'aria-label': 'Review image viewport',
        }, h('img', { src, alt: 'Review target' })),
      ),
    ) : null,
  )
}

export const DIALOGS_LAYOUT_CSS = `
dialog.ds-studio-dialog {
  position: fixed; inset: 0; margin: auto; padding: 12px; border: none;
  max-width: none; width: 100%; max-height: none; height: 100dvh;
  color: var(--ds-text); background: transparent; font: 14px/1.45 var(--ds-font-body);
}
dialog.ds-studio-dialog[open] { display: grid; place-items: center; grid-template-columns: minmax(0, 1fr) }
.ds-studio-dialog::backdrop { background: rgb(7 12 22 / 38%) }
.ds-studio-dialog .ds-modal {
  box-sizing: border-box; width: min(100%, 496px); min-width: 0; max-width: none;
  max-height: calc(100dvh - 24px); padding: clamp(14px, 3vw, 20px); gap: 14px;
  overscroll-behavior: contain; overflow-wrap: anywhere; background: var(--ds-bg);
  box-shadow: 0 12px 44px #0003; border-radius: 14px;
}
.ds-studio-dialog .ds-modal > * { flex-shrink: 0; min-width: 0; max-width: 100%; margin: 0 }
.ds-studio-dialog .ds-modal-title { font: 620 17px/1.3 var(--ds-font-body); gap: 7px; letter-spacing: normal }
.ds-studio-dialog .ds-modal-title:has(.ds-dialog-close) { position: relative; min-height: 32px; padding-inline-end: 36px }
.ds-studio-dialog .ds-modal-title .ds-dialog-close { position: absolute; inset-inline-end: 0; top: 0; justify-content: center; padding: 6px; width: 32px }
.ds-studio-dialog .ds-dialog-close .ds-btn-label { display: none }
.ds-studio-dialog .ds-modal-title .ds-sel-path { color: var(--ds-muted); font-size: 13px; font-family: inherit; word-break: normal }
.ds-studio-dialog .ds-modal .ds-hint,
.ds-studio-dialog .ds-modal .ds-vision-note,
.ds-studio-dialog .ds-modal .ds-vision-warning { font: 400 13px/1.45 var(--ds-font-body) }
.ds-studio-dialog .ds-modal .ds-field {
  font: 550 13px/1.4 var(--ds-font-body); letter-spacing: normal; text-transform: none;
  color: var(--ds-text); min-width: 0; gap: 6px;
}
.ds-studio-dialog .ds-modal .ds-field :is(.ds-input, .ds-select),
.ds-studio-dialog .ds-modal .ds-modal-input {
  font: 400 14px/1.4 var(--ds-font-body); min-width: 0; max-width: 100%; min-height: 35px;
  background: var(--ds-panel); padding: 7px 10px; text-overflow: ellipsis;
}
.ds-studio-dialog .ds-modal .ds-modal-input { min-height: 80px; max-height: 40dvh; resize: vertical }
.ds-studio-dialog .ds-row { flex-wrap: wrap; gap: 6px }
.ds-studio-dialog .ds-row .ds-btn { padding: 6px 9px; min-height: 34px; font-size: 13px; white-space: normal }
.ds-studio-dialog .ds-chip { padding: 5px 10px; min-height: 32px; font: 500 13px/1.35 var(--ds-font-body) }
.ds-studio-dialog .ds-sel-styles { color: var(--ds-muted); font: 400 13px/1.45 var(--ds-font-body); word-break: normal }
.ds-studio-dialog .ds-sel-styles summary { cursor: pointer; padding-block: 4px }
.ds-studio-dialog .ds-sel-styles .ds-sel-path { display: block; margin-block: 5px; word-break: normal }
.ds-studio-dialog .ds-modal-reply { font-size: 14px }
.ds-studio-dialog .ds-dialog-status { color: var(--ds-muted); font-size: 13px }
.ds-studio-dialog .ds-dialog-status[role=alert] { color: var(--ds-err) }
.ds-review-image .ds-vision-thumb { position: relative; cursor: zoom-in; padding: 0 }
.ds-enlarge {
  position: absolute; bottom: 8px; right: 8px; font: 500 13px/1.4 var(--ds-font-body);
  background: var(--ds-panel); color: var(--ds-text); border-radius: 6px; padding: 4px 9px;
}
.ds-studio-dialog .ds-modal.ds-image-modal {
  width: min(100%, 1440px); height: calc(100dvh - 24px); display: flex; flex-direction: column;
}
.ds-image-modal strong { margin-inline-end: auto }
.ds-image-modal .ds-btn[aria-pressed="true"] { border-color: var(--ds-focus) }
.ds-studio-dialog .ds-modal .ds-image-scroll { flex: 1; overflow: auto; min-height: 0; overscroll-behavior: contain }
.ds-image-scroll img { display: block; margin: auto }
.ds-image-scroll.fit img { width: 100%; height: 100%; object-fit: contain }
.ds-image-scroll.actual img { max-width: none; width: auto; height: auto }
@media (max-width: 480px) {
  .ds-studio-dialog .ds-dialog-actions { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)) }
  .ds-studio-dialog .ds-dialog-actions .ds-btn { padding-inline: 4px }
  .ds-studio-dialog .ds-dialog-actions .ds-icon { display: none }
  .ds-studio-dialog .ds-selection-actions .ds-btn:first-child { grid-column: 1 / -1 }
  .ds-studio-dialog .ds-dialog-actions .ds-btn { justify-content: center }
}
`
