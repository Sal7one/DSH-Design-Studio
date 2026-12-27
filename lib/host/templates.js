// Template kit loader.
//
// A template is a folder under lib/data/templates/<id>/ with a template.json
// manifest plus a ready-to-run mockup (html/, css/, js/, prompt.md). The kit is
// shipped inside the package and read with node:fs, so it works from npm, a git
// checkout or a local link: install — and it never depends on the workspace fs
// service (templates are package files, not operator files).
//
// `_shared/` holds the shell every template links (css/screen.css) and the sprite
// sheet (sprites/icons.svg). A template may override either by shipping its own
// copy; the route and the installer both fall back to the shared file.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { deviceInfo } from "./constants.js";
import { cleanRel } from "./util.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const KIT_ROOT = join(HERE, "..", "data", "templates");
const SHARED = "_shared";
const MAX_TEMPLATE_BYTES = 400 * 1024;

export const TEMPLATE_ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;

function isDir(path) {
  try {
    return statSync(path).isDirectory();
  } catch (_) {
    return false;
  }
}

function isFile(path) {
  try {
    return statSync(path).isFile();
  } catch (_) {
    return false;
  }
}

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch (_) {
    return null;
  }
}

function readText(path) {
  try {
    const size = statSync(path).size;
    if (size > MAX_TEMPLATE_BYTES) return null;
    return readFileSync(path, "utf8");
  } catch (_) {
    return null;
  }
}

// Every file under the template folder, as posix-relative paths.
function walk(dir, prefix) {
  const out = [];
  let entries = [];
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch (_) {
    return out;
  }
  for (const entry of entries) {
    const rel = prefix ? prefix + "/" + entry.name : entry.name;
    const abs = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(abs, rel));
    else if (entry.isFile()) out.push(rel);
  }
  return out;
}

function normalizeManifest(raw, id) {
  if (!raw || typeof raw !== "object") return null;
  const palette = raw.palette && typeof raw.palette === "object" ? raw.palette : {};
  const colors = palette.colors && typeof palette.colors === "object" ? palette.colors : {};
  const pages = Array.isArray(raw.pages) ? raw.pages : [];
  return {
    id,
    name: String(raw.name || id).slice(0, 80),
    tagline: String(raw.tagline || "").slice(0, 200),
    description: String(raw.description || "").slice(0, 600),
    archetype: String(raw.archetype || "screen").slice(0, 40),
    device: String(raw.device || "esp32-466"),
    tags: (Array.isArray(raw.tags) ? raw.tags : []).map((t) => String(t).slice(0, 30)).slice(0, 12),
    palette: {
      name: String(palette.name || "Custom").slice(0, 60),
      colors: {
        bg: String(colors.bg || "#000000"),
        panel: String(colors.panel || "#172E34"),
        accent: String(colors.accent || "#FFBE24"),
        text: String(colors.text || "#ECEEF4"),
        muted: String(colors.muted || "#8A98A0"),
      },
    },
    sprites: raw.sprites !== false,
    // Declared animation cycles. The Studio also detects the real animations in
    // the preview; this is the pack's own statement of what should loop.
    // `loops` is the wire-safe truth (JSON cannot carry Infinity).
    motion: Array.isArray(raw.motion)
      ? raw.motion
          .filter((m) => m && typeof m === "object" && typeof m.name === "string")
          .map((m) => {
            const iterations =
              m.iterations === "infinite" || m.iterations === Infinity
                ? Infinity
                : Number.isFinite(Number(m.iterations))
                  ? Number(m.iterations)
                  : null;
            return {
              name: String(m.name).slice(0, 60),
              ms: Number.isFinite(Number(m.ms)) && Number(m.ms) > 0 ? Math.round(Number(m.ms)) : null,
              iterations,
              loops: iterations === Infinity || (typeof iterations === "number" && iterations > 1),
            };
          })
      : [],
    pages: pages.length
      ? pages
          .filter((p) => p && typeof p === "object" && typeof p.id === "string")
          .map((p) => ({ id: String(p.id), name: String(p.name || p.id).slice(0, 60), path: String(p.path || (p.id === "index" ? "html/index.html" : "pages/" + p.id + ".html")) }))
      : [{ id: "index", name: "Home", path: "html/index.html" }],
    source: raw.source && typeof raw.source === "object" ? raw.source : null,
    prompt: String(raw.prompt || "prompt.md"),
  };
}

