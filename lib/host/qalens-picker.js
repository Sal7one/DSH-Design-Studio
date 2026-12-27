// Only non-editable, bounded metadata leaves the host with a masked preview.
// The SDK reports bounds relative to the activity, including in split screen.
import { createHash } from "node:crypto";

export function pickerScene(snapshot, scope, raw = snapshot) {
  const { width, height } = snapshot.viewport || {};
  if (![width, height].every(n => Number.isSafeInteger(n) && n > 0 && n <= 32768))
    throw new Error("The app window is unavailable. Return to the app and refresh.");
  if (raw.windows != null && (!Array.isArray(raw.windows) || raw.windows.some(win => win?.kind !== "activity")))
    throw new Error("A separate window is visible. Inspect it in the QaLens mirror or dismiss it first.");
  // Inspect the original IDs before the generic snapshot normalizer clips
  // strings and limits large trees. Never send a truncated ID to the phone.
  const originals = new Map();
  for (const node of Array.isArray(raw.nodes) ? raw.nodes : []) {
    if (!node || typeof node.id !== "string" || !node.id) continue;
    if (node.id.length > 128 || originals.has(node.id))
      throw new Error("Ambiguous element IDs. Refresh the app preview.");
    originals.set(node.id, node);
  }
  const identities = [];
  const nodes = [];
  for (const node of snapshot.nodes) {
    const { left, top, right, bottom } = node.bounds;
    if (right <= left || bottom <= top || right <= 0 || bottom <= 0 || left >= width || top >= height) continue;
    const original = originals.get(node.id);
    const editable = original.value != null || (Array.isArray(original.actions) && original.actions.includes("type"));
    // Some workbenches only supply text or a description. A list can recycle
    // the same ID, tag and bounds for another row without changing its label.
    const display = editable || node.label === "[protected]" ? null : [node.label, node.text, node.description];
    identities.push([node.windowId, original.sourceRef, display]);
    nodes.push({
      id: node.id, parentId: node.parentId, tag: node.tag, role: node.role, actions: node.actions,
      label: node.label === "[protected]" ? "[protected]" : editable ? "[editable]" : node.label.slice(0, 96),
      enabled: node.enabled, bounds: node.bounds,
    });
  }
  const { screen, route } = snapshot;
  const omittedNodes = Math.max(0, snapshot.omittedNodes || 0) + originals.size - snapshot.nodes.length;
  const frame = { width, height, screen, route, nodes, omittedNodes };
  // Include display labels to catch same-size rows changing between reads.
  const scopeId = createHash("sha256").update(JSON.stringify(scope)).digest("hex");
  const layoutId = createHash("sha256").update(JSON.stringify([scopeId, frame, identities])).digest("hex");
  return { ...frame, layoutId, scopeId };
}

export function checkPreviewPng(png, frame) {
  if (png.length < 24 || png.toString("ascii", 12, 16) !== "IHDR") throw new Error("Invalid preview image.");
  const w = png.readUInt32BE(16), h = png.readUInt32BE(20);
  if (!w || !h || w * h > 32000000 || Math.abs(w - frame.width * h / frame.height) > 2)
    throw new Error("Screenshot dimensions changed. Refresh after rotation.");
}
