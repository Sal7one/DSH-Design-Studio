// Opt-in smoke test for a disposable, approved QA app. No chat or model calls.
import assert from "node:assert/strict";
import { createQaLensCompanion } from "../lib/host/qalens-companion.js";
import { createQaLensLive } from "../lib/host/qalens-live.js";
import { captureAndroidSelection, portableEdit } from "../lib/client/src/android-change-draft.js";

const [url, app, serial, tag] = process.argv.slice(2);
if (!url || !app || !serial || !tag)
  throw new Error("Usage: node scripts/check-qalens.mjs http://127.0.0.1:8765 package device-serial unique-tag");
const companion = createQaLensCompanion();
const target = { package: app, serial, projectRoot: "" };
const live = createQaLensLive({ companion, loadTarget: async () => target });
try {
  await companion.attach(url);
  const frame = await live.preview("smoke");
  assert.ok(frame.png && frame.nodes.length, "Missing SDK preview or tree");
  const matches = frame.nodes.filter(n => n.tag === tag);
  assert.equal(matches.length, 1, "Expected a unique visible tag");
  const [node] = matches;
  await live.pick("smoke", { nodeId: node.id, label: node.label, layoutId: frame.layoutId });
  const state = await companion.poll({ force: true, expected: target });
  assert.equal(state.selection?.id, node.id, state.error || "App did not select the requested node");
  const pin = captureAndroidSelection({ companion: state, target }, target);
  assert.equal(pin?.tag, tag);
  assert.ok(portableEdit(pin, "Review spacing").includes(JSON.stringify(tag)));
  console.log("PASS: masked app preview, Compose selection, linked component and portable edit prompt.");
} finally {
  await companion.stop();
}