export function createTemplates() {
  function ids() {
    if (!isDir(KIT_ROOT)) return [];
    let entries = [];
    try {
      entries = readdirSync(KIT_ROOT, { withFileTypes: true });
    } catch (_) {
      return [];
    }
    return entries
      .filter((e) => e.isDirectory() && e.name !== SHARED && TEMPLATE_ID_RE.test(e.name))
      .map((e) => e.name)
      .sort();
  }

  function manifestOf(id) {
    if (typeof id !== "string" || !TEMPLATE_ID_RE.test(id)) return null;
    const dir = join(KIT_ROOT, id);
    if (!isDir(dir)) return null;
    const manifest = normalizeManifest(readJson(join(dir, "template.json")), id);
    if (!manifest || cleanRel(manifest.prompt) !== manifest.prompt) return null;
    return manifest;
  }

  function list() {
    const out = [];
    for (const id of ids()) {
      const manifest = manifestOf(id);
      if (!manifest) continue;
      out.push({
        id: manifest.id,
        name: manifest.name,
        tagline: manifest.tagline,
        description: manifest.description,
        archetype: manifest.archetype,
        tags: manifest.tags,
        palette: manifest.palette,
        sprites: manifest.sprites,
        motion: manifest.motion,
        // The panel this pack is drawn for, so the gallery can match it against
        // the selected design instead of showing a 240 screen on a 466 panel.
        device: deviceInfo(manifest.device) || { id: manifest.device, label: manifest.device, w: null, h: null, round: false },
        source: manifest.source || null,
        pages: manifest.pages.length,
      });
    }
    return out;
  }

  function get(id) {
    const manifest = manifestOf(id);
    if (!manifest) return null;
    const promptPath = join(KIT_ROOT, id, manifest.prompt);
    const prompt = readText(promptPath);
    return {
      ...manifest,
      prompt: prompt === null ? null : prompt,
      previewUrl: "/design-studio/__templates/" + id + "/html/index.html",
    };
  }

  // Files to install into a new design system: every file in the pack, with
  // prompt.md renamed to the design's brief, plus the shared shell and sprite
  // sheet when the pack does not ship its own.
  function installFiles(id) {
    const manifest = manifestOf(id);
    if (!manifest) return null;
    const dir = join(KIT_ROOT, id);
    const files = [];
    for (const rel of walk(dir, "")) {
      if (rel === "template.json") continue;
      const text = readText(join(dir, rel));
      if (text === null) throw new Error("unreadable template file: " + id + "/" + rel);
      files.push({ rel: rel === manifest.prompt ? "design_prompts_forcoders.md" : rel, text });
    }
    const hasScreenCss = files.some((f) => f.rel === "css/screen.css");
    if (!hasScreenCss) {
      const shared = readText(join(KIT_ROOT, SHARED, "css", "screen.css"));
      if (shared !== null) files.push({ rel: "css/screen.css", text: shared });
    }
    if (manifest.sprites) {
      const hasSprites = files.some((f) => f.rel === "sprites/icons.svg");
      if (!hasSprites) {
        const sheet = readText(join(KIT_ROOT, SHARED, "sprites", "icons.svg"));
        if (sheet !== null) files.push({ rel: "sprites/icons.svg", text: sheet });
      }
      const docs = readText(join(KIT_ROOT, SHARED, "sprites", "README.md"));
      if (docs !== null && !files.some((f) => f.rel === "sprites/README.md")) {
        files.push({ rel: "sprites/README.md", text: docs });
      }
    }
    const required = ["html/index.html", "css/screen.css", "css/style.css", "css/token.css", "js/app.js", "design_prompts_forcoders.md"];
    if (manifest.sprites) required.push("sprites/icons.svg");
    for (const rel of [...required, ...manifest.pages.map(page => page.path)]) {
      if (!files.some(file => file.rel === rel)) throw new Error("missing template file: " + id + "/" + rel);
    }
    return { manifest, files };
  }

  // Read one asset of a template for the read-only preview route. A missing
  // css/screen.css or sprites/* falls back to the shared kit file.
  function asset(id, rel) {
    if (typeof id !== "string" || !TEMPLATE_ID_RE.test(id)) return null;
    if (!rel || cleanRel(rel) !== rel || !/\.(svg|html|css|js|md)$/.test(rel)) return null;
    if (!isFile(join(KIT_ROOT, id, "template.json"))) return null;
    const direct = join(KIT_ROOT, id, rel);
    if (isFile(direct)) {
      const text = readText(direct);
      return text === null ? null : { rel, text };
    }
    if (rel === "css/screen.css" || rel.startsWith("sprites/")) {
      const shared = join(KIT_ROOT, SHARED, rel);
      if (isFile(shared)) {
        const text = readText(shared);
        return text === null ? null : { rel, text };
      }
    }
    return null;
  }

  return { root: KIT_ROOT, list, get, installFiles, asset, ids };
}
