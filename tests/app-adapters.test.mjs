import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { projectCache, scanProject } from "../lib/host/source-index.js";
import { inspectProject, tagContextFor } from "../lib/host/app-adapters.js";

async function fixture(files) {
  const dir = await mkdtemp(join(tmpdir(), "app-adapters-"));
  for (const [path, content] of Object.entries(files)) {
    const full = join(dir, path);
    await mkdir(join(full, ".."), { recursive: true });
    await writeFile(full, content, "utf8");
  }
  return dir;
}

test("Compose adapter extracts tagged components, routes and tokens", async () => {
  const dir = await fixture({
    "app/src/main/java/demo/Home.kt": `package demo

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color

val Bg = Color(0xFF0A2F6B)

@Composable
fun Home() {
    Box(Modifier.testTag("HOME_CARD"))
}

fun openSettings() {
    navController.navigate("settings")
}
`,
    "app/src/main/java/demo/Nav.kt": `package demo

fun graph() {
    composable(route = "settings") { Home() }
}
`,
  });
  try {
    const graph = await inspectProject(dir);
    assert.equal(graph.adapter.id, "compose");
    assert.equal(graph.adapter.capabilities.source, true);
    assert.ok(graph.components.some((component) => component.tag === "HOME_CARD" && component.function === "Home"));
    assert.ok(graph.routes.some((route) => route.route === "settings"));
    assert.ok(graph.tokens.some((token) => token.name === "Bg" && token.value === "0xFF0A2F6B"));
    const details = tagContextFor(graph, "HOME_CARD");
    assert.equal(details.tag, "HOME_CARD");
    assert.equal(details.definitions[0].function, "Home");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("runtime adapter is honest when no source is available", async () => {
  const dir = await fixture({ "README.md": "# app\n" });
  try {
    const graph = await inspectProject(dir);
    assert.equal(graph.adapter.id, "runtime");
    assert.equal(graph.adapter.capabilities.source, false);
    assert.equal(graph.adapter.capabilities.components, false);
    assert.deepEqual(graph.components, []);
    assert.deepEqual(graph.routes, []);
    assert.deepEqual(graph.tokens, []);
    assert.ok(graph.adapter.reason.length > 0);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("runtime adapter is the no-project fallback", async () => {
  const graph = await inspectProject("");
  assert.equal(graph.adapter.id, "runtime");
  assert.equal(graph.adapter.capabilities.source, false);
  assert.equal(graph.files, 0);
});

test("simultaneous Compose scans share one graph and function usages stay bounded", async (t) => {
  const dir = await fixture({
    "Home.kt": 'fun Home() {\n  Box(Modifier.testTag("A"))\n  Box(Modifier.testTag("B"))\n}\n',
    ...Object.fromEntries(Array.from({ length: 4 }, (_, i) => [`Use${i}.kt`, 'Home()\n'.repeat(25)])),
  });
  t.after(() => rm(dir, { recursive: true, force: true }));
  const [first, second] = await Promise.all([inspectProject(dir), inspectProject(dir)]);
  assert.ok(first === second);
  const [a, b] = first.components;
  assert.equal(a.line, 2);
  assert.equal(b.line, 3);
  assert.ok(a.usages.length <= 40);
  assert.deepEqual(a.usages, b.usages);
  assert.ok(a.usages.some(use => use.file.startsWith("Use") && use.line === 1));
});

test("source scans report skipped large files and enforce the project file budget", async (t) => {
  const dir = await fixture({ "A.kt": " ".repeat(512 * 1024 + 1), "B.kt": "@Composable fun Valid() {}" });
  t.after(() => rm(dir, { recursive: true, force: true }));
  const graph = await inspectProject(dir);
  assert.equal(graph.files, 1);
  assert.equal(graph.truncated, true);
  assert.equal(graph.adapter.id, "compose");
  const limited = await scanProject(dir, { maxFiles: 1, maxDepth: 10 });
  assert.equal(limited.truncated, true);
  assert.ok(limited.kotlin.length <= 1);
});

test("a failed project scan is retryable and a cleared pending scan cannot repopulate the cache", async () => {
  const gate = Promise.withResolvers();
  let calls = 0;
  const cache = projectCache(async () => {
    calls++;
    if (calls === 1) throw new Error("scan failed");
    if (calls === 2) return gate.promise;
    return "fresh";
  }, 30000);
  await assert.rejects(cache.get("project"), /scan failed/);
  const pending = cache.get("project");
  assert.equal(cache.get("project"), pending);
  cache.clear();
  assert.equal(await cache.get("project"), "fresh");
  gate.resolve("obsolete");
  assert.equal(await pending, "obsolete");
  assert.equal(await cache.get("project"), "fresh");
  assert.equal(calls, 3);
});
