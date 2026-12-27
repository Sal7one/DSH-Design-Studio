// Studio is embedded in a conversation. Layout depends on that column, not the window.
export const WORKSPACE_LAYOUT_CSS = `
.ds-root {
  container: studio / inline-size;
  /* DSH reserves layer 1 for content above the transcript resize handles. */
  position: relative;
  z-index: 1;
  --ds-pad: 16px;
  --ds-focus: var(--dsw-alias-brand-link, light-dark(#245bc5, #8ebaff));
  --ds-canvas-height: clamp(280px, 100dvh - 425px, 1080px);
  width: 100%;
  min-width: 0;
  overflow-anchor: none;
}
.ds-root .ds-preview-col[hidden] { display: none }
.ds-root > * { flex-shrink: 0 }
.ds-root .ds-btn, .ds-root .ds-select, .ds-root .ds-input, .ds-root .ds-seg {
  font-family: var(--ds-font-body);
  font-size: 13px;
  line-height: 1.4;
  min-height: 32px;
  border-radius: 7px;
}
.ds-root .ds-btn { padding: 6px 10px; font-weight: 550 }
.ds-root .ds-select { padding: 5px 9px }
.ds-root .ds-input { padding: 7px 10px; min-width: 0 }
.ds-root .ds-btn-label, .ds-root .ds-hint, .ds-root .ds-log { letter-spacing: normal }
.ds-root .ds-btn-label { font-size: inherit }
.ds-root .ds-caps, .ds-root .ds-badge { text-transform: none; letter-spacing: normal; font-size: 12px }
.ds-root .ds-hint, .ds-root .ds-log, .ds-root .ds-err { font: 400 13px/1.45 var(--ds-font-body); overflow-wrap: anywhere }
.ds-root .ds-panel-head { gap: 8px; padding: 12px 14px }
.ds-root .ds-panel-head > .ds-caps:first-child { color: var(--ds-text); font-size: 15px; font-weight: 620 }
.ds-top { padding: 12px var(--ds-pad) 0; display: grid; gap: 10px; min-width: 0 }
.ds-top-row, .ds-project, .ds-actions, .ds-brandmark, .ds-design-switcher, .ds-design-target,
.ds-new-label, .ds-freeze-state, .ds-freeze-btn, .ds-more > summary, .ds-tools-bar,
.ds-tools-group, .ds-page-switcher { display: flex; align-items: center; gap: 8px; min-width: 0 }
.ds-project { flex: 1; gap: 10px }
.ds-brandmark { color: var(--ds-text); flex: none }
.ds-title { font-size: 17px }
.ds-design-switcher .ds-caps { display: none }
.ds-design-switcher .ds-select {
  min-width: 0; width: 100%; max-width: min(30cqi, 320px); color: var(--ds-text);
  font-weight: 650; font-size: 16px; text-overflow: ellipsis; padding-inline-start: 3px;
  background-color: transparent; border-color: transparent;
}
.ds-design-switcher .ds-select:hover { border-color: var(--ds-border) }
.ds-project .ds-design-target { flex-shrink: 0; padding-inline-start: 14px; border-inline-start: 1px solid var(--ds-rule) }
.ds-design-target .ds-select { field-sizing: content; max-width: 235px; min-width: 82px; text-overflow: ellipsis }
.ds-actions { gap: 6px }
.ds-actions > * { flex: none }
.ds-freeze-btn, .ds-freeze-state {
  min-height: 34px; border: 1px solid transparent; border-radius: 7px; padding: 6px 11px;
  font: 570 13px/1.4 var(--ds-font-body); letter-spacing: normal; text-transform: none;
}
.ds-freeze-btn { cursor: pointer; background: var(--ds-text); color: var(--ds-bg) }
.ds-freeze-btn:hover:not(:disabled) { opacity: .87 }
.ds-freeze-btn:disabled { opacity: .45; cursor: default }
.ds-freeze-state { color: var(--ds-text); background: var(--ds-panel2) }
.ds-wide-label { display: none }
.ds-more { position: relative }
.ds-more > summary { justify-content: center; cursor: pointer; border-radius: 7px; width: 32px; height: 32px; list-style: none }
.ds-more > summary::-webkit-details-marker { display: none }
.ds-more[open] > summary, .ds-more > summary:hover { background: var(--ds-panel2) }
.ds-project-actions {
  position: absolute; z-index: 30; right: 0; top: calc(100% + 5px);
  border: 1px solid var(--ds-border2); background: var(--ds-bg); border-radius: 10px;
  width: min(235px, 88cqi); padding: 5px; box-shadow: 0 8px 32px #0002;
}
.ds-project-actions .ds-btn { width: 100%; text-align: start; justify-content: start; overflow-wrap: anywhere; white-space: normal }
.ds-export-path { display: block; padding: 4px 10px }
.ds-new-row[hidden] { display: none }
.ds-new-row { gap: 8px; flex-wrap: wrap; padding: 12px; background: var(--ds-card); border: 1px solid var(--ds-rule); border-radius: 9px }
.ds-new-row .ds-input { flex: 1 1 160px }
.ds-new-label { font-weight: 600 }
.ds-message { display: flex; align-items: center; justify-content: space-between; min-width: 0; gap: 8px; border-radius: 6px; background: var(--ds-panel); padding: 3px 4px 3px 12px }
.ds-message .ds-btn { flex-shrink: 0 }
.ds-workspace-shell { gap: 12px }
.ds-workspace-bar { margin: 4px var(--ds-pad) 0; min-width: 0 }
.ds-workspace-tabs {
  display: flex; position: relative; gap: 4px; border-bottom: 1px solid var(--ds-rule);
  overflow-x: auto; scrollbar-width: thin; min-width: 0; max-width: 100%;
}
.ds-root .ds-workspace-tabs .ds-seg {
  padding: 9px 11px; min-height: 40px; flex: none; font-size: 14px; line-height: 1.4;
  border: 0; border-bottom: 2px solid transparent; border-radius: 0;
  font-weight: 530; background: transparent; color: var(--ds-muted); box-shadow: none;
}
.ds-root .ds-workspace-tabs .ds-seg:hover { color: var(--ds-text); background: var(--ds-card) }
.ds-root .ds-workspace-tabs .ds-seg.on { color: var(--ds-text); border-bottom-color: var(--ds-focus) }
.ds-workspace-tabs button:focus-visible { outline-offset: -3px }
.ds-main {
  display: grid; grid-template-columns: minmax(0,1fr); grid-template-areas: "library" "content";
  gap: 10px; padding: 0 var(--ds-pad) 16px; min-width: 0;
}
.ds-library-col { grid-area: library; min-width: 0 }
.ds-library-col > summary { width: fit-content; cursor: pointer; color: var(--ds-muted); font-size: 13px; line-height: 32px }
.ds-library-col > summary > * { margin-inline: 6px; vertical-align: middle }
.ds-library-col .ds-panel { margin: 8px 0 0 }
.ds-library-col .ds-panel > .ds-hint { display: block; padding: 12px }
.ds-library-col .ds-lib-badges { display: none }
.ds-main .ds-side-col { min-width: 0 }
.ds-root .ds-freeze-banner { margin-inline: var(--ds-pad) }
.ds-root .ds-freeze-banner-copy span { overflow-wrap: anywhere; font-size: 13px }
.ds-side-col .ds-agent { height: clamp(320px, 100dvh - 460px, 840px); min-height: 0 }
.ds-tools-bar {
  gap: 8px 12px; padding: 8px 10px; border-bottom: 1px solid var(--ds-rule);
  flex-wrap: wrap; background: var(--ds-card);
}
.ds-page-switcher .ds-select { field-sizing: content; min-width: 75px; max-width: min(18cqi, 170px); text-overflow: ellipsis }
.ds-tools-group { gap: 4px }
.ds-tools-viewport { margin-inline: auto }
.ds-tools-bar .ds-btn { background: transparent; color: var(--ds-text); border-color: transparent; padding: 5px 8px }
.ds-tools-bar .ds-btn:hover, .ds-tools-bar .ds-btn-on { background: var(--ds-panel2); border-color: var(--ds-rule-strong) }
.ds-tools-bar .ds-segmented { background: var(--ds-bg); padding: 2px; gap: 1px; border-radius: 8px }
.ds-tools-bar .ds-seg { min-height: 28px; padding: 4px 9px; font-weight: 520; border-radius: 6px }
.ds-tools-bar .ds-seg.on { background: var(--ds-panel2); color: var(--ds-text) }
.ds-reload .ds-btn-label { display: none }
.ds-root .ds-motion-label, .ds-root .ds-motion-chip { font: 500 12px/1.5 var(--ds-font-body); letter-spacing: normal; text-transform: none }
.ds-root .ds-motion { padding: 5px 12px }
.ds-root .ds-page-grid { grid-template-columns: repeat(auto-fill,minmax(min(100%,250px),1fr)) }
.ds-root .ds-page-card { min-width: 0 }
.ds-root .ds-page-card-actions { flex-wrap: wrap }
.ds-root .ds-page-card .ds-hint { overflow-wrap: anywhere }
.ds-other-tabs { display: none }
.ds-root .ds-agent .ds-select { max-width: 100%; text-overflow: ellipsis }
.ds-root .ds-side-review .ds-vision-thumb { height: clamp(140px, 34dvh, 400px); aspect-ratio: auto }
.ds-side-review .ds-vision-thumb img { object-fit: contain }
.ds-root .ds-side-review .ds-vision-thumb:has(.glyph) { height: 108px }
.ds-root .ds-drop { font-size: 13px; line-height: 1.45; color: var(--ds-text) }
@container studio (max-width: 770px) {
  .ds-root .ds-workspace-tabs .ds-seg:nth-of-type(n+3) { display: none }
  .ds-workspace-tabs .ds-other-tabs {
    display: block; min-width: 0; max-width: 140px; font-weight: 550;
    align-self: center; margin-inline-start: auto; margin-block: 3px;
  }
  .ds-workspace-tabs .ds-other-tabs.on { border-color: var(--ds-focus); color: var(--ds-text) }
}
@container studio (max-width: 900px) {
  .ds-settings-link .ds-btn-label, .ds-tools-actions .ds-btn-label,
  .ds-design-target .ds-caps, .ds-page-switcher .ds-caps, .ds-new-label { display: none }
  .ds-project .ds-design-target { padding-inline-start: 6px; border: none }
  .ds-design-target .ds-select { max-width: 145px }
  .ds-tools-bar { gap: 6px }
  .ds-tools-bar .ds-btn { padding-inline: 7px }
}
@container studio (max-width: 690px) {
  .ds-top, .ds-workspace-shell { --ds-pad: 10px }
  .ds-brandmark, .ds-new-toggle .ds-btn-label { display: none }
  .ds-project { gap: 2px }
  .ds-project .ds-select { max-width: 30cqi }
  .ds-root .ds-workspace-tabs .ds-seg { padding-inline: 9px }
  .ds-tools-viewport { flex: 1 0 100%; justify-content: center; order: 3 }
  .ds-tools-actions { margin-inline-start: auto }
  .ds-actions, .ds-tools-group { gap: 2px }
  .ds-tools-bar .ds-seg { padding-inline: 6px }
  .ds-root .ds-freeze-banner { flex-wrap: wrap }
  .ds-root .ds-new-row .ds-create-device { flex: 1 1 180px; min-width: 0 }
  .ds-frame-holder { --ds-canvas-height: clamp(260px, 100dvh - 465px, 840px) }
}
@container studio (max-width: 480px) {
  .ds-top-row { flex-wrap: wrap; gap: 5px }
  .ds-project { flex-basis: 100%; justify-content: space-between }
  .ds-project .ds-select { max-width: 45cqi }
  .ds-actions { width: 100% }
  .ds-actions .ds-new-toggle .ds-btn-label { display: inline }
  .ds-settings-link { margin-inline-start: auto }
  .ds-tools-viewport { flex-wrap: wrap }
  .ds-root .ds-drops { grid-template-columns: minmax(0, 1fr) }
  .ds-tools-bar .ds-seg { font-size: 12px; padding-inline: 5px }
  .ds-page-switcher .ds-select { max-width: 24cqi; min-width: 0 }
  .ds-root .ds-freeze-banner-copy { flex-basis: 80% }
}
`
