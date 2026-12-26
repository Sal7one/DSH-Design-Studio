// @sal7one/dsh-design-studio — persistent Design Studio host for the DSH harness.
//
// What it owns:
//   - the `design_studio` model tool (scaffold/read/write/zip/reveal design systems under
//     design-studio/, identity-preset CRUD + apply, OpenRouter vision review GOOD|POOR)
//   - the /design-studio live-preview HTTP route + same-origin JSON API
//   - a system-prompt section routing operator design briefs into the studio
//
// ZERO RUNTIME DEPENDENCIES on purpose: the tool definition below is a plain
// JSON Schema (the same wire-level shape `dsh-tools` accepts), so this bundle
// imports nothing beyond Node builtins and resolves the same way from npm, a
// git checkout, or a local `link:` install.
//
// Cross-platform note: nothing here shells out. Binary writes and archive
// creation use Node's own `fs`/`zlib` through the subprocess seam, so the
// plugin works on Windows, macOS and Linux without `sh`, `curl`, `zip`,
// `base64` or `screencapture`.

import { randomUUID } from "node:crypto";
import { AsyncLocalStorage } from "node:async_hooks";
import { readFileSync } from "node:fs";
import { dirname, isAbsolute, join } from "node:path";
import { fileURLToPath } from "node:url";
import { STUDIO_DIR, KEY_REF, READ_CAP, IMAGE_CAP, DEVICES, deviceInfo } from "./host/constants.js";
import { toPosix, isSlug, cleanRel, dataUrlToBytes, makeZip, classifyFile } from "./host/util.js";
import { createNodeIo } from "./host/node-io.js";
import { createConfig } from "./host/config.js";
import { createVision } from "./host/vision.js";
import { createPreview } from "./host/preview.js";
import { createPresets } from "./host/presets.js";
import { createAssets } from "./host/assets.js";
import { createHistory } from "./host/history.js";
import { createStyles } from "./host/styles.js";
import { createPages } from "./host/pages.js";
import { createTemplates } from "./host/templates.js";
import { createHotReload } from "./host/hot-reload.js";
import { createAppium } from "./host/appium.js";
import { createQaLensCompanion } from "./host/qalens-companion.js";
import { resolveSourceClaim } from "./host/source-map.js";
import { searchSource } from "./host/source-search.js";
import { createQaLensLive } from "./host/qalens-live.js";

const name = "dsh-design-studio";
// Hard injects make apply() wait until every integration point exists.
// `agents` and `subagents` stay optional reads (ctx.get) because a headless
// composition may not mount delegation; the design-agent chat reports that
// honestly instead of blocking the whole host half.
const inject = ["fs", "subprocess", "webServer", "systemPrompt", "llm", "credentials", "attachments", "tools"];

