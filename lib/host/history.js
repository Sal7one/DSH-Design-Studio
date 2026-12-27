import { createHash, randomUUID } from "node:crypto";
import { createKeyedQueue } from "../core/queue.js";
import { isSlug } from "./util.js";
import { assertChild, createVersionCache, removeFiles } from "./file-metadata.js";

// Content-addressed edit history for one design system:
//   _studio/history/<slug>/objects/<sha256>   file blobs
//   _studio/history/<slug>/trees/<sha256>.json sorted {path, hash, size} trees
//   _studio/history/<slug>/index.json         snapshot nodes + head cursor
//
// Snapshots form a parent-linked tree. Restoring moves the head cursor and
// writes the tree; it never destroys later snapshots, so the older state can
// be restored again. Auto-capture is debounced by the host change detector.
const HISTORY_ROOT = "_studio/history";
const MAX_BLOB = 16 * 1024 * 1024;
const PREVIEW_RE = /^assets\/images\/preview(-[0-9]+)?\.png$/i;
const HASH_RE = /^[0-9a-f]{64}$/;

function sha256(text) {
  return createHash("sha256").update(text).digest("hex");
}

function isExcluded(path) {
  return path === "EDIT_REQUEST.md" || PREVIEW_RE.test(path);
}

export function createHistory({ fs, rootPath, resolveSystem, readJson, writeJson, writeBytes, removePaths, bumpDesignStamp }) {
  const enqueue = createKeyedQueue();
  const digests = createVersionCache(fs);

  async function withLock(slug, fn) {
    if (!isSlug(slug)) throw new Error("invalid slug");
    return enqueue(slug, fn);
  }

  function indexPath(slug) {
    return HISTORY_ROOT + "/" + slug + "/index.json";
  }

  async function loadIndex(slug) {
    const rel = indexPath(slug);
    const cwd = await rootPath();
    const target = await fs.resolve(rel, { cwd });
    assertChild(fs, await fs.resolve(cwd), target, rel);
    if (!(await fs.stat(target))) return { version: 1, slug, head: null, seq: 0, snapshots: [] };

    // Never reset history when a file exists but could not be parsed.
    const raw = await readJson(rel);
    const invalid = () => new Error("invalid history index: " + slug);
    if (raw?.version !== 1 || raw.slug !== slug || !Array.isArray(raw.snapshots)) throw invalid();
    const ids = new Set();
    for (const snap of raw.snapshots) {
      if (typeof snap?.id !== "string" || !snap.id || ids.has(snap.id) || !HASH_RE.test(snap.tree)
          || (snap.parent && !ids.has(snap.parent))) throw invalid();
      ids.add(snap.id);
    }
    if (ids.size ? !ids.has(raw.head) : raw.head) throw invalid();
    if (!raw.head) raw.head = null;
    if (!Number.isSafeInteger(raw.seq) || raw.seq < ids.size) raw.seq = ids.size;
    return raw;
  }

  async function walkDesign(slug) {
    const sys = await resolveSystem(slug);
    if (!(await fs.stat(sys))) throw new Error("unknown design system: " + slug);
    const files = [];
    async function walk(rel, target) {
      for (const entry of await fs.listDir(target)) {
        const path = rel ? rel + "/" + entry.name : entry.name;
        assertChild(fs, sys, entry.target, path);
        if (entry.type === "directory") {
          await walk(path, entry.target);
          continue;
        }
        if (isExcluded(path)) continue;
        if (entry.type !== "file") throw new Error("unsupported snapshot entry: " + path);
        files.push({ path, target: entry.target, size: entry.size, version: entry.version });
      }
    }
    await walk("", sys);
    files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
    return files;
  }

  async function captureUnlocked(slug, index, reason, force = false) {
    const base = HISTORY_ROOT + "/" + slug;
    const cwd = await rootPath();
    const root = await fs.resolve(cwd);
    const files = await walkDesign(slug);
    const entries = [];
    for (const file of files) {
      let entry = digests.get(file);
      let bytes;
      if (!entry) {
        bytes = await fs.readBytes(file.target, undefined, MAX_BLOB);
        entry = { path: file.path, hash: sha256(bytes), size: bytes.length };
        digests.set(file, entry);
      }
      const blobPath = base + "/objects/" + entry.hash;
      const blob = await fs.resolve(blobPath, { cwd });
      assertChild(fs, root, blob, blobPath);
      const saved = await fs.stat(blob);
      if (saved && saved.type !== "file") throw new Error("invalid snapshot blob: " + entry.path);
      if (!saved || (saved.size !== undefined && saved.size !== entry.size)) {
        if (!bytes) {
          bytes = await fs.readBytes(file.target, undefined, MAX_BLOB);
          if (sha256(bytes) !== entry.hash) throw new Error("file changed during capture: " + file.path);
        }
        await writeBytes(fs.processPath(blob), bytes);
      }
      entries.push(entry);
    }
    const tree = { version: 1, entries };
    const treeHash = sha256(JSON.stringify(tree));
    const treePath = base + "/trees/" + treeHash + ".json";
    const treeTarget = await fs.resolve(treePath, { cwd });
    assertChild(fs, root, treeTarget, treePath);
    const stored = await fs.stat(treeTarget);
    if (stored && stored.type !== "file") throw new Error("invalid snapshot tree: " + treeHash);
    if (!stored) await writeJson(treePath, tree);
    const head = index.snapshots.find((snap) => snap.id === index.head);
    if (head && head.tree === treeHash && !force) {
      return { files, entries, result: { snapshot: head, duplicate: true, head: index.head } };
    }
    const snapshot = {
      id: randomUUID(),
      seq: index.seq + 1,
      at: new Date().toISOString(),
      reason: String(reason || "auto").slice(0, 160),
      tree: treeHash,
      files: entries.length,
      parent: index.head,
    };
    index.seq = snapshot.seq;
    index.snapshots.push(snapshot);
    index.head = snapshot.id;
    await writeJson(indexPath(slug), index);
    return { files, entries, result: { snapshot, duplicate: false, head: index.head } };
  }

  async function readBlob(blob, entry) {
    const bytes = await fs.readBytes(blob, undefined, MAX_BLOB);
    if (bytes.length !== entry.size || sha256(bytes) !== entry.hash) {
      throw new Error("corrupt snapshot blob: " + entry.path);
    }
    return bytes;
  }

  async function restoreUnlocked(slug, index, target, current) {
    const base = HISTORY_ROOT + "/" + slug;
    const cwd = await rootPath();
    const root = await fs.resolve(cwd);
    const design = await resolveSystem(slug);
    // Retain the original root handles. A later directory alias must not
    // redirect either publication or recovery into a different project.
    async function child(parent, path) {
      const dest = await fs.resolve(path, { cwd: fs.processPath(parent) });
      assertChild(fs, parent, dest, path);
      return dest;
    }
    const treePath = base + "/trees/" + target.tree + ".json";
    await child(root, treePath);
    const tree = await readJson(treePath);
    if (tree?.version !== 1 || !Array.isArray(tree.entries) || tree.entries.length !== target.files ||
        sha256(JSON.stringify(tree)) !== target.tree) throw new Error("missing or corrupt snapshot tree: " + target.tree);
    const live = new Map(current.entries.map((entry, i) => [
      entry.path, { ...entry, version: current.files[i].version },
    ]));

    async function contents(entry) {
      const blob = await child(root, base + "/objects/" + entry.hash);
      return readBlob(blob, entry);
    }

    // Forward changes and their inverses share the same ownership checks.
    // Native writes supply the exact version to guard the inverse. A legacy
    // writer can only prove the expected bytes are still in place.
    async function change(before, after, cached) {
      const bytes = after && (cached || await contents(after));
      const path = (before || after).path;
      const dest = await child(design, path);
      const info = await fs.stat(dest);
      if (before) {
        if (info?.type !== "file" || (before.version
          ? info.version !== before.version
          : sha256(await fs.readBytes(dest, undefined, MAX_BLOB)) !== before.hash)) {
          throw new Error("file changed during restore: " + path);
        }
      } else if (info) {
        throw new Error("snapshot conflicts with existing path: " + path);
      }
      if (!after) {
        await removeFiles(fs, [{ target: dest, version: info.version }], removePaths, cwd);
        return undefined;
      }
      const expected = !before ? { kind: "createIfAbsent" }
        : info.version ? { kind: "replaceIfVersion", version: info.version } : undefined;
      const result = await writeBytes(fs.processPath(dest), bytes, expected);
      return { ...after, version: result?.version };
    }

    // Validate both directions before touching the design. The rollback log
    // keeps only metadata, with a fixed budget for the forward byte cache.
    const updates = [];
    const paths = new Set();
    let budget = MAX_BLOB;
    for (const entry of tree.entries) {
      if (!entry || typeof entry.path !== "string" || !HASH_RE.test(entry.hash) || paths.has(entry.path) || isExcluded(entry.path)) {
        throw new Error("invalid snapshot entry");
      }
      paths.add(entry.path);
      const existing = live.get(entry.path);
      if (existing?.hash === entry.hash) continue;
      const dest = await child(design, entry.path);
      if (!existing && await fs.stat(dest)) throw new Error("snapshot conflicts with existing path: " + entry.path);
      const bytes = await contents(entry);
      const cached = bytes.length <= budget ? bytes : null;
      if (cached) budget -= bytes.length;
      updates.push({ before: existing, after: entry, cached });
    }
    for (const entry of live.values()) {
      if (!paths.has(entry.path)) updates.push({ before: entry });
    }
    for (const { before } of updates) {
      if (before) await contents(before);
    }

    const applied = [];
    try {
      for (const { before, after, cached } of updates) {
        const written = await change(before, after, cached);
        applied.push({ before, written });
      }
      const next = { ...index, head: target.id };
      try {
        await writeJson(indexPath(slug), next);
      } catch (error) {
        // A provider can lose the acknowledgement after publishing the head.
        // Never undo the files underneath an already committed snapshot.
        const published = await readJson(indexPath(slug)).catch(() => null);
        if (JSON.stringify(published) !== JSON.stringify(next)) throw error;
      }
    } catch (cause) {
      let failures = 0, firstFailure;
      for (const { before, written } of applied.reverse()) {
        try {
          await change(written, before);
        } catch (error) {
          // Continue unwinding other files even if an outside editor has
          // taken ownership of one path or a disk failure persists.
          if (++failures === 1) firstFailure = error;
        }
      }
      if (failures) {
        await bumpDesignStamp(slug).catch(function () {});
        throw new Error("restore failed: " + cause.message + ". Rollback incomplete for " +
          failures + " file(s). Recovery snapshot: " + current.result.head + ". " +
          firstFailure.message, { cause });
      }
      throw cause;
    }
    await bumpDesignStamp(slug).catch(function () {});
    return { restored: target.id, seq: target.seq, files: target.files, tree: target.tree, head: target.id };
  }

  async function capture(slug, reason, options) {
    return withLock(slug, async () => {
      const index = await loadIndex(slug);
      return (await captureUnlocked(slug, index, reason, options?.force)).result;
    });
  }

  async function list(slug) {
    return withLock(slug, async () => {
      const index = await loadIndex(slug);
      if (!index.snapshots.length) await captureUnlocked(slug, index, "baseline");
      return {
        slug,
        head: index.head,
        count: index.snapshots.length,
        snapshots: index.snapshots.map((snap) => ({ ...snap, current: snap.id === index.head })),
      };
    });
  }

  async function restore(slug, snapshotId) {
    return withLock(slug, async () => {
      const index = await loadIndex(slug);
      const target = index.snapshots.find((snap) => snap.id === snapshotId);
      if (!target) throw new Error("unknown snapshot: " + snapshotId);
      const current = await captureUnlocked(slug, index, "before-restore");
      return restoreUnlocked(slug, index, target, current);
    });
  }

  async function undo(slug) {
    return withLock(slug, async () => {
      const index = await loadIndex(slug);
      const current = await captureUnlocked(slug, index, "before-undo");
      const parent = current.result.snapshot.parent;
      if (!parent) throw new Error("already at the oldest snapshot");
      return restoreUnlocked(slug, index, index.snapshots.find((snap) => snap.id === parent), current);
    });
  }

  return { list, capture, restore, undo };
}
