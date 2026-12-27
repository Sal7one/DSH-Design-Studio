# Changelog

All notable changes to `@sal7one/dsh-design-studio` are documented here.

## 2.15.0-preview.1 — Design Studio plugin preview

- Add an optional QaLens phone inspector with masked captures, a searchable
  element list, a baseline comparison slider and reviewed requests for chat.
- Keep drafts separate by conversation. Recheck the app, device and selection
  before sending a task. Reject stale picks when a list reuses a row.
- Test Android and Compose project creation and QaLens permission changes in
  the packaged plugin. Add an isolated DSH 0.4.0-rc.1 demo profile.

- Keep the live preview mounted across Studio tabs and resizes. Fit web designs
  to the pane by default, preserve explicit viewport choices and avoid duplicate
  reloads after local edits.
- Simplify the project header, group extra views on narrow screens and adapt
  Settings to the actual DSH dialog. Improve keyboard focus in editing dialogs.
- Resize the style and template galleries, device panels, asset library and
  history tools. Load styles in batches and search the full collection.

- Support DSH 0.4.0-alpha.3 and 0.4.0-rc.1 alongside 0.3. Add an isolated web-profile smoke
  test and extract the catalog, queues, file listing and scaffolds into `lib/core`.
- Follow workspace moves, resolve saved projects and route design chat to the
  requested session. Reject remote execution contexts for local Studio work.
- Render the selected page on a temporary loopback origin for headless capture.
  Test the npm tarball against all three supported harness versions in CI.
- Retry stale catalog writes, reverse completed file changes after a failed
  restore, and require a snapshot and ZIP before marking a handoff frozen.
- Preserve unsaved settings and preset metadata across refreshes. Keep asset
  attachments synchronized and clear deleted selections.
- Install templates with one initial snapshot. Preserve device dimensions when
  applying styles or presets and make the first page style fully reversible.
- Serialize conflicting edits and shared metadata updates. Check durable
  session storage before deleting legacy designs. Preserve frozen designs
  during asset inspection and clear profile records on explicit deletion.
- Poll visible tabs for design summaries, preserve per-conversation drafts,
  and ignore stale responses. Fix Compose rendering, review verdicts and
  application target selection.
- Validate snapshot content before restoring, skip unchanged file writes,
  reuse versioned asset metadata and guard page and asset deletions.
- Isolate Appium sessions and QaLens operations, cancel pending device work
  on teardown, and share bounded Compose source scans.

- Give the agent the live app through QaLens, with no Appium: `qalens_screen`
  (screen outline with node ids, text, tags and actions), `qalens_shot` (masked
  screenshot as an image), `qalens_find` (QaLens XPath), `qalens_act` (tap, type
  or scroll; reports what changed on screen), `qalens_logs`, `qalens_network`,
  `qalens_data`, `qalens_sql` (read-only), `qalens_trace` (where a visible value
  appears in response bodies, app data and logs), `qalens_source` (file:line
  candidates), `qalens_audit` (accessibility and testability findings).
- Record each accepted `qalens_act` step with its most stable selector and the
  element it revealed. `qalens_replay` returns to the same screen after a
  reinstall; `qalens_test` turns the flow into a Compose UI test or a Maestro flow.
- Map untagged elements to source: search Kotlin text literals (including string
  templates), `strings.xml`/plurals with format arguments and their `R.string`
  uses, and `testTag`/`qaTag` values, including tag constants. Results are
  labelled unverified candidates.
- Add a Developer tools card to the QaLens panel: recent failed requests and
  error logs, where the selected value came from, and one-click Fix in code,
  Debug this screen, Audit this screen and Write a UI test tasks for the main chat.
- Add an experimental, opt-in QaLens companion for reading a selected Android
  component and reviewing source claims and investigation drafts. It is off
  by default and does not install an SDK, start a workbench or pair a phone.
- Simplify the App target selector and keep QaLens and Appium project settings
  separate. Add bounded in-memory draft pins and explicit review before handoff.
- Add optional integration guidance and an agent skill covering host variants,
  privacy, setup, source-map limitations and verification.
- Preserve the existing Appium and Compose Desktop paths. Verify a selected
  Compose element from an emulator through QaLens into Design Studio; physical
  phones and consumer-host apps remain unverified.
- Explain how to reload the plugin when a newer App tab contacts an older host,
  and provide the correct account-menu path when settings cannot open directly.
- Scan attached devices for installed QaLens apps and select one without typing
  its package. Source folders remain optional for inspection and drafts.
- Keep the Studio setup when you switch to Chat and back: the open tab, selected
  design and page, viewport, unsent requests, the App target per design, the
  QaLens workbench URL, pins and draft, and the Appium inspector tab are retained
  per conversation (and across a reload of the same window). Previously the
  harness unmounted the view and every choice reset to its default.
- Stop resetting a saved QaLens target to "Choose a target" while the feature
  check is still loading after the tab is shown again.
- Find a running QaLens workbench automatically (a read-only probe of
  `http://127.0.0.1:8765` and the remembered URL) and attach it in one click.
  A workbench you attached is reattached when the panel reopens, including after
  a harness restart, until you press Disconnect or disable QaLens. Start QaLens
  is offered only when `DSH_QALENS_CHECKOUT` is configured on the host.
- Recommend QaLens over Appium in the App target chooser when it is enabled.

## 2.14.0 — 2026-12-26

### DeepSeek Harness 0.3.0-rc.5

- Target the latest published harness line: `engines.dsh` is now
  `^0.3.0-rc.5` (Node >= 22). The plugin was already loading on 0.3.0-rc.5;
  the manifest now declares that support instead of excluding it.
- Fix the design agent for the current `ctx.subagents` contract. Provider
  discovery uses `getProvider("spawn")` / `getProvider("fork")` because
  `subagents.list()` was removed in 0.2.1-rc.2, and `startActivation()` now
  receives the flat `SubagentActivationSpec` (`prompt`, `parent`, `cwd`,
  `signal`, `maxDepth`, `delivery`) instead of the removed nested `request`
  object. Previously the Studio reported "no subagent provider registered" or
  never reached the child agent on DSH 0.3.
- Replace the removed `--dsw-alias-label-accent` theme token with the current
  `--dsw-alias-brand-primary` token.

### Works in Standard mode — no Creator mode needed

