// DSH can dock the inspector beside another view even on a wide monitor.
export const PANELS_LAYOUT_CSS = `
.ds-root .ds-workspace-app { min-height: 0 }
.ds-app-section {
  container: app-panel / inline-size;
  grid-template-columns: minmax(0, 1fr);
  gap: 12px;
  width: 100%;
  font: 14px/1.45 system-ui, sans-serif;
  overflow-wrap: anywhere;
}
.ds-app-section :where(div, section, label, input, select, textarea, button, details) { min-width: 0 }
.ds-app-section :is(.ds-app-section-head, .ds-app-choices, .ds-app .ds-actions) {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.ds-app-section .ds-app-section-head h2 { font: 650 18px/1.3 system-ui, sans-serif; letter-spacing: normal }
.ds-app-section .ds-app-target select { font: 14px/1.4 system-ui, sans-serif; min-height: 34px; padding: 5px 8px }
.ds-app-section .ds-app-choice { padding: 16px; width: 100%; max-width: 680px }
.ds-app-section :is(.ds-app-choice, .ds-qa) h3 { font: 600 16px/1.35 system-ui, sans-serif; margin: 0 }
.ds-app-section .ds-app-choices { margin-top: 12px }
.ds-app-section .ds-app-choice .ds-btn { margin: 0 }
.ds-app-section .ds-app-setup button {
  padding: 4px 0;
  border: 0;
  background: transparent;
  color: var(--ds-text);
  font: inherit;
  text-decoration: underline;
  text-underline-offset: 3px;
  cursor: pointer;
}
.ds-app-section :is(.ds-qa-connection, .ds-qa-card) { padding: 14px }
.ds-app-section :is(.ds-hint, .ds-qa-help, .ds-app-banner, .ds-chip, .ds-app-toggle, .ds-qa-field, .ds-qa-connection-form p) {
  font: 13px/1.45 system-ui, sans-serif;
}
.ds-app-section :is(.ds-qa-eyebrow, .ds-qa-claim, .ds-qa-count, .ds-caps) {
  font: 550 12px/1.45 system-ui, sans-serif;
  text-transform: none;
  letter-spacing: normal;
}
.ds-app-section :is(.ds-btn, .ds-input, summary, .ds-qa-suggestions .ds-btn) {
  max-width: 100%;
  min-height: 34px;
  white-space: normal;
  font-size: 13px;
  line-height: 1.4;
}
.ds-app-section .ds-input { width: 100%; font-size: 14px; padding: 6px 9px }
.ds-app-section .ds-field { display: grid; gap: 4px; font: 13px/1.4 system-ui, sans-serif }
.ds-app-section .ds-qa-suggestions { display: block }
.ds-app-section .ds-qa-workspace { grid-template-columns: minmax(0, 1fr) }
.ds-app-section .ds-qa-workspace > :last-child { grid-column: 1 / -1 }
.ds-app-section .ds-qa-connection-head { position: relative }
.ds-app-section .ds-qa-connection-menu { position: static }
.ds-app-section .ds-qa-connection-form { top: calc(100% + 6px); max-width: 100%; right: 0 }
.ds-qa-pick-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(260px, 100%), 1fr));
  align-items: start;
  gap: 14px;
}
.ds-qa-stage {
  display: flex;
  justify-content: center;
  padding: 10px;
  background: var(--ds-panel2);
  border: 1px solid var(--ds-border);
  border-radius: 10px;
}
.ds-qa-phone {
  position: relative;
  isolation: isolate;
  width: min(100%, max(220px, 54dvh * var(--ds-picker-ratio)));
  aspect-ratio: var(--ds-picker-ratio);
  cursor: crosshair;
  overflow: hidden;
  border-radius: 7px;
}
.ds-qa-phone img { display: block; width: 100%; height: 100%; pointer-events: none }
.ds-qa-before, .ds-qa-divider, .ds-qa-outline { position: absolute; top: 0; left: 0; pointer-events: none }
.ds-qa-divider { width: 2px; height: 100%; background: white; box-shadow: 0 0 4px black }
.ds-qa-outline {
  border: 2px solid #38bdf8;
  background: #0ea5e92b;
  box-shadow: 0 0 0 1px #082f49, 0 0 0 100vmax #02061740;
}
.ds-qa-browser { display: grid; gap: 8px; overflow-wrap: anywhere }
.ds-qa-elements { display: grid; gap: 2px; max-height: 38dvh; overflow: auto; scrollbar-gutter: stable }
.ds-qa-elements button {
  color: inherit;
  background: none;
  text-align: start;
  padding: 7px 9px;
  font: 13px/1.45 var(--ds-font-body);
  overflow-wrap: anywhere;
  border-radius: 6px;
  border: 1px solid transparent;
  cursor: pointer;
}
.ds-qa-elements button:is(:hover,:focus-visible,[aria-pressed=true]) { background: var(--ds-panel2); border-color: var(--ds-border2) }
.ds-qa-elements button[data-highlight=true] { border-color: var(--ds-focus); box-shadow: inset 3px 0 var(--ds-focus) }
.ds-qa-review .ds-btn + .ds-btn { margin-inline-start: 6px }
.ds-app-section .ds-app { display: flex; flex-direction: column; gap: 10px }
.ds-app-section .ds-app-toolbar { position: relative; max-width: 100% }
.ds-app-section .ds-app-more { position: static }
.ds-app-section .ds-app-menu { min-width: min(152px, 100%); max-width: 100% }
.ds-app-section .ds-app-progress {
  animation: none;
  height: auto;
  background: none;
  color: var(--ds-muted);
  font: 13px/1.45 system-ui, sans-serif;
}
.ds-app-section .ds-app-progress:empty { display: none }
.ds-app-section .ds-app-editor { grid-template-columns: minmax(0, 1fr); gap: 12px }
.ds-app-section .ds-app-canvas { position: static }
.ds-app-section .ds-phone-frame {
  position: relative;
  line-height: 0;
  width: min(100%, 480px, max(240px, calc(62dvh * var(--ds-phone-ratio, 0.55))));
  margin: 0 auto;
}
.ds-app-editor .ds-workspace-tabs { display: flex; align-items: stretch; flex-wrap: wrap; gap: 2px }
.ds-app-editor .ds-workspace-tabs .ds-seg {
  justify-content: center;
  flex: 1 1 auto;
  padding: 7px 10px;
  font: 550 13px/1.4 system-ui, sans-serif;
  letter-spacing: normal;
}
.ds-app-editor .ds-workspace-tabs .ds-seg::before { content: none }
.ds-app-section .ds-app-tree { font-size: 12px; line-height: 1.5 }
.ds-app-section .ds-app-tree button { min-height: 28px; font: inherit }
.ds-app-section .ds-app-details { display: grid; gap: 8px }
.ds-app-section .ds-app-details summary { cursor: pointer; font-weight: 600; padding: 6px 0 }
.ds-app-section pre { font-size: 12px; white-space: pre-wrap; overflow-wrap: anywhere }
.ds-app-section .ds-app-review { display: grid; gap: 10px }
.ds-app-section .ds-app-frame { width: min(100%, 1120px); margin: 0 auto }
.ds-app-section .ds-app .ds-actions { margin: 0; justify-content: flex-start }
@container app-panel (min-width: 710px) {
  .ds-app-section .ds-qa-workspace { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) }
  .ds-app-section .ds-app-editor { grid-template-columns: minmax(0, 42%) minmax(0, 1fr) }
}
@container app-panel (max-width: 480px) {
  .ds-app-section .ds-app-target { width: 100% }
  .ds-app-section .ds-app-target select { flex: 1; min-width: 0 }
  .ds-app-section :is(.ds-qa-connection, .ds-qa-card, .ds-app-choice) { padding: 12px }
  .ds-app-section .ds-qa-pin { flex-wrap: wrap }
}
`
