const CSS_TEMPLATE = [
  ":root { color-scheme: dark; }",
  "* { box-sizing: border-box; }",
  "html, body { margin: 0; padding: 0; }",
  "body { background: var(--bg, #0b0e14); color: var(--text, #e6ebf5);",
  "  font-family: var(--font-body, system-ui, sans-serif); font-size: 16px; min-height: 100vh; }",
  ".topbar { display: flex; align-items: center; gap: 1rem; padding: 0.9rem 1.5rem;",
  "  border-bottom: 1px solid var(--border, #24304a); background: var(--panel, #141a26); }",
  ".title { font-size: 1.2rem; font-weight: 700; }",
  ".subtitle { font-size: 0.72rem; color: var(--muted, #8894ab); text-transform: uppercase; letter-spacing: 0.5px; }",
  "main { padding: 1.25rem 1.5rem; display: flex; flex-direction: column; gap: 1rem; }",
  ".panel { background: var(--panel, #141a26); border: 1px solid var(--border, #24304a);",
  "  border-radius: var(--radius, 12px); padding: 1rem; }",
  "",
].join("\n");

const JS_TEMPLATE = [
  "// ===== DEMO DATA ONLY — no fetches, no real endpoints =====",
  "(function () {",
  "  var main = document.getElementById('main');",
  "  main.innerHTML = '<div class=\"panel\">Nothing needs you. (Honest empty state — replace with the screen described in design_prompts_forcoders.md.)</div>';",
  "})();",
  "",
].join("\n");

// Starter palette + typography. Every design system owns its tokens; the
// coding agent refines these per design_prompts_forcoders.md (Color palette / Typography).
const DEFAULT_TOKEN_CSS = [
  "/* Generated scaffold — refine per design_prompts_forcoders.md (Color palette / Typography) */",
  ":root {",
  "  color-scheme: dark;",
  "  /* palette */",
  "  --bg: #0b0e14;",
  "  --panel: #141a26;",
  "  --panel2: #1c2434;",
  "  --border: #24304a;",
  "  --text: #e6ebf5;",
  "  --muted: #8894ab;",
  "  --accent: #4d8eff;",
  "  --ok: #34c77b;",
  "  --warn: #f2b64d;",
  "  --err: #ef5a6d;",
  "  --info: #5ab3f0;",
  "  /* typography */",
  "  --font-body: system-ui, -apple-system, sans-serif;",
  "  --font-display: system-ui, -apple-system, sans-serif;",
  '  --font-mono: ui-monospace, "SF Mono", Menlo, monospace;',
  "  --radius: 12px;",
  "  --space: 16px;",
  "}",
  "",
].join("\n");

// ---------- small-screen (device) scaffold ----------
// A device design is born at the panel's real pixel grid: a fixed canvas, a
// round-safe content circle, and the board's own LVGL palette. The Studio's
// Screen viewport mirrors the same numbers (lib/client/src/scaled-preview.js).
function deviceTokenCss(device) {
  return [
    "/* Generated device scaffold — " + device.w + " x " + device.h +
      (device.round ? " round" : "") + " panel (" + device.id + "). */",
    "/* Refine per design_prompts_forcoders.md (Color palette / Typography). */",
    ":root {",
    "  color-scheme: dark;",
    "  /* panel metrics — 1 CSS px = 1 panel pixel */",
    "  --screen: " + device.w + "px;",
    "  --screen-h: " + device.h + "px;",
    "  --safe: " + device.safe + "px;",
    "  /* palette — matches the LVGL firmware so the mockup reads like the board */",
    "  --bg: #000000;",
    "  --panel: #172E34;",
    "  --panel2: #1F3B42;",
    "  --border: #2A4A52;",
    "  --text: #ECEEF4;",
    "  --muted: #8A98A0;",
    "  --accent: #FFBE24;",
    "  --accent-dim: #D99820;",
    "  --ok: #34C77B;",
    "  --warn: #F2B64D;",
    "  --err: #EF5A6D;",
    "  --info: #5AB3F0;",
    "  /* typography — small-screen scale */",
    "  --font-body: system-ui, -apple-system, sans-serif;",
    "  --font-display: system-ui, -apple-system, sans-serif;",
    '  --font-mono: ui-monospace, "SF Mono", Menlo, monospace;',
    "  --radius: 999px;",
    "  --space: 12px;",
    "}",
    "",
  ].join("\n");
}