- The host now registers the bundled `design-studio` and `qalens-integration`
  skills at runtime through `ctx.skills.register(...)` in the **global** skill
  layer, with the skill directory as their resource base. Standard, PTC and
  Creator sessions that mount the normal skill and file tools discover them
  automatically; no manual profile install or Creator-mode session is required.
- The `design-studio-routing` system-prompt section now states that the
  capability is host-level and available in Standard mode, and tells the agent
  to load the bundled `design-studio` skill before its first design action. The
  optional QaLens instruction points at the bundled `qalens-integration` skill
  instead of repository-relative paths.
- Updated the skill, handbook, README and repository guide to match:
  full two-row target-aware tabs, panel-only **Templates**, and the runtime
  skill registration model.
- Host tests now cover skill registration, frontmatter stripping, the skill
  resource base, and the mode-neutral routing text.

### New Studio UI — the editorial workbench

- A coherent visual system for the whole plugin: serif display type for titles
  and design names, a clean sans body, mono metadata, hairline geometry and a
  palette derived from the host's light/dark `--dsw-*` tokens.
- Reworked Studio chrome: a compass masthead, a calmer settings/export/delete
  action row, a single-row new-design composer, a design context bar with the
  primary Finish & freeze action, and a numbered tab rail.
- The Preview now has a two-tier workspace: a Canvas bar for the live URL, page
  and target, and a dedicated tool rail for Select, Reload, viewports, Guides,
  scale, Assets, Capture, Review and Open. The canvas sits on a subtle
  drafting-dot stage; fitted frames are centred and no longer cause horizontal
  overflow.
- Restyled every secondary surface in the same language: Pages, Styles, History,
  Assets, Agent, Upload, Review, Template kit, App/QaLens/Android panels,
  Settings, All designs, selection/freeze/thaw modals and the frozen banner.
- Replaced emoji controls with one stroke SVG icon set; buttons keep visible text
  labels, controls gain focus-visible rings, pressed/disabled states and
  responsive rules for narrow panes (tabs scroll horizontally, tool groups wrap,
  the Studio grid collapses to one column).
- Fixed `box-sizing` inside the plugin so padded preview stages and controls no
  longer push the workspace wider than its host pane; Settings keeps its
  two-column grid at wide widths.
- Replaced the emoji/arrow glyphs in the Templates tab with the same icon set
  and updated the affected UI test finders.
- Renamed the in-Studio **UseCase** tab to **Templates** to match its heading,
  and relabelled the kit scope switch as **All packs (N)** so the count is clear.
- Added accessible names to placeholder-only fields (style search and save
  fields, the OpenRouter fallback key, the Design Agent message), let narrow
  tab rails wrap instead of hiding History off-canvas, and made the clean-state
  Save button a quiet ghost action rather than a washed-out primary.
- Replaced the **Show all tabs** toggle with a two-row rail that always shows
  every applicable workflow. The panel-only **Templates** tab now exists only
  for panel targets (Neo 466 / round 240 / wide 256×64) and is hidden for web,
  Android and Compose projects; the App view still exists only for app targets.
  Viewports and tabs follow the design target directly.

## 2.13.0 — 2026-11-15

The kit is a **DSH tab of its own**, and the cards stop breaking.

### Templates is a DSH conversation tab

- The kit registered a second `conversation.view` (`design-studio-templates`,
  order 21, label **Templates**), so it sits in the DSH tab bar next to
  **Chat / Trajectory / Design Studio** — not inside a design's workspace.
- The Design Studio tab bar no longer has a Templates entry or pane; its plan is
  Preview, Pages, Styles, Assets, History, plus Android/Compose for an app
  target.
- Creating a pack from that tab still binds the design to the conversation you
  are in; `template_create` works from chat as before.

### Card previews fixed

- Cards no longer embed a live iframe. Each card draws a **deterministic
  mini-screen** from the pack's palette (screen shape, accent ring, palette bars,
  archetype) — nothing to load, nothing to go black — and **Open screen ↗** opens
  the real pack at native size in a browser tab.
- The grid uses `minmax(min(100%, 220px), 1fr)` and collapses to one column
  below 640px, so a narrow pane cannot clip the second column.
- The header wraps, and the pane links to the plain `/design-studio/__gallery`
  page, which still renders the packs live.
