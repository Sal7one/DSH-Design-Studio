# Optional QaLens integration for Design Studio

This guide is for a developer or agent who **wants** to connect an Android
Compose app to Design Studio through QaLens. It is not a prerequisite for
Design Studio's web mockups, Appium target, or Compose Desktop target. The
Design Studio plugin does not install the QaLens SDK, change an app, or bundle
a QaLens workbench or compiler. The host team chooses whether to use them.

The QaLens companion in this development version is experimental. Verify that
the installed Design Studio package actually includes it; an older npm release
may not. A repository checkout, a locally linked plugin, an npm release, a
QaLens SDK checkout, a Maven artifact, and an installed APK are different
things. Record their exact versions or Git revisions rather than assuming they
match.

## Install Design Studio

For an isolated demo of this checkout on DSH `0.4.0-rc.1`, run
`bash scripts/preview-dsh.sh --demo` with Node and the DSH CLI available.
Set `DSH_CLI` to choose the executable. The script uses a separate home,
workspace and web profile under `~/.dsh-studio-preview` and downloads the
official mock provider. Send a first message to show the conversation tabs.
Press Control+C to stop. Omit `--demo` for a separate live profile with your
own provider. The plugin also supports DSH `0.4.0-alpha.3` and the compatible
0.3 line. The preview script specifically targets RC.1.