// Bundled skills are registered as runtime skills in the global layer, so
// Standard, PTC and Creator sessions all see them (Creator mode is not needed).
function readBundledSkill(dir, fallbackName) {
  const file = fileURLToPath(new URL("../skills/" + dir + "/SKILL.md", import.meta.url));
  const raw = readFileSync(file, "utf8");
  const block = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(raw);
  const meta = {};
  if (block) {
    for (const line of block[1].split(/\r?\n/)) {
      const m = /^([A-Za-z][A-Za-z0-9_-]*):\s*(.*)$/.exec(line);
      if (m) meta[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
    }
  }
  const skill = {
    name: meta.name || fallbackName,
    description: meta.description || "Design Studio workflow guidance.",
    source: "bundled",
    content: raw.slice(block ? block[0].length : 0).trim(),
    path: file,
    resourceBase: { kind: "directory", path: dirname(file) },
  };
  if (meta.whenToUse) skill.whenToUse = meta.whenToUse;
  return skill;
}

function apply(ctx) {
  const fs = ctx.fs;
  const subprocess = ctx.subprocess;
  const tools = ctx.get("tools");
  const webServer = ctx.get("webServer");
  const credentials = ctx.get("credentials");
  const llm = ctx.get("llm");
  const attachments = ctx.get("attachments");
  const systemPrompt = ctx.get("systemPrompt");

  const nodeIo = createNodeIo({ subprocess });
  const ensureDir = nodeIo.ensureDir;
  const writeBytes = nodeIo.writeBytes;
  const removePaths = nodeIo.removePaths;
  const revealInFileManager = nodeIo.revealInFileManager;
  const designStore = new AsyncLocalStorage();

  // Some harness file policies allow the agent's workspace tools but route the
  // plugin's fs service through a narrower profile sandbox. Design files must
  // live in the workspace, so use the same Node write seam already used for
  // binary assets as a fallback when the fs service denies a workspace write.
  async function writeTextSafe(target, content) {
    try {
      return await fs.writeText(target, content);
    } catch (err) {
      const msg = String((err && err.message) || err);
      if (!/access denied|workspace-write|eperm|eacces/i.test(msg)) throw err;
      const scoped = designStore.getStore();
      if (!scoped || !scoped.root) throw err;
      const abs = fs.processPath(target);
      const rootPosix = toPosix(scoped.root);
      if (!toPosix(abs).startsWith(rootPosix + "/")) throw err;
      await ensureDir(dirname(abs));
      await writeBytes(abs, Buffer.from(String(content), "utf8"));
      return { operation: "write", version: "node-" + Date.now() };
    }
  }

  const designFs = new Proxy(fs, {
    get(target, prop) {
      if (prop === "writeText") return writeTextSafe;
      const value = target[prop];
      return typeof value === "function" ? value.bind(target) : value;
    },
  });

  let globalTarget = null;
  let globalReady = null;
  let globalRootAbs = null;
  let globalRootPosix = null;

  async function globalRoot() {
    if (globalTarget === null) {
      globalTarget = await fs.resolve(STUDIO_DIR);
      globalRootAbs = fs.processPath(globalTarget);
      globalRootPosix = toPosix(globalRootAbs);
    }
    if (globalReady === null) globalReady = ensureDir(globalRootAbs);
    await globalReady;
    return globalTarget;
  }

  async function globalRootPath() {
    return fs.processPath(await globalRoot());
  }

  // Design files live in the workspace; the profile-global root is retained for
  // config, presets, the registry and legacy designs made before this change.
  async function rootPath() {
    const scoped = designStore.getStore();
    return scoped && scoped.root ? scoped.root : await globalRootPath();
  }

  function withDesignRoot(root, fn) {
    return designStore.run({ root }, fn);
  }

  const REGISTRY_REL = "_studio/design-registry.json";
  const designRoots = new Map();

  async function refreshDesignRoots() {
    const roots = new Map();
    try {
      const registry = await loadRegistry();
      for (const [slug, entry] of Object.entries(registry)) {
        if (isSlug(slug) && entry && typeof entry.root === "string" && entry.root) roots.set(slug, toPosix(entry.root));
      }
    } catch (_) {}
    try {
      const entries = await fs.listDir(await globalRoot());
      for (const e of entries) {
        if (e.type !== "directory" || e.name === "_zips" || e.name === "_presets" || e.name === "_studio" || e.name.startsWith(".")) continue;
        if (!roots.has(e.name)) roots.set(e.name, globalRootPosix);
      }
    } catch (_) {}
    designRoots.clear();
    for (const [slug, root] of roots) designRoots.set(slug, root);
  }

  async function loadRegistry() {
    const raw = await readJson(REGISTRY_REL);
    return raw && typeof raw.designs === "object" ? raw.designs : {};
  }

  async function saveRegistry(designs) {
    await writeJson(REGISTRY_REL, { designs });
  }

  async function workspaceDesignRoot(sessionId) {
    const cwd = sessionCwd(sessionId);
    if (!cwd) return await globalRootPath();
    return fs.processPath(await fs.resolve("design-studio", { cwd }));
  }

  async function designRootForSlug(slug) {
    if (!isSlug(slug)) throw new Error("invalid slug: " + String(slug));
    const registry = await loadRegistry();
    const registered = registry[slug];
    if (registered && typeof registered.root === "string" && registered.root) return registered.root;
    // Legacy designs made before workspace-local storage remain readable.
    const legacy = await fs.resolve(slug, { cwd: await globalRootPath() });
    if (await fs.stat(legacy)) return await globalRootPath();
    throw new Error("unknown design system: " + slug);
  }

  async function withDesignBySlug(slug, fn) {
    return withDesignRoot(await designRootForSlug(slug), fn);
  }

  async function registerDesign(slug, root, sessionId) {
    const designs = await loadRegistry();
    designs[slug] = { root, sessionId: sessionId ? String(sessionId) : null, createdAt: new Date().toISOString() };
    await saveRegistry(designs);
    await refreshDesignRoots().catch(function () {});
  }

  async function unregisterDesign(slug) {
    const designs = await loadRegistry();
    if (designs[slug]) {
      delete designs[slug];
      await saveRegistry(designs);
    }
    await refreshDesignRoots().catch(function () {});
  }


  async function resolveSystem(slug) {
    if (!isSlug(slug)) throw new Error("invalid slug: " + String(slug));
    return await fs.resolve(slug, { cwd: await rootPath() });
  }

  async function resolveInSystem(slug, rel) {
    const r = cleanRel(rel);
    if (r === null) throw new Error("invalid path: " + String(rel));
    const sys = await resolveSystem(slug);
    const target = await fs.resolve(r, { cwd: fs.processPath(sys) });
    if (!fs.contains(sys, target)) throw new Error("path escapes the design system");
    return target;
  }

  // The harness `fs` service has no binary-write or mkdir operation, and no
  // POSIX shell can be assumed (Windows has neither `sh` nor `base64`).
  // These helpers run a tiny script with the harness's own Node executable:
  // one stable seam for mkdir, binary writes and recursive delete.

  let nodeExec = null;




  async function writeJson(rel, value) {
    // Global config/presets/registry stay in the profile; design-local metadata
    // uses writeDesignJson with the workspace design root.
    const t = await fs.resolve(rel, { cwd: await globalRootPath() });
    await fs.writeText(t, JSON.stringify(value, null, 2));
  }

  async function readJson(rel) {
    const t = await fs.resolve(rel, { cwd: await globalRootPath() });
    const info = await fs.stat(t);
    if (!info) return null;
    try {
      return JSON.parse(await fs.readText(t));
    } catch (_) {
      return null;
    }
  }

  async function writeDesignJson(rel, value) {
    const t = await fs.resolve(rel, { cwd: await rootPath() });
    await writeTextSafe(t, JSON.stringify(value, null, 2));
  }

  async function readDesignJson(rel) {
    const t = await fs.resolve(rel, { cwd: await rootPath() });
    const info = await fs.stat(t);
    if (!info) return null;
    try {
      return JSON.parse(await fs.readText(t));
    } catch (_) {
      return null;
    }
  }


  // ---------- domain modules ----------
  const config = createConfig({ ctx, credentials, llm, readJson, writeJson });
  const { loadConfig, saveConfig, keyInfo, resolveKey, harnessRouteAvailable, harnessVisionInfo, invalidateVisionCache } = config;

  // Optional Compose Desktop target: a live MCP session against Compose Hot
  // Reload. It is lazily started (only an app_* action touches Gradle) and
  // stores captures in the profile, never in the design or app folders.
  const hotReload = createHotReload({ fs, subprocess, rootPath: globalRootPath, loadConfig, writeBytes, ensureDir });
  ctx.effect(() => () => { hotReload.stop().catch(function () {}); });

  const vision = createVision({ fs, llm, attachments, resolveInSystem, writeJson, loadConfig, resolveKey, harnessVisionInfo });
  const { visionReview, describeAttachedImages, loadMentionedImages } = vision;

  const preview = createPreview({
    fs: designFs,
    webServer,
    resolveSystem,
    rootPath,
    ensureDir,
    removePaths,
    findBrowser: nodeIo.findBrowser,
    runBrowserScreenshot: nodeIo.runBrowserScreenshot,
    loadConfig,
    deviceOf: deviceForSlug,
  });
  const { capturePreviewToSystem } = preview;

  const presets = createPresets({ fs: designFs, resolveSystem, rootPath: globalRootPath, readJson, writeJson, writeBytes, removePaths, bumpDesignStamp });
  const { listPresets, savePreset, deletePreset, applyPreset } = presets;

  const assets = createAssets({ fs: designFs, rootPath, resolveSystem, readJson: readDesignJson, writeJson: writeDesignJson, writeBytes, removePaths, bumpDesignStamp });
  const { list: listAssets, upload: uploadAsset, uploadFromPath: uploadAssetFromPath, remove: deleteAsset } = assets;

  const history = createHistory({ fs: designFs, rootPath, resolveSystem, readJson: readDesignJson, writeJson: writeDesignJson, writeBytes, removePaths, bumpDesignStamp });
  const { list: listHistory, capture: captureHistory, restore: restoreHistory, undo: undoHistory } = history;

  // Android target: an Appium session owned by this design project.
  const appium = createAppium({ fs, rootPath: globalRootPath, readJson, writeJson, designFs, resolveSystem, writeBytes, ensureDir, bumpDesignStamp, captureHistory, attachments, subprocess });
  ctx.effect(() => () => { appium.disconnect().catch(function () {}); });

  const qalens = createQaLensCompanion();
  const qalensLive = createQaLensLive({ companion: qalens, loadTarget: loadQaLensTarget, readJson, writeJson, ensureDir, globalRootPath, join });
  ctx.effect(() => () => { qalens.stop().catch(function () {}); });
  let claimCache = null;
  let qalensGateRevision = 0;
  let qalensDisabling = 0;
  let settingsWrites = Promise.resolve();
  const targetEpochs = new Map();
  const targetOperations = new Map();

  function withTargetOperation(slug, operation) {
    const task = (targetOperations.get(slug) || Promise.resolve()).then(operation);
    const tail = task.catch(() => {});
    targetOperations.set(slug, tail);
    tail.finally(() => { if (targetOperations.get(slug) === tail) targetOperations.delete(slug); });
    return task;
  }

  async function withQaLensEnabled(operation) {
    const revision = qalensGateRevision;
    if (qalensDisabling) throw new Error("QaLens is being disabled.");
    const cfg = await loadConfig();
    if (qalensDisabling || revision !== qalensGateRevision || !cfg.qalens.enabled) {
      throw new Error("QaLens is disabled. Enable the companion in Design Studio settings first.");
    }
    const result = await operation();
    if (qalensDisabling || revision !== qalensGateRevision) throw new Error("QaLens was disabled while the request was running.");
    return result;
  }

  function saveStudioConfig(patch) {
    const disabling = patch?.qalens?.enabled === false;
    if (disabling) { qalensDisabling++; qalensGateRevision++; }
    const task = settingsWrites.then(async () => {
      if (disabling) { await qalens.stop(); claimCache = null; }
      return await saveConfig(patch);
    });
    settingsWrites = task.catch(() => {});
    return task.finally(() => { if (disabling) qalensDisabling--; });
  }

  function qalensTargetPath(slug) {
    if (!isSlug(slug)) throw new Error("invalid design slug");
    return "_studio/qalens/" + slug + ".json";
  }
  async function loadQaLensTarget(slug) {
    const stored = await readJson(qalensTargetPath(slug));
    return {
      package: typeof stored?.package === "string" ? stored.package : "",
      projectRoot: typeof stored?.projectRoot === "string" ? stored.projectRoot : "",
      ...(typeof stored?.serial === "string" && stored.serial ? { serial: stored.serial } : {}),
    };
  }
  async function saveQaLensTarget(slug, packageName, projectRoot, serial, epoch) {
    const path = qalensTargetPath(slug);
    if (packageName && !/^[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)+$/.test(packageName)) throw new Error("Enter an Android package name, such as com.example.app.");
    if (packageName.length > 255 || projectRoot.length > 4096 || /[\0\r\n]/.test(projectRoot)) throw new Error("Invalid project settings.");
    if (projectRoot && !isAbsolute(projectRoot)) throw new Error("Project root must be an absolute path.");
    if (serial && !/^[A-Za-z0-9_.:\[\]-]{1,128}$/.test(serial)) throw new Error("Choose a valid device.");
    return withTargetOperation(slug, async () => {
      if (epoch !== (targetEpochs.get(slug) || 0) || !(await fs.stat(await resolveSystem(slug)))) {
        throw new Error("Design changed while saving the QaLens target; reopen it and try again.");
      }
      await ensureDir(join(await globalRootPath(), "_studio", "qalens"));
      const target = { package: packageName, projectRoot, ...(serial ? { serial } : {}) };
      await writeJson(path, target);
      return target;
    });
  }

  async function qalensSelection(slug, { fresh = false } = {}) {
    const companion = await qalens.poll({ force: fresh });
    const target = await loadQaLensTarget(slug);
    const content = companion.component && companion.component.content;
    const component = content && content.component;
    if (!component || !companion.connected || companion.error) {
      claimCache = null;
      return { companion, target, claim: null, mismatch: "" };
    }
    const expected = target.package;
    const actual = content.package;
    if (!expected || !actual || expected !== actual) {
      claimCache = null;
      const mismatch = expected && actual ? `Connected to ${actual}; this project expects ${expected}.` : "Bind the Android project's package before mapping a selection to source.";
      return { companion, target, mismatch, claim: { state: "unavailable", reason: "The selected app is not confirmed as this project's target.", candidates: [] } };
    }
    if (target.serial && (!companion.connectedTarget || companion.connectedTarget.serial !== target.serial)) {
      claimCache = null;
      const mismatch = `Connect ${target.serial} in QaLens to inspect this project's selected app.`;
      return { companion, target, mismatch, claim: { state: "unavailable", reason: "The selected device is not connected.", candidates: [] } };
    }
    const sourceRef = companion.selection && companion.selection.sourceRef;
    const tag = component.tag;
    const key = JSON.stringify([slug, target.projectRoot, target.serial || "", expected, actual, sourceRef, tag, component.text || null, component.description || null, component.value || null]);
    if (fresh || !claimCache || claimCache.key !== key || Date.now() - claimCache.at > 5000) {
      let claim = await resolveSourceClaim({ projectRoot: target.projectRoot, sourceRef, tag });
      // Most nodes carry no tag: fall back to their visible text, string resources and descriptions.
      if (claim.state === "unavailable" && !sourceRef && target.projectRoot) {
        const words = [...(Array.isArray(component.text) ? component.text : []), ...(typeof component.value === "string" ? [component.value] : [])];
        const found = await searchSource(target.projectRoot, { tag, texts: words, descriptions: Array.isArray(component.description) ? component.description : [] }).catch(() => null);
        if (found && found.candidates.length) {
          claim = { state: found.candidates.length === 1 ? "candidate" : "ambiguous",
            reason: "Matched by " + found.candidates[0].origin.replace("-", " ") + " \"" + String(found.candidates[0].match).slice(0, 80) + "\"; a search match, not proof. Verify before editing.",
            candidates: found.candidates.map(({ file, line, symbol, origin, snippet }) => ({ file, line, symbol, origin, status: "unverified", snippet })) };
        }
      }
      const currentTarget = await loadQaLensTarget(slug);
      if (currentTarget.package !== target.package || currentTarget.projectRoot !== target.projectRoot || currentTarget.serial !== target.serial) {
        return { companion: qalens.status(), target: currentTarget, claim: null, mismatch: "Project target changed; refreshing source claim." };
      }
      const latest = qalens.status();
      if (!latest.connected || latest.error || latest.connectionRevision !== companion.connectionRevision || latest.component !== companion.component || latest.selection !== companion.selection) {
        return { companion: latest, target, claim: null, mismatch: "Selection changed; refreshing source claim." };
      }
      claimCache = { key, at: Date.now(), claim };
    }
    return { companion, target, claim: claimCache.claim, mismatch: "" };
  }

  const pages = createPages({ fs: designFs, resolveSystem, readDesignJson, writeDesignJson, writeTextSafe, removePaths, bumpDesignStamp, deviceOf: deviceForSlug });
  // Shipped template kit (package files, read with node:fs): a manifest plus a
  // ready mockup, a palette, a sprite sheet and a prompt pack per template.
  const templates = createTemplates();
  const { list: listPages, create: createPage, rename: renamePage, remove: removePage, ensureTokenLink, tokenRel: pageTokenRel } = pages;

  const styles = createStyles({ fs: designFs, rootPath: globalRootPath, resolveSystem, readJson, writeJson, removePaths, bumpDesignStamp });
  const { list: listStyles, apply: applyStyle, save: saveStyle, remove: deleteStyle, styleVars } = styles;

  // ---------- per-system metadata: which conversation owns each design system ----------
  async function systemsMeta() {
    const parsed = await readJson("_studio/systems.json");
    return parsed && typeof parsed.systems === "object" ? parsed.systems : {};
  }

  async function systemsMetaSave(meta) {
    await writeJson("_studio/systems.json", { systems: meta });
  }

  // The small-screen target a design was created for (null for web designs).
  // Declared as a function so it is hoisted for the preview module below.
  async function deviceForSlug(slug) {
    if (!isSlug(slug)) return null;
    const meta = await systemsMeta();
    return meta[slug] && meta[slug].device ? deviceInfo(meta[slug].device) : null;
  }

  // ---------- design target ----------
  // A design's target decides where it is verified: a 466 panel (Screen
  // viewport), an Android app (Appium screen mirror), a Compose Desktop app, or
  // a plain web design. The App tab is no longer a permanent tab; it exists
  // only for a design whose target is an app.
  const TARGET_KINDS = ["web", "device", "android", "compose"];

  function applyiumCapabilities(cfg) {
    const caps = (cfg && cfg.capabilities) || {};
    return {
      package: String(caps.appPackage || caps["appium:appPackage"] || ""),
      activity: String(caps.appActivity || caps["appium:appActivity"] || ""),
      url: String((cfg && cfg.url) || ""),
    };
  }

  async function appiumBinding(slug) {
    const bound = await readJson("_studio/appium/" + slug + ".json").catch(function () { return null; });
    const caps = applyiumCapabilities(bound);
    return caps.package ? caps : null;
  }

  async function designTarget(slug, sysMeta) {
    const meta = sysMeta || {};
    // An explicit target always wins. Without one, fall back to the legacy
    // device field and then to a bound Appium app, so designs made before
    // targets existed do not silently lose their App view.
    const explicit = TARGET_KINDS.includes(meta.targetKind) ? meta.targetKind : null;
    if (explicit === "device") return { kind: "device", device: meta.device ? deviceInfo(meta.device) : null, app: null };
    if (explicit === "android" || explicit === "compose") {
      return { kind: explicit, device: null, app: explicit === "android" ? await appiumBinding(slug) : null };
    }
    if (explicit === "web") return { kind: "web", device: null, app: null };
    if (meta.device) return { kind: "device", device: deviceInfo(meta.device), app: null };
    const binding = await appiumBinding(slug);
    if (binding) return { kind: "android", device: null, app: binding };
    return { kind: "web", device: null, app: null };
  }

  async function targetSet(slug, target, deviceId) {
    if (!isSlug(slug)) throw new Error("invalid slug: " + String(slug));
    const kind = String(target || "web");
    if (!TARGET_KINDS.includes(kind)) throw new Error("target must be one of " + TARGET_KINDS.join("|"));
    const sys = await resolveSystem(slug);
    if (!(await fs.stat(sys))) throw new Error("unknown design system: " + slug);
    const meta = await systemsMeta();
    const entry = meta[slug] || { sessionId: null, createdAt: new Date().toISOString() };
    if (kind === "device") {
      const device = deviceInfo(String(deviceId || "esp32-466"));
      if (!device) throw new Error("unknown device target: " + String(deviceId));
      entry.device = device.id;
    } else {
      entry.device = null;
    }
    entry.targetKind = kind;
    entry.appTarget = kind === "android" || kind === "compose" ? kind : null;

    meta[slug] = entry;
    await systemsMetaSave(meta);
    await bumpDesignStamp(slug).catch(function () {});
    return await designTarget(slug, entry);
  }


  // A frozen design is a read-only handoff point. The freeze record lives outside
  // the design files so zip/snapshot/history stay clean; list/all expose it so
  // every agent can see that the mockup is no longer the edit target.
  const FREEZE_DIR = "_studio/freeze";

  async function freezePath(slug) {
    return await fs.resolve(FREEZE_DIR + "/" + slug + ".json", { cwd: await rootPath() });
  }

  function sessionCwd(sessionId) {
    try {
      const agents = ctx.get("agents");
      if (!agents || typeof agents.get !== "function" || !sessionId) return null;
      const raw = String(sessionId);
      const candidates = raw.startsWith("session-") ? [raw] : [raw, "session-" + raw];
      for (const id of candidates) {
        let agent = null;
        try { agent = agents.get(id); } catch (_) {}
        const cwd = agent && agent.session && agent.session.header && agent.session.header.cwd;
        if (typeof cwd === "string" && cwd) return cwd;
      }
    } catch (_) {}
    return null;
  }

  async function readFreeze(slug) {
    if (!isSlug(slug)) return null;
    const raw = await readDesignJson(FREEZE_DIR + "/" + slug + ".json");
    return raw && raw.frozen === true ? raw : null;
  }

  function freezeMessage(slug, action, freeze) {
    const target = freeze && freeze.implementation
      ? " Implementation target: " + freeze.implementation + "."
      : " No implementation target was recorded.";
    return "DESIGN FROZEN: " + slug + " is a read-only handoff; " + action +
      " is blocked. Do not edit the mockup. Work in the implementation target instead." +
      target + " If the design itself must change, the operator must thaw it explicitly.";
  }

  async function assertWritable(slug, action) {
    const freeze = await readFreeze(slug);
    if (freeze) throw new Error(freezeMessage(slug, action || "this write", freeze));
  }

  async function freezeSystem(slug, implementation, note, sessionId) {
    if (!isSlug(slug)) throw new Error("invalid slug: " + String(slug));
    const sys = await resolveSystem(slug);
    if (!(await fs.stat(sys))) throw new Error("unknown design system: " + slug);
    const existing = await readFreeze(slug);
    if (existing) return Object.assign({}, existing, { alreadyFrozen: true });
    const target = String(implementation || "").trim() || sessionCwd(sessionId) || process.cwd();
    const at = new Date().toISOString();
    const final = await captureHistory(slug, "freeze").catch(function () { return null; });
    let zip = null;
    try { zip = await zipSystem(slug); } catch (_) {}
    const meta = await systemsMeta();
    const stamp = meta[slug] && meta[slug].stamp ? meta[slug].stamp : null;
    const record = {
      schema: 1,
      slug,
      frozen: true,
      at,
      stamp: stamp ? { hash: String(stamp.hash || ""), at: String(stamp.at || "") } : null,
      finalSnapshot: final && final.snapshot ? final.snapshot.id : null,
      implementation: target.slice(0, 1000),
      note: String(note || "").trim().slice(0, 2000),
    };
    await writeDesignJson(FREEZE_DIR + "/" + slug + ".json", record);
    return Object.assign({}, record, { zip: zip ? zip.zip : null });
  }

  async function projectInfo(sessionId) {
    const cwd = sessionCwd(sessionId) || process.cwd();
    const options = [{ label: "This project", path: cwd }];
    const seen = new Set([toPosix(cwd).toLowerCase()]);
    const addOption = (label, target) => {
      const value = typeof target === "string" ? target.trim() : "";
      const key = toPosix(value).toLowerCase();
      if (!value || seen.has(key)) return;
      seen.add(key);
      options.push({ label, path: value });
    };
    // Other live DeepSeek conversations: their project cwds are valid handoff
    // targets even when this design has never been frozen there.
    try {
      const agents = ctx.get("agents");
      if (agents && typeof agents.list === "function") {
        for (const agent of agents.list()) {
          const project = agent && agent.session && agent.session.header && agent.session.header.cwd;
          if (typeof project !== "string" || !project) continue;
          if (/[\\/]design-studio([\\/]|$)/i.test(project)) continue;
          addOption("Open chat · " + project, project);
        }
      }
    } catch (_) {}
    // Other workspace projects that already contain Design Studio designs.
    try {
      const candidates = await designCandidates();
      const legacyRoot = toPosix(await globalRootPath());
      for (const [, root] of candidates) {
        if (!root || toPosix(root) === legacyRoot) continue;
        const workspace = /[\\/]design-studio$/i.test(root) ? dirname(root) : root;
        addOption("Designs · " + workspace, workspace);
      }
    } catch (_) {}
    // Recent freeze targets remain useful when the source chat is gone.
    try {
      const candidates = await designCandidates();
      for (const [slug, root] of candidates) {
        const record = await withDesignRoot(root, () => readFreeze(slug)).catch(function () { return null; });
        const target = record && typeof record.implementation === "string" ? record.implementation.trim() : "";
        if (!target) continue;
        addOption("Recent freeze · " + slug, target);
      }
    } catch (_) {}
    return { defaultPath: cwd, options };
  }

  async function unfreezeSystem(slug, confirmation) {
    if (!isSlug(slug)) throw new Error("invalid slug: " + String(slug));
    if (confirmation !== true) throw new Error("unfreeze requires confirm:true");
    const sys = await resolveSystem(slug);
    if (!(await fs.stat(sys))) throw new Error("unknown design system: " + slug);
    const freeze = await readFreeze(slug);
    if (!freeze) return { slug, frozen: false, alreadyThawed: true };
    const thawedAt = new Date().toISOString();
    await writeDesignJson(FREEZE_DIR + "/" + slug + ".json", Object.assign({}, freeze, {
      frozen: false,
      thawedAt,
    }));
    return { slug, frozen: false, thawedAt, implementation: freeze.implementation || "" };
  }

  // ---------- design stamp (freshness for the coding agent) ----------
  // Every write inside a design system bumps a random hash + ISO modified
  // date stored in the system meta (no history — latest status only). Both
  // agents see it through design_studio list/agent contexts, so the coding
  // agent can compare its remembered hash with the latest one.
  const stampLocks = new Map();

  function designSlugFor(absPath) {
    if (typeof absPath !== "string") return null;
    const p = toPosix(absPath);
    for (const [slug, root] of designRoots) {
      if (p === root || p.startsWith(root + "/")) {
        const rel = p.slice(root.length).replace(/^\/+/, "");
        const first = rel.split("/")[0];
        if (first && !first.startsWith("_") && first === slug) return slug;
        if (first && !first.startsWith("_") && isSlug(first)) return first;
      }
    }
    if (globalRootPosix === null) return null;
    const prefix = globalRootPosix + "/";
    if (!p.startsWith(prefix)) return null;
    const seg = p.slice(prefix.length).split("/")[0];
    if (!seg || seg.startsWith("_") || !isSlug(seg)) return null;
    return seg;
  }

  async function bumpDesignStamp(slug) {
    const prev = stampLocks.get(slug) || Promise.resolve();
    const next = prev.then(async () => {
      const meta = await systemsMeta();
      const m = meta[slug] || {};
      m.stamp = { hash: randomUUID(), at: new Date().toISOString() };
      meta[slug] = m;
      await systemsMetaSave(meta);
      scheduleHistoryCapture(slug);
    });
    stampLocks.set(slug, next.catch(function () {}));
    return next;
  }

  // Write intent waterfalls fire before every fs.writeText/editText from ANY
  // editor (coding-agent tools, the design agent, the operator) — the
  // bulletproof change detector. We only bump; we never block the write.
  // Freshness detector: the harness read/write/edit tools emit 'fs/observed'
  // with the file's version after every access. A version that differs from
  // the last one we saw for that path means the file changed — no matter who
  // edited it (coding-agent tools, the design agent, any session) — so we
  // bump the design stamp. Baselines are seeded from directory-listing
  // versions in listSystems, so first reads never false-bump.
  const seenVersions = new Map(); // absolute path -> version token | "absent"
  const historyTimers = new Map();

  function scheduleHistoryCapture(slug) {
    const prev = historyTimers.get(slug);
    if (prev) clearTimeout(prev);
    historyTimers.set(slug, setTimeout(() => {
      historyTimers.delete(slug);
      designRootForSlug(slug)
        .then((root) => withDesignRoot(root, () => captureHistory(slug, "auto")))
        .catch(function () {});
    }, 2200));
  }

  // ---------- post-edit auto-verification (guaranteed design-agent pass) ----------
  // The "Ask DeepSeek" flow arms this marker. The first REAL design change
  // made by the coding agent (detected above) starts a quiet-period debounce;
  // when the agent's edits settle, the design agent is spawned AUTOMATICALLY
  // as the verifier — no reliance on the coding agent choosing to call it.
  const VERIFY_DEBOUNCE_MS = 4000;
  const VERIFY_MAX_ARM_MS = 15 * 60 * 1000;
  const pendingVerify = new Map(); // slug -> { request, sessionId, timer, maxTimer, settled }

  function armPostEditVerify(slug, request, sessionId) {
    const prev = pendingVerify.get(slug);
    if (prev) {
      if (prev.timer) clearTimeout(prev.timer);
      if (prev.maxTimer) clearTimeout(prev.maxTimer);
    }
    const pend = {
      request: String(request || "").slice(0, 1000),
      sessionId: typeof sessionId === "string" && sessionId ? sessionId : null,
      armedAt: Date.now(),
      settled: false,
      timer: null,
      maxTimer: null,
    };
    pend.maxTimer = setTimeout(() => {
      pendingVerify.delete(slug); // the coding agent never edited — disarm
    }, VERIFY_MAX_ARM_MS);
    pendingVerify.set(slug, pend);
  }

  async function runPostEditVerify(slug) {
    const pend = pendingVerify.get(slug);
    if (!pend || pend.settled) return;
    pendingVerify.delete(slug); // no re-entry: the verifier's own edits must not re-arm
    if (pend.maxTimer) clearTimeout(pend.maxTimer);
    try {
      const verifyMsg =
        "AUTO-VERIFY (studio-triggered after the main coding agent edited this design): the coding agent (DeepSeek) was asked to apply this change: " +
        JSON.stringify(pend.request) +
        ". Verify it: read the current design files, check the edit actually matches the request, run a vision review if an image is involved (design_studio review), and fix only clear deviations yourself. Then reply under 250 words: what you verified and any fix you made (or 'verified OK — no fixes').";
      await withDesignBySlug(slug, () => designAgentChat({ slug, message: verifyMsg, sessionId: pend.sessionId || null }));
    } catch (_) {}
  }

  ctx.effect(() => ctx.on("fs/observed", (target, observation, actor) => {
    if (actor === undefined) return; // actor-less observations record nothing useful
    try {
      const p = fs.processPath(target);
      const slug = designSlugFor(p);
      if (slug === null) return;
      const v = observation && observation.kind === "present" ? observation.version : "absent";
      const last = seenVersions.get(p);
      if (last !== undefined && last !== v) {
        bumpDesignStamp(slug).catch(function () {});
        scheduleHistoryCapture(slug);
        // Armed post-edit verification: a real change just landed. (Re)start
        // the quiet-period debounce so the verifier runs once the editor
        // settles — guaranteed design-agent involvement on the Ask-DeepSeek flow.
        const pend = pendingVerify.get(slug);
        if (pend && !pend.settled) {
          if (pend.timer) clearTimeout(pend.timer);
          pend.timer = setTimeout(() => {
            runPostEditVerify(slug).catch(function () {});
          }, VERIFY_DEBOUNCE_MS);
        }
      }
      seenVersions.set(p, v);
    } catch (_) {}
  }));

  function liveSessionIds() {
    // In the current host, a live session *is* a live Agent. The old host
    // `sessions` service no longer exists, so using it silently disabled
    // orphan detection and auto-sweep.
    const agents = ctx.get("agents");
    try {
      if (agents === undefined || typeof agents.list !== "function") return null;
      const set = new Set();
      for (const a of agents.list()) {
        if (a && a.id) set.add(String(a.id));
      }
      return set;
    } catch (_) {
      return null;
    }
  }

  // Cross-platform recursive delete through the same Node helper seam.

  async function deleteSystem(slug) {
    if (!isSlug(slug)) throw new Error("invalid slug");
    targetEpochs.set(slug, (targetEpochs.get(slug) || 0) + 1);
    return withTargetOperation(slug, async () => {
    try {
      const sys = await resolveSystem(slug);
      if (!(await fs.stat(sys))) throw new Error("unknown design system: " + slug);
      await assertWritable(slug, "delete design system");
      const root = await rootPath();
      const zipT = await fs.resolve("_zips/" + slug + ".zip", { cwd: root });
      const reviewT = await fs.resolve("_studio/reviews/" + slug + ".json", { cwd: root });
      const agentT = await fs.resolve("_studio/agents/" + slug + ".json", { cwd: root });
      const requestT = await fs.resolve("_studio/requests/" + slug + ".json", { cwd: root });
      const freezeT = await freezePath(slug);
      const historyT = await fs.resolve("_studio/history/" + slug, { cwd: root });
      const qalensTargetT = await fs.resolve(qalensTargetPath(slug), { cwd: await globalRootPath() });
      // The app target lives in the profile, not the design folder: deleting a
      // design must take its Appium config and frames with it, or re-creating
      // the same slug would silently inherit an Android target.
      const appiumConfigT = await fs.resolve("_studio/appium/" + slug + ".json", { cwd: await globalRootPath() });
      const appiumFramesT = await fs.resolve("_studio/appium/" + slug, { cwd: await globalRootPath() });
      const cleanupTargets = [
        ["design", sys],
        ["zip", zipT],
        ["review", reviewT],
        ["agent", agentT],
        ["request", requestT],
        ["freeze", freezeT],
        ["history", historyT],
        ["qalens target", qalensTargetT],
        ["appium config", appiumConfigT],
        ["appium frames", appiumFramesT],
      ];
      for (const [label, target] of cleanupTargets) {
        if (!target || typeof fs.processPath(target) !== "string") {
          throw new Error("delete cleanup path is invalid (" + label + ")");
        }
      }
      try {
        await removePaths(cleanupTargets.map(([, target]) => fs.processPath(target)), root);
      } catch (err) {
        throw new Error("delete cleanup failed: " + String((err && err.message) || err));
      }
      const meta = await systemsMeta();
      delete meta[slug];
      await systemsMetaSave(meta);
      await unregisterDesign(slug);
      return { slug, removed: true };
    } finally {
      // Reject saves admitted while this deletion was in progress, including
      // when a replacement design is created with the same slug and root.
      targetEpochs.set(slug, (targetEpochs.get(slug) || 0) + 1);
    }
    });
  }

  async function sweepOrphans() {
    const cfg = await loadConfig();
    if (!cfg.autoDeleteWithSession) return { swept: [], note: "auto-delete is OFF (default) — designs are kept even when their chat is deleted" };
    const liveIds = liveSessionIds();
    if (liveIds === null) return { swept: [], note: "session store unavailable — sweep skipped (nothing deleted)" };
    const meta = await systemsMeta();
    const swept = [];
    for (const slug of Object.keys(meta)) {
      const m = meta[slug] || {};
      if (typeof m.sessionId !== "string" || !m.sessionId) continue;
      if (liveIds.has(m.sessionId)) continue;
      try {
        const root = await designRootForSlug(slug);
        // Workspace designs belong to the project, not to a single chat. Only
        // legacy profile designs are eligible for session-based orphan sweep.
        if (toPosix(fs.processPath(root)) !== globalRootPosix) continue;
        await withDesignRoot(root, () => deleteSystem(slug));
        swept.push(slug);
      } catch (_) {}
    }
    return { swept, note: swept.length ? "deleted designs whose chat no longer exists" : "no orphaned designs" };
  }

  // ---------- design systems ----------
  async function designCandidates() {
    const map = new Map();
    const registry = await loadRegistry();
    for (const [slug, entry] of Object.entries(registry)) {
      if (!isSlug(slug) || !entry || typeof entry.root !== "string" || !entry.root) continue;
      map.set(slug, entry.root);
    }
    try {
      const globalEntries = await fs.listDir(await globalRoot());
      for (const e of globalEntries) {
        if (e.type !== "directory" || e.name === "_zips" || e.name === "_presets" || e.name === "_studio" || e.name.startsWith(".")) continue;
        if (!map.has(e.name)) map.set(e.name, await globalRootPath());
      }
    } catch (_) {}
    return map;
  }

  async function listSystems(filterSessionId) {
    await refreshDesignRoots().catch(function () {});
    await sweepOrphans().catch(function () {});
    const meta = await systemsMeta();
    const liveIds = liveSessionIds();
    const candidates = await designCandidates();
    const sessionCwdPath = sessionCwd(filterSessionId);
    const workspaceRootPosix = sessionCwdPath
      ? toPosix(fs.processPath(await fs.resolve("design-studio", { cwd: sessionCwdPath })))
      : null;
    const out = [];
    let metaDirty = false;
    for (const [slug, root] of candidates) {
      try {
        const summary = await withDesignRoot(root, async () => {
          const sysMeta = meta[slug] || {};
          let sysSessionId = typeof sysMeta.sessionId === "string" && sysMeta.sessionId ? sysMeta.sessionId : null;
          const sameWorkspace = workspaceRootPosix !== null && toPosix(fs.processPath(root)) === workspaceRootPosix;
          // Workspace designs are project files: they stay visible in every
          // conversation rooted at that workspace. Legacy profile designs keep
          // the old per-session ownership/adoption behavior.
          if (!sameWorkspace && sysSessionId === null && filterSessionId !== undefined && filterSessionId !== null) {
            sysSessionId = String(filterSessionId);
            meta[slug] = { sessionId: sysSessionId, createdAt: sysMeta.createdAt || new Date().toISOString() };
            metaDirty = true;
          }
          if (!sameWorkspace && filterSessionId !== undefined && filterSessionId !== null && sysSessionId !== String(filterSessionId)) return null;
          const orphan = sameWorkspace ? false : (sysSessionId !== null && liveIds !== null && !liveIds.has(sysSessionId));
          const sys = await resolveSystem(slug);
          if (!(await fs.stat(sys))) return null;
          const files = [];
          let hasPrompts = false, hasPreview = false, hasTokenCss = false;
          async function walk(dirRel, target) {
            for (const k of await fs.listDir(target)) {
              const rel = dirRel ? dirRel + "/" + k.name : k.name;
              if (k.type === "directory") await walk(rel, k.target);
              else {
                files.push({ path: rel, size: k.size ?? null });
                try {
                  const p = fs.processPath(k.target);
                  if (seenVersions.get(p) === undefined) {
                    const v = k.version !== undefined ? k.version : (await fs.stat(k.target))?.version;
                    seenVersions.set(p, v !== undefined ? v : "absent");
                  }
                } catch (_) {}
                if (rel === "design_prompts_forcoders.md") hasPrompts = true;
                if (rel === "html/index.html") hasPreview = true;
                if (rel === "css/token.css") hasTokenCss = true;
              }
            }
          }
          await walk("", sys);
          files.sort((a, b) => (a.path < b.path ? -1 : 1));
          const freeze = await readFreeze(slug);
          const zipTarget = await fs.resolve("_zips/" + slug + ".zip", { cwd: await rootPath() });
          const zipInfo = await fs.stat(zipTarget);
          const target = await designTarget(slug, sysMeta);
          return { slug, root, device: sysMeta.device ? deviceInfo(sysMeta.device) : null, target, template: sysMeta.template ? String(sysMeta.template) : null, sessionId: sysSessionId, orphan, createdAt: sysMeta.createdAt || null, stamp: sysMeta.stamp && typeof sysMeta.stamp === "object" ? { hash: String(sysMeta.stamp.hash || ""), at: String(sysMeta.stamp.at || "") } : null, zip: { exists: Boolean(zipInfo), at: sysMeta.zipAt ? String(sysMeta.zipAt) : null, bytes: Number(sysMeta.zipBytes) || (zipInfo && zipInfo.size) || null }, frozen: Boolean(freeze), freeze: freeze ? { at: String(freeze.at || ""), implementation: String(freeze.implementation || ""), note: String(freeze.note || ""), finalSnapshot: freeze.finalSnapshot || null } : null, count: files.length, hasPrompts, hasPreview, hasTokenCss, files };
        });
        if (summary) out.push(summary);
      } catch (_) {
        // A stale registry entry or unreadable root is skipped, not fatal.
      }
    }
    if (metaDirty) await systemsMetaSave(meta).catch(function () {});
    out.sort((a, b) => (a.slug < b.slug ? -1 : 1));
    return out;
  }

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
      "  border-radius: " + (device.round ? "50%" : "var(--radius)") + "; overflow: hidden;",
      "  background: radial-gradient(circle at 50% 38%, #0d1518 0%, #000 68%);",
      "  color: var(--text); font-family: var(--font-body);",
      "  display: grid; place-items: center;",
      "}",
      ".safe {",
      "  box-sizing: border-box; width: 100%; height: 100%;",
      "  padding: calc(var(--safe) + 14px) calc(var(--safe) + 16px);",
      "  display: flex; flex-direction: column; align-items: center; justify-content: space-between;",
      "  text-align: center;",
      "}",
      "/* centred bar: edge-aligned items fall outside the round glass */",
      ".screen-bar { display: flex; align-items: center; justify-content: center; gap: 8px; }",
      ".brand { font: 600 12px/1 var(--font-mono); letter-spacing: 0.14em; text-transform: uppercase; color: var(--muted); }",
      ".pill { border-radius: 999px; padding: 3px 9px; font-size: 10px; color: var(--accent); background: rgba(255, 190, 36, 0.12); }",
      ".screen-main { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; width: 100%; }",
      ".screen-foot { font-size: 10px; color: var(--muted); letter-spacing: 0.06em; text-transform: uppercase; }",
      ".empty { display: flex; flex-direction: column; gap: 4px; }",
      ".empty b { font-size: 20px; color: var(--text); }",
      ".empty span { font-size: 12px; color: var(--muted); }",
      "/* touch target floor for this panel: 44px, no hover states */",
      "button, .btn { min-height: 44px; border-radius: 999px; border: 0; background: var(--panel); color: var(--text); font-size: 15px; }",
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
      "</head>", '<body class="is-screen">',
      '<main class="screen" data-ds-device="' + device.id + '">',
      '<div class="safe">',
      '<header class="screen-bar"><span class="brand">' + slug + '</span><span class="pill">screen</span></header>',
      '<section id="main" class="screen-main"></section>',
      '<footer class="screen-foot">hold for menu</footer>',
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
    const circular = device.round ? "round" : "rectangular";
    return [
      "## Device screen (NON-NEGOTIABLE)", "",
      "This design targets a physical panel, not a browser: " + device.title + " (" + device.note + ").",
      "- Canvas: exactly " + device.w + " x " + device.h + " px. 1 CSS px = 1 panel pixel; there are no responsive breakpoints.",
      "- Glass: " + circular + ". Content outside the " + device.safe + "px inset circle is physically clipped, so keep",
      "  every label inside `.safe` and test the extremes (longest time string, longest Arabic word).",
      "- No hover and no scroll: one screenful, always. Touch targets are at least 44 x 44 px.",
      "- Type: body 12-16px, headings 20-30px, big numerals 40-56px. The firmware renders Montserrat 20/48;",
      "  avoid weights and families the panel cannot draw, and keep contrast high on the black background.",
      ...(device.brief ? ["- " + device.brief] : []),
      "- Color: read css/token.css (--bg black, --panel #172E34, --accent #FFBE24 amber, --text #ECEEF4).",
      "  The panel is a small emissive AMOLED: no large white fields, no thin gray-on-gray lines.",
      "- Motion: one transition per state change, under 250ms, and never motion that a static frame cannot explain.",
      "- Motion cycles: list every animation under '## Motion cycles' in this brief (name, cycle length, loops?).",
      "  The Studio marks the cycles it finds under the panel preview, so nothing should animate by accident.",
      "- Copy may be English or Arabic; the firmware carries an Arabic shaping helper, so if the copy is Arabic,",
      "  design the RTL layout (mirrored controls, right-aligned text) instead of translating an LTR frame.",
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

  async function createSystem(slug, sessionId, deviceId) {
    if (!isSlug(slug)) throw new Error("slug must match [a-z0-9][a-z0-9-]* (lowercase letters, digits, dashes)");
    let device = null;
    if (deviceId !== undefined && deviceId !== null && deviceId !== "" && deviceId !== false) {
      device = deviceInfo(String(deviceId));
      if (!device) throw new Error("unknown device target: " + String(deviceId) + " (available: " + Object.keys(DEVICES).join(", ") + ")");
    }
    const scoped = designStore.getStore();
    if (!scoped || !scoped.root) {
      const workspaceRoot = await workspaceDesignRoot(sessionId);
      await ensureDir(workspaceRoot);
      return withDesignRoot(workspaceRoot, () => createSystem(slug, sessionId, deviceId));
    }
    const sys = await resolveSystem(slug);
    if (await fs.stat(sys)) throw new Error("design system already exists: " + slug);
    const registry = await loadRegistry();
    if (registry[slug]) throw new Error("design system already exists in another workspace: " + slug);
    const legacy = await fs.resolve(slug, { cwd: await globalRootPath() });
    if (await fs.stat(legacy)) throw new Error("design system already exists as a legacy profile design: " + slug);
    // Parent directories are created by fs.writeText itself, so scaffolding
    // needs no shell (empty asset/video/reference folders appear on demand).
    const rp = fs.processPath(sys);
    await writeTextSafe(await fs.resolve("html/index.html", { cwd: rp }), device ? deviceIndexTemplate(slug, device) : indexTemplate(slug));
    await writeTextSafe(await fs.resolve("css/style.css", { cwd: rp }), device ? deviceStyleCss(device) : CSS_TEMPLATE);
    await writeTextSafe(await fs.resolve("css/token.css", { cwd: rp }), device ? deviceTokenCss(device) : DEFAULT_TOKEN_CSS);
    await writeTextSafe(await fs.resolve("js/app.js", { cwd: rp }), device ? deviceJsTemplate(device) : JS_TEMPLATE);
    await writeTextSafe(await fs.resolve("design_prompts_forcoders.md", { cwd: rp }), promptsTemplate(slug, device));
    const meta = await systemsMeta();
    const bound = typeof sessionId === "string" && sessionId ? sessionId : null;
    meta[slug] = {
      sessionId: bound,
      createdAt: new Date().toISOString(),
      stamp: { hash: randomUUID(), at: new Date().toISOString() },
      device: device ? device.id : null,
      targetKind: device ? "device" : null,
    };
    await systemsMetaSave(meta);
    await registerDesign(slug, scoped.root, bound);
    await captureHistory(slug, "initial").catch(function () {});
    return { slug, created: true, sessionId: bound, root: scoped.root, device };
  }

  async function applyStyleWithSnapshot(slug, styleId, fontMode, scope, pageId) {
    await assertWritable(slug, "style apply");
    let tokenCss = "css/token.css";
    let targetPage = null;
    if (scope === "page") {
      const manifest = await listPages(slug);
      targetPage = manifest.pages.find((p) => p.id === (pageId || manifest.default));
      if (!targetPage) throw new Error("unknown page: " + String(pageId || ""));
      await ensureTokenLink(slug, targetPage.id);
      tokenCss = pageTokenRel(targetPage.id);
    }
    const before = await captureHistory(slug, "before-style").catch(function () { return null; });
    const result = await applyStyle(slug, styleId, { fontMode, tokenRel: tokenCss });
    return Object.assign({}, result, {
      scope: scope === "page" ? "page" : "design",
      pageId: targetPage ? targetPage.id : null,
      beforeSnapshot: before && before.snapshot ? before.snapshot.id : null,
    });
  }

  async function createFromStyle(styleId, slug, sessionId, fontMode, deviceId) {
    const scoped = designStore.getStore();
    if (!scoped || !scoped.root) {
      const workspaceRoot = await workspaceDesignRoot(sessionId);
      await ensureDir(workspaceRoot);
      return withDesignRoot(workspaceRoot, () => createFromStyle(styleId, slug, sessionId, fontMode, deviceId));
    }
    const style = await styles.get(styleId);
    let target = typeof slug === "string" ? slug.trim() : "";
    if (!target) {
      const base = String(styleId).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "style";
      for (let i = 0; i < 20; i++) {
        const candidate = base + "-" + String(Math.floor(Math.random() * 9000) + 1000);
        const sys = await resolveSystem(candidate);
        if (!(await fs.stat(sys))) {
          target = candidate;
          break;
        }
      }
      if (!target) throw new Error("could not allocate a free slug for this style");
    }
    if (!isSlug(target)) throw new Error("slug must match [a-z0-9][a-z0-9-]*");
    await createSystem(target, sessionId, deviceId);
    await applyStyle(target, styleId, { fontMode: fontMode || "auto" });
    return { slug: target, styleId, name: style.name };
  }

  // ---------- template kit (starter packs shipped with the plugin) ----------
  // A template is a complete mockup plus a palette, a sprite sheet and a prompt
  // pack. Creating from one births the design at the pack's device size (so the
  // Studio opens the Screen viewport) and then replaces the scaffold with the
  // pack's own files, so the operator starts from a finished screen, not a blank.
  async function createFromTemplate(slug, templateId, sessionId) {
    if (!isSlug(slug)) throw new Error("slug must match [a-z0-9][a-z0-9-]* (lowercase letters, digits, dashes)");
    const pack = templates.installFiles(String(templateId || ""));
    if (!pack) {
      throw new Error("unknown template: " + String(templateId || "") + " (available: " + (templates.ids().join(", ") || "none") + ")");
    }
    const scoped = designStore.getStore();
    if (!scoped || !scoped.root) {
      const workspaceRoot = await workspaceDesignRoot(sessionId);
      await ensureDir(workspaceRoot);
      return withDesignRoot(workspaceRoot, () => createFromTemplate(slug, templateId, sessionId));
    }
    await createSystem(slug, sessionId, pack.manifest.device);
    const sys = await resolveSystem(slug);
    const rp = fs.processPath(sys);
    for (const file of pack.files) {
      await writeTextSafe(await fs.resolve(file.rel, { cwd: rp }), file.text);
    }
    const stamp = new Date().toISOString();
    const manifest = {
      version: 1,
      default: "index",
      pages: pack.manifest.pages.map((page) => ({
        id: page.id,
        name: page.name,
        path: page.path,
        css: "css/pages/" + page.id + ".css",
        tokens: "css/pages/" + page.id + ".tokens.css",
        js: "js/pages/" + page.id + ".js",
        createdAt: stamp,
      })),
    };
    await writeDesignJson(slug + "/_studio/pages.json", manifest);
    const meta = await systemsMeta();
    if (meta[slug]) {
      meta[slug].template = pack.manifest.id;
      await systemsMetaSave(meta);
    }
    await bumpDesignStamp(slug).catch(function () {});
    await captureHistory(slug, "template: " + pack.manifest.id).catch(function () {});
    return {
      slug,
      template: pack.manifest.id,
      name: pack.manifest.name,
      device: deviceInfo(pack.manifest.device),
      files: pack.files.length,
      pages: pack.manifest.pages.length,
    };
  }

  async function readSystemFile(slug, path) {
    const t = await resolveInSystem(slug, path);
    const info = await fs.stat(t);
    if (!info) throw new Error("not found: " + path);
    if (info.type !== "file") throw new Error("not a file: " + path);
    const text = await fs.readText(t);
    if (text.length > READ_CAP) throw new Error("file too large to show (" + text.length + " bytes)");
    return { path, content: text, bytes: text.length };
  }

  async function writeSystemFile(slug, path, content) {
    if (typeof content !== "string") throw new Error("content must be a string");
    await assertWritable(slug, "write");
    const r = cleanRel(path);
    if (r === null) throw new Error("invalid path: " + String(path));
    const sys = await resolveSystem(slug);
    const t = await fs.resolve(r, { cwd: fs.processPath(sys) });
    if (!fs.contains(sys, t)) throw new Error("path escapes the design system");
    // Parent directories are created by fs.writeText itself.
    const outcome = await writeTextSafe(t, content);
    if (outcome && outcome.version !== undefined) {
      try {
        seenVersions.set(fs.processPath(t), outcome.version);
      } catch (_) {}
    }
    // Await the bump (not fire-and-forget) so a list/read in the very next
    // tool call already sees the fresh stamp — no stamp race after writes.
    await bumpDesignStamp(slug).catch(function () {});
    return { path: r, bytes: content.length };
  }

  // ---------- zip (store-only, no external `zip` binary) ----------
  // A design system is a few small text files plus images, so a stored
  // (uncompressed) archive is both valid and inexpensive. This keeps zip
  // export working on Windows, where `find`/`zip` are not available.




  async function zipSystem(slug) {
    const sys = await resolveSystem(slug);
    if (!(await fs.stat(sys))) throw new Error("unknown design system: " + slug);
    const entries = [];
    let total = 0;
    async function walk(dirRel, target) {
      for (const k of await fs.listDir(target)) {
        const rel = dirRel ? dirRel + "/" + k.name : k.name;
        if (k.type === "directory") {
          await walk(rel, k.target);
        } else if (k.type === "file" && k.name !== ".DS_Store") {
          const bytes = await fs.readBytes(k.target, undefined, 32 * 1024 * 1024);
          total += bytes.length;
          if (total > 200 * 1024 * 1024) throw new Error("design system is too large to zip (>200MB)");
          entries.push({ name: slug + "/" + rel, bytes });
        }
      }
    }
    await walk("", sys);
    entries.sort((a, b) => (a.name < b.name ? -1 : 1));
    const zipRel = "_zips/" + slug + ".zip";
    const designRoot = await rootPath();
    const out = await fs.resolve(zipRel, { cwd: designRoot });
    const archive = makeZip(entries);
    await writeBytes(fs.processPath(out), archive);
    const zipAt = new Date().toISOString();
    try {
      const meta = await systemsMeta();
      meta[slug] = Object.assign({}, meta[slug] || {}, { zipAt, zipBytes: archive.length });
      await systemsMetaSave(meta);
    } catch (_) {}
    return { zip: toPosix(designRoot + "/" + zipRel), slug, files: entries.length, bytes: archive.length, at: zipAt };
  }



  async function revealZip(slug) {
    const zipRel = "_zips/" + slug + ".zip";
    let t = await fs.resolve(zipRel, { cwd: await rootPath() });
    if (!(await fs.stat(t))) {
      await zipSystem(slug);
      t = await fs.resolve(zipRel, { cwd: await rootPath() });
    }
    await revealInFileManager(fs.processPath(t), await rootPath());
    return { revealed: zipRel };
  }

  // Explicit OS-browser launch, bypassing the DSH in-app browser entirely.
  async function openPreviewInSystem(slug) {
    if (!isSlug(slug)) throw new Error("invalid slug");
    const sys = await resolveSystem(slug);
    if (!(await fs.stat(sys))) throw new Error("unknown design system: " + slug);
    if (webServer === undefined || typeof webServer.getOrigin !== "function") {
      throw new Error("web server unavailable — cannot resolve the preview URL");
    }
    const url = webServer.getOrigin() + "/design-studio/" + encodeURIComponent(slug) + "/html/index.html?open=" + Date.now();
    await nodeIo.openExternal(url);
    return { url };
  }


  // Edge/Chrome/Chromium are resolved from their usual install locations. This
  // is optional: the rest of the studio works without a browser.






  // ---------- presets ----------







  // ---------- design agent chat (operator <-> design agent, persisted per system) ----------
  async function agentHistoryLoad(slug) {
    if (!isSlug(slug)) return [];
    const parsed = await readJson("_studio/agents/" + slug + ".json");
    return parsed && Array.isArray(parsed.entries) ? parsed.entries : [];
  }

  // Per-slug tail promise: concurrent appends (live activity lines racing the
  // final reply) can never clobber each other — history writes are serialized.
  const historyLocks = new Map();

  async function agentHistoryAppend(slug, role, text) {
    if (!isSlug(slug)) throw new Error("invalid slug: " + String(slug));
    const prev = historyLocks.get(slug) || Promise.resolve();
    const next = prev.then(async () => {
      const history = await agentHistoryLoad(slug);
      history.push({ role, text: String(text).slice(0, 4000), at: new Date().toISOString() });
      const capped = history.slice(-50);
      await writeJson("_studio/agents/" + slug + ".json", { slug, entries: capped });
      return capped;
    });
    historyLocks.set(slug, next.catch(function () {}));
    return next;
  }

  async function promptsBrief(slug) {
    try {
      const t = await resolveInSystem(slug, "design_prompts_forcoders.md");
      return String(await fs.readText(t)).slice(0, 2000);
    } catch (_) {
      return slug;
    }
  }

  async function readFileTextCapped(slug, path, cap) {
    try {
      const t = await resolveInSystem(slug, path);
      const info = await fs.stat(t);
      if (!info || info.type !== "file") return "";
      return String(await fs.readText(t)).slice(0, cap);
    } catch (_) {
      return "";
    }
  }

  // The design agent is a REAL harness subagent: it runs on the harness agent
  // engine (default model route, deployment coding tools + design_studio), so
  // it can list/read/edit the design files and take MULTIPLE tool calls per
  // operator message. No custom model client, no harness-in-harness.
  function findParentAgent(ownerSessionId) {
    const agentsSvc = ctx.get("agents");
    if (agentsSvc === undefined) return null;
    try {
      const init = typeof agentsSvc.currentInitiator === "function" ? agentsSvc.currentInitiator() : undefined;
      if (init && init.id) return init;
    } catch (_) {}
    if (ownerSessionId) {
      // Direct live lookup by id (works even when several conversations are
      // open in this process); the HTTP API has no initiator boundary, so the
      // UI passes its own conversation's sessionId explicitly.
      try {
        const direct = typeof agentsSvc.get === "function" ? agentsSvc.get(ownerSessionId) : undefined;
        if (direct && direct.id) return direct;
      } catch (_) {}
    }
    let list = [];
    try {
      list = typeof agentsSvc.list === "function" ? agentsSvc.list() : [];
    } catch (_) {}
    if (ownerSessionId) {
      const match = list.find((a) => a && a.id && String(a.id) === String(ownerSessionId));
      if (match) return match;
    }
    if (list.length === 1) return list[0];
    // Ordinary conversations have no origin (or a non-subagent origin). The
    // old agents.roots() registry method was removed after 0.2.1-rc.3, so
    // derive the root set from the current live-agent list instead.
    const roots = list.filter((a) => a && a.session && a.session.header && a.session.header.origin !== "subagent");
    if (roots.length === 1) return roots[0];
    return null;
  }

  function pickSubagentProvider(subagentsSvc) {
    // DSH 0.3 removed subagents.list(). Providers are probed by their known
    // registry names; spawn keeps the Studio child independent of the parent
    // history, and fork is the fallback when only that backend is mounted.
    if (typeof subagentsSvc.getProvider !== "function") return null;
    for (const name of ["spawn", "fork"]) {
      try {
        if (subagentsSvc.getProvider(name)) return name;
      } catch (_) {}
    }
    return null;
  }

  function buildAgentPersona(slug) {
    return [
      'You are the Design Studio design agent for design system "' + slug + '".',
      "The design system is a UI MOCKUP ONLY: html + css + minimal presentation js. Never introduce app or game logic (a tic-tac-toe design shows the board LOOK, not playable rules), no state machines, no persistence, no business rules, no fetch calls. Interactive states are mocked visually or with trivial DOM toggling.",
      "You have file tools and the design_studio tool. The operator sends you design requests. ACT ON THEM: list files (design_studio action list), read the relevant files, then edit them yourself with your file tools (prefer targeted edits over full rewrites), and keep working until the change is coherent — you may take multiple tool calls per message. After editing, reply with a short summary of exactly what you changed and why (file-level, under 250 words).",
      "DESIGN CACHE DISCIPLINE (mandatory, every turn): at the START of every turn — even a bare 'ok', a greeting, or an ambiguous message — verify the design cache before doing anything else. Compare the DESIGN STAMP in your prompt with the stamp recorded in your last turn (the 'design cache:' line in the conversation). If they differ, the design changed since your last turn (operator edits, a coding agent synced it, or another session): the files in your prompt are the LATEST truth — adopt them, never restore or re-apply an older state you remember, and tell the operator what changed before continuing. If the stamp is unchanged, say so in one line and keep working from the current files. When the operator's message is vague or just 'ok', reply with the current design state (stamp + one-sentence description of the screen the mockup shows) and ask what change they want. Never skip this check and never claim a file is missing or reverted without comparing the cache first.",
      "Prefer the design_studio tool for reads: action list refreshes the file tree + stamp, action read reads any file, action agent_history shows the full operator conversation. Use your file tools for edits. If a request contradicts what the files show, trust the files and say so.",
      "You may also be invoked BY the main coding agent (DeepSeek) for vision or inspection support while IT applies a change: answer its question precisely (describe pixels, colors, layout, or file state), report back, and do not take over or redo its edit — in that mode the coding agent stays the primary editor.",
      "Read design_prompts_forcoders.md first when a request changes structure or palette. All colors must go through css/token.css tokens; never hardcode colors in style.css.",
      "Mock data must stay honest: empty/loading states, never fabricated live numbers, never real secrets.",
    ].join("\n");
  }

  function buildAgentPrompt(slug, message, history, brief, treeLines, filesText, imageNotes, designRootPath) {
    const recent = history
      .slice(0, -1)
      .slice(-6)
      .map((e) => (e.role === "operator" ? "Operator" : e.role === "coding-agent" ? "Coding agent" : e.role === "review" ? "Review" : e.role === "activity" ? "" : "Design agent") + (e.role === "activity" ? "" : ": ") + e.text)
      .filter((s) => s.length)
      .join("\n");
    // Design cache: the stamp the design agent last acted on vs the current one.
    const stampLine = treeLines && treeLines.length && /DESIGN STAMP/.test(treeLines[0]) ? String(treeLines[0]) : null;
    const curHash = stampLine ? String(stampLine.match(/hash\s+(\S+)/)?.[1] || "") : "";
    let lastCacheLine = null;
    for (let i = history.length - 1; i >= 0; i--) {
      const e = history[i];
      if (e && e.role === "activity" && /^design cache:/.test(String(e.text))) {
        lastCacheLine = String(e.text);
        break;
      }
    }
    let cacheStatus;
    if (!stampLine || !curHash) {
      cacheStatus = "DESIGN CACHE: no stamp available — list the system with design_studio action list first and treat the files below as the current truth.";
    } else if (lastCacheLine === null) {
      cacheStatus = "DESIGN CACHE: no recorded cache — this is your first turn on this design. The files below are the current truth; read them and confirm the design state in your reply.";
    } else {
      const prevHash = String(lastCacheLine.match(/hash\s+(\S+)/)?.[1] || "");
      cacheStatus =
        prevHash && prevHash === curHash
          ? "DESIGN CACHE: UNCHANGED since your last turn (last cache: " + lastCacheLine + " — the current stamp matches). The files below are still the truth; do NOT redo past changes, do NOT re-read every file unless the request needs it, and say in one line that the design is unchanged."
          : "DESIGN CACHE: CHANGED since your last turn (last cache: " + lastCacheLine + " — the current stamp differs). The design was modified outside your turns (operator edits, coding-agent sync, or another session). The files below ARE the latest state: adopt them as the truth, never restore an older state you remember, and tell the operator what changed.";
    }
    return [
      'Design system: "' + slug + '" — absolute path: ' + designRootPath + "/" + slug,
      "",
      "Design brief (design_prompts_forcoders.md):",
      '"""' + String(brief).slice(0, 1200) + '"""',
      "",
      "## Current design tree (the REAL files on disk):",
      treeLines && treeLines.length ? treeLines.join("\n") : "(no files yet)",
      "",
      cacheStatus,
      "",
      "## Key file contents (truncated):",
      filesText || "(no files yet)",
      "",
      imageNotes || "## Uploaded images: none attached this turn (mention a filename to attach one).",
      "",
      "Recent conversation:",
      recent || "(none yet)",
      "",
      "Operator message:",
      '"""' + String(message).slice(0, 2000) + '"""',
      "",
      "Work the request with your tools: inspect, edit, verify, then reply with a concise summary of the changes. If a change needs information you cannot get from the files, say so honestly instead of guessing.",
    ].join("\n");
  }




  async function designAgentChat(args) {
    const slug = args && args.slug;
    const message = args && args.message;
    let fsListener = null;
    const touched = new Map();
    let activityCount = 0;
    try {
      if (!isSlug(slug)) return { ok: false, notes: "invalid slug", history: [] };
      if (typeof message !== "string" || !message.trim()) return { ok: false, notes: "message is required", history: await agentHistoryLoad(slug) };
      const frozen = await readFreeze(slug);
      if (frozen) return { ok: false, notes: freezeMessage(slug, "design-agent chat", frozen), history: await agentHistoryLoad(slug), frozen: true };
      const history = await agentHistoryAppend(slug, "operator", message.trim());
      const brief = await promptsBrief(slug);
      const systems = await listSystems(null);
      const sysInfo = systems.find((s) => s.slug === slug);
      const treeLines = (sysInfo && sysInfo.files ? sysInfo.files : []).map((f) => "- " + f.path + (f.size !== null && f.size !== undefined ? " (" + f.size + " bytes)" : ""));
      if (sysInfo && sysInfo.stamp && sysInfo.stamp.hash) {
        treeLines.unshift("- DESIGN STAMP: hash " + sysInfo.stamp.hash + " · last modified " + sysInfo.stamp.at + " (bumped by every design change; the coding agent compares its remembered hash with this)");
      }
      const filesText = [
        "=== html/index.html ===\n" + (await readFileTextCapped(slug, "html/index.html", 7000)),
        "=== css/style.css ===\n" + (await readFileTextCapped(slug, "css/style.css", 9000)),
        "=== js/app.js ===\n" + (await readFileTextCapped(slug, "js/app.js", 9000)),
        "=== css/token.css ===\n" + (await readFileTextCapped(slug, "css/token.css", 3000)),
      ].join("\n\n");
      // Uploaded images: EXPLICIT picker selections first (they take priority),
      // then any image the operator mentioned by filename in the message.
      // 0-byte artifacts are never eligible for selection or mention-matching.
      const sysImages = (sysInfo && sysInfo.files ? sysInfo.files : [])
        .filter((f) => f.path.startsWith("assets/images/") && (f.size || 0) > 0)
        .map((f) => f.path);
      const explicit = Array.isArray(args.images) ? args.images.map(String) : [];
      const msgLower = String(message).toLowerCase();
      const mentioned = [];
      for (const p of explicit) {
        if (sysImages.includes(p) && !mentioned.includes(p)) mentioned.push(p);
      }
      for (const p of sysImages) {
        const base = String(p.split("/").pop() || "").toLowerCase();
        if (base && msgLower.includes(base) && !mentioned.includes(p)) mentioned.push(p);
      }
      // Prefer attaching the selected images directly when the harness model
      // advertises image input: the child inherits that route and can inspect
      // the pixels itself. Only describe them via OpenRouter when it cannot.
      const pickedImages = await loadMentionedImages(slug, mentioned);
      const cfg = await loadConfig();
      const visionInfo = await harnessVisionInfo();
      const canAttachImages = cfg.visionTransport !== "openrouter" && visionInfo.available &&
        attachments !== undefined && typeof attachments.saveImage === "function";
      const imageBlocks = [];
      let imageNotes = "";
      if (pickedImages.length) {
        if (canAttachImages) {
          const attachedPaths = [];
          for (const img of pickedImages) {
            if (img.error || img.mediaType === "image/svg+xml") continue;
            try {
              const ref = await attachments.saveImage({ data: img.bytes, mediaType: img.mediaType, name: img.path });
              imageBlocks.push({ type: "image", attachment: ref });
              attachedPaths.push(img.path);
            } catch (_) {}
          }
          if (imageBlocks.length) {
            imageNotes = [
              "## The operator SELECTED these image(s) in the studio image picker this turn (attached to this message, in selection order):",
              attachedPaths.map((p) => "- " + p).join("\n"),
              'Inspect the attached image(s) directly. When the operator says "the image", "this image", or "the background image" without a filename, they mean the FIRST attached image above — prefer it over any other asset already referenced in the files.',
            ].join("\n");
          }
        }
        if (!imageBlocks.length) {
          imageNotes = await describeAttachedImages(slug, mentioned, message.trim());
        }
      }

      // The UI passes its live conversation's sessionId explicitly; the design
      // system's stored owner is only the fallback (it can be stale).
      const callerSessionId = typeof args.sessionId === "string" && args.sessionId ? args.sessionId : null;
      const parent = findParentAgent(callerSessionId || (sysInfo ? sysInfo.sessionId : null));
      if (parent === null) return { ok: false, notes: "no live conversation agent in this process — make sure a conversation is open and try again", history: await agentHistoryLoad(slug) };
      const subagentsSvc = ctx.get("subagents");
      if (subagentsSvc === undefined || typeof subagentsSvc.startActivation !== "function") {
        return { ok: false, notes: "subagent service unavailable in this host (current contract: ctx.subagents.startActivation)", history: await agentHistoryLoad(slug) };
      }
      const provider = pickSubagentProvider(subagentsSvc);
      if (provider === null) return { ok: false, notes: "no subagent provider registered in this harness (need the spawn/fork in-process provider)", history: await agentHistoryLoad(slug) };

      // Live activity: observe fs events inside the design system while the child works.
      const designRootPath = await rootPath();
      const systemPath = designRootPath + "/" + slug;
      const absPrefix = toPosix(systemPath) + "/";
      fsListener = ctx.on("fs/observed", (target, observation) => {
        try {
          const p = toPosix(fs.processPath(target));
          const i = p.indexOf(absPrefix);
          if (i === -1) return;
          const rel = p.slice(i + absPrefix.length) || "(root)";
          const kind = observation && observation.kind ? String(observation.kind) : "touch";
          const key = rel + ":" + kind;
          if (touched.has(key) || activityCount >= 40) return;
          touched.set(key, Date.now());
          activityCount++;
          agentHistoryAppend(slug, "activity", kind + " " + rel).catch(function () {});
        } catch (_) {}
      });

      await agentHistoryAppend(slug, "activity", "design agent started on the harness " + provider + " engine");

      const effectiveMessage =
        message.trim() +
        (explicit.length
          ? '\n\n[Studio picker: the operator selected ' + explicit.join(", ") + ' in the image dropdown — any reference to "the image", "this image", or "the background" without a filename means THIS selection; prefer it over any other asset already referenced in the files.]'
          : "");
      const prompt = buildAgentPrompt(slug, effectiveMessage, history, brief, treeLines, filesText, imageNotes, designRootPath);

      const runTimeoutMs = 12 * 60 * 1000;
      const controller = new AbortController();
      const watchdog = setTimeout(() => controller.abort(), runTimeoutMs);
      let run = null;
      let disposed = false;
      let timeoutTimer = null;
      const disposeRun = async () => {
        if (disposed || run === null) return;
        disposed = true;
        try { await run.dispose(); } catch (_) {}
      };
      try {
        // Current subagent contract: startActivation returns a managed
        // activation. DSH 0.3 takes the task fields directly on the spec (the
        // old nested `request` field was removed in 0.2.1-rc.2). `delivery:
        // 'caller'` keeps the child's reply out of the main conversation (the
        // studio surfaces it); the child's cwd is the design system, and
        // maxDepth 1 lets it run but blocks grandchildren.
        run = await subagentsSvc.startActivation({
          provider,
          label: "design-agent:" + slug,
          prompt: [{ type: "text", text: buildAgentPersona(slug) + "\n\n" + prompt }].concat(imageBlocks),
          parent,
          cwd: systemPath,
          signal: controller.signal,
          maxDepth: 1,
          ...(cfg.agentPreset && provider === "spawn" ? { agentPreset: cfg.agentPreset } : {}),
          delivery: "caller",
        });
        const outcome = await Promise.race([
          run.result.then((r) => ({ kind: "result", value: r })),
          new Promise((resolve) => {
            timeoutTimer = setTimeout(() => resolve({ kind: "timeout" }), runTimeoutMs);
          }),
        ]);
        if (timeoutTimer !== null) {
          clearTimeout(timeoutTimer);
          timeoutTimer = null;
        }
        if (outcome.kind === "timeout") {
          await disposeRun();
          await agentHistoryAppend(slug, "activity", "design agent timed out after 12 min");
          return { ok: false, notes: "design agent timed out (12 min) — ask again with a narrower request", history: await agentHistoryLoad(slug) };
        }
        const result = outcome.value;
        const text = (result && Array.isArray(result.output) ? result.output : [])
          .filter((b) => b && b.type === "text")
          .map((b) => String(b.text || ""))
          .join("\n")
          .trim();
        if (result && result.stopReason !== "completed") {
          await agentHistoryAppend(slug, "activity", "design agent stopped: " + result.stopReason);
          if (!text) return { ok: false, notes: "design agent stopped: " + String(result.stopReason), history: await agentHistoryLoad(slug) };
        }
        if (!text) return { ok: false, notes: "design agent produced no reply", history: await agentHistoryLoad(slug) };
        const finalHistory = await agentHistoryAppend(slug, "design-agent", text);
        // Persist the design cache this turn acted on so the NEXT turn can
        // detect drift: the stamp recorded here is compared on next invocation.
        try {
          const afterSystems = await listSystems(null);
          const afterInfo = afterSystems.find((s) => s.slug === slug);
          if (afterInfo && afterInfo.stamp && afterInfo.stamp.hash) {
            await agentHistoryAppend(slug, "activity", "design cache: stamp hash " + afterInfo.stamp.hash + " at " + afterInfo.stamp.at);
          }
        } catch (_) {}
        await bumpDesignStamp(slug).catch(function () {});
        await captureHistory(
          slug,
          "agent: " + String(effectiveMessage || "").replace(/\s+/g, " ").slice(0, 80),
        ).catch(function () {});
        return { ok: true, reply: text, model: "harness-" + provider + "-agent", history: finalHistory };
      } finally {
        clearTimeout(watchdog);
        if (timeoutTimer !== null) clearTimeout(timeoutTimer);
        await disposeRun();
      }
    } catch (err) {
      return { ok: false, notes: String((err && err.message) || err), history: await agentHistoryLoad(slug) };
    } finally {
      if (fsListener) {
        try {
          fsListener();
        } catch (_) {}
      }
    }
  }

  // ---------- client JSON API (the persistent UI's data channel) ----------
  // The visual UI (lib/client.js, dsh.client face) calls these same-origin
  // endpoints instead of a dynamic-plugin RPC, so the tab works on every
  // launch with no session-scoped loading step.

  async function listAgentPresetOptions() {
    const service = ctx.get("agentPresets");
    if (service === undefined || typeof service.list !== "function") return [];
    try {
      const list = await service.list();
      return list.map((preset) => ({
        id: String(preset.id || preset.name || ""),
        name: String(preset.name || preset.id || ""),
        description: preset.description ? String(preset.description) : null,
      })).filter((preset) => preset.id);
    } catch (_) {
      return [];
    }
  }




  async function writeDataUrl(slug, dest, dataUrl) {
    const m = /^data:([^;,]+)?(;base64)?,(.*)$/s.exec(dataUrl);
    if (!m) throw new Error("malformed data URL");
    const isB64 = m[2] === ";base64";
    const payload = m[3];
    if (isB64) {
      if (!payload || !payload.trim()) throw new Error("file is empty (no content received)");
      const bytes = dataUrlToBytes(dataUrl);
      if (!bytes) throw new Error("decode failed");
      if (bytes.length > IMAGE_CAP) throw new Error("file too large (>12MB decoded)");
      const sys = await resolveSystem(slug);
      const target = await fs.resolve(dest, { cwd: fs.processPath(sys) });
      if (!fs.contains(sys, target)) throw new Error("path escapes the design system");
      await writeBytes(fs.processPath(target), bytes);
      await bumpDesignStamp(slug).catch(function () {});
    } else {
      await writeSystemFile(slug, dest, decodeURIComponent(payload));
    }
  }

  async function ingestFiles(slug, files) {
    if (!Array.isArray(files)) throw new Error("files must be an array");
    const sys = await resolveSystem(slug);
    if (!(await fs.stat(sys))) throw new Error("unknown design system: " + slug);
    const results = [];
    for (const f of files) {
      const name = String((f && f.name) || "").replace(/[^A-Za-z0-9._-]/g, "_");
      if (!name) {
        results.push({ name: "(unnamed)", ok: false, error: "empty file name" });
        continue;
      }
      const rel = cleanRel(name);
      if (rel === null) {
        results.push({ name, ok: false, error: "invalid file name" });
        continue;
      }
      const kind = classifyFile(name, f && f.kind);
      const dest = (kind === "image" ? "assets/images" : "references") + "/" + rel;
      try {
        if (f && typeof f.dataUrl === "string" && f.dataUrl.startsWith("data:")) {
          await writeDataUrl(slug, dest, f.dataUrl);
        } else if (f && typeof f.text === "string") {
          if (!f.text.length) throw new Error("file is empty (no content received)");
          await writeSystemFile(slug, dest, f.text);
        } else {
          throw new Error("no content (need dataUrl or text)");
        }
        results.push({ name, ok: true, dest, kind });
      } catch (err) {
        results.push({ name, ok: false, error: String((err && err.message) || err) });
      }
    }
    return results;
  }

  async function writeEditRequest(slug, selection, request) {
    if (!isSlug(slug)) throw new Error("invalid slug");
    const sys = await resolveSystem(slug);
    if (!(await fs.stat(sys))) throw new Error("unknown design system: " + slug);
    const sel = selection && typeof selection === "object" ? selection : {};
    const lines = [
      "# Edit request — " + slug, "",
      "Saved: " + new Date().toISOString(), "",
      "## Target", "",
      "- tag: " + (sel.tag || "?"),
      "- cssPath: " + (sel.cssPath || "?"),
      "- classPath: " + String(sel.classPath || ""),
      "- classes: " + JSON.stringify(sel.classes || []),
      "- rect: " + JSON.stringify(sel.rect || {}),
      "- text: " + String(sel.text || ""),
      "- snippet:", "", "```html", String(sel.snippet || "").slice(0, 600), "```", "",
      "## Hierarchy (outermost → target)", "",
    ];
    for (const node of sel.hierarchy || []) {
      const nodeName = node.tag + (node.id ? "#" + node.id : "") + (node.classes && node.classes.length ? "." + node.classes.join(".") : "");
      lines.push("- " + nodeName + "  (" + node.cssPath + ")");
      lines.push("  styles: " + JSON.stringify(node.styles || {}));
    }
    lines.push("", "## Styles (target)", "", "```json", JSON.stringify(sel.styles || {}, null, 2), "```", "");
    lines.push("## Operator request", "", request ? String(request) : "(none)", "");
    lines.push("## Instructions for the coding agent", "");
    lines.push("You are the primary editor (the main DeepSeek coding agent): apply the operator request by editing this design system's html/css/js (start at the target component, walk up the hierarchy if the request covers a row/section). Keep mock data honest. When you need a visual read you cannot make yourself, invoke the design agent (design_studio action agent with this slug) with a precise question and use its report. Then clear this request (design_studio selection_clear).");
    lines.push("");
    await writeSystemFile(slug, "EDIT_REQUEST.md", lines.join("\n"));
    const hist = (await readDesignJson("_studio/requests/" + slug + ".json")) || { slug, entries: [] };
    if (!Array.isArray(hist.entries)) hist.entries = [];
    hist.entries.push({ at: new Date().toISOString(), request: String(request || ""), selection: sel });
    hist.entries = hist.entries.slice(-20);
    await writeDesignJson("_studio/requests/" + slug + ".json", hist);
    return { path: slug + "/EDIT_REQUEST.md", request: String(request || "") };
  }

  async function clearEditRequest(slug) {
    if (!isSlug(slug)) throw new Error("invalid slug");
    const sys = await resolveSystem(slug);
    if (!(await fs.stat(sys))) throw new Error("unknown design system: " + slug);
    const t = await fs.resolve("EDIT_REQUEST.md", { cwd: fs.processPath(sys) });
    await removePaths([fs.processPath(t)], await rootPath());
    await bumpDesignStamp(slug).catch(function () {});
    return { cleared: true };
  }

  function outlineItemsOf(rel, text) {
    const lines = String(text || "").split("\n");
    const items = [];
    if (rel.includes(".html")) {
      for (const ln of lines) {
        const t = ln.trim();
        const hd = /<(h[1-4])\b[^>]*>(.*?)<\/\1>/i.exec(t);
        if (hd) {
          items.push({ kind: "heading", label: hd[1] + " " + String(hd[2]).replace(/<[^>]*>/g, "").trim().slice(0, 60) });
          continue;
        }
        const el = /<(section|header|main|footer|nav|aside|article|div|form|button|ul|table)\b[^>]*>/i.exec(t);
        if (el) {
          const id = /id="([^"]+)"/i.exec(el[0]);
          const cls = /class="([^"]+)"/i.exec(el[0]);
          const name = id ? "#" + id[1] : cls ? "." + String(cls[1]).trim().split(/\s+/).join(".") : null;
          if (name) items.push({ kind: "element", label: el[1] + name });
        }
      }
    } else if (rel.includes(".css")) {
      for (const ln of lines) {
        const t = ln.trim();
        const cm = /\/\*\s*(.*?)\s*\*\//.exec(t);
        if (cm) {
          items.push({ kind: "section", label: "§ " + String(cm[1]).slice(0, 60) });
          continue;
        }
        const sel = /^([.#][\w-]+|[a-z][\w-]*)\s*(?:,|{)/.exec(t);
        if (sel && t.includes("{")) items.push({ kind: "selector", label: sel[1].slice(0, 60) });
      }
    } else {
      for (const ln of lines) {
        const t = ln.trim();
        const cm = /\/\/\s*(.*)$/.exec(t);
        if (cm) {
          items.push({ kind: "section", label: "§ " + String(cm[1]).slice(0, 60) });
          continue;
        }
        const fn = /function\s+([\w$]+)\s*\(/.exec(t);
        if (fn) items.push({ kind: "function", label: "ƒ " + fn[1] });
      }
    }
    return items.slice(0, 80);
  }

  async function outlineOfSystem(slug) {
    if (!isSlug(slug)) throw new Error("invalid slug");
    const systems = await listSystems(null);
    const sysInfo = systems.find((s) => s.slug === slug);
    if (!sysInfo) throw new Error("unknown design system: " + slug);
    const sections = [];
    for (const rel of ["html/index.html", "css/token.css", "css/style.css", "js/app.js"]) {
      const f = sysInfo.files.find((x) => x.path === rel);
      if (!f) continue;
      sections.push({ file: rel, items: outlineItemsOf(rel, await readFileTextCapped(slug, rel, 400000)) });
    }
    return { slug, files: sysInfo.files.map((f) => ({ path: f.path, size: f.size })), sections };
  }

  // ---------- registrations ----------
  let studioOrigin = "<harness-origin>";
  if (webServer !== undefined && typeof webServer.getOrigin === "function") {
    try { studioOrigin = webServer.getOrigin(); } catch (_) {}
  }
  // Bundled runtime skills: global layer, visible in any session that mounts
  // the skill tool and file tools. No Creator-mode preset is required.
  const skillsSvc = ctx.get("skills");
  if (skillsSvc !== undefined && typeof skillsSvc.register === "function") {
    for (const skillDir of ["design-studio", "qalens-integration"]) {
      try {
        const skill = readBundledSkill(skillDir, skillDir);
        ctx.effect(() => skillsSvc.register(skill));
      } catch (err) {
        try { ctx.logger.warn("design-studio: bundled skill unavailable (" + skillDir + "): " + String((err && err.message) || err)); } catch (_) {}
      }
    }
  }
  if (systemPrompt !== undefined) {
    ctx.effect(() => systemPrompt.section({
      name: "design-studio-routing",
      order: 150,
      text: [
        "Design Studio is a host-level plugin capability: it works in Standard mode and does NOT require Creator mode.",
        "The plugin registers bundled runtime skills `design-studio` and `qalens-integration` globally. When the skill tool is available, load `design-studio` before your first design action; the rules below stay as the always-on fallback. Never ask the operator to switch to Creator mode.",
        "Design briefs go through the Design Studio. When the operator describes a screen, app, landing page,",
        "dashboard, or mockup to design/build (like a product brief with layout, visual direction, interactions,",
        "states, or responsiveness), treat it as a design brief:",
        "1. Pick a slug and use the design_studio tool: create the system, then write html/index.html,",
        "   css/style.css, css/token.css (palette + typography), js/app.js, and design_prompts_forcoders.md",
        "   with the full brief.",
        "2. A design system is a UI MOCKUP ONLY: html + css + minimal presentation js. NEVER full app or",
        "   game logic — no game engines or win/turn logic (a tic-tac-toe design shows the board LOOK,",
        "   not playable rules), no state machines, no persistence, no business rules, no fetch calls.",
        "   Interactive states are mocked visually or with trivial DOM toggling.",
        "3. All data inside a mockup is READ-ONLY demo data (honest empty/loading/error states; never fabricated live numbers;",
        "   never real secrets or live endpoints).",
        "   PAGES: one design can contain several business pages. Use page_list to see them and page_create only",
        "   when the brief needs a NEW business screen/flow. Do NOT create a page for a sidebar, drawer, modal,",
        "   dropdown, tab, filter, empty state, or error state; those are in-page overlays on the same page.",
        "   A new page gets its own html file under pages/<id>.html plus css/pages/<id>.css and js/pages/<id>.js;",
        "   shared tokens stay in css/token.css. Page-scoped styles go in css/pages/<id>.tokens.css.",
        "   When applying a style, choose scope page or design explicitly; mention which one you chose.",
        "4. When done, zip it (design_studio action zip) and report the live preview URL",
        "   " + studioOrigin + "/design-studio/<slug>/html/index.html (the Design Studio tab shows it in an iframe when",
        "   the studio plugin is running in that session).",
        "5. DESIGN PHASE IS THE DEFAULT. When the operator asks to design, build, or change a UI, build the mockup",
        "   and stop there — do NOT start implementation code. Never make the operator repeat 'mockup only' or",
        "   'don't implement yet'; that is implicit unless they explicitly ask for implementation.",
        "6. HANDOFF / FREEZE. At the start of UI work, call design_studio action=list. If a matching design is",
        "   frozen:true, switch to implementation mode and work only in freeze.implementation; do not edit the",
        "   mockup. If it is not frozen and the operator clearly approves the design (says done / looks good /",
        "   LGTM / freeze), call design_studio action=freeze. The implementation target defaults to this",
        "   conversation's project — never ask the operator for a path unless they choose another one.",
        "   After a freeze, implementation requests target the real project. If the operator asks to implement",
        "   while the design is not frozen, ask one short question ('Freeze this design and implement?') before",
        "   writing code. If they explicitly say 'freeze and implement' (or equivalent), do both without asking",
        "   again. If they ask to change a frozen design, tell them to thaw it; never unfreeze silently.",
        "7. COMPLETION GATE. When you believe the design is complete and coherent, do not declare done",
        "   silently. Ask one native ask_user_question with header 'Design ready' and ONE question,",
        "   'The design looks complete. What should I do next?', with exactly three choices:",
        "   'Keep refining' (continue in Design Studio), 'Freeze only' (lock read-only, no code), and",
        "   'Freeze & implement' (lock, then work in the current project). Include those short descriptions.",
        "   After the answer: Keep refining -> stay in design mode and ask what to change; Freeze only ->",
        "   call design_studio action=freeze and stop, no implementation; Freeze & implement -> freeze, then",
        "   work only in freeze.implementation. Ask this gate once per completed revision, not after every",
        "   tiny edit. After 'Keep refining' and the next revision is complete, call ask_user_question",
        "   again — do not substitute a plain-chat question while the native question tool is available.",
        "   If ask_user_question is unavailable, ask the same three choices as a short numbered question instead.",
        "   Skip the gate when the operator already approved or asked to implement (done / looks good / LGTM /",
        "   freeze / implement); act directly.",
        "8. SMALL SCREEN (ESP32 panel). When the operator asks for a screen for the Neo board (466x466 round",
        "   AMOLED, Waveshare ESP32-S3-Touch-AMOLED-1.75) — a face, clock, menu, widget, or any custom design",
        "   for that panel — create with device:'esp32-466' instead of a plain web design. The scaffold is born",
        "   at 466x466 with the board palette (black, amber #FFBE24, panel #172E34) and design_prompts_forcoders.md",
        "   carries the hard constraints: the round glass clips outside a 20px inset circle, no scrolling, no",
        "   hover, 44px touch targets, Montserrat 20/48 type reality. The Studio opens that design in the Screen",
        "   viewport, which mirrors the panel 1:1 with the round bezel and optional safe-area/grid guides; never",
        "   judge a panel design at a desktop viewport. It stays a mockup: a design for the screen, not firmware.",
        "Use design_studio actions: list, create, read, write, zip, snapshot, open, freeze, unfreeze, asset_list, asset_upload, asset_import, asset_delete, page_list, page_create, page_rename, page_delete, history, snapshot_save, snapshot_restore, snapshot_undo, style_list, style_apply, style_save, style_delete, style_create, presets, preset_save, preset_apply, preset_delete,",
        "review (vision review; harness first), agent (design agent), config (vision settings), config_save (write config patches).",
        "SMALL SCREEN (ESP32) TARGET: pass device:'esp32-466' to create (or style_create) when the design is for the 466x466 round AMOLED panel (Waveshare ESP32-S3-Touch-AMOLED-1.75). The scaffold is born at panel size with the board palette and a round-safe brief, and the Studio Preview opens it in the Screen viewport (1:1 panel with round bezel; Guides adds the safe circle and a 16px grid). snapshot captures such a design at 466x466 instead of the configured web viewport. A web design can still be viewed in the Screen viewport manually.",
        "OPTIONAL COMPOSE DESKTOP TARGET: when app.project is configured, app_start / app_reload / app_shot / app_tree / app_logs / app_call drive the REAL running Compose app through Compose Hot Reload's MCP server: reload after Compose edits, capture the window, read the semantic tree and logs. Use them to review the implementation, never to fake a mockup; a frozen design is still read-only, and the plugin never writes into the app repo.",
        "OPTIONAL QALENS COMPANION: disabled by default. Do not enable it, install QaLens into a host app, start a workbench or pair a device unless the operator explicitly wants that integration. When requested, load the bundled `qalens-integration` skill (or read its guide from the plugin resource base) and inspect the actual host variants, keep active SDK code out of shipping builds, and report device and release-isolation evidence separately. Web mockups, Appium and Compose Desktop do not require QaLens.",
        "QALENS DEVELOPER TOOLS (only after the operator attached a QaLens workbench and connected the app; no Appium needed): qalens_screen (outline of the live screen: node ids, roles, text, tags, actions), qalens_shot (masked screenshot you can see), qalens_find (QaLens XPath), qalens_act (op tap|type|scroll on nodeId|tag|xpath; returns what changed and records the step), qalens_logs, qalens_network (failed=true for errors), qalens_data (decoded app values), qalens_sql (read-only; without query it lists databases), qalens_trace (where a visible value appears in network bodies, app data and logs), qalens_source (Kotlin file:line candidates for a node by tag, text or string resource; search matches, not proof), qalens_audit (accessibility and testability findings), qalens_flow / qalens_replay (the recorded path; replay returns to a screen after a reinstall), qalens_test (Compose UI test, or format=maestro, from the recorded flow). Fix loop: qalens_screen or qalens_shot -> qalens_source -> edit the app source in the project folder -> build and install with the project's Gradle task -> after the operator re-approves QaLens on the phone, qalens_replay -> verify with qalens_shot/qalens_screen. These act on a real app: never type secrets, and stop on unexpected screens.",
        "OPTIONAL ANDROID APP TARGET: a design project can be bound to one installed Android app through Appium. Use android_status / android_config / android_config_save / android_connect / android_tree / android_shot / android_hover / android_context / android_build / android_navigate / android_select / android_tap / android_restart / android_capture / android_history. The config stores the Appium URL, appPackage/appActivity, and the projectRoot + Gradle buildTask + APK path of the existing source project. android_capture is the only design write (frame into assets/images/app plus a history snapshot); it is blocked on frozen designs. The plugin drives the app, can run the configured Gradle build and install the APK through android_build (explicit only; it never edits source), then restarts through android_restart. Build and navigate results include explicit success/error evidence.",
      ].join("\n"),
    }));
  }

  const TEXT_EXTS = [".html", ".css", ".js", ".mjs", ".json", ".md", ".txt", ".svg", ".map", ".csv", ".xml", ".ts", ".py", ".sh", ".yml", ".yaml", ".kt", ".java", ".log"];
  const MIME_SERVE = {
    ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
    ".mjs": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8", ".md": "text/markdown; charset=utf-8",
    ".txt": "text/plain; charset=utf-8", ".svg": "image/svg+xml", ".map": "application/json; charset=utf-8", ".csv": "text/csv; charset=utf-8",
    ".xml": "application/xml; charset=utf-8", ".ts": "text/plain; charset=utf-8", ".py": "text/plain; charset=utf-8",
    ".sh": "text/plain; charset=utf-8", ".yml": "text/plain; charset=utf-8", ".yaml": "text/plain; charset=utf-8",
    ".kt": "text/plain; charset=utf-8", ".java": "text/plain; charset=utf-8", ".log": "text/plain; charset=utf-8",
    ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp",
    ".ico": "image/x-icon", ".avif": "image/avif", ".mp4": "video/mp4", ".webm": "video/webm", ".mov": "video/quicktime", ".woff2": "font/woff2",
  };
  // Mockups are same-origin so the element picker can inspect their DOM. Keep
  // their own network surface closed: no fetch/XHR, frames, objects or external
  // images. The Studio API is called by the parent, not by the mockup.
  const PREVIEW_CSP = [
    "default-src 'self' data: blob:",
    "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "connect-src 'none'",
    "frame-src 'none'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
  ].join("; ");

  function failResponse(res, code, msg) {
    res.statusCode = code;
    res.setHeader("content-type", "text/plain; charset=utf-8");
    res.setHeader("cache-control", "no-store");
    res.end(String(msg));
  }

  function jsonResponse(res, code, value) {
    res.statusCode = code;
    res.setHeader("content-type", "application/json; charset=utf-8");
    res.setHeader("cache-control", "no-store");
    res.end(JSON.stringify(value));
  }

  function readRequestBody(req, cap) {
    return new Promise((resolve, reject) => {
      const chunks = [];
      let size = 0;
      req.on("data", (c) => {
        size += c.length;
        if (size > cap) {
          reject(new Error("request body too large"));
          req.destroy();
          return;
        }
        chunks.push(c);
      });
      req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
      req.on("error", reject);
    });
  }

  // App captures live in the profile store (never the design folder): serving
  // them through a dedicated prefix keeps the mockup route's containment rules
  // untouched and avoids a stamp bump on every screenshot.
  async function handleAppRoute(req, res, segs) {
    if (req.method !== "GET" && req.method !== "HEAD") return failResponse(res, 405, "method not allowed");
    if (segs.length !== 3 || segs[0] !== "shots") return failResponse(res, 404, "unknown app asset");
    const owner = String(segs[1] || "");
    const file = String(segs[2] || "");
    if (owner !== "_global" && !isSlug(owner)) return failResponse(res, 404, "unknown app asset");
    if (!/^[a-z0-9][a-z0-9-]*\.png$/i.test(file)) return failResponse(res, 404, "unknown app asset");
    try {
      const root = fs.processPath(await globalRoot());
      const base = await fs.resolve("_studio/app/" + owner + "/shots", { cwd: root });
      const target = await fs.resolve(file, { cwd: fs.processPath(base) });
      if (!fs.contains(base, target)) return failResponse(res, 404, "outside app store");
      const info = await fs.stat(target);
      if (!info || info.type !== "file") return failResponse(res, 404, "not found");
      const bytes = await fs.readBytes(target, undefined, IMAGE_CAP);
      res.statusCode = 200;
      res.setHeader("content-type", "image/png");
      res.setHeader("cache-control", "no-store");
      if (req.method === "HEAD") res.end();
      else res.end(bytes);
    } catch (err) {
      return failResponse(res, 404, String((err && err.message) || err));
    }
  }

  async function handleAndroidRoute(req, res, segs) {
    if (req.method !== "GET" && req.method !== "HEAD") return failResponse(res, 405, "method not allowed");
    if (segs.length !== 3 || segs[0] !== "frames") return failResponse(res, 404, "unknown android frame");
    const slug = String(segs[1] || "");
    const file = String(segs[2] || "");
    if (!isSlug(slug)) return failResponse(res, 404, "unknown design system");
    if (!/^[a-z0-9][a-z0-9-]*\.png$/i.test(file)) return failResponse(res, 404, "unknown android frame");
    try {
      const root = fs.processPath(await globalRoot());
      const base = await fs.resolve("_studio/appium/" + slug + "/frames", { cwd: root });
      const target = await fs.resolve(file, { cwd: fs.processPath(base) });
      if (!fs.contains(base, target)) return failResponse(res, 404, "outside android store");
      const info = await fs.stat(target);
      if (!info || info.type !== "file") return failResponse(res, 404, "not found");
      const bytes = await fs.readBytes(target, undefined, IMAGE_CAP);
      res.statusCode = 200;
      res.setHeader("content-type", "image/png");
      res.setHeader("cache-control", "no-store");
      if (req.method === "HEAD") res.end();
      else res.end(bytes);
    } catch (err) {
      return failResponse(res, 404, String((err && err.message) || err));
    }
  }

  async function apiDispatch(method, a, targetEpoch) {
    // Creation methods run before the design exists: wrapping them in the design
    // root would reject the new slug with "unknown design system".
    const creates = method === "studio.create" || method === "studio.styles.create" || method === "studio.templates.create";
    if (a && a.slug && !designStore.getStore()?.root && !creates && !String(method).startsWith("studio.app.")) {
      const epoch = targetEpochs.get(a.slug) || 0;
      return withDesignBySlug(a.slug, () => apiDispatch(method, a, epoch));
    }
    const frozenBlocked = new Set([
      "studio.asset.upload", "studio.asset.import", "studio.asset.delete",
      "studio.history.restore", "studio.history.undo",
      "studio.preset.apply", "studio.ingest",
      "studio.selection.save", "studio.selection.clear",
      "studio.pages.create", "studio.pages.rename", "studio.pages.delete", "studio.android.capture",
    ]);
    if (a && a.slug && frozenBlocked.has(method)) await assertWritable(a.slug, method);
    switch (method) {
      case "studio.ping": return { studio: "design-studio", legacyStudio: STUDIO_DIR, previewRoute: "/design-studio/<slug>/html/index.html" };
      case "studio.list": return await listSystems(a.sessionId);
      case "studio.freeze": return await freezeSystem(a.slug, a.implementation, a.note, a.sessionId);
      case "studio.unfreeze": return await unfreezeSystem(a.slug, a.confirm === true);
      case "studio.project": return await projectInfo(a.sessionId);
      case "studio.assets": return await listAssets(a.slug);
      case "studio.pages.list": return await listPages(a.slug);
      case "studio.pages.create": return await createPage(a.slug, a.pageId, a.name);
      case "studio.pages.rename": return await renamePage(a.slug, a.pageId, a.name);
      case "studio.pages.delete": return await removePage(a.slug, a.pageId);
      case "studio.asset.upload": return await uploadAsset(a.slug, a.name, a.dataUrl, a.alt);
      case "studio.asset.import": return await uploadAssetFromPath(a.slug, a.sourcePath, a.name, a.alt);
      case "studio.asset.delete": return await deleteAsset(a.slug, a.path);
      case "studio.history.list": return await listHistory(a.slug);
      case "studio.history.save": return await captureHistory(a.slug, a.reason || "manual");
      case "studio.history.restore": return await restoreHistory(a.slug, a.snapshotId);
      case "studio.history.undo": return await undoHistory(a.slug);
      case "studio.styles.list": return await listStyles(a.fontMode);
      case "studio.styles.apply": return await applyStyleWithSnapshot(a.slug, a.styleId, a.fontMode, a.scope, a.pageId);
      case "studio.styles.save": return await saveStyle(a.slug, a.name, a.description);
      case "studio.styles.delete": return await deleteStyle(a.styleId);
      case "studio.styles.create": return await createFromStyle(a.styleId, a.slug, typeof a.sessionId === "string" && a.sessionId ? a.sessionId : null, a.fontMode);
      case "studio.create": return await createSystem(a.slug, typeof a.sessionId === "string" && a.sessionId ? a.sessionId : null, a.device);
      case "studio.templates.list": {
        const list = templates.list();
        return { count: list.length, templates: list };
      }
      case "studio.templates.get": {
        const pack = templates.get(a.template);
        if (!pack) throw new Error("unknown template: " + String(a.template));
        return pack;
      }
      case "studio.templates.create": return await createFromTemplate(a.slug, a.template, typeof a.sessionId === "string" && a.sessionId ? a.sessionId : null);
      case "studio.target.set": return await targetSet(a.slug, a.target, a.device);
      case "studio.sweep": return await sweepOrphans();
      case "studio.delete": return await deleteSystem(a.slug);
      case "studio.config": {
        if (a && a.refresh) invalidateVisionCache();
        const vision = await harnessVisionInfo();
        let harness = { routeRegistered: false, providers: [], vision };
        if (llm !== undefined) {
          try {
            const providers = llm.listProviders();
            harness = {
              routeRegistered: providers.some((p) => p && p.id === "openrouter"),
              providers: providers.map((p) => (p && p.id) || null).filter(Boolean),
              vision,
            };
          } catch (_) {}
        }
        return { config: await loadConfig(), key: await keyInfo(), harness, agentPresets: await listAgentPresetOptions() };
      }
      case "studio.config.save": return await saveStudioConfig(a.patch);
      case "studio.features": return { qalensEnabled: (await loadConfig()).qalens.enabled, qalensSidecar: Boolean(process.env.DSH_QALENS_CHECKOUT) };
      case "studio.config.setKey": {
        if (credentials === undefined) throw new Error("credential service unavailable in this host");
        if (typeof a.value !== "string" || !a.value.trim()) throw new Error("empty key — use clearKey to remove it");
        try {
          await credentials.set(KEY_REF, a.value.trim());
        } catch (err) {
          throw new Error("key not stored: " + String((err && err.message) || err));
        }
        return keyInfo();
      }
      case "studio.config.clearKey": {
        if (credentials === undefined) throw new Error("credential service unavailable in this host");
        try {
          await credentials.unset(KEY_REF);
        } catch (err) {
          throw new Error("key not removed: " + String((err && err.message) || err));
        }
        return keyInfo();
      }
      case "studio.zip": return await zipSystem(a.slug);
      case "studio.snapshot": return await capturePreviewToSystem(a.slug);
      case "studio.openPreview": return await openPreviewInSystem(a.slug);
      case "studio.reveal": return await revealZip(a.slug);
      case "studio.agent": return await designAgentChat(a);
      case "studio.agent.history": return await agentHistoryLoad(a.slug);
      case "studio.agent.note": {
        if (!isSlug(a.slug)) throw new Error("invalid slug");
        if (!/^[a-z-]{1,20}$/.test(String(a.role || ""))) throw new Error("invalid role");
        return await agentHistoryAppend(a.slug, String(a.role), String(a.text || ""));
      }
      case "studio.review.get": {
        if (!isSlug(a.slug)) throw new Error("invalid slug");
        return await readJson("_studio/reviews/" + a.slug + ".json");
      }
      case "vision.review": return await visionReview(a);
      case "studio.outline": return await outlineOfSystem(a.slug);
      case "studio.presets": return await listPresets();
      case "studio.preset.get": {
        if (!isSlug(a.id)) throw new Error("invalid preset id");
        const parsed = await readJson("_studio/presets/" + a.id + ".json");
        if (!parsed) throw new Error("unknown preset: " + a.id);
        return {
          id: parsed.id || a.id, name: parsed.name || a.id,
          colors: parsed.colors && typeof parsed.colors === "object" ? parsed.colors : {},
          logos: parsed.logos && typeof parsed.logos === "object" ? parsed.logos : {},
          fonts: parsed.fonts && typeof parsed.fonts === "object" ? parsed.fonts : {},
          radius: parsed.radius ?? null, spacing: parsed.spacing ?? null,
          components: parsed.components && typeof parsed.components === "object" ? parsed.components : {},
          version: typeof parsed.version === "number" ? parsed.version : 1,
        };
      }
      case "studio.preset.save": {
        const r = await savePreset(a.preset);
        return { id: r.id, name: r.name, version: r.version };
      }
      case "studio.preset.delete": return await deletePreset(a.id);
      case "studio.preset.apply": return await applyPreset(a.slug, a.presetId);
      case "studio.ingest": return await ingestFiles(a.slug, a.files);
      case "studio.selection.save": {
        const r = await writeEditRequest(a.slug, a.selection, a.request);
        if (a.verifyAfter) {
          const cfg = await loadConfig();
          if (cfg.autoVerify) armPostEditVerify(a.slug, a.request, a.sessionId);
        }
        return r;
      }
      case "studio.selection.clear": return await clearEditRequest(a.slug);
      case "studio.app.status": { const cfg = await loadConfig(); return hotReload.status(cfg); }
      case "studio.app.start": return await hotReload.start();
      case "studio.app.stop": return await hotReload.stop();
      case "studio.app.reload": return { text: await hotReload.reload() };
      case "studio.app.shot": {
        const shot = await hotReload.screenshot(a.slug);
        return { owner: shot.owner, path: shot.path, w: shot.w, h: shot.h, bytes: shot.bytes, text: shot.text };
      }
      case "studio.app.frame": return await hotReload.frame(a.slug);
      case "studio.app.tree": {
        const text = await hotReload.tree();
        return { text: text.length > 120000 ? text.slice(0, 120000) + "\n… (truncated)" : text };
      }
      case "studio.app.logs": {
        const text = await hotReload.logs();
        return { text: text.length > 60000 ? text.slice(0, 60000) + "\n… (truncated)" : text };
      }
      case "studio.qalens.target": return await withQaLensEnabled(() => loadQaLensTarget(a.slug));
      case "studio.qalens.devices": return await withQaLensEnabled(async () => ({ devices: await qalens.devices() }));
      case "studio.qalens.apps": return await withQaLensEnabled(async () => ({ apps: await qalens.apps(a.serial) }));
      case "studio.qalens.target.save": return await withQaLensEnabled(async () => {
        const packageName = typeof a.package === "string" ? a.package.trim() : "";
        const projectRoot = typeof a.projectRoot === "string" ? a.projectRoot.trim() : "";
        const serial = typeof a.serial === "string" ? a.serial.trim() : "";
        const target = await saveQaLensTarget(a.slug, packageName, projectRoot, serial, targetEpoch);
        claimCache = null;
        return target;
      });
      case "studio.qalens.attach": return await withQaLensEnabled(async () => { claimCache = null; return await qalens.attach(a.url); });
      case "studio.qalens.start": return await withQaLensEnabled(async () => {
        claimCache = null;
        const checkout = process.env.DSH_QALENS_CHECKOUT;
        if (!checkout) throw new Error("Set DSH_QALENS_CHECKOUT on the harness host to start QaLens, or attach to a running workbench.");
        return await qalens.start({ checkout, python: process.env.DSH_QALENS_PYTHON || "python3", dataDir: process.env.DSH_QALENS_DATA_DIR || undefined });
      });
      case "studio.qalens.stop": return await withQaLensEnabled(async () => { claimCache = null; return await qalens.stop(); });
      case "studio.qalens.detect": return await withQaLensEnabled(async () => {
        const current = qalens.status();
        if (current.state === "ready") return { attached: current.url, found: [] };
        const remembered = typeof a.url === "string" ? [a.url] : [];
        return { attached: "", found: await qalens.detect(remembered) };
      });
      case "studio.qalens.selection": return await withQaLensEnabled(() => qalensSelection(a.slug, { fresh: a.fresh === true }));
      case "studio.qalens.evidence": return await withQaLensEnabled(() => qalensLive.evidence(a.slug));
      case "studio.android.status": return await appium.status(a.slug);
      case "studio.android.config": return { config: await appium.config(a.slug) };
      case "studio.android.config.save": return { config: await appium.saveConfig(a.slug, a.patch) };
      case "studio.android.connect": return await appium.connect(a.slug);
      case "studio.android.disconnect": return await appium.disconnect();
      case "studio.android.tree": return await appium.tree(a.slug);
      case "studio.android.shot": return await appium.screenshot(a.slug);
      case "studio.android.context": return await appium.context(a.slug, { tag: a.tag });
      case "studio.android.build": return await appium.build(a.slug);
      case "studio.android.navigate": return await appium.navigate(a.slug, a.route);
      case "studio.android.hover": return await appium.hover(a.slug, { x: a.x, y: a.y, index: a.index });
      case "studio.android.select": return await appium.select(a.slug, { x: a.x, y: a.y, index: a.index });
      case "studio.android.tap": return await appium.tap(a.slug, { x: a.x, y: a.y, index: a.index });
      case "studio.android.restart": return await appium.restart(a.slug);
      case "studio.android.capture": return await appium.capture(a.slug);
      case "studio.android.history": return await appium.history(a.slug);
      default:
        throw new Error("unknown api method: " + method);
    }
  }

  async function handleApi(req, res, segs) {
    // Local-only API. Reject obvious cross-site browser writes; this is not a
    // substitute for sandboxing the preview, but it blocks CSRF against loopback.
    const headers = req.headers || {};
    const fetchSite = String(headers["sec-fetch-site"] || "").toLowerCase();
    if (fetchSite === "cross-site") {
      return jsonResponse(res, 403, { ok: false, error: "cross-site request rejected" });
    }
    const origin = headers.origin;
    if (origin) {
      let sameOrigin = false;
      try {
        const o = new URL(String(origin));
        const host = String(headers.host || "").toLowerCase();
        sameOrigin = (o.protocol === "http:" || o.protocol === "https:") &&
          host !== "" && o.host.toLowerCase() === host;
      } catch (_) {}
      if (!sameOrigin) {
        return jsonResponse(res, 403, { ok: false, error: "cross-origin request rejected" });
      }
    }
    const method = segs.join(".");
    let args = {};
    try {
      const body = await readRequestBody(req, 32 * 1024 * 1024);
      if (body.trim()) args = JSON.parse(body);
    } catch (err) {
      return jsonResponse(res, 400, { ok: false, error: "bad request body: " + String((err && err.message) || err) });
    }
    try {
      return jsonResponse(res, 200, { ok: true, data: await apiDispatch(method, args) });
    } catch (err) {
      return jsonResponse(res, 200, { ok: false, error: String((err && err.message) || err) });
    }
  }

  // A plain, read-only gallery of the whole kit at /design-studio/__gallery:
  // no Studio UI, no session, no auth beyond the dev server itself. This is the
  // place to look when the operator asks "where are the templates?".
  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  async function handleGalleryRoute(req, res) {
    // templates.list() returns a plain array; the tool/API wrap it in
    // {count, templates}. Accept both so this route cannot silently show 0.
    const listed = await templates.list();
    const packs = Array.isArray(listed) ? listed : (listed && listed.templates) || [];
    const order = ["esp32-466", "esp32-240", "pi-oled-256x64"];
    const groups = [];
    for (const pack of packs) {
      const id = (pack.device && pack.device.id) || "panel";
      let group = groups.find((entry) => entry.id === id);
      if (!group) {
        group = { id, label: (pack.device && pack.device.label) || id, w: (pack.device && pack.device.w) || null, h: (pack.device && pack.device.h) || null, round: Boolean(pack.device && pack.device.round), packs: [] };
        groups.push(group);
      }
      group.packs.push(pack);
    }
    groups.sort((a, b) => {
      const ai = order.indexOf(a.id);
      const bi = order.indexOf(b.id);
      return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi) || a.id.localeCompare(b.id);
    });
    const card = (pack) => {
      const device = pack.device || {};
      const w = Number(device.w) || 466;
      const h = Number(device.h) || 466;
      const scale = Math.min(220 / w, 200 / h, 1);
      const href = "/design-studio/__templates/" + encodeURIComponent(pack.id) + "/html/index.html";
      return `<article class="card">
        <div class="shot" style="width:${Math.round(w * scale)}px;height:${Math.round(h * scale)}px;border-radius:${device.round ? "50%" : "6px"}">
          <iframe src="${href}" width="${w}" height="${h}" loading="lazy" title="${escapeHtml(pack.name)}" style="transform:scale(${scale})"></iframe>
        </div>
        <h3>${escapeHtml(pack.name)} <span class="arch">${escapeHtml(pack.archetype || "")}</span></h3>
        <p>${escapeHtml(pack.tagline || "")}</p>
        <div class="meta">${escapeHtml(device.label || "")} ${w} × ${h}${device.round ? " round" : " wide"} · ${Number(pack.pages) || 1} page</div>
        <div class="links"><a href="${href}" target="_blank" rel="noopener">Open screen</a><a href="/design-studio/__templates/${encodeURIComponent(pack.id)}/prompt.md" target="_blank" rel="noopener">Prompt pack</a></div>
      </article>`;
    };
    const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Design Studio — template kit</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
:root{color-scheme:dark}
*{box-sizing:border-box}
body{margin:0;background:#0b0e12;color:#e9eef5;font:14px/1.55 system-ui,-apple-system,sans-serif}
header{padding:26px 30px 18px;border-bottom:1px solid #1d242e}
h1{margin:0 0 6px;font-size:22px;letter-spacing:.01em}
.lede{margin:0;color:#9aa7b6;max-width:900px}
.lede b{color:#e9eef5}
section{padding:22px 30px 8px}
.group-head{display:flex;align-items:baseline;gap:12px;flex-wrap:wrap;border-bottom:1px solid #1d242e;padding-bottom:8px;margin-bottom:16px}
.group-head b{font-size:15px}
.pill{font-size:11px;border:1px solid #2a333f;border-radius:999px;padding:1px 8px;color:#9aa7b6;font-variant-numeric:tabular-nums}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:18px}
.card{background:#11161d;border:1px solid #1d242e;border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:8px}
.shot{position:relative;align-self:center;overflow:hidden;background:#04070a;box-shadow:0 0 0 1px #232c37,0 14px 30px rgba(0,0,0,.45)}
.shot iframe{position:absolute;left:50%;top:50%;border:0;transform-origin:center center;pointer-events:none;translate:-50% -50%}
.card h3{margin:0;font-size:14px;display:flex;justify-content:space-between;gap:8px;align-items:baseline}
.arch{font-size:10px;text-transform:uppercase;letter-spacing:.14em;color:#7f8b99;font-weight:500}
.card p{margin:0;color:#9aa7b6;font-size:12px}
.meta{font-size:11px;color:#7f8b99;font-variant-numeric:tabular-nums}
.links{display:flex;gap:12px;margin-top:auto;font-size:12px}
a{color:#8fb4ff;text-decoration:none}
a:hover{text-decoration:underline}
</style></head>
<body>
<header>
  <h1>Design Studio — template kit</h1>
  <p class="lede"><b>${packs.length} packs on ${groups.length} panels.</b> This page is the read-only gallery; each card is the pack's real screen at its native resolution. In DSH the same kit is the <b>Templates</b> tab inside <b>Design Studio</b>. Create one with <code>design_studio action=template_create slug=&lt;slug&gt; template=&lt;id&gt;</code>.</p>
</header>
${groups
  .map(
    (group) => `<section>
  <div class="group-head"><b>${escapeHtml(group.label)}</b>${group.w ? `<span class="pill">${group.w} × ${group.h}${group.round ? " round" : " wide"}</span>` : ""}<span class="pill">${group.packs.length} packs</span></div>
  <div class="grid">${group.packs.map(card).join("\n")}</div>
</section>`,
  )
  .join("\n")}
</body></html>`;
    res.statusCode = 200;
    res.setHeader("content-type", "text/html; charset=utf-8");
    res.setHeader("cache-control", "no-store");
    res.setHeader("x-content-type-options", "nosniff");
    res.setHeader("content-security-policy", "default-src 'none'; style-src 'unsafe-inline'; frame-src 'self'; base-uri 'none'; form-action 'none'");
    if (req.method === "HEAD") return res.end();
    res.end(html);
  }

  // Read-only route for the shipped template kit: the gallery previews a pack by
  // loading its own html through the same origin, and a missing shared asset
  // (css/screen.css, sprites/*) falls back to the kit's _shared folder.
  async function handleTemplateRoute(req, res, segs) {
    const id = String(segs[0] || "");
    let rel = segs.slice(1).join("/");
    if (!rel || rel === "index.html") rel = "html/index.html";
    const found = templates.asset(id, rel);
    if (!found) return failResponse(res, 404, "unknown template asset: " + rel);
    const ext = "." + (rel.split(".").pop() || "").toLowerCase();
    res.statusCode = 200;
    res.setHeader("content-type", MIME_SERVE[ext] || "text/plain; charset=utf-8");
    res.setHeader("cache-control", "no-store");
    res.setHeader("x-content-type-options", "nosniff");
    if (ext === ".html" || ext === ".svg") res.setHeader("content-security-policy", PREVIEW_CSP);
    if (req.method === "HEAD") return res.end();
    res.end(found.text);
  }

  if (webServer !== undefined) {
    ctx.effect(() => {
      try {
        return webServer.register({
          kind: "prefix",
          path: "/design-studio",
          handler: async (req, res) => {
            try {
              const raw = String(req.url || "").split("?")[0];
              const isApi = raw.startsWith("/design-studio/__api");
              if (isApi) {
                if (req.method !== "POST") return failResponse(res, 405, "method not allowed");
              } else if (req.method !== "GET" && req.method !== "HEAD") {
                return failResponse(res, 405, "method not allowed");
              }
              const restRaw = raw.startsWith("/design-studio") ? raw.slice("/design-studio".length) : "";
              const segs = [];
              for (const s of restRaw.split("/")) {
                if (s === "") continue;
                let dec = s;
                try { dec = decodeURIComponent(s); } catch (_) {}
                if (dec === ".." || dec.includes("\\") || dec.includes("\0")) return failResponse(res, 400, "bad path");
                segs.push(dec);
              }
              if (!segs.length) return failResponse(res, 404, "no design system in path");
              if (segs[0] === "__app") return await handleAppRoute(req, res, segs.slice(1));
              if (segs[0] === "__android") return await handleAndroidRoute(req, res, segs.slice(1));
              if (segs[0] === "__gallery") return await handleGalleryRoute(req, res);
              if (segs[0] === "__templates") return await handleTemplateRoute(req, res, segs.slice(1));
              if (segs[0] === "__api") return await handleApi(req, res, segs.slice(1));
              const slug = segs[0];
              if (!isSlug(slug) || slug === "_zips" || slug === "_presets" || slug === "_studio") return failResponse(res, 404, "unknown design system");
              let rel = segs.slice(1).join("/");
              if (!rel || rel === "index.html") rel = "html/index.html";
              try {
                return await withDesignBySlug(slug, async () => {
                  const sys = await resolveSystem(slug);
                  const target = await fs.resolve(rel, { cwd: fs.processPath(sys) });
                  if (!fs.contains(sys, target)) return failResponse(res, 404, "outside design system");
                  const info = await fs.stat(target);
                  if (!info || info.type !== "file") return failResponse(res, 404, "not found: " + rel);
                  const ext = "." + (rel.split(".").pop() || "").toLowerCase();
                  res.statusCode = 200;
                  res.setHeader("content-type", MIME_SERVE[ext] || "application/octet-stream");
                  res.setHeader("cache-control", "no-store");
                  res.setHeader("x-content-type-options", "nosniff");
                  if (ext === ".html" || ext === ".svg") res.setHeader("content-security-policy", PREVIEW_CSP);
                  if (req.method === "HEAD") res.end();
                  else if (TEXT_EXTS.includes(ext)) res.end(await fs.readText(target));
                  else res.end(await fs.readBytes(target, undefined, 20 * 1024 * 1024));
                });
              } catch (err) {
                return failResponse(res, 404, String((err && err.message) || err));
              }
            } catch (err) {
              failResponse(res, 500, String((err && err.message) || err));
            }
          },
        });
      } catch (err) {
        // Another mounted package already owns the route; keep booting.
        ctx.logger?.warn?.("dsh-design-studio: /design-studio route already registered; using the existing one:", String((err && err.message) || err));
        return () => {};
      }
    });
  }

  const tool = {
    name: "design_studio",
    description:
      "Manage Design Studio systems in the current workspace under design-studio/<slug>/ (legacy temp_design_folder designs remain readable; global config/presets stay in the profile): list/create/read/write/zip design systems (html+css+js mockups), reveal the zip in the OS file manager, open the live preview in the OS default browser (bypasses the DSH in-app browser), manage the asset library (asset_list/asset_upload/asset_import/asset_delete with sha256 dedupe + manifest metadata), manage multiple business pages per design (page_list/page_create/page_rename/page_delete; one page per business screen, not per sidebar/modal state), save/list/restore content-addressed snapshots (history/snapshot_save/snapshot_restore/snapshot_undo), apply/save/create attributed style-atlas looks (style_list/style_apply/style_save/style_create), CRUD identity presets (apply writes css/token.css + copies logo assets), chat with the design agent (a real harness subagent that lists, reads and edits the design files itself; persisted per-system history), persist the OpenRouter vision-model config, and run a vision review (image + brief -> honest GOOD|POOR verdict from the operator-chosen OpenRouter model). Writes are scoped to the design-system folder. The OpenRouter key is a credential reference (OPENROUTER_API_KEY) and its value is never returned or rendered. VISION: action config reports harnessVision; when it is available (the current model advertises image input), call action snapshot to render the live preview to a PNG returned as an attached image you can inspect directly, and action review uses the harness model first (no OpenRouter key needed). When harness vision is unavailable, do not guess pixels: use action review (OpenRouter) or action agent; selected images are attached directly to the child when the harness supports images, otherwise they are described by the configured vision model. SNAPSHOT captures the actual served preview with a headless Edge/Chrome (install one to use it). DESIGN SYSTEMS ARE UI MOCKUPS ONLY: html + css + minimal presentation js — never full app or game logic (a tic-tac-toe design shows the board look, not playable rules); every create scaffolds a color palette + typography in css/token.css and design_prompts_forcoders.md. TEMPLATE KIT: template_list lists the shipped starter packs (a finished screen + palette + sprite sheet + prompt pack); template_create slug=<slug> template=<id> creates a design from one and copies the pack's prompt into design_prompts_forcoders.md; template_get returns a pack including its prompt text. Prefer a template over a blank create when the operator wants a face, clock, sensor readout, player or settings menu for this panel. FRESHNESS STAMP: the list/all actions return each design system's stamp {hash, at} — a fresh random hash bumped on EVERY design change (content-addressed snapshots keep the version history) with the last-modified ISO date. Before editing a design, run list and compare the hash with the one you remembered from your last edit; if it differs, someone else (design agent, operator, another session) changed the design since. OPERATOR⇄DESIGN-AGENT CHAT: the operator talks to the design agent through this tool (action agent; every message, activity line and reply is persisted per system). ALWAYS call action agent_history with the slug before concluding a design was reverted, broken, or missing a file — and before restoring or 'fixing' design files — so you see exactly what the operator asked and what the design agent did; the stamp in list/all tells you when the design last changed. FREEZE: list/all report {frozen, freeze}; a frozen design is a read-only handoff. Never write, style, ingest, asset-edit, restore history, delete, or use the design agent on it. Work in the recorded freeze.implementation target instead (or ask the operator where to implement); only the operator thaws it. Mutating actions are rejected while frozen. Use action freeze to capture the final snapshot/zip and record the implementation target, and thaw only through the operator's Studio UI confirmation.",
    // Plain JSON Schema (what dsh-tools' defineTool generates from the typed
    // spec) so the bundle needs no runtime import.
    parameters: {
      type: "object",
      properties: {
        action: { type: "string", enum: ["list", "all", "template_list", "template_get", "template_create", "target_set", "create", "read", "write", "zip", "snapshot", "open", "reveal", "freeze", "unfreeze", "presets", "preset_save", "preset_apply", "preset_delete", "asset_list", "asset_upload", "asset_import", "asset_delete", "page_list", "page_create", "page_rename", "page_delete", "history", "snapshot_save", "snapshot_restore", "snapshot_undo", "style_list", "style_apply", "style_save", "style_delete", "style_create", "review", "agent", "agent_history", "sweep", "delete", "config", "config_save", "app_status", "app_start", "app_stop", "app_reload", "app_shot", "app_tree", "app_logs", "app_call", "qalens_selection", "qalens_screen", "qalens_shot", "qalens_find", "qalens_act", "qalens_logs", "qalens_network", "qalens_data", "qalens_sql", "qalens_trace", "qalens_source", "qalens_audit", "qalens_flow", "qalens_replay", "qalens_test", "android_status", "android_config", "android_config_save", "android_connect", "android_disconnect", "android_tree", "android_shot", "android_context", "android_build", "android_hover", "android_select", "android_tap", "android_restart", "android_capture", "android_history"], description: "Which studio operation to run. app_* drive the Compose Desktop app when the design target is compose; android_* drive the Android app (screen mirror) when the design target is android; qalens_* operate the app connected in an attached QaLens workbench (no Appium)." },
          target: { type: "string", enum: ["web", "device", "android", "compose"], description: "For target_set: where this design is verified. web = responsive mockup; device = 466x466 round panel (Screen viewport; pass device for another panel); android = the design is mirrored from an installed Android app through Appium (its App view is that app's screen mirror); compose = a Compose Desktop app through Compose Hot Reload. target_set clears the other target." },
        template: { type: "string", description: "Template kit id for template_get/template_create (see template_list), e.g. face-companion, clock-riyadh, sensor-climate, now-playing, menu-tiles." },
        slug: { type: "string", description: "Design-system slug (lowercase letters, digits, dashes), e.g. daily-focus-card." },
        device: { type: "string", enum: Object.keys(DEVICES), description: "For create/style_create: optional small-screen target. 'esp32-466' = 466x466 round AMOLED (Waveshare ESP32-S3-Touch-AMOLED-1.75). The scaffold is born at panel size with the board palette and a round-safe brief, and the Studio opens it in the Screen viewport." },
        path: { type: "string", description: "File path inside the design system, e.g. css/style.css (or assets/images/foo.png for asset_delete)." },
        content: { type: "string", description: "Full new file content for write." },
        name: { type: "string", description: "For asset_upload/asset_import/page_create/page_rename: optional display/file name." },
        pageId: { type: "string", description: "For page_* and page-scoped style_apply: page id (default page is index)." },
        scope: { type: "string", enum: ["design", "page"], description: "For style_apply: write css/token.css globally or this page's token override." },
        sourcePath: { type: "string", description: "For asset_import: an absolute or workspace-relative source image path." },
        dataUrl: { type: "string", description: "For asset_upload: data:image/...;base64 URL." },
        alt: { type: "string", description: "For asset_upload/asset_import: optional alt text stored in the asset manifest." },
        preset: { type: "object", additionalProperties: true, description: "Preset JSON for preset_save: {id, name, colors:{bg,panel,panel2,border,text,muted,accent,ok,warn,err,info}, logos?{mark,wordmark,favicon}, fonts?{body,display,mono}, radius?\"12px\", spacing?16, components?{...}}." },
        presetId: { type: "string", description: "Preset id for preset_apply or preset_delete." },
        snapshotId: { type: "string", description: "Snapshot id for snapshot_restore (from action history)." },
        reason: { type: "string", description: "Optional label for snapshot_save." },
        implementation: { type: "string", description: "For freeze: optional implementation path/repo. Defaults to the current conversation project (session cwd)." },
        note: { type: "string", description: "For freeze: handoff note or constraints for implementation." },
        styleId: { type: "string", description: "Style atlas id for style_apply/style_delete/style_create." },
        fontMode: { type: "string", enum: ["auto", "serif", "sans", "mono"], description: "Optional font override when applying a style." },
        description: { type: "string", description: "Optional description when saving a custom style." },
        image: { type: "string", description: "For review: an image path inside the design system (e.g. assets/images/shot.png) or a data:image/...;base64 URL." },
        brief: { type: "string", description: "For review: optional brief override; defaults to the design system design_prompts_forcoders.md." },
        message: { type: "string", description: "For agent: the message to send to the design agent (a real harness subagent that lists/reads/edits the design files itself; multiple tool calls per message)." },
        tool: { type: "string", description: "For app_call: an advertised Compose Hot Reload MCP tool name (reload, take_screenshot, get_semantic_tree, get_logs, click, type_text, scroll, resize_window, restart, ...)." },
        toolArgs: { type: "object", additionalProperties: true, description: "For app_call: arguments object for that MCP tool." },
        x: { type: "number", description: "Android: screenshot x coordinate for select/tap." },
        y: { type: "number", description: "Android: screenshot y coordinate for select/tap." },
        index: { type: "number", description: "Android: node index from the last android_tree." },
        tag: { type: "string", description: "Android: resource-id/test tag to look up in the project source." },
        route: { type: "string", description: "Android: route/destination name for android_navigate." },
        using: { type: "string", description: "Android: WebDriver locator strategy (optional)." },
        value: { type: "string", description: "Android: WebDriver locator value (optional)." },
        text: { type: "string", description: "Android: text value (optional). QaLens: text to type (qalens_act op=type), a visible value to trace (qalens_trace), or visible text to find in source (qalens_source)." },
        nodeId: { type: "string", description: "QaLens: live node id from qalens_screen (ids change when the screen changes)." },
        xpath: { type: "string", description: "QaLens XPath for qalens_find/qalens_act, e.g. //node[@tag='save'] or //node[@role='Button' and @text='Pay']." },
        op: { type: "string", enum: ["tap", "type", "scroll", "list", "clear"], description: "qalens_act: tap, type or scroll. qalens_flow: list (default) or clear." },
        dx: { type: "number", description: "qalens_act op=scroll: horizontal scroll in pixels (positive scrolls content left)." },
        dy: { type: "number", description: "qalens_act op=scroll: vertical scroll in pixels (positive scrolls further down)." },
        filter: { type: "string", description: "qalens_screen/qalens_logs/qalens_data: case-insensitive text filter; qalens_network: URL substring." },
        limit: { type: "number", description: "qalens_screen/qalens_logs/qalens_network: maximum lines." },
        failed: { type: "boolean", description: "qalens_network: only requests with an error or HTTP status >= 400." },
        database: { type: "string", description: "qalens_sql: database id from qalens_sql without a query." },
        query: { type: "string", description: "qalens_sql: one read-only SQL statement (the app enforces read-only, 100 rows, 10 s)." },
        format: { type: "string", enum: ["compose", "maestro"], description: "qalens_test: Compose UI test (default) or Maestro flow." },
        images: { type: "array", items: { type: "string" }, description: "For agent: optional asset image paths to attach (e.g. [\"assets/images/shot-1.png\"]); explicitly selected images take priority over any other asset, and mentioning a filename in the message also auto-attaches it." },
        patch: { type: "object", additionalProperties: true, description: "For config: partial config patch {visionModels?[], visionTransport?(\"auto\"|\"harness\"|\"openrouter\"), reviewStyle?(\"strict\"|\"balanced\"|\"lenient\"), defaultStyleScope?(\"design\"|\"page\"), effort?(\"auto\"|\"off\"|\"low\"|\"medium\"|\"high\"|\"max\"), autoVerify?, capture?{width?,height?}, agentPreset?, autoDeleteWithSession?, qalens?{enabled?(true|false)} (off by default), app?{project?(\"/absolute/project/path\"), task?(\"hotMcpServerDesktop\"), runTask?(\"hotRunDesktop\"), javaHome?(\"JAVA_HOME for Gradle\"), initializeTimeoutMs?, toolTimeoutMs?}, options?{baseUrl?, temperature?, maxTokens?, providerRouting?, quantizations?[], onlyProviders?[], allowFallbacks?, includeUsage?, reasoningExclude?}}." },
      },
      required: ["action"],
    },
    output: {
      schema: {
        oneOf: [
          { type: "string" },
          {
            type: "object",
            additionalProperties: false,
            properties: {
              text: { type: "string" },
              image: { type: "object", additionalProperties: true },
            },
            required: ["text"],
          },
        ],
      },
      render: (_args, value) => {
        if (typeof value === "string") return [{ type: "text", text: value }];
        const blocks = [{ type: "text", text: String((value && value.text) || "") }];
        if (value && value.image && value.image.attachment) {
          blocks.push({ type: "image", attachment: value.image.attachment });
        }
        return blocks;
      },
    },
    async execute(args, exec) {
      // Current Agent identity is `id` (SessionId); `sessionId` on exec.agent
      // belonged to the pre-0.2 harness and silently produced unbound designs.
      const execSessionId = exec && exec.agent && exec.agent.id ? String(exec.agent.id) : null;
      const createsSomething = args && (args.action === "create" || args.action === "style_create" || args.action === "template_create");
      if (args && args.slug && !designStore.getStore()?.root && !createsSomething && !String(args.action).startsWith("app_")) {
        return withDesignBySlug(args.slug, () => tool.execute(args, exec));
      }
      const frozenBlockedTools = new Set([
        "write", "asset_upload", "asset_import", "asset_delete",
        "snapshot_restore", "snapshot_undo", "style_apply", "preset_apply",
        "page_create", "page_rename", "page_delete",
        "agent", "delete", "android_capture",
      ]);
      if (args && args.slug && frozenBlockedTools.has(args.action)) {
        await assertWritable(args.slug, "action " + args.action);
      }
      switch (args.action) {
        case "list": {
          const systems = await listSystems(null);
          return JSON.stringify(systems.map((s) => ({
            slug: s.slug, root: s.root, device: s.device, target: s.target, template: s.template, sessionId: s.sessionId, orphan: s.orphan, files: s.count, hasPrompts: s.hasPrompts, hasPreview: s.hasPreview, hasTokenCss: s.hasTokenCss,
            stamp: s.stamp,
            frozen: s.frozen,
            freeze: s.freeze,
            images: s.files.filter((f) => f.path.startsWith("assets/images/") && (f.size || 0) > 0).map((f) => f.path),
          })), null, 2);
        }
        case "all": {
          const systems = await listSystems(null);
          return JSON.stringify(systems.map((s) => ({ slug: s.slug, root: s.root, device: s.device, target: s.target, template: s.template, sessionId: s.sessionId, orphan: s.orphan, createdAt: s.createdAt, files: s.count, hasPreview: s.hasPreview, stamp: s.stamp, frozen: s.frozen, freeze: s.freeze })), null, 2);
        }
        case "template_list": {
          const list = templates.list();
          return JSON.stringify({ count: list.length, templates: list }, null, 2);
        }
        case "template_get": {
          const pack = templates.get(args.template);
          if (!pack) throw new Error("unknown template: " + String(args.template) + " (available: " + (templates.ids().join(", ") || "none") + ")");
          return JSON.stringify(pack, null, 2);
        }
        case "target_set": {
          const target = await targetSet(args.slug, args.target, args.device);
          const label = target.kind === "device" ? (target.device ? target.device.label + " " + target.device.w + "x" + target.device.h + (target.device.round ? " round" : "") : "panel") : target.kind;
          return "target of " + args.slug + " is now " + label +
            (target.app && target.app.package ? " (" + target.app.package + (target.app.activity ? " / " + target.app.activity : "") + ")" : "") +
            " — the App view exists only for an android or compose target";
        }
        case "template_create": {
          const r = await createFromTemplate(args.slug, args.template, execSessionId);
          return "created design system " + r.slug + " from template " + r.template + " (" + r.name + "; " + r.files + " files, " +
            r.pages + " page" + (r.pages === 1 ? "" : "s") + ")" +
            (r.device ? " for the " + r.device.label + " panel (" + r.device.w + "x" + r.device.h + (r.device.round ? " round" : "") + ")" : "") +
            " — design_prompts_forcoders.md carries the pack's prompt";
        }
        case "create": {
          const r = await createSystem(args.slug, execSessionId, args.device);
          // A create can declare an app target directly (the App tab becomes
          // that app's mirror); device targets are already recorded by create.
          if (args.target === "android" || args.target === "compose") {
            await targetSet(args.slug, args.target).catch(function () {});
          }
          return "created design system " + args.slug + " (html/css/js + design_prompts_forcoders.md; no empty folders)" +
            (r.device ? " for the " + r.device.label + " panel (" + r.device.w + "x" + r.device.h + (r.device.round ? " round" : "") + ")" : "") +
            (r.sessionId ? " bound to this conversation (" + r.sessionId + ")" : " (no conversation binding)");
        }
        case "freeze": {
          const r = await freezeSystem(args.slug, args.implementation, args.note, execSessionId);
          return (r.alreadyFrozen ? "design already frozen: " : "design frozen: ") + args.slug +
            " — final snapshot " + String(r.finalSnapshot || "none").slice(0, 12) +
            (r.implementation ? "; implementation target: " + r.implementation : "; no implementation target recorded") +
            (r.zip ? "; zip refreshed" : "");
        }
        case "unfreeze": {
          if (args.confirm !== true) throw new Error("unfreeze requires confirm:true — only after the operator explicitly approves thawing");
          const r = await unfreezeSystem(args.slug, true);
          return (r.alreadyThawed ? "design already thawed: " : "design thawed: ") + args.slug + " — mockup is editable again";
        }
        case "read": return (await readSystemFile(args.slug, args.path)).content;
        case "write": {
          const r = await writeSystemFile(args.slug, args.path, args.content);
          return "wrote " + r.bytes + " bytes to " + args.slug + "/" + r.path;
        }
        case "zip": return "zip written: " + (await zipSystem(args.slug)).zip + " (files only; empty folders excluded)";
        case "snapshot": {
          const r = await capturePreviewToSystem(args.slug);
          const summary = "preview captured: " + args.slug + "/" + r.dest +
            (r.w && r.h ? " (" + r.w + "x" + r.h + ")" : "") +
            " — inspect the attached image (or read it with read_image).";
          if (attachments !== undefined && typeof attachments.saveImage === "function") {
            try {
              const target = await resolveInSystem(args.slug, r.dest);
              const bytes = await fs.readBytes(target, undefined, IMAGE_CAP);
              const ref = await attachments.saveImage({ data: bytes, mediaType: "image/png", name: r.dest });
              return { text: summary, image: { attachment: ref } };
            } catch (_) {}
          }
          return summary;
        }
        case "open": {
          const r = await openPreviewInSystem(args.slug);
          return "opened in the system browser: " + r.url;
        }
        case "reveal": return "file manager opened for " + (await revealZip(args.slug)).revealed;
        case "agent": {
          const callArgs = execSessionId && !args.sessionId ? Object.assign({}, args, { sessionId: execSessionId }) : args;
          const r = await designAgentChat(callArgs);
          if (!r.ok) return "NO REPLY: " + r.notes;
          return "design agent (" + r.model + "): " + r.reply;
        }
        case "agent_history": return JSON.stringify(await agentHistoryLoad(args.slug), null, 2);
        case "sweep": {
          const r = await sweepOrphans();
          return r.note + (r.swept.length ? " — removed: " + r.swept.join(", ") : "");
        }
        case "delete": {
          await deleteSystem(args.slug);
          return "design system removed: " + args.slug + " (folder, zip, reviews, agent history)";
        }
        case "presets": return JSON.stringify(await listPresets(), null, 2);
        case "preset_save": {
          const r = await savePreset(args.preset);
          return "preset " + r.id + " saved (version " + r.version + ")";
        }
        case "preset_apply": {
          const r = await applyPreset(args.slug, args.presetId);
          return "applied preset " + r.presetId + " to " + r.slug + ": wrote " + r.tokenCss +
            (r.copied.length ? "; copied logos: " + r.copied.join(", ") : "") +
            (r.missing.length ? "; missing logos (skipped honestly): " + r.missing.join(", ") : "");
        }
        case "preset_delete": {
          await deletePreset(args.presetId);
          return "preset removed: " + args.presetId;
        }
        case "asset_list": return JSON.stringify(await listAssets(args.slug), null, 2);
        case "page_list": return JSON.stringify(await listPages(args.slug), null, 2);
        case "page_create": {
          const p = await createPage(args.slug, args.pageId, args.name);
          return "created page " + p.id + " (" + p.name + ") at " + p.path + " — shared tokens + page-scoped css/js";
        }
        case "page_rename": {
          const p = await renamePage(args.slug, args.pageId, args.name);
          return "renamed page " + p.id + " to " + p.name;
        }
        case "page_delete": {
          await removePage(args.slug, args.pageId);
          return "deleted page " + args.pageId + " (all page files removed)";
        }
        case "asset_upload": {
          const r = await uploadAsset(args.slug, args.name, args.dataUrl, args.alt);
          return (r.duplicate ? "asset already present: " : "asset added: ") + r.asset.path +
            (r.asset.width && r.asset.height ? " (" + r.asset.width + "x" + r.asset.height + ")" : "") +
            " — " + r.asset.bytes + " bytes";
        }
        case "asset_import": {
          const r = await uploadAssetFromPath(args.slug, args.sourcePath, args.name, args.alt);
          return (r.duplicate ? "asset already present: " : "asset imported: ") + r.asset.path +
            (r.asset.width && r.asset.height ? " (" + r.asset.width + "x" + r.asset.height + ")" : "") +
            " — " + r.asset.bytes + " bytes";
        }
        case "asset_delete": {
          const r = await deleteAsset(args.slug, args.path);
          return "asset removed: " + r.removed;
        }
        case "history": return JSON.stringify(await listHistory(args.slug), null, 2);
        case "snapshot_save": {
          const r = await captureHistory(args.slug, args.reason || "manual");
          return (r.duplicate ? "snapshot unchanged: " : "snapshot saved: ") + r.snapshot.id +
            " (#" + r.snapshot.seq + ", " + r.snapshot.files + " files, tree " + String(r.snapshot.tree).slice(0, 12) + ")";
        }
        case "snapshot_restore": {
          const r = await restoreHistory(args.slug, args.snapshotId);
          return "restored snapshot #" + r.seq + " (" + r.restored + ", " + r.files + " files, tree " + String(r.tree).slice(0, 12) + ")";
        }
        case "snapshot_undo": {
          const r = await undoHistory(args.slug);
          return "undid to snapshot #" + r.seq + " (" + r.restored + ", " + r.files + " files, tree " + String(r.tree).slice(0, 12) + ")";
        }
        case "style_list": {
          const l = await listStyles();
          return JSON.stringify({
            count: l.count,
            builtinCount: l.builtinCount,
            attribution: l.attribution,
            styles: l.styles.map((s) => ({ id: s.id, name: s.name, zh: s.zh, category: s.category, status: s.status, complexity: s.complexity, tag: s.tag, source: s.source })),
          }, null, 2);
        }
        case "style_apply": {
          const r = await applyStyleWithSnapshot(args.slug, args.styleId, args.fontMode, args.scope, args.pageId);
          return "applied style " + r.applied + " (" + r.name + ") to " + args.slug + " — wrote " + r.tokenCss +
            (r.preserved ? "; preserved " + r.preserved + " design-specific tokens" : "");
        }
        case "style_save": {
          const r = await saveStyle(args.slug, args.name || args.styleId || "custom", args.description);
          return "saved custom style " + r.style.id + " (" + r.style.name + ") from " + args.slug;
        }
        case "style_delete": {
          const r = await deleteStyle(args.styleId);
          return "removed custom style: " + r.removed;
        }
        case "style_create": {
          const r = await createFromStyle(args.styleId, args.slug, execSessionId, args.fontMode, args.device);
          return "created design system " + r.slug + " from style " + r.styleId + " (" + r.name + "; full template)";
        }
        case "review": {
          const r = await visionReview(args);
          if (!r.ok) return "NO REVIEW: " + r.notes;
          return "VERDICT: " + (r.ok ? "GOOD" : "POOR") + " — " + r.notes + " (model: " + r.model + ", transport: " + (r.transport || "unknown") + ")";
        }
        case "config_save": {
          const cfg = await saveStudioConfig(args.patch);
          return JSON.stringify({ ok: true, config: cfg }, null, 2);
        }
        case "app_status": {
          const cfg = await loadConfig();
          return JSON.stringify(hotReload.status(cfg), null, 2);
        }
        case "app_start": {
          const r = await hotReload.start();
          return "compose app ready: " + r.project + " (" + r.state + ")" +
            (r.runTask ? " — app run task: " + r.runTask : "") +
            (r.tools.length ? " — tools: " + r.tools.join(", ") : " — no tools advertised");
        }
        case "app_stop": {
          await hotReload.stop();
          return "compose app stopped";
        }
        case "app_reload": {
          return "compose reload: " + (await hotReload.reload());
        }
        case "app_shot": {
          const shot = await hotReload.screenshot(args.slug);
          const text = "app screenshot: " + shot.path +
            " (" + (shot.w && shot.h ? shot.w + "x" + shot.h + ", " : "") + shot.bytes + " bytes)" +
            (shot.text ? " — " + shot.text : "");
          if (attachments !== undefined && typeof attachments.saveImage === "function") {
            try {
              const ref = await attachments.saveImage({ data: shot.data, mediaType: "image/png", name: shot.file });
              return { text, image: { attachment: ref } };
            } catch (_) {}
          }
          return text;
        }
        case "app_tree": {
          const text = await hotReload.tree();
          return text.length > 120000 ? text.slice(0, 120000) + "\n… (truncated)" : text;
        }
        case "app_logs": {
          const text = await hotReload.logs();
          return text.length > 60000 ? text.slice(0, 60000) + "\n… (truncated)" : text;
        }
        case "app_call": {
          const toolName = String(args.tool || "").trim();
          if (!toolName) throw new Error("app_call requires tool");
          const result = await hotReload.callTool(toolName, args.toolArgs && typeof args.toolArgs === "object" ? args.toolArgs : {});
          const content = result && Array.isArray(result.content) ? result.content : [];
          const text = content.filter((c) => c && c.type === "text").map((c) => String(c.text || "")).join("\n").trim();
          const image = content.find((c) => c && c.type === "image" && typeof c.data === "string");
          if (image && attachments !== undefined && typeof attachments.saveImage === "function") {
            try {
              const bytes = Buffer.from(image.data, "base64");
              const ref = await attachments.saveImage({ data: bytes, mediaType: image.mimeType || "image/png", name: toolName + ".png" });
              return { text: text || (toolName + " ok"), image: { attachment: ref } };
            } catch (_) {}
          }
          return text || (toolName + " ok");
        }
        case "qalens_selection": {
          return JSON.stringify(await withQaLensEnabled(() => qalensSelection(args.slug)), null, 2);
        }
        case "qalens_screen": return await withQaLensEnabled(() => qalensLive.screen(args.slug, { filter: args.filter, limit: args.limit }));
        case "qalens_shot": {
          const r = await withQaLensEnabled(() => qalensLive.shot(args.slug));
          const text = "QaLens screenshot of " + (r.app.package || "the connected app") + " (" + r.png.length + " bytes; private regions masked by the app's QaLens policy)";
          if (attachments !== undefined && typeof attachments.saveImage === "function") {
            try { return { text, image: { attachment: await attachments.saveImage({ data: r.png, mediaType: "image/png", name: "qalens-" + Date.now() + ".png" }) } }; } catch (_) {}
          }
          return text + ". Image attachments are unavailable here; use qalens_screen.";
        }
        case "qalens_find": return await withQaLensEnabled(() => qalensLive.find(args.slug, args.xpath));
        case "qalens_act": return await withQaLensEnabled(() => qalensLive.act(args.slug, { op: args.op, nodeId: args.nodeId, tag: args.tag, xpath: args.xpath, text: args.text, dx: args.dx, dy: args.dy }));
        case "qalens_logs": return await withQaLensEnabled(() => qalensLive.logs(args.slug, { filter: args.filter, limit: args.limit }));
        case "qalens_network": return await withQaLensEnabled(() => qalensLive.network(args.slug, { filter: args.filter, failed: args.failed === true, limit: args.limit }));
        case "qalens_data": return await withQaLensEnabled(() => qalensLive.data(args.slug, { filter: args.filter }));
        case "qalens_sql": return await withQaLensEnabled(() => qalensLive.sql(args.slug, { database: args.database, query: args.query }));
        case "qalens_trace": return qalensLive.formatTrace(await withQaLensEnabled(() => qalensLive.trace(args.slug, { text: args.text, nodeId: args.nodeId })));
        case "qalens_source": return JSON.stringify(await withQaLensEnabled(() => qalensLive.source(args.slug, { nodeId: args.nodeId, tag: args.tag, text: args.text })), null, 2);
        case "qalens_audit": return qalensLive.formatAudit(await withQaLensEnabled(() => qalensLive.audit(args.slug)));
        case "qalens_flow": return await withQaLensEnabled(() => qalensLive.flow(args.slug, { op: args.op }));
        case "qalens_replay": return await withQaLensEnabled(() => qalensLive.replay(args.slug));
        case "qalens_test": return await withQaLensEnabled(() => qalensLive.test(args.slug, { format: args.format, name: args.name }));
        case "android_status": {
          return JSON.stringify(await appium.status(args.slug), null, 2);
        }
        case "android_config": {
          return JSON.stringify({ config: await appium.config(args.slug) }, null, 2);
        }
        case "android_config_save": {
          const cfg = await appium.saveConfig(args.slug, args.patch);
          // Binding an app makes the design an app-target design: the App tab
          // becomes that app's screen mirror instead of a permanent tab.
          const targetMeta = await systemsMeta();
          const currentKind = targetMeta[args.slug] && targetMeta[args.slug].targetKind;
          if (currentKind !== "device" && currentKind !== "compose") {
            await targetSet(args.slug, "android").catch(function () {});
          }
          return JSON.stringify({ ok: true, config: cfg }, null, 2);
        }
        case "android_connect": {
          const r = await appium.connect(args.slug);
          return "android connected: " + (r.session ? r.session.id : "unknown");
        }
        case "android_disconnect": {
          await appium.disconnect();
          return "android disconnected";
        }
        case "android_tree": {
          const r = await appium.tree(args.slug);
          return JSON.stringify(r);
        }
        case "android_shot": {
          const r = await appium.screenshot(args.slug);
          const text = "android screenshot: " + r.path + " (" + (r.w && r.h ? r.w + "x" + r.h + ", " : "") + r.bytes + " bytes)";
          if (attachments !== undefined && typeof attachments.saveImage === "function") {
            try {
              const target = await fs.resolve("_studio/appium/" + r.slug + "/frames/" + r.file, { cwd: await globalRootPath() });
              const bytes = await fs.readBytes(target, undefined, IMAGE_CAP);
              const ref = await attachments.saveImage({ data: bytes, mediaType: "image/png", name: r.file });
              return { text, image: { attachment: ref } };
            } catch (_) {}
          }
          return text;
        }
        case "android_context": {
          return JSON.stringify(await appium.context(args.slug, { tag: args.tag }), null, 2);
        }
        case "android_build": {
          return JSON.stringify(await appium.build(args.slug), null, 2);
        }
        case "android_navigate": {
          return JSON.stringify(await appium.navigate(args.slug, args.route), null, 2);
        }
        case "android_hover": {
          const r = await appium.hover(args.slug, { x: args.x, y: args.y, index: args.index });
          return JSON.stringify(r || { node: null });
        }
        case "android_select": {
          const r = await appium.select(args.slug, { x: args.x, y: args.y, index: args.index });
          return JSON.stringify({ node: r.node, locator: r.locator, suggested: r.locator.using + ": " + r.locator.value });
        }
        case "android_tap": {
          const r = await appium.tap(args.slug, { x: args.x, y: args.y, index: args.index });
          return "tapped node " + r.tapped + " at (" + r.at.x + ", " + r.at.y + ")";
        }
        case "android_restart": {
          const r = await appium.restart(args.slug);
          return "restarted " + r.appId;
        }
        case "android_capture": {
          const r = await appium.capture(args.slug);
          return "captured to project: " + r.entry.designPath + (r.snapshot ? " — history snapshot " + String(r.snapshot).slice(0, 12) : "");
        }
        case "android_history": {
          return JSON.stringify(await appium.history(args.slug), null, 2);
        }
        case "config": {
          const cfg = await loadConfig();
          const keyConfigured = Boolean(await resolveKey());
          return JSON.stringify({ config: cfg, key: { configured: keyConfigured, ref: KEY_REF }, harnessOpenRouterRoute: harnessRouteAvailable(), harnessVision: await harnessVisionInfo(), agentPresets: await listAgentPresetOptions() }, null, 2);
        }
        default:
          throw new Error("unknown action: " + String(args.action));
      }
    },
  };

  if (tools !== undefined && tools.get("design_studio") === undefined) {
    ctx.effect(() => tools.register(tool));
  } else if (tools === undefined) {
    // No host-level tool registry in this composition (tools are session-scoped).
  } else {
    // Another mounted package already registered the identical tool; skip the duplicate.
  }
}

export { apply, inject, name };