- The plain gallery route no longer reports **0 packs** (it read the template
  loader's array as `{templates}`).

### UseCase tab layout

- **Use template** failed with `unknown design system: now-playing-182`: the API
  wrapper resolved the design root for every method carrying a `slug`, creators
  included. `studio.templates.create` now runs before that wrapper, like
  `studio.create` and `studio.styles.create`. A route-level regression test
  creates a design from a pack through the API and was verified to fail without
  the fix.
- `.ds-main` only carried `tab-*` classes for preview/pages/app, so `tab-use-case`
  fell back to the two-column grid: the always-mounted side column (agent, file
  upload, vision review) took the content area, the gallery was auto-placed into
  an implicit column, and the library/outline leaked over the cards.
- `.ds-main` now carries `tab-<activeTab>` for every tab, and `tab-use-case` gets
  the full-width treatment: single column, library hidden, side column hidden,
  gallery owning `grid-area: content` via `.ds-templates-col`.
- Verified with a static grid probe built from the real CSS rules (library +
  agent + file upload + vision review in the DOM): only the gallery renders.

### Explore the kit without creating a design

- Every card has **Details**: a wide modal that renders the pack's **real screen**
  at native size (scaled), plus its tagline, description, archetype, panel, pages,
  motion cycles, deck provenance, palette, tags and the full **prompt pack**.
- **‹ ›** walk the kit without closing the modal, **←/→ and ↑/↓** do the same from
  the keyboard (**Esc** closes, and arrow keys typed in the slug field are left
  alone), **Open screen ↗** opens the pack in a browser tab, and **Use template**
  (slug field included) creates it from there. The card title opens the same
  viewer.
- The preview sits in a **fixed 560 × 430 stage** with only the screen inside it
  changing size, so stepping between a 466 round pack and a 256 × 64 wide pack no
  longer reflows (or shakes) the dialog; the info column reserves its scrollbar
  gutter.
- No design is created just to look at a pack.

### Secondary workflows out of the default bar

- **Review**, **Agent** and **Upload** are behind **◌ Show all tabs**.

### UseCase tab layout

- Adding a branch to the workspace tab chain was not enough: `.ds-main` is a
  CSS grid whose columns are declared per tab, and it only carried `tab-*`
  classes for preview/pages/app. Every other tab relied on ad-hoc per-panel
  hides, so `tab-use-case` fell back to the 2-column grid: the always-mounted
  side column (agent, file upload, vision review) claimed the content area, the
  gallery was auto-placed into an implicit column below it, and the library and
  outline leaked over the cards.
- `.ds-main` now carries `tab-<activeTab>` for every tab, and `tab-use-case`
  gets the full-width treatment: single column, library hidden, side column
  hidden, gallery owning `grid-area: content` via `.ds-templates-col`.
- Verified with a static grid probe built from the real CSS rules (library +
  agent + file upload + vision review in the DOM): only the gallery renders.

## 2.12.0 — 2026-11-14

Three panels, one Screen viewport, and a 20-pack concept deck.

### Panels

- `DEVICES` gained two displays beside the 466 round Neo: **`esp32-240`**
  (240 × 240 round GC9A01, safe inset 12) and **`pi-oled-256x64`** (256 × 64 wide
  monochrome SSD1322, safe inset 4, not round).
- The **Screen** viewport is now adaptive: it renders at the design's panel
  pixels instead of a fixed 466, with a round clip only for round panels and a
  rectangular bezel/guide frame for wide ones. `planViewports` classifies it by
  `device`, not by `round`, so a wide design still gets its one panel viewport.
- The device scaffold brief, the target selector (Web / Neo 466 / Round 240 /
  Wide 256×64 / Android / Compose) and `tests` cover all three panels.

### Concept deck import

- New `scripts/import-tinydesk.mjs`: reads a TINYDECK-style deck, parses its
  `IDEAS` data (no canvas code is copied), maps each concept to a layout family
  (`ring`, `halo`, `bars`, `glyph`, `lanes`, `rows`, `media`) and writes a full
  template pack — manifest, HTML, palette, styles, presentation-only JS and a
  prompt pack carrying the deck's description, layout, motion, cadence, business
  note and sensor stack.
- Imported the deck's **20 concepts** as `tiny-*` packs: 14 on the 240 round
  panel, 6 on the 256 × 64 wide OLED, each at its native resolution.
- `template.json` keeps `source: {deck, concept, key, category, device}`;
  `template_list` exposes it with the resolved device object.
- The Templates tab scopes to the selected design's panel (**This panel** /
  **All panels**), and cards draw at the pack's own resolution instead of a fixed
  466 thumbnail.
- New `tests/templates.test.mjs` validates every pack: manifest identity, page,
  catalog device, shell/style/token links, panel size in `token.css`, a real
  prompt, demo-only JS and valid motion cycles.

### Finding the kit

- The **Templates** tab is always present, for every target — hiding it was why
  the kit could not be found. Its scope buttons default to the selected design's
  panel.
- The gallery is grouped by panel with a header (`Neo 466 · 466 × 466 round`,
  `Round 240`, `Wide 256 × 64`), packs are sorted by name inside each group, and
  the header states how many packs match the selected design.
- Cards preview at the pack's own resolution, carry a panel badge, and dim when
  they are for another display; an empty scope explains itself instead of
  rendering nothing.
- New **`GET /design-studio/__gallery`**: a plain, sign-in-free HTML gallery of
  the whole kit, grouped by panel, with an open-screen and prompt-pack link per
  card. This is the answer to "where are the templates?" when the Studio UI is
  not at hand.

## 2.11.0 — 2026-11-15

The App view becomes a **target**, not a tab: a design declares where it is
verified, and the Studio follows.

### Design targets

- Every design now has one target: `web` (responsive mockup), `device` (a 466
  panel), `android` (an installed Android app mirrored through Appium) or
  `compose` (a Compose Desktop app). `list` / `all` / `studio.list` return
  `target: {kind, device, app}` beside the legacy `device` field.
- New `target_set` action (and `studio.target.set`): switching target clears the
  previous one, bumps the design stamp, and returns the resolved target.
- `android_config_save` now promotes a design to an `android` target on its own —
  binding an app is what makes it an app design. The App view is that app's
  screen mirror.
- `create` accepts `target: "android" | "compose"`, and the New → Target selector
  offers Web / 466 screen / Android app / Compose app.
- Designs bound to Appium before this release are still detected (the Appium
  config is read as the target) instead of silently losing their App view.
- An explicit target wins over that detection: a design set back to `web` or
  `device` keeps that target even while an Appium config exists. Deleting a
  design also deletes its Appium config and frames, so a re-created slug cannot
  inherit an old Android binding.

### Studio chrome follows the target

- The **App view is no longer a permanent tab**: it exists only for an `android`
  or `compose` target, labelled **Android** or **Compose**, and shows that app's
  screen mirror. A web design has no App view; a panel design has none either.
- The workspace bar now carries the target itself: a **Target** selector (Web /
  466 screen / Android app / Compose app) plus a chip naming the current target
  and its detail (panel size, app package, or "responsive"). Changing the target
  opens the view it means: the mirror for an app, Screen for a panel, Preview for web.
- The panel template kit stays device-only; the panel viewport stays device-only;
  a hidden tab still falls back to Preview.

## 2.10.0 — 2026-11-15

Smart, optional Studio chrome, and animation cycles marked on the round panel.

### Smart, optional tabs and viewports

- The workspace tab bar and the viewport list now follow the selected design's
  target. A 466 panel design hides the **App** tab (there is no Compose/Android
  target to drive on firmware) and the Desktop/Tablet/Mobile viewports; a web
  design hides the panel **Screen** viewport and the **Templates** tab, because
  the shipped kit is panel packs.
- Nothing is lost: **◌ Show all tabs** (retained per conversation) reveals the
  full set, and config `smartTabs: false` turns the filter off for every design.
  The button shows how many tabs are hidden for the current target.
- A stored tab that becomes hidden (web design → panel design while App is open)
  falls back to Preview instead of rendering an empty workspace.
- New pure modules `lib/client/src/tabs.js` (plan/resolve/viewports) with tests.

### Motion cycles for the round panel

- Preview reads the same-origin frame with `document.getAnimations()` and shows a
  **◍ Motion** strip above the preview for the round viewport: every distinct
  cycle as `name 9s loop`, click a cycle to pause/resume it, **Pause all** freezes
  them on one frame for placement and contrast review. A screen with no
  animation says so honestly.
- New `lib/client/src/motion.js` (cycle formatting, dedupe, pause/toggle) with
  tests, verified against a real headless Edge (`blink 9000ms ∞`, `breathe 6400ms ∞`).
