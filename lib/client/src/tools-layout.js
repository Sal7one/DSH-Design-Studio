// Each tool can occupy a full tab or a narrow column beside the library.
export const TOOLS_LAYOUT_CSS = `
.ds-workspace-history, .ds-workspace-assets, .ds-panel.ds-history, .ds-assets-embedded {
  min-height: 0;
  min-width: 0;
}
.ds-history, .ds-assets-embedded, .ds-assets-modal {
  container: studio-tool / inline-size;
  font: 14px/1.45 var(--ds-font-body);
  color: var(--ds-text);
}
.ds-panel.ds-history, .ds-assets-embedded {
  padding: 14px;
  gap: 12px;
}
.ds-history > .ds-panel-head, .ds-assets-embedded > .ds-overlay-head {
  padding: 0;
  border: 0;
  background: transparent;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.ds-history-heading, .ds-history-buttons, .ds-assets-body .ds-asset-upload {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}
.ds-history-heading strong, .ds-overlay-title strong {
  font: 600 16px/1.4 var(--ds-font-body);
}
.ds-history .ds-btn, .ds-assets-body .ds-btn, .ds-overlay-actions .ds-btn {
  min-height: 34px;
  font: 500 13px/1.3 var(--ds-font-body);
  padding: 6px 10px;
}
.ds-history .ds-hint, .ds-history-note, .ds-history-loading, .ds-asset-light-meta code,
.ds-assets-body .ds-hint, .ds-overlay-title .ds-hint {
  color: var(--ds-muted);
  font: 400 13px/1.45 var(--ds-font-body);
  overflow-wrap: anywhere;
}
.ds-history .ds-history-note {
  min-height: 20px;
  max-width: none;
}
.ds-history-note .ds-log, .ds-history-note .ds-err { font: inherit }
.ds-history .ds-history-list {
  max-height: none;
  overflow: visible;
  gap: 0;
}
.ds-history .ds-history-item {
  border: 0;
  border-radius: 0;
  border-top: 1px solid var(--ds-rule);
  padding: 12px 4px;
  background: transparent;
  align-items: center;
}
.ds-history .ds-history-title { flex-wrap: nowrap }
.ds-history .ds-history-title b { font-size: 14px; font-weight: 550 }
.ds-history-number { color: var(--ds-muted); font-variant-numeric: tabular-nums }
.ds-history-current, .ds-history-actions {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
}
.ds-history-current {
  font-size: 13px;
  font-weight: 600;
  padding: 6px 10px;
  color: var(--ds-ok);
}
.ds-assets-embedded .ds-assets-body {
  min-height: 0;
  overflow: visible;
}
.ds-assets-modal.ds-overlay {
  padding: clamp(12px, 4dvh, 40px) max(12px, (100vw - 960px) / 2);
  gap: 0;
  backdrop-filter: none;
}
.ds-assets-modal .ds-overlay-head {
  border-radius: 12px 12px 0 0;
  background: var(--ds-panel);
  padding: 12px 16px;
}
.ds-assets-modal .ds-assets-body {
  padding: 16px;
  background: var(--ds-panel);
  border-radius: 0 0 12px 12px;
}
.ds-assets-body .ds-drop {
  flex: none;
  min-height: 76px;
  font: 550 14px/1.35 var(--ds-font-body);
  gap: 4px;
  padding: 12px;
  color: var(--ds-text);
}
.ds-assets-body .ds-drop > * { pointer-events: none }
.ds-assets-body .ds-asset-grid {
  grid-template-columns: repeat(auto-fill,minmax(min(100%,250px),1fr));
  gap: 12px;
}
.ds-assets-body .ds-asset-card { padding: 10px; gap: 8px }
.ds-assets-body .ds-asset-thumb {
  width: 100%;
  height: clamp(104px, 24cqi, 170px);
  padding: 0;
  cursor: pointer;
}
.ds-assets-body .ds-asset-thumb img { object-fit: contain }
.ds-assets-body .ds-asset-meta b { font-size: 14px; font-weight: 550 }
.ds-assets-body .ds-asset-actions { gap: 4px }
.ds-assets-body .ds-asset-actions .ds-btn { min-height: 32px; font-size: 12px; padding: 5px 7px }
.ds-asset-actions .ds-asset-delete { margin-inline-start: auto; width: 32px }
.ds-asset-delete .ds-btn-label, .ds-tools-refresh .ds-btn-label { display: none }
.ds-asset-light .ds-asset-light-inner { max-height: 88dvh; max-width: min(92vw,960px) }
.ds-asset-light-meta { overflow-wrap: anywhere }
.ds-asset-light .ds-row { flex-wrap: wrap }
@container studio-tool (max-width: 440px) {
  .ds-history .ds-history-item { flex-direction: column; align-items: stretch; gap: 6px }
  .ds-history .ds-history-item.on { flex-direction: row; align-items: center }
  .ds-history-title { min-width: 0 }
  .ds-history-buttons .ds-btn { padding: 6px 8px }
  .ds-history-buttons .ds-btn:not(.ds-tools-refresh) .ds-icon { display: none }
  .ds-overlay-head .ds-overlay-actions { width: auto }
}
`
