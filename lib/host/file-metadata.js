import { cleanRel, toPosix } from "./util.js";

// DSH resolves links to their physical targets, including links in parent
// directories. Never follow an alias when walking or mutating a design.
export function assertChild(fs, root, target, rel) {
  const expected = toPosix(fs.processPath(root)) + "/" + rel;
  if (!rel || cleanRel(rel) !== rel || !fs.contains(root, target) || toPosix(fs.processPath(target)) !== expected) {
    throw new Error("invalid design path or symbolic link: " + rel);
  }
}

export async function resolveChild(fs, cwd, rel) {
  const target = await fs.resolve(rel, { cwd });
  assertChild(fs, await fs.resolve(cwd), target, rel);
  return target;
}

// Keep only derived metadata. A provider may omit entry.version, in which
// case the file must be read again. Never persist provider-specific versions.
export function createVersionCache(fs, limit = 4096) {
  const cache = new Map();
  return {
    get(file) {
      const hit = cache.get(fs.processPath(file.target));
      if (hit && hit.version === file.version && hit.size === file.size) return hit.value;
    },
    set(file, value) {
      if (!file.version) return;
      const key = fs.processPath(file.target);
      cache.delete(key);
      if (cache.size >= limit) cache.delete(cache.keys().next().value);
      cache.set(key, { version: file.version, size: file.size, value });
    },
  };
}

// A file delete must never become a recursive directory removal. On DSH
// providers that support it, let the filesystem enforce the version check.
export async function removeFiles(fs, files, removePaths, cwd) {
  if (!files.length) return;
  if (typeof fs.deleteFile === "function") {
    for (const file of files) {
      await fs.deleteFile(file.target, file.version ? { version: file.version } : undefined);
    }
  } else {
    await removePaths(files.map(file => fs.processPath(file.target)), cwd, { recursive: false });
  }
}