- Template manifests declare `motion` cycles (`{name, ms, iterations, loops}`),
  `template_list` exposes them, and the gallery shows each pack's cycles or
  "static — no animation".
- Device scaffold briefs gain a **Motion cycles** instruction; all five prompt
  packs now document their cycles, or say "none by design" for the static ones.

## 2.9.0 — 2026-11-14

Small-screen (ESP32) design target, plus a shipped template kit.

### Template kit

- Five starter packs under `lib/data/templates/`, each a finished 466 × 466
  screen with a palette, a sprite sheet and a prompt pack: `face-companion`,
  `clock-riyadh` (Arabic/RTL), `sensor-climate` (ring gauges), `now-playing`
  (CSS vinyl disc) and `menu-tiles` (2 × 3 settings grid).
- **Templates** tab in the Studio: live previews of every pack, palette swatches,
  tags, a slug field, **Use template** and a **Prompt pack** modal with copy.
- `design_studio` actions `template_list`, `template_get`, `template_create`
  (and `studio.templates.*` for the UI). A pack create installs its files,
  shared `css/screen.css`, the sprite sheet and its prompt as
  `design_prompts_forcoders.md`, records `template` on the design, and opens the
  Screen viewport.
- Shared **sprite system**: one `sprites/icons.svg` per design, referenced by URL
  fragment, sized by `.sprite` classes, coloured by `currentColor`, documented
  with its LVGL export path in `sprites/README.md`.
- Read-only `/design-studio/__templates/<id>/…` route serves the packs for the
  gallery; `_shared/` fills in a missing shell or sheet.
- Adding a pack is a folder plus `template.json` — no code change.

### Screen viewport

- New **Screen** preview viewport: the panel's own pixel grid (466 × 466),
  rendered 1:1 inside a round bezel instead of a scaled desktop iframe. The
  badge reports the panel size, the round glass and the current zoom.
- **Guides** toggle over the screen preview: the round-safe circle (20px inset)
  plus a 16px panel grid, so placement is judged against the glass and the
  pixel grid the firmware actually draws on.
- A design created for a device opens in the Screen viewport automatically;
  switching designs moves the viewport with them. `1:1` and `Fit` behave as
  before, and a web design can still be inspected in the Screen viewport manually.
- **New → Target** selector in the Studio creates either a responsive web design
  or a 466 × 466 round screen design.

### Device scaffold and catalog

- `create` / `style_create` accept `device: "esp32-466"` (Waveshare
  ESP32-S3-Touch-AMOLED-1.75). The scaffold is born at panel size with the board
  palette (black background, amber `#FFBE24`, panel `#172E34`, text `#ECEEF4`),
  a round `.screen` canvas, a `.safe` content circle, 44px touch targets, and a
  `design_prompts_forcoders.md` brief carrying the hard panel constraints: round
  glass clipping, no scrolling, no hover, Montserrat 20/48 type reality, AMOLED
  contrast rules and the Arabic/RTL case.
- `list` / `all` / `studio.list` expose each design's `device` so the Studio and
  every agent can see the target.
- A new page inside a device design is scaffolded as another panel screen
  (fixed canvas, `.safe` wrapper, no web masthead) instead of a web page.
- `snapshot` captures a device design at 466 × 466 (panel pixels) instead of the
  configured web capture size.
- The injected routing section, the `design_studio` tool description and the repo
  skill now route "design a screen for the board" briefs to a device design.

## 2.8.0 — 2026-10-31

Android app targets through Appium, plus the optional Compose Desktop target.

### Android app target (Appium)

- The Appium capability now lives inside Design Studio (`lib/host/appium.js`);
  the separate `@sal7one/dsh-design-studio-appium` bundle is retired. One tool,
  one API prefix, one App tab, no second configuration surface.
- Each design project owns one Android target at
  `_studio/appium/<slug>.json`: Appium URL, appPackage/appActivity, device,
  project root, Gradle build task and APK path. Selecting a project selects its
  app; a session from another project is never reported as this project's.
- The App tab now shows the real app first (Agent/Upload/Review are hidden on
  `tab-app`): live screenshot, uiautomator2 tree, hover highlight before click,
  selection popup with class/text/content-desc/resource-id/bounds/locator, and a
  change-request field that queues the request with the node identity.
- **Capture** writes the current frame into the project at
  `assets/images/app/` and creates a Design Studio history snapshot
  (`reason: android-capture`), so Android review participates in the same
  history/restore flow as mockups.
- Session lifecycle: host keepalive every 60s, `newCommandTimeout` raised to
  24h, stale sessions validated and recovered, automatic reconnect on App tab
  mount, and explicit Disconnect remembered until reconnect.
- Selection/tap refresh a tree older than 600ms, so a foreground app change
  cannot resolve clicks against the previous app's cached nodes.
- 12 `android_*` tool actions and matching `studio.android.*` API methods:
  status, config, config_save, connect, disconnect, tree, shot, hover, select,
  tap, restart, capture, history.
- New tests for both uiautomator2 `<node>` and Appium 3 class-tag page sources,
  resource-id/content-desc/text/class locator fallbacks, bounds and quoting.
- `android_capture` is blocked on frozen designs at both the tool and API
  layers; read-only device actions stay available for review.
- Context awareness: `android_context` reports the current activity, the
  `SCREEN_*` destination tag, top-level tags, a static navigation-route index
  read from `projectRoot`, and a tag-to-source mapping (definition file:line,
  enclosing composable, usage count). The App tab shows screen/routes/source;
  the selection popup shows where the tag is defined and how many places use it.
- Context requires the app to expose `testTagsAsResourceId = true` and put
  `SCREEN_*` tags at destination roots. Without those the plugin reports the
  activity and omits the screen instead of guessing; the route index is static
  and heuristic (dynamic/conditional destinations may be missing).

### Compose Desktop target

Optional Compose Desktop target, driven through Compose Hot Reload's MCP server.

- New **App** tab and `app_*` tool actions (`app_status`, `app_start`, `app_stop`,
  `app_reload`, `app_shot`, `app_tree`, `app_logs`) that drive the real running
  Compose app instead of a mockup.
- Zero-dependency MCP stdio client (`lib/host/hot-reload.js`) against
  `./gradlew hotMcpServer`; argv-only spawn, project validation, one session,
  timeouts, and a clean stop on plugin disposal.