If Design Studio is already installed, do not install it again. Otherwise use
its [installation instructions](../README.md#quick-start) and the host's
approved DSH profile. The documented registry command has this form:

```sh
dsh plugin --profile desktop add @sal7one/dsh-design-studio
```

Check the installed package version and the README for compatible Node/DSH
versions. Do not assume a published version contains the experimental companion.
For development or evaluation, the documented local-link install can instead
point to a reviewed checkout containing these changes. Reload the plugin and
refresh the client after installing or changing it; avoid interrupting an active
team session. Enabling the companion is a separate setting below.

For a reviewed local checkout, use the team's development profile. Replace the
absolute path and profile name as needed. If you changed client sources, run
`npm run build:client` in that checkout before linking.

```sh
dsh plugin --profile desktop add "link:/absolute/path/to/DSH-Design-Studio"
```

Reload the plugin and refresh the client. The plugin registers its bundled
`qalens-integration` skill in DSH. Other harnesses can use the standalone
QaLens workbench, a copied edit prompt or the workbench's optional MCP server.
Each harness manages its own tool permissions and model access.

## What is optional

| Piece | Needed for | Independent choice |
| --- | --- | --- |
| Design Studio plugin | Web design and optional App surfaces | No QaLens SDK or Python is required for the web editor. |
| QaLens companion setting | Inspecting an approved app from Studio and preparing reviewed tasks | Off by default. Enable only when wanted; this changes no Android dependencies. |
| QaLens Android SDK | Inspecting a host's Compose UI through QaLens | Install only in an approved QA/debug host variant. |
| QaLens Python workbench | The separate local phone/PC inspector | Start separately, or explicitly start the configured sidecar. |
| Auto-tag compiler/source map | Experimental source references for supported Compose calls | Not required for normal QaLens selection; no automatic installation. |
| DeepseekHarness Android app source link | Separate on-device harness-to-QaLens integration | Not needed for the Design Studio desktop companion. |

Enabling the desktop companion is not consent to instrument an Android app or
share its data with an LLM. Obtain the host team's choice for SDK installation,
QA variants, privacy and optional evidence sources. The app can instead remain
unchanged and use its existing tools, including Appium where available.

## Before changing the host

Read the host's own agent instructions and inspect its actual `settings.gradle`,
version catalog, app and library modules, build types, flavors, application IDs,
`Application`, AndroidX Startup policy, Compose roots, navigation and DI owners.
Determine which variants ship and which QA variants are allowed to capture data.
Check the host's JDK, Gradle, AGP, Kotlin and Compose versions against the
**specific QaLens revision** being evaluated. The SDK's tested baseline is not a
general compatibility promise. Do not upgrade the host's toolchain or change its
network-security policy just to make the sample compile.

For the evaluated SDK's detailed public APIs and runtime limits, use its own
[integration guide](https://github.com/Sal7one/QaLense/blob/c5bb869/integration.md),
[agent integration runbook](https://github.com/Sal7one/QaLense/blob/c5bb869/docs/AI_INTEGRATION.md),
and [OSS integration contracts](https://github.com/Sal7one/QaLense/blob/c5bb869/docs/OSS_INTEGRATIONS.md).
They are revision-specific examples; inspect the actual version's APIs, build
configuration and release notes before use.

## Choose and verify an SDK distribution

`com.qalens` coordinates in a build file do **not** prove an artifact is
published on Maven Central or available to a company. Select one verified source:

1. **Composite build:** use a pinned, complete QaLens checkout with Gradle
   `includeBuild(...)`, subject to the host's dependency and plugin policies.
2. **Maven Local:** the SDK owner may publish a unique preview version to
   `mavenLocal()` for a single developer. Verify the artifact and exact version;
   avoid replacing different binaries under the same version. This is not a team
   distribution channel or a public release.
3. **Internal Maven repository:** have the owner publish a versioned artifact or
   verified internal repository bundle and configure the approved repository.
   Pin the same evaluated version across modules and keep credentials out of
   files, logs and agent prompts.

The SDK checkout's `scripts/release_internal.sh --version <unique-version>
--verify` creates its internal Maven bundle when that script exists in the
chosen revision; it does not publish it to the internet. Inspect its effects
before running it: it clears its own generated distribution directory. Avoid
publishing an artifact, changing organization repositories, or overwriting an
existing version unless requested.

For a simple app whose only variants are `debug` and `release`, this is the
**shape** of a Kotlin DSL dependency split. Replace the placeholder with an
artifact version that has actually been distributed to the chosen repository:

```kotlin
val qaLensVersion = "<verified-version>"

dependencies {
    debugImplementation("com.qalens:qalens-compose:$qaLensVersion")
    releaseImplementation("com.qalens:qalens-noop:$qaLensVersion")
}
```

This example assumes shared source calls QaLens in both variants, so release
needs the no-op facade to compile. If integration code is restricted to QA
source sets and shipping variants do not import QaLens, a release dependency is
not inherently required. Never add both active and no-op artifacts to the same
variant; they have overlapping APIs. A release-built AAR of an **active**
module is still active. A runtime `enabled = false` flag does not remove capture
code or manifest entries from a shipping build.

Real apps often have `qa`, `staging`, multiple flavors or shared feature modules.
Map dependencies to **every** real variant and module that imports the API. Do
not assume `debugImplementation` covers a custom QA build type, or that an app
module dependency flows backward to feature modules. Navigation and replay
artifacts are separate optional choices. The active `qalens-core` model module
may also appear in the no-op graph; compare actual resolved modules, not only
source declarations.

## Preserve host startup and behavior

The normal active SDK uses AndroidX Startup to install its overlay hooks. Adding
an active dependency can therefore activate SDK behavior before
`Application.onCreate()`; this is a substantive host change, even if the desktop
setting is off. Inspect the merged QA manifest and the host's initialization
policy first. Configure identity and agreed privacy in the **existing**
Application; do not replace it, its DI, callbacks, or the app's navigation.

If the team chooses the public Compose wrapper, use one `QaLensRoot` around the
existing root inside its existing theme, preserving insets and the NavHost. Check
the actual artifact's active/no-op APIs and `QaLensRoot` semantics before doing
so. `QaLens.configure` supplies configuration; it is not application-wide
installation. If the host deliberately removes QaLens's own Startup metadata,
the current SDK guide describes `QaLens.install(application)` for explicit
application-wide hooks. Do not remove the whole AndroidX Startup provider; it
may belong to other libraries. A runtime flag set in `Application.onCreate()`
cannot prevent an initializer that has already run.

Keep body capture, gallery copies, unmasked HD video, uploads, SQL/data access,
logs and other evidence paths within the host's explicit policy. The SDK has
its own defaults and optional hooks; inspect them rather than assuming that
installing a debug artifact means no collection. A password mask or text
redaction is not a guarantee that arbitrary screenshots or video are safe.
If the team wants network, Room, DataStore or Chucker hooks, use the SDK's public
contracts with the existing owners and prove actual host behavior separately.
Do not create a second DataStore, swallow network/coroutine errors, change
requests, or assume encrypted data can be decoded without the host's serializer.

## Enable and connect the desktop companion

1. In the installed **Settings → Design Studio**, enable **Enable QaLens
   companion**, then choose **Save changes**. The setting is opt-in and off by
   default. For agents using the tool, the equivalent is
   `design_studio action=config_save patch={"qalens":{"enabled":true}}` only
   when the operator has requested it. Do not silently enable it for all users.
2. Build and install the team's approved QaLens-enabled QA app. Start it on an
   authorized emulator or phone using synthetic/test data. The app must include
   an appropriate active SDK and its usual phone-facing control surface.
3. Start the local workbench from the extracted QaLens Workbench bundle or checkout:

   ```sh
   python3 qalens.py
   ```

   Older checkouts use `python3 tools/local-bridge/server.py --gui`. The new launcher
   uses Python 3.9+ and looks for adb in common SDK folders. Use the printed
   loopback URL. Add `--port 0` for a free port. Do not expose the server to a LAN or tunnel it to other users.
4. In **Design Studio**, set **Target** to **Android app** and create a design.
   Open **Android → Use QaLens**, or choose **Android · QaLens** under **App target**.
   When a workbench answers on `http://127.0.0.1:8765` (its default port) or at
   the URL you attached before, the panel offers **Attach to QaLens at …**; on
   another port, attach its printed URL under **Connection**. The probe only
   reads the workbench's bootstrap endpoint and attaches nothing by itself. A
   workbench you attached is reattached when the panel reopens, including after
   a harness restart, until you press **Disconnect** or disable QaLens in
   settings. For a new target with a paired phone, choose **Use connected app**
   to bind the displayed package and device. Otherwise choose **Scan for QaLens apps**. Select an authorized device and installed app, then **Use this app**;
   no package typing is needed. This scan finds installed apps advertising the
   QaLens Control launcher, not proof that the SDK is currently enabled or the
   app is running. Older or customized SDKs may not appear; enter their package
   manually under **Project settings**. A source project root is optional for
   inspection and drafts but required for source claims; choose the correct
   source root explicitly when needed. A scanned target is bound to its chosen
   device as well as its package, so the same app on another phone cannot be
   mistaken for it; rescan to choose a different device. The device identifier
   stays in the local profile and is not included in the review draft. QaLens
   and Appium store separate targets. If an
   earlier experimental checkout used the shared Appium target, enter the
   QaLens target once again; neither setting changes the other. Select **Open
   QaLens** to continue pairing. The companion accepts `http://127.0.0.1:<port>`;
   use the printed address, without credentials or a path.
5. In QaLens select the phone and installed app, choose **Connect**, and approve
   the request on the phone. Turn on **Link phone & web selection** when choosing
   elements in the workbench. You can also select on the phone or in Studio's
   **Phone inspector**. Return to the app after approval.

Alternatively, the harness process may be started with an absolute
`DSH_QALENS_CHECKOUT` and optional `DSH_QALENS_PYTHON` and
`DSH_QALENS_DATA_DIR` host settings. After enabling the companion, **Start
QaLens** launches that trusted checkout as a sidecar. These are host environment
settings, not fields in a web request; setting them does not enable the
integration. Attaching to an already-running workbench is often easier when a
desktop launcher does not inherit shell environment variables.

## Pick an element and request a change

1. In Studio, choose **Capture masked preview**. This reads the app window and
   visible Compose elements. Use synthetic data because SDK masks may miss
   private pixels. The preview stays local and is excluded from the task text.
2. Hover to outline a target, then click it or filter the element list by tag,
   label, role or action. Selecting opens the inspector on the phone without
   activating the control. Check **Selected element** and its source candidates.
   If the layout changes, refresh and select again. **Auto-refresh** is optional
   and pauses while you hover. For dialogs, full-motion scrcpy or pointer control,
   open the separate QaLens workbench. Use one device input controller at a time.
3. Type a specific change, such as “Increase the space above the balance and
   keep the amount on one line.” Choose the handoff that matches your intent.

| Goal | Action |
| --- | --- |
| Ask for a plan | **Pin selection** for up to eight elements. Open **Review request before sending**, then copy the draft or ask DeepSeek to investigate. Pins describe the screen at capture time. |
| Request a source edit | Choose **Fix in code**, check the exact task and target, then choose **Send reviewed task to DeepSeek**. This queues a request in the main chat. |
| Investigate or test | Choose **Debug this screen**, **Audit this screen** or **Write a UI test** and review before sending. **Load diagnostics** explicitly reads evidence for the panel. |
| Use another harness | Choose **Edit with another agent**, review, then **Copy edit prompt**. Paste into the coding agent for the app workspace. The text includes element geometry and available source candidates. Live MCP access requires separate setup in QaLens. |

The main chat retains normal permissions. A task may ask the agent to read
screenshots, logs or app data, operate the app, edit files or build a QA variant.
A plan request is advisory. Confirm the target and review what your model may
receive. Copying a prompt grants no device access.

To compare two states during the same connection, choose **Set baseline**,
change the UI and **Refresh** on the same screen at the same window size.
Drag the slider to compare the images. **Clear baseline** restores image
selection. This is a manual visual comparison. The preview and baseline
are temporary and can be lost when you leave the panel, hide the window,
disconnect or change targets. After reinstalling, pair again and capture fresh
evidence.

Keep workbench credentials private. The companion holds the desktop session
and connection nonce in memory. The Studio client retains some settings,
drafts and pins across tab changes and reloads in browser session storage.
Drafts and pins belong to one design and conversation. Tags, routes, paths, snippets,
typed values and diagnostic records can contain sensitive data.

Disabling the companion stops a sidecar it owns and detaches an independently
started workbench. Stop the phone inspector separately to end phone access.
Disabling leaves the SDK, app data and previously shared files intact.

## Developer tools for the agent

Save the Android package for your design before using live device operations.
Pass its design slug on every call, for example
`design_studio action=qalens_screen slug=checkout`. A saved device serial also
has to match. The app must be approved on the phone and the workbench attached.
These Studio tools run independently of Appium and the standalone MCP server.

| Action | What the agent gets |
| --- | --- |
| `qalens_selection` | Current linked selection and source claim |
| `qalens_screen`, `qalens_shot`, `qalens_find` | Screen outline with node ids, a masked screenshot, QaLens XPath matches |
| `qalens_act` | Tap, type or scroll one element, then what appeared, disappeared or changed; the step is recorded |
| `qalens_logs`, `qalens_network`, `qalens_data`, `qalens_sql` | Recent logs, network calls (bodies only if the app captures them), decoded app values, read-only SQL |
| `qalens_trace` | Where a visible value appears in responses, app data and logs |
| `qalens_source` | Unverified Kotlin file:line candidates by tag, text literal or string resource |
| `qalens_audit` | Unlabeled actions, touch targets under 48 dp, duplicate tags, untagged actions |
| `qalens_flow`, `qalens_replay`, `qalens_test` | The recorded path, a replay after reinstall, and a Compose UI test or Maestro flow |

Device commands are sent once. A reconnect during an operation can invalidate
the step. Check the screen again before resuming. Review recorded actions
before replaying them. Never type secrets because ordinary input may become
part of a saved flow. After a reinstall, obtain fresh phone approval.

## Source claims and the optional auto-tag experiment

Ordinary QaLens inspection works without the experimental compiler. Test tags,
roles and actions can still be useful when no source map exists. The companion
reads local `qalens.source-map` version 1 files at the supported debug build
output path and compares the source hash. It reports:

- **verified**: a unique visible node source reference matches a map entry and
  the current local source SHA-256. This does not independently prove that the
  installed APK came from that build or that every merged semantic node maps
  one-to-one to source.
- **candidate**: a tag, alias, text literal or resource suggests a location.
  Check the source before editing.
- **ambiguous**: multiple local locations match.
- **stale**: the current local source hash differs from the map.
- **unavailable**: the reference, matching target, map, source or support is
  missing. Do not turn it into a precise location by guessing.

Claim information in a pinned draft is a snapshot from capture time; it is not
revalidated for every pinned element when a request is sent. Re-select and
revalidate against the current screen and source before later work.

The [QaLensMoreInfo source-link guide](https://github.com/Sal7one/QaLensMoreInfo/blob/f57a4d1/docs/DEEPSEEK_SOURCE_LINK.md)
describes a **separate prototype**, a local Maven preview and its exact tested
fixture. That preview version is not a public release. It instruments only a
small configured set of symbols, has no general call-site registry or guaranteed
duplicate detection, and may be incompatible with the host's toolchain.
Existing tags and custom modifiers must be preserved; reused components and
screen-scoped tags can be ambiguous. The generator, its runtime and debug map
must not leak into shipping variants. Node references on supported elements
require a matching source-link-enabled SDK and explicit map exposure; older
binaries may yield only candidates. Do not promise tagging of every Compose
call, stable IDs, or Appium-equivalent coverage.

The Android DeepseekHarness's paired `qalens_snapshot` /
`qalens_source_candidates` tools are a **different integration** from this
Python workbench companion and have separate app installation, pairing and
source-sharing requirements. A desktop selection test does not prove the
Android harness, a local model, or agent reasoning works end to end.

## Verify and report

Use exact tasks and configuration names discovered in the host. Typical
read-only inspection commands are:

```sh
./gradlew :app:dependencies --configuration debugRuntimeClasspath
./gradlew :app:dependencies --configuration releaseRuntimeClasspath
adb devices -l
```

`:app`, `debug` and `release` are examples: enumerate the real application and
feature modules and **every** shipping runtime configuration. A production
gate should reject active QaLens, replay, bridge and experimental auto-tag
runtime/compiler artifacts; require the no-op facade where shared source needs
it. Inspect each production merged manifest and final packaged artifacts for
active QaLens components/permissions and any debug source map. Keep unrelated
host permissions intact. Successful Kotlin compilation alone is not release
isolation.

### Optional picker smoke test

With a disposable QA app already paired, leave a uniquely tagged element
visible. From the Design Studio checkout, substitute the workbench URL,
package, adb serial and tag for your fixture.

```sh
node scripts/check-qalens.mjs http://127.0.0.1:8765 com.qalens.sample emulator-5554 home.total.balance
```

The script captures a masked preview, selects the element on the phone, checks
the linked component and constructs a portable prompt in memory. It uses the
companion client directly. It does not send to chat, invoke a model or test the
installed plugin UI.

### Acceptance checks

1. **Plugin:** with the companion off, verify web/Appium/Compose workflows still
   work and no QaLens sidecar is started. Enable and save; verify only the
   explicitly chosen workbench is attached or started. Disable; verify the
   companion rejects reads and its owned process exits.
2. **Host builds:** build an approved QA variant and every relevant shipping
   variant, run the project's isolation gate and inspect dependency/manifest
   outputs. Report variants and exact artifacts/revisions.
3. **Device:** on a disposable emulator or authorized phone using synthetic data,
   launch the actual QA app, observe the expected overlay without a second one,
   and pair through the real phone-approval UI. Verify a selection, screen/route
   when provided, and source claim or an honest unavailable result. Test
   disconnect, denied approval and reconnect; a server bootstrap is not pairing.
4. **Design Studio**. Pick a tagged element in the masked preview and confirm
   the phone highlights it. Select another in the workbench and check that
   Studio follows. Compare two frames and review a task without sending it.
   Change the selection, device or package and confirm stale tasks cannot be
   sent. Hide the panel and check the preview is discarded.
5. **Host behavior:** verify the existing app navigation, accessibility, window
   behavior, error delivery and startup; test only chosen optional integrations.
   Report what was not tested, device/API level and whether a real model was used.

Troubleshooting: if no phone is listed, check USB debugging/ADB authorization; if
no QaLens app appears, confirm the installed package is the intended QA APK and
has the active SDK; if selection does not update, check phone approval, the
foreground app and **Link phone & web selection**. A denied/expired pairing or
401/403 needs a fresh approved connection, not a copied credential. An absent or
stale source map is not a bridge failure. Use the matching SDK's own PC guide for
version-specific behavior.

## Current security boundary

The companion setting is an opt-in preference, not a security boundary against
untrusted local processes or same-origin preview scripts. The existing Design
Studio Appium integration allows configurable build/install commands and its
local API relies on an Origin/Host boundary that does not isolate same-origin
preview content. Treat the environment and any preview code
as trusted; do not expose the harness to untrusted networks or content. Do not
add or promise an automated Android source-edit/build/install pipeline until
command execution and preview isolation have been addressed. A Gradle wrapper
allowlist alone is not a sandbox: Gradle build scripts and plugins execute code.

## Rollback

Turn off the companion in Settings and save. Disconnect an independently started
workbench and stop the phone inspector separately. Revert only the reviewed host
integration changes if the host team wants the SDK removed, then rebuild the
same QA and production variants and recheck dependency graphs and merged
manifests. Existing exports, recordings, gallery copies and captured data have
their own retention rules; disabling or removing the SDK does not erase them.
Do not delete them without a separate user request.
