// Source adapters for the Android app editor.
//
// The editor talks to one graph contract. An adapter declares what it can
// expose and returns only facts it can prove from source. When no adapter
// understands the project, the runtime adapter is used: the Appium tree and
// screenshots still work, but components/routes/tokens are explicitly
// unsupported rather than guessed.
//
// XML/Views are not implemented. A new framework is added by writing another
// adapter, not by teaching the core about that framework.

import { lineLookup, projectCache, scanProject } from "./source-index.js";

const MAX_USAGES = 40;

export function runtimeAdapter(reason) {
  return {
    id: "runtime",
    label: "Runtime only",
    capabilities: { source: false, components: false, routes: false, tokens: false },
    reason: reason || "No supported source adapter was detected; showing the live accessibility tree.",
  };
}

export function composeAdapter() {
  return {
    id: "compose",
    label: "Jetpack Compose",
    capabilities: { source: true, components: true, routes: true, tokens: true },
    reason: "",
  };
}

function parseCompose(files) {
  const constants = new Map();
  const declRe = /\b(?:const\s+)?val\s+(\w+)\s*=\s*"([^"]*)"/g;
  const tagRe = /\.testTag\(\s*"([^"]+)"\s*\)/g;
  const navRe = /(composable|navigation)\(\s*route\s*=\s*([A-Za-z0-9_.]+|"[^"]*")/g;
  const colorRe = /\b(?:const\s+)?val\s+(\w+)\s*=\s*Color\(\s*(0x[0-9A-Fa-f]{8})\s*\)/g;

  for (const file of files) {
    const re = new RegExp(declRe.source, "g");
    let m;
    while ((m = re.exec(file.text))) constants.set(m[1], m[2]);
  }

  const components = [];
  const routes = [];
  const tokens = [];
  for (const file of files) {
    const local = new Map();
    const localRe = new RegExp(declRe.source, "g");
    let lm;
    while ((lm = localRe.exec(file.text))) local.set(lm[1], lm[2]);

    const lineAt = lineLookup(file.text);
    const lines = file.text.split("\n");
    let fn = "", fnLine = 0, scanned = 0;
    for (const hit of file.text.matchAll(tagRe)) {
      const line = lineAt(hit.index);
      while (scanned < line) {
        const match = /^\s*(?:@\w+\s*)*(?:internal |private |public |protected )?fun\s+([A-Za-z_]\w*)\s*\(/.exec(lines[scanned]);
        scanned++;
        if (match) { fn = match[1]; fnLine = scanned; }
      }
      components.push({ tag: hit[1], function: line - fnLine < 400 ? fn : "", file: file.rel, line, usages: [] });
    }

    const navScan = new RegExp(navRe.source, "g");
    let nm;
    while ((nm = navScan.exec(file.text))) {
      const raw = nm[2];
      let resolved;
      if (raw.startsWith('"')) {
        resolved = raw.slice(1, -1);
      } else {
        const key = raw.includes(".") ? raw.split(".").pop() : raw;
        resolved = local.get(key) || constants.get(key) || raw;
      }
      routes.push({ kind: nm[1], route: resolved, file: file.rel });
    }

    const colorScan = new RegExp(colorRe.source, "g");
    let cm;
    while ((cm = colorScan.exec(file.text))) {
      const line = lineAt(cm.index);
      tokens.push({ name: cm[1], value: cm[2], file: file.rel, line });
    }
  }

  // Index call sites once per file. Several tags in the same function share
  // one bounded usage list, even when that function appears in every file.
  const usages = new Map();
  for (const component of components) {
    const name = component.function;
    if (!name) continue;
    if (!usages.has(name)) usages.set(name, []);
    component.usages = usages.get(name);
  }
  if (usages.size) {
    for (const file of files) {
      const lineAt = lineLookup(file.text);
      for (const match of file.text.matchAll(/\b(?:fun\s+)?([A-Za-z_]\w*)\s*\(/g)) {
        if (/^fun\s/.test(match[0])) continue;
        const sites = usages.get(match[1]);
        if (sites && sites.length < MAX_USAGES) sites.push({ file: file.rel, line: lineAt(match.index) });
      }
    }
  }

  const seenRoutes = new Set();
  const uniqueRoutes = [];
  for (const route of routes) {
    if (seenRoutes.has(route.route)) continue;
    seenRoutes.add(route.route);
    uniqueRoutes.push(route);
  }

  return { components, routes: uniqueRoutes, tokens };
}

function emptyGraph(adapter) {
  return { adapter, files: 0, components: [], routes: [], tokens: [] };
}

const projects = projectCache(async root => {
  const { kotlin: files, truncated } = await scanProject(root, { maxFiles: 800, maxDepth: 10 });
  const hasCompose = files.some((file) => /@Composable|\.testTag\(|setContent\s*\{/.test(file.text));
  const adapter = hasCompose
    ? composeAdapter()
    : runtimeAdapter("No supported source markers found (Compose was the only source adapter).");
  return {
    ...(hasCompose ? parseCompose(files) : emptyGraph(adapter)),
    adapter, files: files.length, truncated,
  };
}, 30000);

export async function inspectProject(projectRoot) {
  if (!projectRoot) return emptyGraph(runtimeAdapter("projectRoot is not configured; runtime tree only."));
  return projects.get(projectRoot);
}

export function tagContextFor(graph, tag) {
  if (!tag || !graph) return null;
  const definitions = (graph.components || []).filter((component) => component.tag === tag);
  if (!definitions.length) return { tag, definitions: [], usages: [] };
  const usages = [];
  for (const definition of definitions) {
    for (const usage of definition.usages || []) {
      if (usages.length >= MAX_USAGES) break;
      usages.push(Object.assign({ function: definition.function }, usage));
    }
  }
  return { tag, definitions, usages };
}
