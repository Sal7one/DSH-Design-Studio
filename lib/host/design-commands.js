// Both the JSON API and the model tool must enter the same queue *before*
// resolving a root or checking the freeze record. Reads, device polling and
// subagent runs (which can themselves call the tool) never hold this queue.
const creates = new Set([
  "create", "style_create", "template_create",
  "studio.create", "studio.styles.create", "studio.templates.create",
]);

const edits = new Set([
  "write", "delete", "snapshot", "asset_upload", "asset_import", "asset_delete",
  "snapshot_restore", "snapshot_undo", "style_apply", "preset_apply",
  "page_create", "page_rename", "page_delete", "android_capture",
  "studio.delete", "studio.snapshot", "studio.asset.upload", "studio.asset.import",
  "studio.asset.delete", "studio.history.restore", "studio.history.undo",
  "studio.styles.apply", "studio.preset.apply", "studio.ingest",
  "studio.selection.save", "studio.selection.clear",
  "studio.pages.create", "studio.pages.rename", "studio.pages.delete", "studio.android.capture",
]);

// Listing assets can rebuild a manifest. Saving history and generating exports
// need a consistent file tree even when the design itself stays read-only.
const exclusive = new Set([
  "freeze", "unfreeze", "target_set", "asset_list", "snapshot_save", "zip", "reveal",
  "history", "studio.history.list", "android_config_save", "studio.freeze", "studio.unfreeze", "studio.target.set",
  "studio.assets", "studio.history.save", "studio.zip", "studio.reveal",
  "studio.android.config.save",
]);

export function createDesignCommands({ enqueueDesign, withDesignBySlug, assertWritable }) {
  return function run(command, slug, execute) {
    if (!slug || command.startsWith("app_") || command.startsWith("studio.app.")) return execute();
    if (creates.has(command)) return enqueueDesign(String(slug).trim(), execute);
    const scoped = () => withDesignBySlug(slug, async () => {
      if (edits.has(command) || command === "agent") await assertWritable(slug, command);
      return execute();
    });
    return edits.has(command) || exclusive.has(command) ? enqueueDesign(slug, scoped) : scoped();
  };
}
