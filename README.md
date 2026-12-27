# @sal7one/dsh-design-studio

A **DeepSeek Harness plugin** that turns design mockups into a first-class AI workflow.
Live previews, an element picker, a real design agent, vision review, identity presets —
and a two-agent apply flow where **DeepSeek edits and the design agent verifies**.
Everything is backed by real files in the current workspace under
`design-studio/`, and the install is **launch-persistent**: install once, the
Design Studio tab is there on every launch.

This checkout supports DSH **0.4.0-alpha.3** and **0.4.0-rc.1** alongside the 0.3 line. The
[engineering review](docs/engineering-review.md) covers the revised storage
and polling behavior, integration checks and work remaining for a standalone app.

## Screenshots

| Preview | Selection | Ask DeepSeek | Assets |
| :---: | :---: | :---: | :---: |
| [![Design Studio preview with the design switcher](https://raw.githubusercontent.com/Sal7one/DSH-Design-Studio/main/repo-images/studio-preview.png)](https://raw.githubusercontent.com/Sal7one/DSH-Design-Studio/main/repo-images/studio-preview.png) | [![Element selection over the live preview](https://raw.githubusercontent.com/Sal7one/DSH-Design-Studio/main/repo-images/studio-select.png)](https://raw.githubusercontent.com/Sal7one/DSH-Design-Studio/main/repo-images/studio-select.png) | [![Ask DeepSeek about a selected element](https://raw.githubusercontent.com/Sal7one/DSH-Design-Studio/main/repo-images/studio-edit-request.png)](https://raw.githubusercontent.com/Sal7one/DSH-Design-Studio/main/repo-images/studio-edit-request.png) | [![Asset library with sha256 manifest](https://raw.githubusercontent.com/Sal7one/DSH-Design-Studio/main/repo-images/studio-assets.png)](https://raw.githubusercontent.com/Sal7one/DSH-Design-Studio/main/repo-images/studio-assets.png) |
| **Styles** | **Style tour** | **History** | **Settings** |
| [![Attributed style atlas](https://raw.githubusercontent.com/Sal7one/DSH-Design-Studio/main/repo-images/studio-style-atlas.png)](https://raw.githubusercontent.com/Sal7one/DSH-Design-Studio/main/repo-images/studio-style-atlas.png) | [![Horizontal style tour above the preview](https://raw.githubusercontent.com/Sal7one/DSH-Design-Studio/main/repo-images/studio-style-tour.png)](https://raw.githubusercontent.com/Sal7one/DSH-Design-Studio/main/repo-images/studio-style-tour.png) | [![Content-addressed edit history](https://raw.githubusercontent.com/Sal7one/DSH-Design-Studio/main/repo-images/studio-history.png)](https://raw.githubusercontent.com/Sal7one/DSH-Design-Studio/main/repo-images/studio-history.png) | [![Vision and capture settings](https://raw.githubusercontent.com/Sal7one/DSH-Design-Studio/main/repo-images/studio-settings.png)](https://raw.githubusercontent.com/Sal7one/DSH-Design-Studio/main/repo-images/studio-settings.png) |

*Click any screenshot for the full-size image.*

The **2.14 workbench** reference renders live in
[docs/ui-refresh-2.14](docs/ui-refresh-2.14/): [dark Studio](docs/ui-refresh-2.14/studio-dark.png),
[light Studio](docs/ui-refresh-2.14/studio-light.png), [narrow pane](docs/ui-refresh-2.14/studio-mobile.png),
[panel target](docs/ui-refresh-2.14/studio-panel.png), [frozen handoff](docs/ui-refresh-2.14/studio-frozen.png),
[settings dark](docs/ui-refresh-2.14/settings-dark.png), [settings light](docs/ui-refresh-2.14/settings-light.png)
and [template kit](docs/ui-refresh-2.14/templates-dark.png).

```text
DSH-Design-Studio/
├── package.json          # dual-face manifest: dsh.bundle (host) + dsh.client (web UI)
├── cordis.patch.yml      # the composition layer this bundle contributes
├── README.md             # this file
├── CHANGELOG.md          # release notes (2.3 atlas, 2.2 history, 2.1 split/settings)
├── LICENSE               # MIT
├── THIRD_PARTY_NOTICES.md # style-atlas attribution and MIT notices
├── icon.svg              # plugin inventory artwork
├── locale/               # plugin inventory display metadata (en/zh)
├── repo-images/          # UI screenshots shown at the top of this README
├── lib/
│   ├── data/
│   │   └── style-atlas.json # attributed 88-style snapshot (no runtime dependency)
│   ├── index.js          # host orchestrator: design systems, agent, HTTP route + tool
│   ├── core/             # portable scaffolding, file listing, catalog and queues
│   ├── host/             # host domains
│   │   ├── constants.js  # shared limits, key reference, slug regex
│   │   ├── util.js       # pure helpers: zip writer, paths, base64, PNG size
│   │   ├── node-io.js    # Node helper seam, binary writes, delete, browser capture
│   │   ├── config.js     # config load/save, key info, harness vision detection
│   │   ├── vision.js     # harness + OpenRouter review, image descriptions
│   │   ├── preview.js    # headless preview snapshot
│   │   ├── presets.js    # identity preset CRUD + apply
│   │   ├── assets.js     # asset manifest, sha256 dedupe, upload/import/delete
│   │   ├── history.js    # content-addressed blobs, trees, snapshots + restore
│   │   └── styles.js     # style atlas apply/save/create + CSS token generation
│   ├── client.js         # GENERATED self-contained ModuleLoader bundle (shipped)
│   └── client/src/       # runtime, styles, labels, primitives, api, element-picker,
│                         #   scaled-preview, assets-modal, history, style-atlas,
│                         #   studio-view, settings, index
├── scripts/
│   ├── check.mjs         # dependency-free release/check script
│   └── bundle-client.mjs # source → lib/client.js; installs never run it
├── tests/                # host + client smoke tests (node --test)
└── examples/             # example design systems (html/css/js mockups + presets)
```

---

## ✨ Features

### Core platform

- **One command, persistent** — a dual-face `dsh.bundle` + `dsh.client` package:
  `dsh plugin add` once, and the tool, the preview route, the prompt section and the
  **Design Studio tab** are present on every launch. No install-time build step, no
  TypeScript, **zero runtime dependencies** (plain JavaScript); the client source split
  is bundled ahead of release into the committed `lib/client.js`.
- **`design_studio` agent tool** — your assistant (and any subagent) can
  `list / all / create / read / write / zip / reveal / delete / sweep` design systems,
  manage business pages (`page_list / page_create / page_rename / page_delete`),
  manage assets (`asset_list / asset_upload / asset_import / asset_delete`), save and
  restore edit history (`history / snapshot_save / snapshot_restore / snapshot_undo`),
  apply/save/create styles (`style_list / style_apply / style_save / style_create`),
  manage identity presets, run vision reviews, chat with the design agent, read its history,
  and configure the studio — design files live in the workspace
  `design-studio/<slug>/` folder (legacy profile designs remain readable).
- **Optional Compose Desktop target** — point `app.project` at a Compose Multiplatform
  project that exposes Compose Hot Reload's `hotMcpServer` (CMP 1.12+) and the **App**
  tab drives the *real* app: start, reload, screenshot, semantic tree, logs. No Gradle
  wrapper or no project means it stays off, with an honest empty state. See
  [docs/compose-desktop.md](docs/compose-desktop.md).
- **Android app target (Appium)** — bind one design project to an already-built
  Android app and the **App** tab drives it through Appium: live screenshot and
  uiautomator2 tree, hover-before-click highlighting, a selection popup with a
  change-request field, and one-click capture into the project's assets and
  edit history. The Connect popup stores the app package/activity plus the
  project root, Gradle build task and APK path, so an agent can rebuild and
  reinstall the same existing project after a request. It also indexes the
  project's static navigation routes and maps a selected test tag back to its
  source definition and other usages; screen identity comes from `SCREEN_*`
  tags. The Screens chips navigate via `NAV_*`/`ROUTE_*` destination tags and
  report an honest fallback when the app exposes none. The session survives tab
  switches via a host keepalive and reconnects automatically. See [docs/android-app-targets.md](docs/android-app-targets.md).
- **Live preview route** — `/design-studio/<slug>/html/index.html`, served by the
  harness web server. Inline **Preview** is the default open tab and sits in a
  two-row rail with every applicable workflow (Pages, Styles, Agent, Assets,
  History, Review, Upload; **Templates** for panel targets; **Android** /
  **Compose** for app targets). No modal, no top-right panel.
  It renders a centered device at a real Desktop (1440×1600), Tablet, or Mobile viewport;
  switching viewport resizes the whole device frame, and the surrounding area uses the
  panel background instead of a white strip. A **Fit / 1:1** control (`1:1` default)
  shows actual size with scrolling; Fit scales the device to the available pane. The open Studio polls the selected design's
  stamp every 1.5s and auto-reloads the Preview/outline/assets on external edits.
- **Small-screen (ESP32) design target** — create a design with
  `device: "esp32-466"` and it is born at the panel's real pixel grid: 466 × 466,
  round glass, the board's black/amber palette, a `.safe` content circle and a
  brief with the hard panel constraints. The Preview **Screen** viewport mirrors
  that panel 1:1 inside a round bezel, with a **Guides** overlay (round-safe
  circle + 16px grid) and the same Fit/1:1 control; a device design opens in
  Screen automatically, and `📷 Capture` snapshots it at 466 × 466 instead of the
  web capture size. The device catalog is one entry in
  `lib/host/constants.js` (`esp32-466`, Waveshare ESP32-S3-Touch-AMOLED-1.75);
  the client preview keeps the same numbers and a test asserts they match.
- **Template kit** — five shipped starter packs for the 466 × 466 panel, each a
  finished screen plus a palette, a sprite sheet and a prompt pack: *Face
  companion*, *Clock · Riyadh*, *Sensor climate*, *Now playing* and *Menu tiles*.
  The **Templates** tab previews each pack live, creates a design from it in one
  click (`design_studio` `template_create`), and hands the pack's prompt over as
  `design_prompts_forcoders.md`. Everything is local files in
  `lib/data/templates/` — no network, no build step.
- **Every design has a target** — **Web**, **466 panel**, **Android app** or
  **Compose app**, chosen in the workspace bar or with `design_studio
  action=target_set`. The target decides the Studio: the **Screen** viewport and
  the panel template kit exist only for a panel, the Desktop/Tablet/Mobile
  viewports only for non-panel targets, and the **App view exists only for an app
  target** — labelled **Android** or **Compose**, and it *is* that app's live
  screen mirror (Appium screenshot + tree, or Compose Hot Reload). Binding an
  Appium config promotes a design to an Android target automatically.
- **Target-aware tabs on two rows** — every applicable workflow is visible at
  once in a two-row rail, with no "Show all tabs" toggle: a web project hides
  panel **Templates** and the app mirror, a panel design shows **Templates** and
  hides the app mirror, and an app target shows its **Android/Compose** view with
  no panel Templates. A stored tab that becomes unavailable falls back to Preview.
- **Motion cycles marked for the panel** — Preview reads the design's own CSS
  animations and lists each cycle in a **◍ Motion** strip (`blink 9s loop ·
  breathe 6.4s loop`). Click a cycle to pause it, or **Pause all** to freeze the
  screen on one frame for placement and contrast checks. Template manifests and
  prompt packs declare their cycles too.
- **Large Studio workspace** — a 300px library (Designs, Assets, Outline) and a wide
  tabbed work area (**Preview / Templates / App / Pages / Styles / Agent / Assets / History / Review / Upload**); the
  **⚙ Settings** button opens the shared DeepSeek Design Studio settings page. The
  workspace bar's **Design** selector lists every design in the workspace (🔒 when
  frozen) and switches preview, files, history, assets and styles without leaving Preview.
  Settings and Preview tabs span the full workspace; the standalone Settings page uses a
  two-column layout at wide widths. **Open ↗** is a host action, not a link: it launches
  the OS default browser (`rundll32` / `open` / `xdg-open`), bypassing the DSH in-app
  browser.
- **Design-brief routing** — a system-prompt section turns operator screen briefs into
  design systems automatically. The preview URL is derived from the live server origin.

### Design systems

- **Mockup-scoped files** — every design system is `html/index.html`,
  `css/style.css`, `css/token.css`, `js/app.js` (minimal presentation) plus
  `design_prompts_forcoders.md` (the brief the coding agent follows) and
  `assets/images/` for uploads. Mock data stays honest — empty/loading states,
  never fabricated live numbers.
- **Per-conversation ownership** — each design system is bound to the conversation
  that created it; the tab shows only your chat's designs (unbound legacy systems
  are adopted on first list).
- **Drop zones + asset library** — drop images or code files onto the tab; images land
  in `assets/images/` and auto-select in the agent chat picker. The **🗂 Assets** modal
  uploads by drop/picker, dedupes by sha256, records MIME/dimensions/bytes/alt in
  `assets/assets.json`, and offers thumbnails, a lightbox, copy-path/copy-`<img>`, and
  delete. `asset_import` can pull an operator attachment path directly. Preview captures
  are excluded from the library.
- **Attributed style atlas** — 88 styles plus their theme palettes and font moods adapted from
  **dsh-ui-ux-pro-max** (MIT; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)).
  The **Styles** tab is a gallery grid with a large **Try them now** action. That
  opens a horizontal style tour over the current design: arrows or `←`/`→` auto-try
  each style live, a scrollable strip jumps anywhere, and Apply/Revert are one
  action away. The tour sits above the preview and scrolls only its own strip. The
  gallery also offers filters/search,
  random-next, a pre-style snapshot with **Undo apply**, full-template **New**,
  and “Save current” into a reusable custom style. Auto snapshots follow AI edit
  batches and design-agent turns.
- **Content-addressed edit history** — every design gets a snapshot tree under
  `_studio/history/<slug>/`: sha256 blobs, sorted tree manifests, and parent-linked
  snapshots with a head cursor. Auto-capture runs after edits settle; the **History**
  tab offers manual checkpoints, undo-last-edit, and restore-to-snapshot. Restoring
  moves the head without deleting later snapshots, so earlier states stay restorable.
- **Cross-platform zip export + reveal + delete** — a built-in store-only ZIP writer
  (no `zip` binary), the OS file manager (`open -R`, Explorer, `xdg-open`), and
  recursive delete without a POSIX shell.

### Design agent (real harness subagent)

- **It does the work itself** — the agent chat spawns a **harness subagent** through
  `ctx.subagents.startActivation` (design-studio persona, `delivery: 'caller'`,
  `cwd` set to the design system, `maxDepth: 1` — the child is depth 1, so it
  runs but cannot spawn grandchildren) that lists, reads and edits the
  design files across multiple tool calls per message, then summarizes file-level changes.
- **Live activity** — its reads/edits stream into the chat as they happen, with
  inline errors, a persisted per-system history, and run timeouts.
- **Vision, harness first** — when the current harness model advertises image input
  (reported by `action config` → `harnessVision`), images explicitly selected in the
  picker (or mentioned by filename) are **attached directly to the child prompt**, so
  the design agent inspects the pixels itself. Only when the harness model cannot accept
  images does the plugin fall back to OpenRouter descriptions.
- **Design-cache discipline** — on every turn (even a bare "ok") the agent verifies
  the freshness stamp, reports whether the design changed since its last turn,
  adopts the latest files as truth, and asks what you want when the request is vague.

### 🎯 Element picker + two-agent apply flow

Click **🎯 Select**, click any element in the live preview, describe the change:

| Button | What happens |
| --- | --- |
| **🤖 Ask DeepSeek** *(default)* | Saves `EDIT_REQUEST.md`, sends the request to your **main chat** through the retained Session binding (`session.prompt(..., 'queue')`). DeepSeek edits the files itself and invokes the design agent only when it needs a visual read. A **live run banner** tracks queued → working → finished in the tab, and the studio **auto-runs a design-agent verification** once the edits settle. |
| **◈ Make the design agent do it** | The classic flow: the design agent applies the change itself and replies in its chat. |
| **💾 Save only** | Just writes `EDIT_REQUEST.md` — apply later from either chat. |

- **Design switcher** — the workspace bar in every tab (including Preview) lists
  all designs and marks frozen ones with 🔒. Switching reloads that design's
  preview, files, history, assets, styles and freeze state. Studio-wide settings
  (vision, capture size, agent preset) remain global.
- **Multiple pages per design** — one design can hold several business pages,
  shown together in the **Pages** artboard canvas and switchable from Preview.
  Pages live at `pages/<id>.html` with shared `css/token.css` and assets; a page
  has its own `css/pages/<id>.css`, `js/pages/<id>.js` and optional
  `css/pages/<id>.tokens.css`. Page-scoped style applies (Styles → This page)
  write the page token file; Entire design writes the global `css/token.css`.
  Sidebars, drawers, modals, tabs and filters are overlay states on the same
  page — not new pages. Use a fixed overlay layer with a blurred/inert backdrop.
  Add pages only for a new business screen/flow. Zip, freeze, history and delete
  cover every page automatically because they work on the whole design root.

### Design freeze (design → implementation handoff)

- A large **❄ Finish & freeze design** button marks a design system as the
  read-only source of truth. Freeze captures a final snapshot, refreshes the zip,
  and records an **implementation target** (defaults to the current project;
  the selector also lists other live chat projects, workspaces that already
  contain designs, and recent freeze targets, with a custom-path fallback) plus
  an optional handoff note. If history capture or ZIP export fails, the
  design remains editable. History supports up to 16 MiB per tracked file.
- While frozen, `design_studio` rejects write/style/asset/history-restore/delete
  and design-agent actions. Read, review, ZIP, and open still work. Screenshot
  capture writes a file and requires an editable design.
  `list`/`all` return `frozen` and the freeze record so every agent can see it.
- The UI shows a **Design frozen — implementation mode** banner and disables
  edit controls. Only an explicit **Thaw design** confirmation re-enables edits.
- Agent guidance lives in [AGENTS.md](AGENTS.md),
  [skills/design-studio/SKILL.md](skills/design-studio/SKILL.md), and the
  [handbook](docs/design-studio-handbook.md): frozen means work in the
  implementation target, not the mockup.
- **Built-in routing**: the plugin injects this workflow into the DSH system
  prompt. Operators do not need to write “build the mockup only”, “when I say
  freeze…”, or “implement the frozen design” on every project. Approving with
  **done / looks good / LGTM / freeze** is enough; freeze defaults to the current
  project.
- **Completion gate**: when the design is ready, the agent asks one native
  question with three choices — **Keep refining**, **Freeze only**, or
  **Freeze & implement** — then acts on the answer. It asks once per completed
  revision, not after every tiny edit; after a refinement it asks again with the
  native tool instead of falling back to plain chat.

### Freshness stamps (multi-agent safety)

- Every design change bumps a **stamp `{hash, at}`** (fresh random hash + ISO time,
  latest-status only) — the plugin detects changes from *any* editor via the
  harness `fs/observed` stream, plus synchronous bumps on its own write paths.
  Path comparisons are Windows-aware (the old code compared `/` prefixes only).
- Agents compare their remembered hash with the current one: drift ("changed since
  your last turn") is surfaced in prompts and tool output, and the design agent
  records a per-turn **design cache** so the next turn can prove UNCHANGED/CHANGED.

### Vision & preview

- **👁 Review** — honest `GOOD | POOR` verdict + one-sentence notes against the brief.
  The plugin asks `ctx.llm.resolveModelInfo` whether the current model accepts images;
  when it does, the review runs on the harness route with **no OpenRouter key**
  (`transport: harness`). `visionTransport` can be `auto` (default), `harness` (no
  fallback), or `openrouter` (always use the key).
- **📷 Capture** — a headless Edge/Chrome renders the actual served preview to a PNG
  (`assets/images/preview-*.png`) and returns it as an attached image. The model can
  see the rendered design directly instead of guessing from source. The same capture
  feeds `review` and the design agent. If no Chromium browser is installed, the action
  reports that honestly; the rest of the studio still works.
- **OpenRouter fallback** — when the harness model does not accept images, reviews and
  image descriptions use the configured OpenRouter models through Node's built-in
  `fetch` (no `curl`, no temp files). The key is a harness credential reference
  (`OPENROUTER_API_KEY`) and is never rendered or returned.
- **Identity presets** — save palettes/typography/logos as presets; `preset_apply`
  writes `css/token.css` and copies logo assets.

### Settings & data

- **Settings → Design Studio** — a single DeepSeek settings entry with internal
  **Preferences** and **All designs** tabs. Preferences covers vision transport,
  review style, default style apply scope, reasoning effort, capture viewport,
  agent preset, auto-verify, lifecycle and advanced presets. All designs is a
  grouped workspace library with search, status filters, counts, latest ZIP
  dates and preview/zip/show-in-folder/delete actions.
- **Everything survives restarts** — designs live on disk in the workspace
  `design-studio/`; presets, config, reviews and agent history stay in the profile.

---

## Agent knowledge and skill

The plugin registers its bundled skills when the host provides the skills
service. The handbook and skill files in the repository are the source of truth.

- [docs/design-studio-handbook.md](docs/design-studio-handbook.md) — workflows,
  file layout, style/history/vision behavior, quality checklist, and safety.
- [skills/design-studio/SKILL.md](skills/design-studio/SKILL.md) — the working
  procedure for creating, editing, previewing, styling, snapshotting, and
  reviewing mockups.
- [AGENTS.md](AGENTS.md) — repository-level guidance for coding agents.

## Quick start

Works with both harness distributions — the npm distribution
(`npx @deepseek-ai/dsh web`) and a Desktop/source checkout.

### Install from npm (recommended; no git network dependency)

Once the package is published:

```sh
dsh plugin --profile desktop add @sal7one/dsh-design-studio
```

Or from the Web **Plugins** page (the bundle is publishable and declares
`dsh.bundle.patch`, `dsh.manifestVersion: 1`, `engines.dsh`, display metadata and
an icon). Restart the harness after installing if your profile has no HMR.

### Install from git

```sh
dsh plugin --profile desktop add git+https://github.com/Sal7one/DSH-Design-Studio.git
```

The package has **no `prepare`/build script**, so pnpm has no build permission to
prompt for. It only needs GitHub to be reachable during the fetch/install.

### Install from a local checkout

```sh
dsh plugin --profile desktop add "link:/absolute/path/to/DSH-Design-Studio"
```

On Windows, `link:S:/projects/dsh/DSH-Design-Studio` is the equivalent. Use an
absolute path: a bare relative path is read as a GitHub `owner/repo` shorthand.
Remove with the package name:

```sh
dsh plugin --profile desktop remove @sal7one/dsh-design-studio
```

The bundle row is **enabled by default**. To keep it installed but off, override it in
your profile's own `cordis.patch.yml` (profile layers apply after bundle layers and win
per row):

```yaml
- id: dsh-design-studio
  disabled: true
```

Optional: an OpenRouter key is only needed as a **fallback** when the current harness
model does not advertise image input. Run `design_studio` → `config`; if
`harnessVision.available` is `true`, reviews and selected images use the harness model
directly. The key is stored via the credential seam and never shown again.

## Plain-English setup (non-power users)

1. **Install Node.js** (v22 or newer) from nodejs.org.
2. **Start the harness:**
   ```sh
   npx @deepseek-ai/dsh web
   ```
   A browser window opens at the harness URL it prints (usually a loopback
   address such as `http://127.0.0.1:<port>`) — that's the harness Web UI.
3. **Install this plugin:**
   ```sh
   dsh plugin --profile desktop add @sal7one/dsh-design-studio
   ```
4. **Restart the harness** (Ctrl+C, start again). The **Design Studio tab** now
   appears in every conversation, plus a single Settings → Design Studio entry.
5. **Design something.** Create a design system, or just describe a screen to the
   assistant — it routes briefs into the studio automatically. The live preview is
   served at `<harness-origin>/design-studio/<name>/html/index.html` (the exact
   origin is the one printed by the harness).

## Workflows

**Design → freeze → implement.** Describe the mockup. The plugin's injected
routing keeps the agent in design mode until the design is approved. When it
thinks the design is ready it asks one native question: **Keep refining**,
**Freeze only**, or **Freeze & implement**. Freeze defaults to the current
project. “LGTM / looks good / done” freezes directly; “freeze and implement”
does both without another confirmation.

**Iterate with the design agent.** Open the Design Studio tab → select your design →
type a request in the agent chat ("make the status bar left-aligned", "use this image
as the background"). It reads, edits and summarizes; the preview reloads.

**Pick an element and let DeepSeek change it.** 🎯 Select → click the element → type
the change → **Enter** sends it to Ask DeepSeek (Shift+Enter adds a line; Save only
writes the request without sending). The request appears in your main chat, DeepSeek
edits, the tab banner tracks progress, and the design agent auto-verifies the result.

**Give DeepSeek a visual job.** Drop a palette image on the tab (it lands in
`assets/images/`), then in the **main chat**:
> In the tic-tac-toe design, read the color palette from `assets/images/palette.png`
> and apply it to `css/token.css`. Use the design agent for the visual read.

DeepSeek routes the visual work to the design agent (`design_studio` → `agent`), the
image is auto-attached and vision-described, and the result flows back into DeepSeek's
tool result.

### Small screen (ESP32)

Design for a physical panel instead of a web page:

1. **Create** a design with the **Target** selector set to
   `466×466 round screen`, or ask the assistant for a screen for the board — it
   calls `design_studio` `action=create` with `device: "esp32-466"`.
2. The scaffold lands at 466 × 466 with the board palette, a round `.screen`
   canvas, a `.safe` content circle and a brief that states the hardware limits:
   the round glass clips outside a 20px inset, there is no scrolling and no hover,
   touch targets are 44px, the firmware draws Montserrat 20/48, and Arabic copy
   needs an RTL layout rather than a translated LTR frame.
3. **Preview** opens in the **Screen** viewport: the panel 1:1 inside a round
   bezel. Toggle **Guides** for the round-safe circle and the 16px panel grid,
   and use **1:1** for a pixel-accurate read.
4. **📷 Capture** writes a 466 × 466 PNG (panel pixels), so a vision review sees
   what the panel will show, not a letterboxed desktop screenshot.
5. Keep it a mockup: the design is the *target* for the screen, and the firmware
   stays the implementation. Freeze hands it off like any other design.

Add another panel by appending one entry to `DEVICES` in
`lib/host/constants.js` and the matching entry in
`lib/client/src/scaled-preview.js` (a test keeps them in sync).

## Template kit

**Twenty-five starter packs** ship inside the plugin across three panels. Each
one is a **finished screen, a palette, a sprite sheet and a prompt pack** — not
an empty scaffold.

### Hand-built

| Template         | Archetype | Palette | Panel | What it is                                             |
| ---------------- | --------- | ------- | ----- | ------------------------------------------------------ |
| `face-companion` | character | Neo amber | 466 round | Two amber eyes with the firmware's four mood shapes, tap/hold legend |
| `clock-riyadh`   | clock     | Ice     | 466 round | Big tabular time, bilingual Arabic/English greeting, two timer chips |
| `sensor-climate` | sensor    | Mint    | 466 round | Temperature + humidity ring gauges, power/motion/mic row |
| `now-playing`    | media     | Coral   | 466 round | CSS vinyl disc, track, progress, transport row          |
| `menu-tiles`     | menu      | Violet  | 466 round | Six setting tiles and one wide accent action            |

### Imported concept deck

The 20 concepts of the **TINYDECK** deck (round & wide micro-displays) are
imported as packs, one per concept, at their native resolution — **14 on the
240 × 240 round** GC9A01 and **6 on the 256 × 64 wide** SSD1322:

| Panel | Packs |
| --- | --- |
| 240 round | `tiny-weather` (Weather Orb) · `tiny-soil` (Root Room) · `tiny-shot` (Shot Dial) · `tiny-room` (Room Pod) · `tiny-hush` (Hush Meter) · `tiny-air` (Air Halo) · `tiny-power` (Power Peek) · `tiny-nursery` (Nursery Dial) · `tiny-dose` (Dose Dial) · `tiny-posture` (Desk Coach) · `tiny-orbit` (Orbit Clock) · `tiny-moon` (Moon Compass) · `tiny-critter` (Desk Critter) · `tiny-park` (Park Right) |
| 256 × 64 wide | `tiny-cold` (Cold Chain Sentinel) · `tiny-ferment` (Ferment Deck) · `tiny-hydro` (Hydro Bench) · `tiny-hive` (Hive Scale) · `tiny-league` (League Board) · `tiny-wax` (Wax Player) |

Each imported pack carries the deck's description, layout rules, motion brief,
cadence, business note and **full sensor stack** (BME280, SCD41, HX711, pH/EC,
VL53L1X, QMC5883L, …) into its prompt pack, plus its four-colour palette. They
are generated, not hand-copied — re-import with:

```bash
node scripts/import-tinydesk.mjs --source "<deck>.html"
```

The importer reads the deck's `IDEAS` data (no canvas code is copied), maps each
concept to a layout family (`ring`, `halo`, `bars`, `glyph`, `lanes`, `rows`,
`media`) and emits `template.json`, `html/`, `css/`, `js/` and `prompt.md`.
`template.json` keeps `source: {deck, concept, key, category, device}` so a pack
can be traced back to its concept.

The **Templates** tab is panel-only: it appears for panel targets (**Neo 466**,
**Round 240**, **Wide 256 × 64**) and is hidden for Web, Android and Compose
projects. It groups the kit by panel with a header per group and scopes itself
to the selected design's panel: **This panel (n)** shows only packs drawn for
that resolution, **All packs (m)** shows every pack with its panel badge. A
pack for another display is dimmed.

Click a card (or its title) for **Details**: the pack's real screen at native
size, its description, layout, palette, motion cycles, deck provenance and the
whole prompt pack — no design is created. **‹ ›** steps through the kit,
**Open screen ↗** opens the real screen in a browser tab, and **Use template**
creates it from the same dialog.

There is also a standalone gallery that needs no Studio UI and no sign-in:
**`/design-studio/__gallery`** on the same origin (for example
`http://127.0.0.1:57211/design-studio/__gallery`). It lists every pack grouped by
panel with its real screen, an **Open screen** link and its **Prompt pack**.

### Using a pack

Use one from the **Templates** tab, or from any agent:

```text
design_studio action=template_list
design_studio action=template_create slug=my-clock template=clock-riyadh
design_studio action=template_get template=tiny-weather
```

`template_create` births the design at the pack's device size (so Preview opens
the **Screen** viewport at that panel's pixels and the design's target is that
device), copies the pack's files, installs the shared shell and sprite sheet,
records the template on the design (`list` shows `template: "clock-riyadh"`), and
turns the pack's `prompt.md` into the design's
`design_prompts_forcoders.md`.

### Pack layout

```text
lib/data/templates/<id>/
├── template.json     # id, name, tagline, archetype, palette, tags, pages, prompt
├── html/index.html   # a real screen, not a placeholder
├── css/token.css     # the palette
├── css/style.css     # the archetype layout
├── js/app.js         # presentation only (mood swap, play/pause, unit toggle)
└── prompt.md         # what it is + copy-paste prompt + iterate prompts
lib/data/templates/_shared/
├── css/screen.css    # the 466 shell every pack links (round-safe .screen/.safe)
└── sprites/icons.svg # the sprite sheet, plus README.md with the usage rules
```

A pack may override `css/screen.css` or `sprites/icons.svg` by shipping its own
copy; otherwise the installer and the preview route fall back to `_shared/`.
Adding a pack is "drop a folder and a manifest" — no code change.

### Sprite system

Pages reference one sheet by URL fragment:

```html
<svg class="sprite lg"><use href="../sprites/icons.svg#pause"/></svg>
```

Sizes come from `.sprite` classes (16 / 20 / 28 / 40), colour from
`fill: currentColor`. Icons are drawn on a 24 × 24 grid; the eyes keep their own
box because they are the face. `sprites/README.md` documents the rules and the
LVGL export path (the board has no SVG renderer — export the symbols you use as
PNG/LVGL images).

### Prompt packs

Each `prompt.md` is written for other people: what the screen is, when to use it,
the palette table, the layout, the sprite names, copy-paste prompts, and two or
three "iterate" prompts. `template_get` returns it, the **Prompt pack** button in
the gallery shows it with a Copy action, and creating from a pack installs it as
the design's brief.

## Target-aware tabs, and motion for the round panel

### Design targets

A design's target is one decision that cascades through the Studio:

| Target | Where it is verified | Tabs that exist | Viewports |
| --- | --- | --- | --- |
| **Web** | the mockup in a browser | Preview, Pages, Styles, Agent, Assets, History, Review, Upload | Desktop / Tablet / Mobile |
| **466 panel** | the panel at 1:1 (Screen viewport) | the web set + **Templates** | Screen only |
| **Android app** | the installed app through Appium: live screenshot + tree + tap/select, capture into assets/history | the web set + **Android** (the screen mirror) | Desktop / Tablet / Mobile (the mockup behind it) |
| **Compose app** | the running Compose Desktop app through Compose Hot Reload | the web set + **Compose** | Desktop / Tablet / Mobile |

- Set it in the workspace bar (**Target**: Web / 466 screen / Android app /
  Compose app), when creating a design, or from an agent:
  `design_studio action=target_set slug=<slug> target=android`.
- Switching a target clears the previous one and bumps the design stamp. `list` /
  `all` / `studio.list` report `target: {kind, device, app}`; the legacy `device`
  field still comes back for compatibility.
- **And the App view is that target's screen mirror.** There is no generic "App
  tab" any more: the view only exists for an `android` or `compose` target, is
  labelled **Android** / **Compose**, and shows the live app (Appium screenshot,
  uiautomator2 tree, hover-to-highlight, tap, capture to assets/history; Compose
  Hot Reload for the desktop app). A web or panel design simply has no App view.
- Binding an app promotes the design: `android_config_save` (the Connect popup in
  that view) sets the target to `android` by itself. Designs bound to Appium
  before targets existed are still detected from their Appium config.

### What the Studio hides, and why

| Selected target | Hidden | Why |
| --- | --- | --- |
| Web | **Android/Compose** view, **Templates** | there is no app bound, and the shipped kit is 466 panel packs |
| 466 panel | **Android/Compose** view, Desktop/Tablet/Mobile viewports | a firmware screen mirrors no app, and a 1440px viewport cannot judge it |
| Android / Compose | **Templates**, **Screen** viewport | the kit is panel-only; the design is verified in the real app |

The tab rail shows every applicable tab at once, arranged in two rows on wide
panes and wrapped on narrow ones. Applicability follows the target only (see the
table above), so there is no Show-all toggle to hunt for. A stored tab that
becomes hidden falls back to Preview, so switching designs never lands on an
empty workspace.

### Motion cycles

A round panel is reviewed over its loop, not on one frame, so Preview marks the
cycles it finds in the screen (`iframe.contentDocument.getAnimations()`,
same-origin):

- **◍ Motion** strip under the chrome: one chip per distinct cycle,
  `blink 9s loop`, `breathe 6.4s loop`, `spin 24s loop`.
- Click a chip to pause just that cycle; **❚❚ Pause all** freezes every animation
  on one frame (good for checking text placement inside the round glass);
  **▶ Play all** resumes.
- A screen with no animation shows `none running — this screen is static`.
- Template packs declare their cycles in `template.json` (`motion`), the gallery
  shows them on every card, and each prompt pack documents them — or says
  "none by design". The device scaffold brief asks for a `## Motion cycles`
  section, so an agent marks new cycles instead of animating by accident.

## Requirements

- Node ≥ 22 for the plugin. The host must also meet its own Node requirement.
  Supported DSH versions are `^0.3.0-rc.5`, `0.4.0-alpha.3` and `0.4.0-rc.1`.
  Both 0.4 prereleases require Node `^24.22.3 || >=26.13.1`.
- The standard host services
  (`fs`, `subprocess`, `webServer`, `llm`, `credentials`, `attachments`,
  `systemPrompt`, `tools`, plus optional `skills` for the bundled runtime skills
  and optional `agents`/`subagents` for the design-agent chat).
- **No Creator mode required.** The plugin registers its `design-studio` and
  `qalens-integration` skills at runtime in the global skill layer, and its
  routing section is a global system-prompt contribution. A Standard-mode
  session with the normal file and skill tools is enough for design work;
  Creator mode stays optional for editing DSH itself.
- The workspace `design-studio/` folder is **created automatically** on first use;
  legacy profile designs remain readable. No symlink or manual setup is required.
- For vision: a harness model that advertises image input (preferred; no extra key),
  or an OpenRouter key under credential reference `OPENROUTER_API_KEY` as the fallback.
- For **📷 Capture**: a local Microsoft Edge, Google Chrome, or Chromium install.
  It is optional; the rest of the studio works without it.
- For the optional **Android Appium target**: Appium 3 with `uiautomator2` on
  loopback, an installed debug APK, and an authorized emulator/device. Explicit
  Build & install invokes the configured build and install commands; see the
  [security limitation](docs/android-app-targets.md#qalens-companion-experimental).
- The experimental **QaLens companion** is off by default and requires a
  separately opted-in SDK/debug app and local workbench only if selected. Web,
  Appium, and Compose Desktop users do not need QaLens or its Python tooling.

## Storage and upgrades (2.7.0)

- **New designs:** `<workspace>/design-studio/<slug>/`. These are ordinary
  workspace files and can be committed, reviewed and edited under the normal
  sandbox. They are visible in every conversation rooted at that workspace, not
  just the creating chat.
- **Pages:** the first page is the existing `html/index.html`. Additional pages
  are `pages/<id>.html` with `css/pages/<id>.css`, `js/pages/<id>.js` and
  `css/pages/<id>.tokens.css`; `_studio/pages.json` is the manifest. They share
  the design's `css/token.css`, `css/style.css` and `assets/`. ZIP/freeze/history
  and design delete operate on the whole design root, so all pages are included.
- **Profile:** `temp_design_folder/` still holds global config, presets, the
  slug registry, and **legacy** designs created before 2.7.0.
- **Legacy designs are not auto-migrated.** They remain readable and editable
  from the Studio, but a workspace-only agent may not have filesystem access to
  the profile path. New work should use a new workspace design.
- **Slug collisions:** a slug is unique across the profile registry and legacy
  designs. Creating the same slug in another workspace is rejected. Use a
  unique slug, or migrate the legacy design deliberately.
- **Preview** resolves the design's registered root, so `/design-studio/<slug>/`
  works for both workspace and legacy designs.

## Security model

Design Studio is a **local, operator-trusted** tool.

- The HTTP API is loopback-only and unauthenticated. Do not expose the harness
  port to a network.
- The preview iframe is same-origin and deliberately unsandboxed so the element
  picker can inspect the design DOM. A mockup’s HTML/JS is therefore executable
  code with same-origin access; only open designs you trust.
- `asset_import` accepts local source paths. Treat the Studio API as equivalent
  to local file access.
- Freeze is a tool/context guard, not an OS ACL. Direct file writes are outside
  its control.
- The workspace write fallback uses the Node write seam when the host fs policy
  denies a design path; it is restricted to the active design root.

## Issue #1 — install/distribution failure (closed)

The original report tried:

```sh
dsh plugin --profile desktop add git+https://github.com/sal7one/dsh-design-studio.git
```

and failed at commit `c08abef` with `git fetch` exit 128 /
`LibreSSL SSL_connect: SSL_ERROR_SYSCALL`. Three separate layers were involved:

1. **The package was not publishable.** That commit still had `"private": true`
   and was not on npm. This is fixed: `private` is removed, the package is public,
   and it has `publishConfig`, `files`, `engines.dsh`, `dsh.manifestVersion` and a
   tag-driven publish workflow.
2. **The hub's registry search query is unsupported.** `npm search
   repository:sal7one/dsh-design-studio` does not search the `repository` field
   in npm metadata, so it returns nothing even though
   `@sal7one/dsh-design-studio` is published. This is a hub-side bug; the
   workaround is to search/install by package name:
   `npm search sal7one` or `dsh plugin --profile desktop add
   @sal7one/dsh-design-studio`.
3. **The git fetch itself hit a TLS/network failure** to `github.com:443` on that
   machine. The current package has no `prepare` script and no install-time
   build, so a working GitHub connection needs no `allowBuilds` permission;
   npm install avoids git entirely.

The current repository is public, publishable and installable from npm. Verify
the published artifact with `npm view @sal7one/dsh-design-studio version`; the
npm package name is `@sal7one/dsh-design-studio`, not a repository-search hit.
The hub-side search bug still needs reporting to the hub; installing by package
name bypasses it.

## ⚠️ Compatibility notes — current harness contracts

This plugin was built and broken against a moving harness base. The traps that remain
relevant:

1. **The design agent uses a flat activation spec.** Pass `provider`, `label`,
   `prompt`, `parent`, `cwd`, `maxDepth`, `signal` and `delivery` directly
   to `ctx.subagents.startActivation`.
2. **Tool handlers read `exec.agent.id`.** The live agent list excludes
   unloaded conversations. Optional orphan cleanup only removes legacy profile
   designs after the session store confirms that the owner is missing. It
   skips cleanup when persistence is unavailable. Workspace designs stay in
   their project.
3. **Client modules must inject real client packages and load immediately.**
   `dsh.client.inject` now names `@deepseek-ai/dsh-client-ui-conversation`,
   `…-ui-settings`, `…-ui-session` and `…-locale`; `immediately: true` makes the tab
   register at boot. The removed `@deepseek-ai/dsh-client-runtime` entry is gone.
4. **`conversation.view` hands `sessionId` as a standard prop.** The obsolete
   registration `inject: (sessionId) => ({ sessionId })` face was removed; the view
   reads `props.sessionId` directly.
5. **Send to the main chat through `SessionFace.prompt`.** The scoped
   `conversation.send` path is gone; the tab uses
   `sessions.binding(id).session.prompt([{ type: 'text', text }], 'queue')`.
6. **Use the filesystem service for binary writes when available.** Older
   hosts use the bundled Node helper. ZIP export uses a built-in store-only
   writer and needs no external command.
7. **Commit `lib/`.** A harness checkout's `.gitignore` ignores `lib/` — a plugin
   committed inside one ships without its entry point. This repo lives at its own top
   level and ships plain JS, so `lib/index.js` is committed.
8. **Hard-inject host services you register against.** `apply()` runs as soon as its
   injections resolve; `webServer`, `systemPrompt`, `tools`, etc. must be in `inject`
   so the route/tool/section registration cannot be silently skipped.
9. **Vision is route-dependent, not plugin-assumed.** The studio asks
   `ctx.llm.resolveModelInfo` for the current selection's `inputModalities` and only
   then sends `ImageBlock`s. `deepseek-account/deepseek-flash` on this harness reports
   `["text","image"]`, so reviews and selected images run on the harness with no
   OpenRouter key. A text-only route falls back to OpenRouter; `visionTransport`
   (`auto|harness|openrouter`) can force either path.
10. **Preview capture is an optional local capability.** `action snapshot` resolves a
    local Edge/Chrome/Chromium and renders the actual served route with a temporary
    `--user-data-dir`; it returns an attached image block. No npm browser dependency is
    added, and a missing browser is reported instead of faked.

## Development

The host is plain ESM under `lib/host/`; the client source is split under
`lib/client/src/` and bundled into the committed `lib/client.js` (installs never run a
build). Regenerate the bundle after client edits:

```sh
npm run build:client
npm run check        # fails if lib/client.js is stale
npm test
npm pack --dry-run
```

The default suite runs with local fixtures. To verify a live DSH installation,
use `npm run smoke:dsh -- /path/to/@deepseek-ai/dsh/lib/bin.js` with a compatible
Node version. The [engineering review](docs/engineering-review.md) explains how
the test isolates its profile and workspace.

## Publishing

The package is publish-ready and has no **install-time** build step; `lib/client.js` is
committed in generated form:

```sh
npm publish --access public
```

Or push a version tag (`v2.8.0`); `.github/workflows/publish.yml` publishes to npm
using the `NPM_TOKEN` repository secret. `.github/workflows/ci.yml` runs the same
checks on pull requests and pushes.

Before tagging, verify the release smoke path:

```sh
npm run build:client && npm run check && npm test
npm pack --dry-run
```

- `npm pack` contains `lib/host/pages.js`, `scripts/`, `AGENTS.md`, the handbook,
  and no tests, research, or local `design-studio/` data.
- A throwaway design: `page_list` → `page_create` → `style_apply scope=page` →
  `zip` → inspect the zip for `pages/<id>.html`, `_studio/pages.json` and page
  CSS/JS → `page_delete`.
- README screenshots use unique filenames and absolute raw URLs. The local
  `v2.8.0` tag must match `package.json`; the workflow rejects a mismatch.

Then PR one entry into `awesome-deepseek-harness` (alphabetical, one PR per change,
carry the `#dsh-plugin` topic for discovery).

## License

MIT

The style-atlas data is adapted with attribution from
**dsh-ui-ux-pro-max** (contributors) and its upstream
**ui-ux-pro-max-skill** (Next Level Builder), both MIT.
See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Changelog

> **2.14.0 — DSH 0.3 ready, and a new workbench UI.** The plugin now targets
> DeepSeek Harness **0.3.0-rc.5** (`engines.dsh: ^0.3.0-rc.5`). The design agent
> uses the current flat `ctx.subagents.startActivation` contract and
> `getProvider()` discovery, so it runs on the latest harness again. The Studio
> gets an editorial workbench look — serif display, mono metadata, numbered tab
> rail, a dedicated Canvas/tool rail over a drafting-dot stage, and one SVG icon
> set instead of emoji across Preview, Pages, Styles, History, Assets, Templates,
> Agent and Settings, in both light and dark themes.
>
> **2.13.0 — Templates is a DSH tab; the cards are fixed.** The kit now has its
> own **Templates** tab in the DSH tab bar (next to Design Studio), not a pane
> inside a design. Cards draw a deterministic palette mini-screen and **Open
> screen ↗** opens the real pack, so no more black or clipped previews. Review,
> Agent and Upload moved behind **Show all tabs**. `/design-studio/__gallery`
> still renders the packs live.
>
> **2.12.0 — two more panels and a 20-pack concept deck.** The kit now covers
> **three displays** — the 466 round Neo, a **240 × 240 round** GC9A01 and a
> **256 × 64 wide** SSD1322 — and the **Screen** viewport adapts to whichever
> panel the design targets. The TINYDECK micro-display deck is imported as **20
> template packs** (`tiny-*`), each with its palette, sensor stack, motion brief
> and prompt pack, generated by `scripts/import-tinydesk.mjs` and validated by
> `tests/templates.test.mjs`. The Templates tab now scopes to the selected
> design's panel.
>
> **2.11.0 — App is a target, not a tab.** The App view exists only for an app target.
>
> **2.10.0 — Smart, optional chrome + motion cycles.** The Studio hides what
> cannot apply to the selected target (App tab and web viewports on a 466 panel;
> panel viewport and panel template kit on a web design) and brings everything
> back with **Show all tabs** or `smartTabs:false`. The Preview marks every
> animation cycle of the round panel (`blink 9s loop · breathe 6.4s loop`) and can
> pause one cycle or freeze them all on a frame.
>
> **2.9.0 — Small-screen (ESP32) design target and template kit.** Design the
> 466 × 466 round AMOLED panel at its real pixel grid: a **Screen** viewport 1:1
> inside a round bezel with safe-area/grid guides, a device scaffold (panel
> palette, `.safe` circle, 44px touch targets, round-glass brief), `list`
> exposing each design's device, and captures at panel resolution. Ships five
> **template packs** (face, clock, sensor climate, now-playing, menu) with a
> shared sprite sheet and prompt packs, in a **Templates** tab and via
> `template_list` / `template_create`. See the
> [Small screen](#small-screen-esp32) and [Template kit](#template-kit) sections.
>
> **2.8.0 — Android app targets and Compose Desktop.** Bind a design project to
> an installed Android app and drive it through Appium from the **App** tab:
> live screenshot/tree, hover highlighting, selection popup, project-root/build
> fields, capture into assets + history, and a keepalive session that survives
> tab switches. Also ships the optional Compose Desktop target. See
> [docs/android-app-targets.md](docs/android-app-targets.md).
>
> **2.7.7 — larger canvas and project style scope.** Preview opens at **1:1**
> (large design area, scrolls) with Fit available. Style apply defaults to the
> project/all-pages scope, configurable in Design Studio settings. **All designs**
> lives inside Design Studio as an internal tab, grouped by workspace with search,
> status filters, counts, latest ZIP dates, and clean
> preview/zip/show-in-folder/delete actions. Settings now makes unsaved changes
> explicit and keeps its Save/Refresh header aligned.
>
> **2.7.6 — explicit style apply scope.** Style preview and tour actions expose
> **Apply to this page** and **Apply to all pages** buttons.
>
> **2.7.5 — sidebar-safe preview and multi-page canvases.** Preview defaults to
> **Fit** with an explicit **Fit / 1:1** control; wide 1:1 previews start at the
> left edge and scroll horizontally instead of disappearing under the open
> conversation sidebar. One design can now hold multiple business pages with a
> Pages canvas, page switcher and page-scoped style applies. Sidebars/modals stay
> in-page overlays.
>
> **2.7.4 — release-review hardening.** Local API rejects cross-site writes,
> workspace write fallback is root-bound, vision brief overrides work, design
> switches reset the run banner, and the publish workflow checks tag/version.
> Freeze's project picker now lists other live chat projects and workspaces with
> designs. Screenshots now render on npm; the local security model is documented.
>
> **2.7.3 — design switcher.** Preview now has a **Design** selector in the
> workspace bar for every visible design, with frozen badges; switching reloads
> that design's files, history, assets, styles and freeze state.
>
> **2.7.2 — workspace designs visible across chats.** A design in
> `<workspace>/design-studio/` appears in every conversation rooted at that
> workspace, not just the chat that created it. Legacy profile designs keep
> their old per-session behavior.
>
> **2.7.1 — repeat the Design ready gate after refinement.** Choose **Keep
> refining**, finish the next revision, and the native three-choice question
> returns. No plain-chat fallback while `ask_user_question` is available.
>
> **2.7.0 — workspace-local designs.** New designs live in the current workspace
> at `design-studio/<slug>/`, readable by workspace-sandboxed agents. Profile
> `temp_design_folder/` remains only for legacy designs, global config/presets
> and the slug registry.
>
> **2.6.3 — design-ready question gate.** When the design is done, the agent asks
> one native question with **Keep refining / Freeze only / Freeze & implement**,
> then acts on the choice. Asked once, not after every edit.
>
> **2.6.2 — built-in design→freeze→implementation routing.** The plugin injects
> the workflow into the DSH system prompt: design phase is default, LGTM/done
> freezes, frozen means implement in the current project, and “freeze and
> implement” does both. No per-project boilerplate.
>
> **2.6.1 — project selector for freeze.** Freeze defaults to the current
> conversation project; choose This project/Recent/Other path from a selector.
> No path typing required.
>
> **2.6.0 — design freeze.** A large **Finish & freeze design** handoff marks the
> mockup read-only, records the implementation target, blocks Studio/AI writes,
> and switches the agent to implementation mode until an explicit Thaw.
>
> **2.5.0 — agent handbook + skill.** Added a repo-local Design Studio handbook,
> a reusable `design-studio` skill, and `AGENTS.md` guidance. Not installed into
> the DSH profile yet.
>
> **2.4.6 — assets top spacing.** The full-screen Asset library starts below the
> OS/window controls, so Upload/Refresh/Close no longer overlap them.
>
> **2.4.5 — cancel delete.** Arming Delete now shows a Cancel button, so the
> confirmation can be dismissed without switching tabs.
>
> **2.4.4 — tab row spacing.** The workspace tab row now has breathing room above
> it instead of sitting flush against the Create row.
>
> **2.4.3 — vision warning.** The selection editor warns when the active model
> has no image input and no OpenRouter fallback is configured, so you know that
> DeepSeek will edit from files only and cannot visually verify the result.
>
> **2.4.2 — Enter asks DeepSeek.** In the selection editor, Enter now sends the
> change to **Ask DeepSeek**; Shift+Enter adds a line, and Save only remains an
> explicit “don’t send” action.
>
> **2.4.1 — run banner lifecycle.** The Ask-DeepSeek banner now polls the session
> binding so a finished run clears on its own; unobserved pickups fall back to
> “watch the main chat” and finished/untracked banners auto-dismiss after 8s.
>
> **2.4.0 — style tour and safe applies.** The Styles grid gets a large **Try them
> now** button that opens a horizontal style tour over the current design; arrow
> keys auto-try each style. The tour sits above the preview and has a **Fit**
> toggle that scales and centers the whole preview so the page does not scroll;
> the strip scrolls horizontally on its own. Random-next preview, one-click Undo
> apply backed by a pre-style snapshot, and auto snapshots after AI edit
> batches/agent turns.
>
> **2.3.0 — attributed style atlas.** 88 design styles from dsh-ui-ux-pro-max
> (MIT) are vendored as normalized data, then exposed through a **Styles** tab:
> try a style live in the current design, apply tokens, create a new project from
> the full template, save the current `token.css` as a custom style, and shuffle
> fonts/palettes. No runtime dependency on the source repo.
>
> **2.2.0 — content-addressed edit history.** Every design now has a snapshot tree
> (`_studio/history/<slug>/`) with sha256 blobs, sorted tree manifests, parent-linked
> snapshots and a head cursor. Auto-capture runs after edits settle; the **History** tab
> offers undo-last-edit and restore-to-snapshot.
>
> **2.1.0 — settings redesign and file split.** A vision-first Settings page (transport,
> review style, capture viewport, agent preset, auto-verify) and modular host/client
> sources: `lib/host/*` and `lib/client/src/*`, with a zero-dependency bundler that emits
> the committed `lib/client.js`. **Installs still need no build step.**
>
> **2.0.0 — modernized for DSH 0.2.x.** The host now uses the current
> `ctx.subagents.startActivation` contract and `Agent.id`, the client uses the current
> slot registration and Session `prompt()` API, and the plugin no longer shells out to
> `sh`, `curl`, `zip`, `base64` or `screencapture`. The buggy screenshot-capture feature
> and the unused `dynamic/` prototype were removed. See [CHANGELOG.md](CHANGELOG.md).

### Optional Android: QaLens companion

The experimental companion is **off by default**. To use it, enable **QaLens
companion** in **Settings → Design Studio**, save, then choose **Android ·
QaLens** in App. Enabling the desktop setting does not install an SDK, start a
server, pair a phone, or change a host app. The web editor and other app targets
work independently.

The [integration guide](docs/QALENS_INTEGRATION.md) covers opted-in installation,
QA/release variants, the existing workbench, privacy, verification and rollback.
The separate [agent skill](skills/qalens-integration/SKILL.md) helps with explicit
integration requests; it is not required for mockup work. The feature in this
checkout may not yet exist in a published npm version.
