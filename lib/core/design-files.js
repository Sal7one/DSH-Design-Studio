// A file adapter only needs to enumerate a directory and return child entries
// with { name, type, target, size?, version? }. Targets stay opaque to the core.
export async function listDesignFiles(directory, listDir, observe) {
  const files = [];
  const pending = [{ prefix: "", target: directory }];
  while (pending.length) {
    const { prefix, target } = pending.pop();
    for (const entry of await listDir(target)) {
      const path = prefix + entry.name;
      if (observe) await observe(entry, path);
      if (entry.type === "directory") {
        pending.push({ prefix: path + "/", target: entry.target });
      } else if (entry.type === "file") {
        files.push({ path, size: entry.size ?? null });
      }
    }
  }
  files.sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
  return {
    files,
    count: files.length,
    hasPrompts: files.some(file => file.path === "design_prompts_forcoders.md"),
    hasPreview: files.some(file => file.path === "html/index.html"),
    hasTokenCss: files.some(file => file.path === "css/token.css"),
  };
}