- Screenshots are captured from the app, stored in the profile
  (`_studio/app/<owner>/shots/`), served at
  `/design-studio/__app/shots/<owner>/<file>.png`, and returned to the agent as an
  attachment.
- `config` gained `app{project,task,initializeTimeoutMs,toolTimeoutMs}` and the
  tool gained `config_save` so configuration no longer requires hand-editing JSON.
- App actions work on frozen designs (read-only review) and never write into the
  app repo.
- `app_start` now launches the app run task (`app.runTask`, default
  `hotRunDesktop`) when nothing is connected, and waits for the application.
- Live review: the App tab polls `studio.app.frame`, pins the first frame as the
  baseline, and overlays changed regions on the image, named from the semantic
  tree. `app_call` invokes any advertised MCP tool (click, type, scroll,
  resize_window, restart).
- macOS captures use the window server (`CGWindowID` + `screencapture -l`), so a
  covered app window is captured correctly; MCP `take_screenshot` stays as the
  fallback.

## 2.7.7 — 2026-10-22

Larger default canvas, project-level style scope, settings cleanup.

- Preview now defaults to **1:1** (large design area, scrolls); **Fit** remains
  available in the explicit Fit/1:1 control.
- Style apply defaults to the project/all-pages scope; the starting scope is
  configurable in **Settings → Design Studio → Default style apply scope**.
- **All designs** now lives inside **Settings → Design Studio** as an internal
  tab, so DeepSeek settings has one Design Studio entry instead of two. It is
  grouped by workspace, with search, status filters, counts, latest ZIP dates,
  preview/zip/show-in-folder/delete actions and inline delete confirmation.
- All-design rows show the latest ZIP generation time; **Show in folder**
  creates a missing ZIP and then reveals it through Explorer/Finder/xdg-open.
  Delete updates the list immediately, including legacy profile designs.
- Settings now shows an explicit **Unsaved changes** state, disables Save until
  there is something to save, and reports **Saved** inline instead of inserting
  a message block that broke the settings grid.
- The conversation tab no longer mounts a second Settings page. Its **⚙
  Settings** button opens the shared DeepSeek Design Studio settings surface.
- The settings header is an aligned panel with Save/Refresh actions; lifecycle
  checkboxes are now full-width toggle rows that spell out the required save.
- Studio tab bar now includes **Pages**.

## 2.7.6 — 2026-10-21

Explicit style apply scope actions.

- Style preview/tour actions now expose **Apply to this page** and **Apply to
  all pages** buttons; the Styles tab scope remains available for applying
  directly from a style card.

## 2.7.5 — 2026-10-21

Keep wide previews reachable with the conversation sidebar open.

- The preview stage now starts wide 1:1 frames at the left edge and scrolls
  horizontally instead of centering the overflow under the sidebar.
- The preview column and workspace shell are constrained to the available
  conversation width, and re-measure when the pane resizes.
- Added a scroll reset when switching design, viewport, or Fit/1:1 mode.
- Preview now defaults to **Fit** and exposes an explicit **Fit / 1:1**
  segmented control instead of a single action-labelled toggle.
- Multiple pages per design: `_studio/pages.json`, `pages/<id>.html`,
  page-specific CSS/JS and token overrides, page list/create/rename/delete tool
  actions, a Pages artboard canvas, a Preview page switcher, and page-scoped
  style applies. Overlays remain in-page; only new business screens create pages.
- ZIP, freeze, history, and design delete continue to operate on the whole design
  root, so every page is included automatically.

## 2.7.4 — 2026-10-20

Release-review hardening.

- Reject cross-site browser writes on the local Studio API (`Sec-Fetch-Site:
  cross-site` or a mismatched `Origin`) to close the easy CSRF path; add a
  restrictive CSP to served mockup HTML/SVG.
- Replace the leaked homelab-specific scaffold brief with a slug-neutral,
  mockup-only `design_prompts_forcoders.md`; new designs contain no private
  paths or real-endpoint instructions.
- Freeze guard now blocks `snapshot_restore`/`snapshot_undo`; tool unfreeze
  requires explicit `confirm:true`; auto-verify resolves the design root.
- Correct the third-party copyright notices (contributors + Next Level Builder)
  and the atlas attribution; fix the stale profile-storage copy and ping
  contract.
- Freeze's implementation selector lists other live chat projects and
  workspaces that already contain designs, not only this project and recent
  freeze targets.
- Add a publish-workflow guard that the git tag equals the package version,
  choose `next` for prereleases, and ship the docs/scripts referenced by the
  package.
- Restrict the Node workspace-write fallback to the active design root.
- Avoid `this`-dependent tool recursion; use the registered tool object.
- Reset per-design UI state (run banner, agent draft, assets, review, outline,
  zip) and key asset/style/history panels by slug; functional preview reloads.
- Respect an explicit `brief` override in vision review.
- README screenshots use absolute GitHub URLs (work on npm); add the documented
  local security model.

## 2.7.3 — 2026-10-20

Design switcher in every tab.

- The workspace bar now has a **Design** selector that lists all visible designs
  and marks frozen ones with 🔒. Preview no longer hides the only way to switch
  designs.
- Switching clears the selection/style preview and reloads that design's
  preview, history, assets, styles and freeze state.
- Each design keeps its own files, history, assets and freeze. Studio-wide
  settings (vision, capture size, agent preset) remain global.
- Added a two-design switcher render test. Version 2.7.3.

## 2.7.2 — 2026-10-20

Keep workspace designs visible across conversations.

- Designs rooted at the current workspace are now visible in every conversation
  rooted at that workspace, not only the chat that created them. Legacy profile
  designs retain their old per-session filter/adoption behavior.
- Session orphan sweep skips workspace designs; they belong to the project, not
  a single chat.
- Added the workspace visibility rule to the storage docs. Version 2.7.2.

## 2.7.1 — 2026-10-20

Repeat the completion gate after refinement.

- The agent now asks the native “Design ready” question once per **completed
  revision**, not once per design. After **Keep refining** finishes a new
  revision, it calls `ask_user_question` again instead of falling back to a
  plain-chat “should I freeze?” message.
- Plain chat is explicitly only the fallback when the question tool is
  unavailable. Approval/implementation remains a skip condition.
- Tests assert the revised gate rules. Version 2.7.1.

## 2.7.0 — 2026-10-20

Workspace-local design storage.

