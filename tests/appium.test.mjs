import test from "node:test";
import assert from "node:assert/strict";

import { createAppium, expandCommandArgv, gradleInvocation, normalizeCommandArgv, parseUiTree, routeTagCandidates, locatorFor } from "../lib/host/appium.js";

const UIAUTOMATOR_XML = `<?xml version="1.0" encoding="UTF-8"?>
<hierarchy rotation="0">
  <node index="0" class="android.widget.FrameLayout" package="com.example.app" bounds="[0,0][1080,2400]" clickable="false" enabled="true">
    <node index="0" class="android.widget.TextView" text="Design &amp; Live" resource-id="HOME_TITLE" bounds="[89,173][651,296]" clickable="true" enabled="true"/>
  </node>
</hierarchy>`;

const APPIUM3_XML = `<hierarchy>
  <android.widget.FrameLayout package="com.example.app" bounds="[0,0][1080,2400]">
    <android.widget.TextView text="Hello" content-desc="Greeting" bounds="[10,20][200,80]"/>
  </android.widget.FrameLayout>
</hierarchy>`;

test("parses uiautomator2 <node> page sources", () => {
  const nodes = parseUiTree(UIAUTOMATOR_XML);
  assert.equal(nodes.length, 2);
  assert.equal(nodes[0].className, "android.widget.FrameLayout");
  assert.equal(nodes[0].depth, 1);
  assert.equal(nodes[1].resourceId, "HOME_TITLE");
  assert.equal(nodes[1].text, "Design & Live");
  assert.deepEqual(nodes[1].bounds, { x: 89, y: 173, w: 562, h: 123 });
  assert.equal(nodes[1].clickable, true);
  assert.equal(nodes[1].depth, 2);
});

test("parses Appium 3 class-tag page sources", () => {
  const nodes = parseUiTree(APPIUM3_XML);
  assert.equal(nodes.length, 2);
  assert.equal(nodes[0].className, "android.widget.FrameLayout");
  assert.equal(nodes[1].className, "android.widget.TextView");
  assert.equal(nodes[1].text, "Hello");
  assert.equal(nodes[1].contentDesc, "Greeting");
});

test("resource-id becomes an XPath locator", () => {
  const locator = locatorFor({ resourceId: "HOME_TITLE", contentDesc: "", text: "", className: "android.widget.TextView" });
  assert.deepEqual(locator, { using: "xpath", value: '//*[@resource-id="HOME_TITLE"]' });
  const quoted = locatorFor({ resourceId: 'a"b', contentDesc: "", text: "", className: "android.view.View" });
  assert.deepEqual(quoted, { using: "xpath", value: '//*[@resource-id=\'a"b\']' });
});

test("content-desc becomes an accessibility id", () => {
  const locator = locatorFor({ resourceId: "", contentDesc: "Open profile", text: "", className: "android.view.View" });
  assert.deepEqual(locator, { using: "accessibility id", value: "Open profile" });
});

test("text falls back to XPath and quotes both quote kinds", () => {
  const plain = locatorFor({ resourceId: "", contentDesc: "", text: "Open profile", className: "android.widget.TextView" });
  assert.deepEqual(plain, { using: "xpath", value: '//*[@text="Open profile"]' });

  const doubleQuoted = locatorFor({ resourceId: "", contentDesc: "", text: 'Say "hi"', className: "android.widget.TextView" });
  assert.deepEqual(doubleQuoted, { using: "xpath", value: "//*[@text='Say \"hi\"']" });

  const both = locatorFor({ resourceId: "", contentDesc: "", text: 'He said "it\'s fine"', className: "android.widget.TextView" });
  assert.deepEqual(both, { using: "xpath", value: '//*[@text=concat("He said ", \'"\', "it\'s fine", \'"\')]' });
});

test("class name is the last-resort locator", () => {
  const locator = locatorFor({ resourceId: "", contentDesc: "", text: "", className: "android.widget.EditText" });
  assert.deepEqual(locator, { using: "class name", value: "android.widget.EditText" });
});

test("gradle invocation requires an absolute root and a safe task", () => {
  const inv = gradleInvocation("/tmp/chirpy", ":app:assembleDebug");
  assert.equal(inv.cwd, "/tmp/chirpy");
  assert.equal(inv.task, ":app:assembleDebug");
  assert.ok(inv.argv[0].endsWith("gradlew"));
  assert.ok(inv.argv.includes(":app:assembleDebug"));
  assert.throws(() => gradleInvocation("relative/project", ":app:assembleDebug"), /absolute path/);
  assert.throws(() => gradleInvocation("/tmp/app", ":app:assembleDebug; rm -rf /"), /invalid Gradle build task/);
  assert.throws(() => gradleInvocation("/tmp/app", ":app:assembleDebug\ntouch pwned"), /invalid Gradle build task/);
});

test("route tags cover NAV/ROUTE/SCREEN and strip path params", () => {
  const settings = routeTagCandidates("settings");
  assert.ok(settings.includes("NAV_SETTINGS"));
  assert.ok(settings.includes("ROUTE_SETTINGS"));
  assert.ok(settings.includes("SCREEN_SETTINGS"));
  const details = routeTagCandidates("place_details/{placeID}");
  assert.ok(details.includes("NAV_PLACE_DETAILS"));
  assert.ok(!details.some((tag) => tag.includes("{")));
});

