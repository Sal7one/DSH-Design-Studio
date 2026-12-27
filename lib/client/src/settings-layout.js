// The settings pane can be narrow even on a wide desktop. Only the host
// scrolls. Size fields and library rows against its available inline space.
export const SETTINGS_LAYOUT_CSS = `
.ds-settings.ds-settings-shell {
  container: studio-settings / inline-size;
  display: flex;
  flex-flow: column nowrap;
  align-items: stretch;
  gap: 12px;
  width: 100%;
  min-width: 0;
  font: 14px/1.4 system-ui, sans-serif;
  overflow-wrap: anywhere;
}
.ds-settings-shell [hidden] { display: none !important }
.ds-settings-shell :where(div, section, label, details, button, input, select) { min-width: 0 }
.ds-settings-shell .ds-settings-nav {
  padding: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 2px;
}
.ds-settings-shell .ds-settings-nav-btn {
  padding: 8px 12px;
  min-height: 36px;
  font: 550 14px/1.3 system-ui, sans-serif;
}
.ds-settings-shell .ds-settings-nav-btn.on { color: var(--ds-text) }
.ds-settings-shell .ds-pref-content, .ds-settings-shell .ds-pref-presets {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.ds-settings-shell .ds-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 0;
  border: 0;
  background: transparent;
}
.ds-settings-shell .ds-section + .ds-section {
  padding-top: 12px;
  border-top: 1px solid var(--ds-border);
}
.ds-settings-shell .ds-section h3 {
  margin: 0;
  font: 600 15px/1.4 system-ui, sans-serif;
}
.ds-settings-shell .ds-card-head { align-items: center; gap: 10px; flex-wrap: wrap }
.ds-settings-shell .ds-pref-status {
  margin-right: auto;
  color: var(--ds-muted);
  font-size: 13px;
}
.ds-settings-shell .ds-grid {
  display: grid;
  gap: 10px 12px;
  align-items: end;
  grid-template-columns: minmax(0, 1fr);
}
.ds-settings-shell .ds-field { gap: 5px }
.ds-settings-shell .ds-field-label, .ds-settings-shell .ds-check {
  color: var(--ds-text);
  font: 500 13px/1.4 system-ui, sans-serif;
}
.ds-settings-shell :is(.ds-input, .ds-select) {
  width: 100%;
  min-width: 0;
  max-width: 100%;
  height: 34px;
  padding: 5px 9px;
  font: 400 14px/1.4 system-ui, sans-serif;
  text-overflow: ellipsis;
}
.ds-settings-shell .ds-btn, .ds-settings-shell .ds-seg {
  font: 500 13px/1.3 system-ui, sans-serif;
  padding: 6px 10px;
  min-height: 32px;
  white-space: normal;
}
.ds-settings-shell .ds-segmented { max-width: 100%; flex-wrap: wrap }
.ds-settings-shell .ds-hint, .ds-settings-shell .ds-settings-loading {
  font: 400 12.5px/1.4 system-ui, sans-serif;
  color: var(--ds-muted);
  margin: 0;
}
.ds-settings-shell .ds-toggle-row {
  align-items: start;
  gap: 10px;
  padding: 2px 0;
  border: 0;
  background: transparent;
}
.ds-settings-shell .ds-toggle-row b { font: 500 14px/1.35 system-ui, sans-serif }
.ds-settings-shell input[type=checkbox] { width: 16px; height: 16px; margin: 2px 0 0 }
.ds-settings-shell .ds-disclosure { background: transparent }
.ds-settings-shell .ds-disclosure > summary { font-size: 14px; font-weight: 500; padding: 8px 10px }
.ds-settings-shell .ds-disclosure-body { gap: 10px; padding: 2px 10px 10px }
.ds-settings-shell .ds-row > :is(.ds-input, .ds-select) { flex: 1 1 200px }
.ds-settings-shell .ds-pref-footer {
  position: sticky;
  bottom: 0;
  z-index: 1;
  background: var(--ds-panel2);
  /* Cover the host scrollport's trailing inset behind the sticky save row. */
  box-shadow: 0 24px 0 var(--ds-panel2);
  padding: 10px 0;
  border-top: 1px solid var(--ds-border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.ds-settings-shell :is(button, input, select, summary) { scroll-margin-block: 10px 76px }
.ds-settings-shell .ds-pref-footer .ds-btn { min-width: min(124px, 50%); flex-shrink: 0 }
.ds-settings-shell .ds-settings-banner :is(.ds-err, .ds-log) {
  font-size: 13px;
  padding: 0;
  border: 0;
  background: transparent;
}
.ds-settings-shell .ds-preset-list { max-height: none; overflow: visible }
.ds-settings-shell .ds-preset-item { font: inherit; text-align: start; color: inherit; flex-wrap: wrap }
.ds-settings-shell .ds-preset-item[aria-pressed=true] { border-color: var(--ds-accent) }
.ds-settings-shell .ds-all-stats { display: flex; gap: 6px 16px; flex-wrap: wrap }
.ds-settings-shell .ds-all-stat {
  display: inline-flex;
  flex-direction: row;
  align-items: center;
  gap: 5px;
  padding: 0;
  border: none;
  background: transparent;
}
.ds-settings-shell .ds-all-stat b, .ds-settings-shell .ds-all-footer b, .ds-settings-shell .ds-all-title b {
  font: 600 14px/1.4 system-ui, sans-serif;
}
.ds-settings-shell .ds-all-stat span, .ds-settings-shell .ds-all-zip,
.ds-settings-shell .ds-all-implementation, .ds-settings-shell .ds-badge {
  font: 400 12.5px/1.4 system-ui, sans-serif;
  text-transform: none;
  letter-spacing: normal;
}
.ds-settings-shell .ds-all-toolbar {
  padding: 0;
  gap: 8px;
  border: 0;
  background: transparent;
}
.ds-settings-shell .ds-all-toolbar .ds-input { min-width: 0; flex: 1 1 100% }
.ds-settings-shell .ds-all-group-head { flex-wrap: wrap; gap: 6px }
.ds-settings-shell .ds-all-group-head h4 { font: 600 13px/1.4 system-ui, sans-serif; word-break: normal }
.ds-settings-shell .ds-all-card { grid-template-columns: minmax(0, 1fr); gap: 8px; padding: 12px }
.ds-settings-shell :is(.ds-all-actions, .ds-all-action-row, .ds-all-confirm) { justify-content: start; font-size: 13px }
.ds-settings-shell .ds-all-footer { gap: 8px }
@container studio-settings (min-width: 390px) {
  .ds-settings-shell .ds-grid-2 { grid-template-columns: repeat(2, minmax(0, 1fr)) }
}
@container studio-settings (min-width: 460px) {
  .ds-settings-shell .ds-grid-3 { grid-template-columns: repeat(3, minmax(0, 1fr)) }
}
@container studio-settings (max-width: 389px) {
  .ds-settings-shell .ds-settings-nav-btn { font-size: 13px; padding-inline: 7px }
  .ds-settings-shell .ds-refresh-vision .ds-btn-label {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
}
`