- New design systems live in the **current workspace** under `design-studio/<slug>/`,
  so the workspace sandbox can read/edit them like any project file. The profile
  `temp_design_folder/` is now only for legacy designs, global config, presets and
  the slug registry.
- `list`/`all` report each design's absolute `root`; the selected-element prompt
  uses the real design root instead of the old profile path.
- Added a host slug registry and per-slug design roots. Preview, zip, assets,
  history, styles, snapshots, freeze, delete, and the design agent resolve the
  correct workspace root even with multiple conversations/projects open.
- The plugin fs service can be narrower than the agent workspace policy; design
  text writes fall back to the existing Node write seam when the service denies
  a workspace path.
- Delete now removes the design's history directory too.
- Existing profile designs remain readable as legacy; new designs are workspace
  local. Version 2.7.0.

## 2.6.3 — 2026-10-20

Design-completion question gate.

- The injected routing now tells the agent to ask **one** native
  `ask_user_question` when it believes the design is complete, with three
  choices: **Keep refining**, **Freeze only**, **Freeze & implement**. Each
  choice drives the next action; the question is asked once per design, not
  after every edit.
- The gate is skipped when approval/implementation was already explicit. If the
  question tool is unavailable, a numbered text question with the same choices
  is the fallback.
- Tests assert the question gate and its three labels. Version 2.6.3.

## 2.6.2 — 2026-10-20

Built-in design→freeze→implementation routing.

- The injected DSH system-prompt section now states the workflow automatically:
  design phase is the default; do not implement until approved/frozen; approving
  with done / looks good / LGTM / freeze triggers freeze; frozen means implement
  in the current project, never edit the mockup; “freeze and implement” does both
  without another confirmation.
- Freeze defaults to the current conversation project, so operators do not need
  to write “mockup only”, “when I say freeze…”, or “implement the frozen design”
  in every project prompt.
- Expanded the system-prompt test to assert the design-phase, LGTM, default
  project, no-path-ask, and freeze-and-implement rules.

## 2.6.1 — 2026-10-20

Freeze project defaults and selector.

- Freeze no longer requires typing a path. The implementation target defaults to
  the **current conversation project** (session cwd), falling back to the host
  cwd only when no session project is available.
- Added `studio.project`: returns the current project plus recent implementation
  targets. The freeze modal shows a **project selector** (This project / Recent /
  Other path) instead of a raw path input by default.
- Tool `freeze` uses the same session-aware default when `implementation` is
  omitted; `list`/`all` still expose the recorded target.
- Tests cover the session default (`/work/project`) and the selector endpoint.

## 2.6.0 — 2026-10-20

Design freeze: an explicit design → implementation handoff.

- Added `freeze` / `unfreeze` tool + API actions and a large **❄ Finish & freeze
  design** button. Freeze captures a final snapshot, refreshes the zip, records
  the design stamp, optional implementation target and handoff note in
  `_studio/freeze/<slug>.json`.
- Freeze is read-only: `list`/`all` expose `frozen` and the freeze record; write,
  style apply, asset upload/import/delete, ingest, history restore/undo,
  selection save, delete, and design-agent chat are rejected. Read, snapshot,
  review, zip, and open remain available.
- UI: frozen banner with implementation target, read-only/disabled edit paths
  (Select, Styles, History, Assets, design agent, Delete) and an explicit Thaw
  confirmation.
- Agent knowledge: `AGENTS.md`, the repo skill, and the handbook now say frozen
  means implementation mode — work in the recorded target, never the mockup.
- Freeze cleanup is included in design deletion; freeze is a tool/context guard,
  not a filesystem ACL.

## 2.5.0 — 2026-10-20

Repo-local Design Studio knowledge and skill.

- Added `docs/design-studio-handbook.md`: design-system layout, UI map, tool
  actions, create/edit/selection workflows, style tour, history, vision,
  responsive/accessibility checks, assets, safety, and maintainer verification.
- Added `skills/design-studio/SKILL.md`: a reusable working procedure for agents
  building, editing, previewing, styling, snapshotting, and reviewing mockups.
- Added `AGENTS.md` and `skills/README.md` so repo agents know where the material
  lives. These are explicitly **not installed into the DSH profile yet**.
- Packaged the handbook, skill folder, and AGENTS.md; version 2.5.0.

## 2.4.6 — 2026-10-20

Assets full-view top spacing.

- The full-screen Asset library overlay now starts below the OS/window controls
  (56px top padding, 48px on narrow screens), so its Upload/Refresh/Close row no
  longer collides with the window buttons.

## 2.4.5 — 2026-10-20

Cancellable delete confirmation.

- The Delete action now shows a **Cancel** button while armed, so the confirmation
  can be dismissed without switching tabs. Changing the selected design still
  disarms it automatically.

## 2.4.4 — 2026-10-20

Workspace tab row spacing.

- Added breathing room above the Preview/Styles/Agent/Assets/History/Review/
  Upload/Settings tab row so it no longer sits flush against the Create row.

## 2.4.3 — 2026-10-20

Vision-readiness warning.

- The selection editor now warns when the current harness model has no image
  input and no OpenRouter key is configured: DeepSeek can still edit files, but
  it cannot see the rendered preview and visual judgment is unreliable.
- When a text-only model has an OpenRouter key configured, a lighter note says
  screenshot checks use the vision fallback.
- Added a render test covering the warning. 98 checks, 8 tests.

## 2.4.2 — 2026-10-20

Selection default action.

- Pressing **Enter** in the selection editor now sends the request to
  **Ask DeepSeek** instead of saving the edit request without sending.
  Shift+Enter still inserts a newline; IME composition Enter is ignored.
- “Save only” remains available and its log now makes clear the request was
  not sent. The modal hint spells out Enter / Shift+Enter / Ask / Save only.

## 2.4.1 — 2026-10-20

Run-banner lifecycle fix.

- The Ask-DeepSeek banner no longer sticks at “request sent — waiting for it to
  pick up the edit…” after the main turn is already done. The client now polls
  the session binding instead of relying only on subscription transitions, so a
  run that starts before the panel mounts (or ends without a final event) still
  reaches `running`/`finished`.
- If the pickup is never observed, the banner becomes “watch the main chat” after
  8s instead of waiting forever.
- Finished/untracked banners auto-clear after 8s; the × remains for immediate
  dismissal. Switching tabs is no longer required.

## 2.4.0 — 2026-10-20

Style tour, random-next preview, reversible applies, and per-edit auto snapshots.

