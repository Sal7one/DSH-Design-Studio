import { createKeyedQueue } from "./queue.js";

// A read returns { value, version }. A write can return false to request
// another attempt if the document changed. Editors must be side-effect free.
// Each document has its own queue, shared by designs from every workspace.
export function createDesignCatalog({ readDocument, writeDocument }) {
  const enqueue = createKeyedQueue();

  function document(path, field) {
    function entriesOf(raw) {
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
      const task = enqueue(path, async () => entriesOf((await readDocument(path)).value));
      pending = task;
      const clear = () => { if (pending === task) pending = undefined; };
      task.then(clear, clear);
      return task;
    }

    function update(slug, edit) {
      pending = undefined;
      return enqueue(path, async () => {
        for (let attempt = 0; attempt < 5; attempt++) {
          const { value, version } = await readDocument(path);
          const entries = entriesOf(value);
          const next = edit(entries[slug]);
          if (next === undefined) delete entries[slug];
          else entries[slug] = next;
          if (await writeDocument(path, { [field]: entries }, version)) return next;
        }
        throw new Error("Concurrent changes to " + path + ". Retry the operation.");
      });
    }

    return { read, update };
  }

  return {
    registry: document("_studio/design-registry.json", "designs"),
    systems: document("_studio/systems.json", "systems"),
  };
}