function deviceStyleCss(device) {
  return [
    "/* Device screen scaffold — " + device.w + " x " + device.h + " panel (" + device.id + ").",
    "   Everything that matters lives inside .safe: the glass clips the rest. */",
    "html, body { margin: 0; padding: 0; background: #000; }",
    "body.is-screen { width: var(--screen); height: var(--screen-h); overflow: hidden; }",
    ".screen {",
    "  position: relative; width: var(--screen); height: var(--screen-h);",
    "  border-radius: " + (device.round ? "50%" : "8px") + "; overflow: hidden;",
    "  background: radial-gradient(circle at 50% 38%, #0d1518 0%, #000 68%);",
    "  color: var(--text); font-family: var(--font-body);",
    "  display: grid; place-items: center;",
    "}",
    ".safe {",
    "  box-sizing: border-box; width: 100%; height: 100%;",
    device.round ? "  padding: calc(var(--safe) + 14px) calc(var(--safe) + 16px);" : "  padding: var(--safe);",
    "  display: flex; flex-direction: column; align-items: center; justify-content: " + (device.round ? "space-between" : "center") + ";",
    "  text-align: center;",
    "}",
    "/* centred bar: edge-aligned items fall outside the round glass */",
    ".screen-bar { display: flex; align-items: center; justify-content: center; gap: 8px; }",
    ".brand { font: 600 12px/1 var(--font-mono); letter-spacing: 0.14em; text-transform: uppercase; color: var(--muted); }",
    ".pill { border-radius: 999px; padding: 3px 9px; font-size: 10px; color: var(--accent); background: rgba(255, 190, 36, 0.12); }",
    ".screen-main { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; width: 100%; }",
    ".screen-foot { font-size: 10px; color: var(--muted); letter-spacing: 0.06em; text-transform: uppercase; }",
    ".empty { display: flex; flex-direction: column; gap: 4px; }",
    ".empty b { font-size: " + (device.round ? 20 : 16) + "px; color: var(--text); }",
    ".empty span { font-size: " + (device.round ? 12 : 10) + "px; color: var(--muted); }",
    ...(device.id === "esp32-466" ? [
      "/* touch target floor for this panel: 44px, no hover states */",
      "button, .btn { min-height: 44px; border-radius: 999px; border: 0; background: var(--panel); color: var(--text); font-size: 15px; }",
    ] : []),
    "",
  ].join("\n");
}

function deviceIndexTemplate(slug, device) {
  return [
    "<!doctype html>", '<html lang="en">', "<head>", '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    "<title>" + slug + "</title>",
    '<link rel="stylesheet" href="../css/style.css">',
    '<link rel="stylesheet" href="../css/token.css">',
    "</head>", device.round ? '<body class="is-screen">' : '<body class="is-screen is-wide">',
    '<main class="screen" data-ds-device="' + device.id + '">',
    '<div class="safe">',
    ...(device.round ? ['<header class="screen-bar"><span class="brand">' + slug + '</span><span class="pill">screen</span></header>'] : []),
    '<section id="main" class="screen-main"></section>',
    ...(device.round ? ['<footer class="screen-foot">hold for menu</footer>'] : []),
    "</div>", "</main>",
    '<script src="../js/app.js"></script>',
    "</body>", "</html>", "",
  ].join("\n");
}

function deviceJsTemplate(device) {
  return [
    "// ===== DEMO DATA ONLY — no fetches, no real endpoints =====",
    "(function () {",
    "  var main = document.getElementById('main');",
    "  if (!main) return;",
    "  main.innerHTML = '<div class=\"empty\"><b>Nothing yet</b><span>Design the " +
      device.w + " x " + device.h + " screen here.</span></div>';",
    "})();",
    "",
  ].join("\n");
}

// Hard constraints for a physical panel. The agent reads these from
// design_prompts_forcoders.md, so they must be true of the hardware, not
// aspirational: the round glass clips, LVGL has a small font set, and there
// is no hover and no scrolling.
function deviceBriefLines(device) {
  const touch = device.id === "esp32-466";
  return [
    "## Device screen (NON-NEGOTIABLE)", "",
    "This design targets a physical panel, not a browser: " + device.title + " (" + device.note + ").",
    "- Canvas: exactly " + device.w + " x " + device.h + " px. 1 CSS px = 1 panel pixel; there are no responsive breakpoints.",
    device.round
      ? "- Glass: round. Content outside the " + device.safe + "px inset circle is physically clipped."
      : "- Glass: rectangular. Leave a " + device.safe + "px safe inset on each side.",
    "  Keep every label inside `.safe` and test the longest time string and longest Arabic word.",
    "- No hover and no scroll: one screenful, always." + (touch ? " Touch targets are at least 44 x 44 px." : ""),
    ...(device.brief ? ["- " + device.brief] : []),
    device.round
      ? "- Color: read css/token.css and keep contrast high on the black background."
      : "- Color: use the luminance of the palette in css/token.css. This OLED is monochrome.",
    "- Motion: one transition per state change, under 250ms, and never motion that a static frame cannot explain.",
    "- Motion cycles: list every animation under '## Motion cycles' in this brief (name, cycle length, loops?).",
    "  The Studio marks the cycles it finds under the panel preview, so nothing should animate by accident.",
    "- For Arabic copy, design the RTL layout with mirrored controls and right-aligned text.",
    "",
  ];
}