### Added — style tour and safe apply flow

- The Styles tab stays a **grid by default**. A large **Try them now** button opens
  a **horizontal style tour** over the current design: prev/next arrows, a
  scrollable style strip, and automatic live token preview as you flip. Arrow
  keys (`←`/`→`) auto-try the previous/next style; Escape closes.
- The style tour sits **above** the preview; its card strip scrolls
  horizontally without scrolling the page vertically. A **Fit** toggle (default
  on) scales the whole preview device to the available height and centers it;
  switch to **1:1** for actual size. Starting a tour scrolls the Studio back to
  the preview instead of leaving you at the gallery position.
- Preview bar keeps **Try another random** beside Apply with breathing room,
  plus Apply/Revert. Switching styles stays in the live preview without writing.
- **Apply is reversible**: before applying a style, the host captures a
  `before-style` snapshot. The returned `beforeSnapshot` drives an **Undo apply**
  action in the Styles panel and the preview bar, alongside History restore.
- **Auto snapshots after AI edits**: the design-agent turn now captures a snapshot
  when it finishes, and debounced file-change captures were widened to 2.2s so
  one batch/prompt settles into one snapshot. Existing style applies also capture
  the pre-style state.
- Tests now target `tests/host.test.mjs` and `tests/client.test.mjs` explicitly so
  ignored research checkouts are never discovered by `npm test`.

## 2.3.0 — 2026-10-20

Attributed style atlas, live style previews, and save/create from style.

### Added — style atlas integration

- Committed `lib/data/style-atlas.json` with **88 styles** adapted from
  **dsh-ui-ux-pro-max** (MIT) and its upstream `ui-ux-pro-max-skill` (MIT);
  see `THIRD_PARTY_NOTICES.md`. The plugin has no runtime dependency on either
  repository or package.
- New **Styles** tab: search, category/status filters, font mood
  (auto/serif/sans/mono), random style, palette swatches, Try, Apply, New, and
  “Save current token.css as…”.
- **Try** previews a style live in the current design by setting CSS variables
  on the preview iframe — no files are touched until Apply. The preview bar
  offers Apply or Revert.
- **Apply** writes a generated `css/token.css`, preserving design-specific
  custom tokens (e.g. `--abaya`) while replacing the core palette, type and
  radii. History auto-captures the change.
- **New** creates a complete design system from a style (`css/token.css`,
  html/css/js scaffold and brief), then selects it.
- **Save current** stores the current `token.css` as a custom style under
  `_studio/styles/`; custom styles appear in the same gallery and can be applied
  to current designs or used to create new ones.
- Host APIs/actions: `studio.styles.list/apply/save/delete/create` and
  `style_list/style_apply/style_save/style_delete/style_create`.

## 2.2.0 — 2026-10-19

Content-addressed edit history with undo and restore.

### Added — content-addressed edit history

- Each design system now has a snapshot tree under `_studio/history/<slug>/`:
  `objects/<sha256>` file blobs, `trees/<sha256>.json` sorted path/hash/size
  manifests, and an `index.json` of parent-linked snapshots with a head cursor.
  Unchanged files share one blob; snapshots never duplicate file bytes.
- Auto-capture after edits settle (debounced from the host change detector),
  a baseline snapshot for pre-existing designs, and manual checkpoints.
- `design_studio` actions `history`, `snapshot_save`, `snapshot_restore`,
  `snapshot_undo` plus `studio.history.*` APIs.
- New **History** tab in the Studio: snapshot list, current marker, manual
  snapshot, undo last edit, and two-click restore. Restoring keeps later
  snapshots, so a state can be restored again; preview/outline/assets reload.

## 2.1.0 — 2026-10-19

Settings redesign, DeepSeek-vision-era options, an asset pipeline, a large Studio workspace, and a real file split.

### Added — asset library

- New `assets/assets.json` manifest with sha256, MIME, byte size, image dimensions,
  `alt`, and timestamps. Listing is self-healing: files written by any tool are
  backfilled; external deletions drop out.
- `design_studio` actions `asset_list`, `asset_upload`, `asset_import`, `asset_delete`
  and the matching `/design-studio/__api/studio.asset.*` endpoints.
- Uploads are sha256-deduplicated, names sanitized/unique, images stored under
  `assets/images/`, other files under `assets/files/`; `asset_import` can pull the
  operator's attachment path directly (verified with the court portrait).
- New **🗂 Assets** modal in the Studio: thumbnails, dimensions/size/MIME, upload by
  drop or picker, lightbox, copy path / copy `<img>`, delete, and a manifest note.
  Preview captures (`preview*.png`) are intentionally excluded from the library.

### Changed — large Studio workspace with a default Preview tab

- The Studio tab now has a 300px library (Designs, Assets, Outline) and a wide tabbed
  work area: **Preview / Agent / Assets / Review / Upload / Settings**. **Preview is the
  default open tab** and is a normal tab next to Agent/Assets/Settings — not a modal and
  not a top-right panel. Assets has its own large inline library tab.
- The preview renders a **centered device frame**. Switching Desktop/Tablet/Mobile
  resizes the whole frame, not just the iframe; the surrounding stage uses the panel
  background, so there is no blinding white strip to the right.
- The **Settings** tab hides the library and spans the full Studio width; the standalone
  Settings page uses a two-column grid at wide widths. This makes the Studio and its
  settings larger and easier to read/modify.
- **Open ↗ is a host action, not a link.** The DSH in-app browser was intercepting
  `<a target="_blank">` and failing with “The page could not load”; the button calls
  `studio.openPreview`, which launches the OS default browser (`rundll32` on Windows,
  `open` on macOS, `xdg-open` on Linux) through the subprocess seam. The URL bar is a
  button that does the same. **Copy URL** remains for manual paste.
- The preview uses a fixed viewport so the design keeps its desktop/tablet/mobile layout
  instead of falling into the mobile breakpoint inside a narrow DSH panel.
- The open Studio now polls the selected design's stamp every 1.5s and reloads the
  Preview (and outline/assets) when files change elsewhere, so no tab switch is needed.

### Added — modern vision settings

- **Vision-first Settings page**: a status card reports the current harness model,
  its `inputModalities`, and whether the harness key is needed; `Refresh status`
  re-reads live capabilities.