test("generic commands are argv-only and expand placeholders", () => {
  const argv = normalizeCommandArgv(["make", "{projectRoot}/build", "--apk={apk}"], "buildCommand");
  assert.deepEqual(expandCommandArgv(argv, "/tmp/app", "/tmp/app/a.apk"), ["make", "/tmp/app/build", "--apk=/tmp/app/a.apk"]);
  assert.throws(() => normalizeCommandArgv(["make\nrm -rf /"], "buildCommand"), /invalid buildCommand/);
  assert.throws(() => normalizeCommandArgv(["make", ""], "buildCommand"), /invalid buildCommand/);
  assert.deepEqual(normalizeCommandArgv([], "buildCommand"), []);
});

function appiumFixture(t) {
  const calls = [];
  let session = 0;
  t.mock.method(globalThis, "fetch", async (url, { method }) => {
    const path = new URL(url).pathname;
    calls.push(method + " " + path);
    let value = {};
    if (path === "/session") value = { sessionId: String(++session) };
    if (path.endsWith("/source")) value = UIAUTOMATOR_XML;
    return Response.json({ value });
  });
  const store = new Map();
  const driver = createAppium({
    readJson: async path => store.get(path),
    writeJson: async (path, cfg) => store.set(path, structuredClone(cfg)),
  });
  t.after(() => driver.disconnect());
  return { driver, calls };
}

test("concurrent connects share one session and a disconnect only stops its owner", async (t) => {
  const { driver, calls } = appiumFixture(t);
  const connected = await Promise.all([driver.connect("a"), driver.connect("a")]);
  assert.equal(calls.filter(call => call === "POST /session").length, 1);
  assert.equal(connected[0].session.id, connected[1].session.id);
  await driver.disconnect("b");
  assert.equal(calls.filter(call => call.startsWith("DELETE")).length, 0);
  await driver.disconnect("a");
  assert.equal(calls.filter(call => call.startsWith("DELETE")).length, 1);
});

test("Appium never selects or taps another project's cached tree", async (t) => {
  const { driver, calls } = appiumFixture(t);
  await driver.tree("a");
  await assert.rejects(driver.select("b", { index: 1 }), /tree/);
  await assert.rejects(driver.tap("b", { index: 1 }), /tree/);
  assert.equal(calls.filter(call => call.includes("actions")).length, 0);
  assert.equal((await driver.select("a", { index: 1 })).node.resourceId, "HOME_TITLE");
});

test("Appium serializes tree requests across session replacement", async (t) => {
  const { driver, calls } = appiumFixture(t);
  const [first, second] = await Promise.all([driver.tree("a"), driver.tree("b")]);
  assert.equal(first.session.slug, "a");
  assert.equal(second.session.slug, "b");
  assert.deepEqual(calls, ["POST /session", "GET /session/1/source", "DELETE /session/1", "POST /session", "GET /session/2/source"]);
});

test("Appium bounds pending requests and accepts new work once drained", async (t) => {
  const { driver } = appiumFixture(t);
  const pending = Array.from({ length: 32 }, () => driver.hover("a", { index: 0 }));
  await assert.rejects(driver.tree("a"), /busy/);
  await Promise.all(pending);
  assert.equal((await driver.connect("a")).session.slug, "a");
});

test("a changed Appium target releases the previous session and preserves build defaults", async (t) => {
  const { driver, calls } = appiumFixture(t);
  const defaults = await driver.config("a");
  assert.equal(defaults.buildTask, ":app:assembleDebug");
  assert.equal(defaults.apkPath, "app/build/outputs/apk/debug/app-debug.apk");
  await driver.connect("a");
  await driver.saveConfig("a", { projectRoot: "/tmp/android" });
  assert.deepEqual(calls, ["POST /session"]);
  await driver.saveConfig("a", { capabilities: { "appium:appPackage": "com.example.next" } });
  assert.deepEqual(calls, ["POST /session", "DELETE /session/1"]);
});

test("driver disposal cancels active work, rejects queued requests and closes only the current session", async (t) => {
  const requested = Promise.withResolvers();
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, { method, signal }) => {
    calls.push(method + " " + new URL(url).pathname);
    if (url.endsWith("/source")) {
      requested.resolve();
      await new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason), { once: true }));
    }
    return Response.json({ value: { sessionId: "1" } });
  });
  const driver = createAppium({ readJson: async () => null });
  const first = driver.tree("a");
  const queued = driver.connect("b");
  await requested.promise;
  await Promise.all([driver.dispose(), assert.rejects(first, /abort/i), assert.rejects(queued, /disposed/)]);
  await assert.rejects(driver.connect("a"), /disposed/);
  assert.deepEqual(calls, ["POST /session", "GET /session/1/source", "DELETE /session/1"]);
});

test("Appium rejects an oversized hierarchy during streaming", async (t) => {
  t.mock.method(globalThis, "fetch", async url => {
    if (url.endsWith("/source")) return new Response(new Uint8Array(8 * 1024 * 1024 + 1));
    return Response.json({ value: { sessionId: "1" } });
  });
  const driver = createAppium({ readJson: async () => null });
  t.after(() => driver.dispose());
  await assert.rejects(driver.tree("a"), /too large/);
});
