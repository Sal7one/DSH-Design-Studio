import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { IMAGE_CAP } from "./constants.js";
import { resolveChild } from "./file-metadata.js";
import { cleanRel, readPngSize, waitForFile, isSlug } from "./util.js";

// Headless Chromium starts without a DSH login. Serve just one design on a
// temporary loopback origin. No credentials, API, or other projects are routed
// here. The HTML and assets use the same reader and CSP as the Studio frame.
export async function withCaptureServer(slug, page, serve, render) {
  const prefix = "/" + randomUUID() + "/design-studio/" + slug + "/";
  let host;
  let loaded = false;
  const server = createServer(async (req, res) => {
    res.setHeader("referrer-policy", "no-referrer");
    const path = req.url.split("?")[0];
    if (req.headers.host !== host || req.method !== "GET" || !path.startsWith(prefix)) {
      return res.writeHead(404).end();
    }
    try {
      const rel = decodeURIComponent(path.slice(prefix.length));
      if (!rel || cleanRel(rel) !== rel) return res.writeHead(404).end();
      await serve(req, res, slug, rel);
      if (rel === page && res.statusCode === 200) loaded = true;
    } catch {
      if (!res.headersSent) res.writeHead(404);
      res.end();
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    host = "127.0.0.1:" + server.address().port;
    const result = await render("http://" + host + prefix + page);
    if (!loaded) throw new Error("headless browser did not load the requested preview page");
    return result;
  } finally {
    const closed = new Promise(resolve => server.close(resolve));
    server.closeAllConnections();
    await closed;
  }
}

export function createPreview({ fs, serveDesignFile, resolveSystem, rootPath, ensureDir, removePaths,
  previewPath, findBrowser, runBrowserScreenshot, loadConfig, deviceOf, writeBytes }) {
  async function capturePreviewToSystem(slug, pageId) {
    if (!isSlug(slug)) throw new Error("invalid slug");
    const sys = await resolveSystem(slug);
    if (!(await fs.stat(sys))) throw new Error("unknown design system: " + slug);
    const page = await previewPath(slug, pageId);
    const browser = await findBrowser();
    if (browser === null) {
      throw new Error("no headless browser found — install Microsoft Edge, Google Chrome or Chromium to capture the preview");
    }
    const root = await rootPath();
    const temp = await resolveChild(fs, root, "_studio/.tmp/browser-" + randomUUID());
    const profile = fs.processPath(temp);
    const cfg = await loadConfig();
    const device = await deviceOf(slug);
    const width = device?.w || cfg.capture?.width || 1440;
    const height = device?.h || cfg.capture?.height || 1700;
    await ensureDir(profile);
    try {
      const bytes = await withCaptureServer(slug, page, serveDesignFile, async url => {
        // Older Chromium builds only understand the original headless flag.
        for (const flag of ["--headless=new", "--headless"]) {
          const output = await resolveChild(fs, profile, flag === "--headless" ? "retry.png" : "capture.png");
          const result = await runBrowserScreenshot(browser, url, fs.processPath(output), profile, flag, width, height, root);
          if (result.exitCode === 0 && (await waitForFile(fs, output, 4000))?.size) {
            return fs.readBytes(output, undefined, IMAGE_CAP);
          }
          if (flag === "--headless") {
            throw new Error("headless browser produced no screenshot" + (result.stderr ? ": " + String(result.stderr).slice(0, 300) : ""));
          }
        }
      });
      const size = readPngSize(bytes);
      if (!size?.width || !size.height) throw new Error("invalid screenshot from headless browser");
      const dest = "assets/images/preview-" + Date.now() + ".png";
      const target = await resolveChild(fs, fs.processPath(sys), dest);
      await writeBytes(fs.processPath(target), bytes, { kind: "createIfAbsent" });
      return { dest, path: slug + "/" + dest, w: size.width, h: size.height, bytes: bytes.length };
    } finally {
      try { await removePaths([profile], root); } catch (_) {}
    }
  }
  return { capturePreviewToSystem };
}