- **Vision transport** segmented control (`auto` / `harness` / `openrouter`).
- **Review style** (`strict` / `balanced` / `lenient`) now shapes the review prompt.
- **Reasoning effort** options now include `auto` and `max` (mapped to `high` for the
  OpenRouter fallback), alongside off/low/medium/high.
- **Capture viewport** width/height are configurable (640–2560 × 720–3000) and used by
  the headless snapshot.
- **Design agent preset** select (spawn-provider children) and an **auto-verify**
  toggle that gates the post-edit design-agent pass.
- OpenRouter fallback, its advanced request options, and identity presets are now
  collapsed disclosures instead of a single wall of fields.

### Changed — file structure

- Host split into `lib/host/` modules: `constants`, `util`, `node-io`, `config`,
  `vision`, `preview`, `presets`, `assets`, `history`; `lib/index.js` is now the
  orchestrator for design systems, the agent, HTTP/tool registration.
- Client split into `lib/client/src/` modules (`runtime`, `styles`, `labels`,
  `primitives`, `api`, `element-picker`, `scaled-preview`, `assets-modal`,
  `history`, `studio-view`, `settings`, `index`).
  `lib/client.js` is generated by `scripts/bundle-client.mjs` and remains a
  self-contained ModuleLoader bundle. **Installs still need no build step.**
- `npm run build:client` regenerates the bundle; `npm run check` fails if the committed
  bundle is stale.
- Removed the one-off split helpers after the refactor.

## 2.0.0 — 2026-10-19

Modernization for the DSH **0.2.x** harness line, plus the distribution fix for issue #1.

### Fixed — installation and distribution

- Removed `"private": true`; added `publishConfig.access: "public"`, repository,
  homepage, bugs, keywords, `engines.dsh` and `dsh.manifestVersion: 1`, so the npm
  registry can host the package instead of forcing a git fallback.
- Added `locale/en.json`, `locale/zh.json` and `icon.svg` for the plugin inventory.
- Added `scripts/check.mjs`, host/client smoke tests, and CI/publish workflows.
- Corrected install instructions to use `Sal7one/DSH-Design-Studio` (the README used
  a wrong owner and a `#main` branch that does not exist) and to prefer npm.

### Added — harness-native vision and preview capture

- Vision capability is detected, not assumed: the studio reads
  `ctx.agentDefaultModel.currentSelection()` and
  `ctx.llm.resolveModelInfo(provider, model)` for `inputModalities`.
- When the current model accepts images, `review` and image descriptions run on the
  harness route (`attachments.saveImage` + `llm.stream` with an `ImageBlock`) with
  **no OpenRouter key** (`transport: harness`). Selected images are attached directly
  to the design-agent prompt instead of being pre-described by OpenRouter.
- New `visionTransport` config (`auto` | `harness` | `openrouter`) and a Settings
  control; `auto` prefers the harness and falls back to OpenRouter only when needed.
- New `design_studio` action `snapshot` and a **📷 Capture** button: a local headless
  Edge/Chrome/Chromium renders the actual served preview to
  `assets/images/preview-*.png` and returns it as an attached image block, so the model
  can inspect the rendered design instead of guessing from source. No npm browser
  dependency; a missing browser is reported honestly.
- Verified on `0.2.1-rc.2`: `deepseek-account/deepseek-flash` reports
  `["text","image"]`; harness review returned `VERDICT: GOOD` with the OpenRouter key
  unconfigured, and the design agent described an attached preview correctly.

### Changed — host runtime

- Design-agent chat now uses `ctx.subagents.startActivation({ provider, label, request,
  signal, delivery })` with `delivery: 'caller'`, `cwd` set to the design system and
  `maxDepth: 1` (the child is depth 1; 1 lets it run and blocks grandchildren). The persona is prepended to the prompt; the removed `persona` request
  field is gone.
- Session identity reads `exec.agent.id` (and `ctx.agents.list()` for liveness). The
  removed host `sessions` service is no longer used.
- The OpenRouter fallback uses Node's built-in `fetch` instead of `curl` and temporary
  request/response files. The API key travels only in the request header.
- ZIP export uses a built-in store-only ZIP writer; binary writes/deletes use a small
  Node helper through the subprocess seam; reveal opens the OS file manager
  (`open -R`, Explorer, `xdg-open`). No `sh`, `curl`, `zip`, `base64` or
  `screencapture` dependency remains.
- Path comparisons are normalized for Windows (`\` vs `/`), so freshness stamps and
  live activity now work on Windows.
- `temp_design_folder/` is created automatically on first use.
- Prompt preview URL is derived from `webServer.getOrigin()` instead of a hardcoded
  `127.0.0.1:3080`.
- Auto-delete config is now actually loaded (`autoDeleteWithSession`), so the sweep
  setting survives restarts.
- The leaked 12-minute agent-run race timer is cleared when the run settles.
- `fs/observed`, the prompt section, and the tool registration are owned by
  `ctx.effect`, so HMR/unload disposes them.

### Changed — client runtime

- `dsh.client.inject` now lists real current packages
  (`dsh-client-ui-conversation`, `dsh-client-ui-settings`, `dsh-client-ui-session`,
  `dsh-client-locale`) and sets `immediately: true`; the removed
  `@deepseek-ai/dsh-client-runtime` entry is gone.
- `conversation.view` uses the standard `props.sessionId`; the obsolete slot
  `inject` face and the conditional `useSession()` hook call were removed.
- “Ask DeepSeek” sends through `sessions.binding(id).session.prompt(..., 'queue')`
  instead of the removed `conversation.send` path, and now passes `verifyAfter` +
  `sessionId` so the post-edit design-agent verification is actually armed.
- The style tag is mounted and disposed by `apply()` instead of the lazy factory.
- Primary tab/section labels are localized through the client locale service.
- Removed the buggy **📸 Shot** screenshot-capture UI and its host API.

### Removed

- `lib` screenshot functions (`captureScreenRegion`, `screenshotSystem`,
  `studio.screenshot`).
- The unused `codingModel` setting (the design agent uses the harness default model).
- The legacy `dynamic/` prototype (reference-only code that could not survive restart).

### Compatibility

- Requires DSH `>=0.2.0-rc.2 <0.3.0` (tested on `0.2.1-rc.2`) and Node >= 22.
- Zero runtime dependencies; no install-time build step.

## 1.2.3 — earlier

- Design Studio tab, live preview, element picker, design agent, freshness stamps,
  vision review, identity presets, and the two-agent apply flow. See the git history
  for the 1.x changes.
