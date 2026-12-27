// Shared, read-only project scanning for the Compose graph and QaLens search.
import { readdir, readFile, stat } from "node:fs/promises";
import { basename, join, relative, sep } from "node:path";

const SKIP = new Set(["build", "node_modules", "generated", "intermediates", "Pods", "DerivedData"]);
const MAX_FILE_BYTES = 512 * 1024;
const MAX_TOTAL_BYTES = 16 * 1024 * 1024;
const MAX_DIRECTORIES = 4000;

export async function scanProject(root, { maxFiles, maxDepth, search = false }) {
  const kotlin = [], strings = [];
  let bytes = 0, dirs = 0, candidates = 0, truncated = false;
  async function walk(dir, depth) {
    if (depth > maxDepth) { truncated = true; return; }
    dirs++;
    let entries;
    try { entries = await readdir(dir, { withFileTypes: true }); }
    catch { truncated = true; return; }
    const values = search && /^values(?:-[\w+-]+)?$/.test(basename(dir)) && dir.split(sep).includes("res");
    for (const entry of entries) {
      if (entry.name.startsWith(".") || SKIP.has(entry.name)) continue;
      const path = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (search && (entry.name === "test" || entry.name === "androidTest")) continue;
        if (dirs >= MAX_DIRECTORIES) { truncated = true; continue; }
        await walk(path, depth + 1);
      } else if (entry.isFile()) {
        const isKotlin = entry.name.endsWith(".kt") || (!search && entry.name.endsWith(".kts"));
        if (!isKotlin && !(values && entry.name.endsWith(".xml"))) continue;
        if (++candidates > maxFiles || bytes >= MAX_TOTAL_BYTES) { truncated = true; return; }
        try {
          const info = await stat(path);
          if (!info.isFile() || info.size > MAX_FILE_BYTES || bytes + info.size > MAX_TOTAL_BYTES) {
            truncated = true;
            continue;
          }
          const contents = await readFile(path);
          if (contents.length > MAX_FILE_BYTES || bytes + contents.length > MAX_TOTAL_BYTES) {
            truncated = true;
            continue;
          }
          bytes += contents.length;
          const rel = relative(root, path).split(sep).join("/");
          (isKotlin ? kotlin : strings).push({ rel, text: contents.toString("utf8") });
        } catch { truncated = true; }
      }
      if (candidates > maxFiles) return;
    }
  }
  await walk(root, 0);
  return { kotlin, strings, truncated };
}

// The cache includes pending scans. Refreshes from several panels share one
// pass through a project. A failed or explicitly cleared scan cannot repopulate it.
export function projectCache(build, ttl) {
  const cache = new Map();
  function get(root) {
    const cached = cache.get(root);
    if (cached && cached.expires > Date.now()) return cached.promise;
    const entry = { expires: Infinity };
    entry.promise = build(root).then(value => {
      entry.expires = Date.now() + ttl;
      return value;
    }, error => {
      if (cache.get(root) === entry) cache.delete(root);
      throw error;
    });
    cache.set(root, entry);
    if (cache.size > 4) cache.delete(cache.keys().next().value);
    return entry.promise;
  }
  return { get, clear: () => cache.clear() };
}

// Match offsets arrive in several independent passes. Index line breaks once
// instead of splitting the entire prefix for each tag, literal and call.
export function lineLookup(text) {
  const breaks = [];
  for (let i = text.indexOf("\n"); i >= 0; i = text.indexOf("\n", i + 1)) breaks.push(i);
  return offset => {
    let lo = 0, hi = breaks.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (breaks[mid] < offset) lo = mid + 1;
      else hi = mid;
    }
    return lo + 1;
  };
}
