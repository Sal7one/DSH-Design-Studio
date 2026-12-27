import { createKeyedQueue } from "./queue.js";

// Each document is shared by designs from multiple workspaces. Keep its
// read-modify-write sequence together. Tree walks, browser and device work
// happen outside this queue.
export function createDesignCatalog({ readJson, writeJson }) {
  const enqueue = createKeyedQueue();

  function document(path, field) {
    async function load() {
      const raw = await readJson(path);
      const entries = raw === null ? {} : raw?.[field];
      if (!entries || typeof entries !== "object" || Array.isArray(entries)) {
        throw new Error("Invalid Design Studio metadata in " + path);
      }
      // "constructor" is a valid slug. No inherited key is a design.
      return Object.assign(Object.create(null), entries);
    }

    // A browser loads several files from one preview at once. Share only
    // overlapping reads. The first queued writer ends the current batch.
    let pending;
    function read() {
      if (pending) return pending;
      const task = enqueue(path, load);
      pending = task;
      const clear = () => { if (pending === task) pending = undefined; };
      task.then(clear, clear);
      return task;
    }

    function update(slug, edit) {
      pending = undefined;
      return enqueue(path, async () => {
        const entries = await load();
        const next = edit(entries[slug]);
        if (next === undefined) delete entries[slug];
        else entries[slug] = next;
        await writeJson(path, { [field]: entries });
        return next;
      });
    }

    return { read, update };
  }

  return {
    registry: document("_studio/design-registry.json", "designs"),
    systems: document("_studio/systems.json", "systems"),
  };
}