function indexTemplate(slug) {
  return [
    "<!doctype html>", '<html lang="en">', "<head>", '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    "<title>" + slug + "</title>",
    '<link rel="stylesheet" href="../css/style.css">',
    '<link rel="stylesheet" href="../css/token.css">',
    "</head>", "<body>",
    '<header class="topbar"><div class="title">' + slug + '</div><div class="subtitle">design mockup · read-only</div></header>',
    '<main id="main"></main>',
    '<script src="../js/app.js"></script>',
    "</body>", "</html>", "",
  ].join("\n");
}

function promptsTemplate(slug, device) {
  return [
    "# design_prompts_forcoders — " + slug, "",
    "Implementation brief for this UI mockup. Replace every <TBD> with the real direction",
    "before presenting the design; keep the file in sync with the mockup.",
    "Identity preset applied: (none yet — apply one from Settings → Design Studio, which writes css/token.css).",
    "", "## Scope (NON-NEGOTIABLE)", "",
    "This is a UI MOCKUP, not an application. Build ONLY:",
    "- html/index.html — semantic structure of the screen (no inline app logic)",
    "- css/style.css + css/token.css — visual design (palette, typography, layout)",
    "- js/app.js — MINIMAL presentation js only (render demo data, toggle tabs/states, show/hide)",
    "",
    "NEVER write app logic: no game engines or win/turn logic (e.g. a tic-tac-toe design shows",
    "the board LOOK, not playable rules), no state machines, no persistence, no business rules,",
    "no fetch calls. Interactive states are mocked visually or with trivial DOM toggling.",
    "",
    ...(device ? deviceBriefLines(device) : []),
    "## What this screen is", "", "<TBD — one sentence.>", "", "## Layout (top to bottom)", "", "<TBD>",
    "", "## Color palette (css/token.css)", "",
    "Define the palette here as --bg / --panel / --panel2 / --border / --text / --muted /",
    "--accent / --ok / --warn / --err / --info. Every component reads these tokens; never",
    "hardcode colors in style.css.", "", "<TBD — list the palette and where each color is used>",
    "", "## Typography (css/token.css)", "",
    "Define --font-body / --font-display / --font-mono plus a small type scale (sizes, weights).",
    "Describe where each style is used.", "", "<TBD>",
    "", "## Outline (structure of this design system)", "",
    "- html/index.html: <list the main sections/elements>",
    "- css/style.css: <list the component sections>",
    "- css/token.css: palette + typography tokens",
    "- js/app.js: <list the minimal presentation functions>",
    "", "## Pages (one per business screen)", "",
    "- index — Home — html/index.html (default)",
    "- <page-id> — <name> — pages/<page-id>.html (add only for a new business screen/flow)",
    "", "Sidebars, drawers, modals, tabs, filters and empty/error states are overlay states on the",
    "same page, not new pages. Use one fixed overlay layer with a blurred/inert background.",
    "Example: .overlay{position:fixed;inset:0;backdrop-filter:blur(8px);background:rgba(0,0,0,.3);z-index:50}",
    "and set the page main content to inert/aria-hidden while the overlay is open.",
    "New pages share css/token.css and assets; page layout lives in css/pages/<id>.css and",
    "page token overrides in css/pages/<id>.tokens.css.", "",
    "", "## Data this screen needs (demo only)", "",
    "<TBD — list the labels, numbers, and empty/loading/error states the mockup shows.>",
    "The mockup uses local demo data in js/app.js; never call a real endpoint or fabricate a live number.",
    "", "## Non-negotiables", "",
    "- UI mockup only; no application, game, or persistence logic.",
    "- Read-only demo data; honest empty/loading/error states; never invented live numbers.",
    "- Never render real secrets, credentials, or private endpoints.",
    "- No fetch calls, real APIs, or client-side authority.",
    device
      ? "- Fixed " + device.w + " x " + device.h + " canvas: no responsive breakpoints, no scrolling, no hover states."
      : "- Responsive, keyboard-focusable, and readable at desktop/tablet/mobile widths.",
    "", "## Design language", "", "<TBD — mood, references, materials, motion, and what to avoid.>", "",
  ].join("\n");
}

// All platforms write the same initial design files. The adapter chooses
// the workspace, checks ownership and persists these strings.
export function scaffoldFiles(slug, device) {
  return {
    "html/index.html": device ? deviceIndexTemplate(slug, device) : indexTemplate(slug),
    "css/style.css": device ? deviceStyleCss(device) : CSS_TEMPLATE,
    "css/token.css": device ? deviceTokenCss(device) : DEFAULT_TOKEN_CSS,
    "js/app.js": device ? deviceJsTemplate(device) : JS_TEMPLATE,
    "design_prompts_forcoders.md": promptsTemplate(slug, device),
  };
}
