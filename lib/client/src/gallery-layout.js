// These panes may share a window with the library, a chat, and a host sidebar.
// Grid breakpoints belong to the available pane, independent of window size.
export const GALLERY_LAYOUT_CSS = `
.ds-templates,.ds-styles {
  container-type: inline-size;
  min-width: 0;
  gap: 14px;
  padding: 12px;
  font: 14px/1.45 var(--ds-font-body);
}
.ds-templates .ds-hint,.ds-styles .ds-hint,
.ds-templates .ds-tpl-palette,.ds-templates .ds-tpl-arch,.ds-templates .ds-tpl-tag,
.ds-templates .ds-tpl-group-size,.ds-styles .ds-style-sample-chip,.ds-styles .ds-badge {
  font: 12px/1.4 var(--ds-font-body);
  letter-spacing: normal;
  text-transform: none;
}
.ds-templates .ds-btn,.ds-templates .ds-seg,.ds-styles .ds-btn,.ds-styles .ds-seg,
.ds-templates .ds-input,.ds-styles .ds-input,.ds-styles .ds-select,.ds-style-scope .ds-seg {
  min-height: 32px;
  min-width: 0;
  max-width: 100%;
  padding: 5px 9px;
  font: 500 13px/1.35 var(--ds-font-body);
}
.ds-templates .ds-templates-head,.ds-styles > .ds-panel-head {align-items:center;flex-wrap:wrap;padding:0 0 10px;gap:8px}
.ds-templates .ds-templates-head > div:first-child {display:flex;align-items:baseline;gap:12px;flex-wrap:wrap}
.ds-templates .ds-templates-head h3,.ds-root .ds-styles > .ds-panel-head > .ds-caps {
  margin:0;font:600 18px/1.3 var(--ds-font-body);letter-spacing:normal;text-transform:none;color:var(--ds-text)
}
.ds-templates .ds-tpl-group-head b {font:600 14px/1.4 var(--ds-font-body);letter-spacing:normal;text-transform:none}
.ds-templates .ds-tpl-scope,.ds-styles .ds-segmented,.ds-style-scope .ds-segmented {flex-wrap:wrap;max-width:100%}
.ds-styles .ds-style-more {display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:12px}
.ds-templates .ds-tpl-grid,.ds-styles .ds-style-grid {grid-template-columns:repeat(auto-fill,minmax(min(100%,258px),1fr));gap:12px}
.ds-templates .ds-tpl-frame {
  width:100%;height:158px;border:0;border-bottom:1px solid var(--ds-rule);cursor:pointer;box-sizing:border-box;
  background:var(--ds-panel2)
}
.ds-templates .ds-tpl-frame:focus-visible {outline-offset:-4px}
.ds-templates .ds-tpl-shot {display:grid;place-items:center;max-width:100%;box-shadow:0 0 0 1px var(--ds-rule)}
.ds-templates .ds-tpl-shot::before {content:"";position:absolute;inset:7%;border:2px solid currentColor;border-radius:inherit;opacity:.8}
.ds-templates .ds-tpl-shot.is-wide::before {inset:5px}
.ds-templates .ds-tpl-body {padding:12px;gap:9px;flex:1}
.ds-templates .ds-tpl-head {flex-wrap:wrap}
.ds-templates .ds-tpl-name,.ds-styles .ds-style-head b {font:600 16px/1.3 var(--ds-font-body);letter-spacing:normal;white-space:normal;overflow-wrap:anywhere}
.ds-templates .ds-tpl-tagline,.ds-styles .ds-style-tag {font-size:14px;line-height:1.4;min-height:0;overflow-wrap:anywhere}
.ds-templates .ds-tpl-body .ds-tpl-swatches {margin-top:auto}
.ds-templates .ds-tpl-actions {gap:6px;margin:0}
.ds-templates .ds-tpl-actions .ds-btn {flex:auto}
.ds-templates .ds-tpl-open {display:grid;place-items:center;width:32px;height:32px;margin:0;color:var(--ds-muted);border-radius:6px}
.ds-templates .ds-tpl-open:hover {background:var(--ds-panel2);color:var(--ds-text)}
.ds-templates .ds-tpl-create,.ds-templates .ds-tpl-detail-actions {display:flex;gap:6px;flex-wrap:wrap}
.ds-templates .ds-tpl-create .ds-input,.ds-templates .ds-tpl-detail-actions .ds-input {flex:1 1 96px}
.ds-templates .ds-tpl-detail {container-type:inline-size;width:min(936px,94vw);padding:16px}
.ds-modal.ds-tpl-detail .ds-tpl-detail-head h3 {font:600 18px/1.3 var(--ds-font-body);letter-spacing:normal}
.ds-modal.ds-tpl-detail .ds-tpl-detail-body {grid-template-columns:minmax(0,1fr) minmax(0,1fr);align-items:start}
.ds-modal.ds-tpl-detail .ds-tpl-stage {width:100%;height:clamp(170px,48dvh,430px);grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr);overflow:hidden}
.ds-modal.ds-tpl-detail .ds-tpl-screen {transform-origin:center}
.ds-modal.ds-tpl-detail .ds-tpl-detail-row {font-size:13px;grid-template-columns:80px minmax(0,1fr)}
.ds-modal.ds-tpl-detail .ds-tpl-detail-info {max-height:none;overflow:visible;overflow-wrap:anywhere}
.ds-modal.ds-tpl-detail .ds-tpl-detail-prompt .ds-prompt-text {font-size:12px;white-space:pre-wrap;min-width:0}
.ds-styles .ds-style-tools {display:grid;grid-template-columns:minmax(160px,1fr) repeat(2,minmax(120px,.6fr)) auto}
.ds-styles .ds-style-tools > :is(.ds-input,.ds-select) {width:100%}
.ds-styles .ds-style-save-panel summary {cursor:pointer;width:fit-content;font-weight:500;padding:6px 0}
.ds-styles .ds-style-save {padding:8px 0;border:none}
.ds-styles .ds-style-meta {font:12px/1.45 var(--ds-font-body);color:var(--ds-muted);overflow-wrap:anywhere}
.ds-styles .ds-style-actions .ds-btn {flex:auto}
.ds-styles .ds-style-card {gap:10px}
@container (max-width:720px) {
  .ds-styles .ds-style-tools {grid-template-columns:repeat(2,minmax(0,1fr))}
  .ds-styles .ds-style-tools > :is(.ds-input,.ds-segmented) {grid-column:1/-1}
  .ds-styles .ds-segmented .ds-seg {flex:1}
  .ds-modal.ds-tpl-detail .ds-tpl-detail-body {grid-template-columns:minmax(0,1fr)}
  .ds-modal.ds-tpl-detail .ds-tpl-stage {height:clamp(160px,55cqw,300px)}
}
@container (max-width:455px) {
  .ds-styles > .ds-panel-head .ds-toolbar-gap {flex-basis:100%;height:0}
  .ds-styles .ds-style-save .ds-input {flex-basis:100%}
  .ds-modal.ds-tpl-detail .ds-tpl-detail-head > div:first-child {width:100%}
  .ds-modal.ds-tpl-detail .ds-tpl-detail-head > .ds-hint {display:none}
}
`
