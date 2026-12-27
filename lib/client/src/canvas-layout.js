// One bounded scrolling surface for both fit and actual-size modes.
// Stable gutters keep the measured width independent of scrollbar changes.
export const CANVAS_LAYOUT_CSS = [
  '.ds-preview-canvas{position:relative;min-width:0;height:var(--ds-canvas-height,clamp(280px,60dvh,900px))}',
  '.ds-preview-canvas .ds-preview-stage,.ds-preview-canvas .ds-preview-stage.is-fit{height:100%;min-height:0;padding:clamp(12px,1.4vw,20px);overflow:auto;scrollbar-gutter:stable;align-items:flex-start;overflow-anchor:none}',
  '.ds-preview-stage .ds-device-frame{margin:auto;border:0}',
  '.ds-preview-stage .ds-device-frame:not(.is-screen-device){outline:1px solid var(--ds-rule-strong)}',
  '.ds-preview-stage .ds-frame-clip{position:absolute;inset:0;overflow:hidden;border-radius:inherit}',
  '.ds-preview-stage .ds-scaled-frame{max-width:none;max-height:none}',
  '.ds-preview-canvas .ds-scaled-badge{bottom:8px;right:12px;padding:3px 8px;font:500 12px/1.4 var(--ds-font-body);font-variant-numeric:tabular-nums;letter-spacing:normal;color:var(--ds-text);background:var(--ds-panel);border:1px solid var(--ds-rule-strong);border-radius:6px}',
].join('\n')
