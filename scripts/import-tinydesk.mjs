#!/usr/bin/env node
// Import a concept deck (the "TINYDECK" style HTML handoff) into template packs.
//
//   node scripts/import-tinydesk.mjs --source "<path to deck.html>"
//
// The deck ships 20 micro-display concepts as data (IDEAS) plus one canvas sketch
// per concept. This script does not copy its canvas code: it reads the concept
// metadata (title, description, layout, motion, cadence, business line, sensor
// stack, palette, device) and emits a self-contained Design Studio template per
// concept — HTML/CSS mockup at the native display resolution, its palette, its
// prompt pack, and declared animation cycles.
//
// The per-concept table below is the only hand-written part: it maps each
// concept to one layout family and supplies demo values. Everything else is
// generated, so re-running after editing the deck updates the packs in place.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
function argOf(name, fallback) {
  const index = args.indexOf("--" + name);
  return index === -1 ? fallback : args[index + 1];
}
const source = argOf("source", "");
const outDir = argOf("out", join(root, "lib", "data", "templates"));
if (!source) {
  console.error("usage: node scripts/import-tinydesk.mjs --source <deck.html> [--out <dir>]");
  process.exit(2);
}

// ---------- read the deck ----------
const html = readFileSync(source, "utf8");
const scripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
const script = scripts.sort((a, b) => b.length - a.length)[0];
if (!script) throw new Error("the deck has no script block with concept data");

function tokenize(text, start) {
  let i = start;
  const tokens = [];
  while (i < text.length) {
    const ch = text[i];
    if (/\s/.test(ch)) { i += 1; continue; }
    if (ch === '"' || ch === "'" || ch === "`") {
      const quote = ch;
      let value = "";
      i += 1;
      while (i < text.length && text[i] !== quote) {
        if (text[i] === "\\") { value += text[i] + text[i + 1]; i += 2; continue; }
        value += text[i];
        i += 1;
      }
      i += 1;
      tokens.push({ t: "str", v: value });
      continue;
    }
    if (/[0-9]/.test(ch) || (ch === "-" && /[0-9]/.test(text[i + 1] || ""))) {
      let value = "";
      while (i < text.length && /[0-9.eE+-]/.test(text[i])) { value += text[i]; i += 1; }
      tokens.push({ t: "num", v: Number(value) });
      continue;
    }
    if (/[A-Za-z_$]/.test(ch)) {
      let value = "";
      while (i < text.length && /[A-Za-z0-9_$]/.test(text[i])) { value += text[i]; i += 1; }
      tokens.push({ t: "id", v: value });
      continue;
    }
    tokens.push({ t: ch });
    i += 1;
  }
  return tokens;
}

function parseValue(tokens, index) {
  const token = tokens[index];
  if (!token) throw new Error("unexpected end of data");
  if (token.t === "str" || token.t === "num") return { value: token.v, next: index + 1 };
  if (token.t === "{") {
    const object = {};
    let i = index + 1;
    while (tokens[i] && tokens[i].t !== "}") {
      const key = tokens[i].v;
      i += 1;
      if (tokens[i] && tokens[i].t === ":") i += 1;
      const parsed = parseValue(tokens, i);
      object[key] = parsed.value;
      i = parsed.next;
      if (tokens[i] && tokens[i].t === ",") i += 1;
    }
    return { value: object, next: i + 1 };
  }
  if (token.t === "[") {
    const array = [];
    let i = index + 1;
    while (tokens[i] && tokens[i].t !== "]") {
      const parsed = parseValue(tokens, i);
      array.push(parsed.value);
      i = parsed.next;
      if (tokens[i] && tokens[i].t === ",") i += 1;
    }
    return { value: array, next: i + 1 };
  }
  if (token.t === "id") {
    if (token.v === "true") return { value: true, next: index + 1 };
    if (token.v === "false") return { value: false, next: index + 1 };
    if (token.v === "null") return { value: null, next: index + 1 };
    if (tokens[index + 1] && tokens[index + 1].t === "(") {
      const callArgs = [];
      let i = index + 2;
      while (tokens[i] && tokens[i].t !== ")") {
        const parsed = parseValue(tokens, i);
        callArgs.push(parsed.value);
        i = parsed.next;
        if (tokens[i] && tokens[i].t === ",") i += 1;
      }
      return { value: callArgs, next: i + 1 };
    }
    return { value: token.v, next: index + 1 };
  }
  throw new Error("unexpected token " + JSON.stringify(token));
}

const ideasAt = script.search(/(?:const|let|var)\s+IDEAS\s*=\s*/);
if (ideasAt === -1) throw new Error("the deck has no IDEAS array");
const ideas = parseValue(tokenize(script, script.indexOf("[", ideasAt)), 0).value;

// ---------- per-concept design mapping ----------
// family: ring | halo | bars | glyph | lanes | rows | media
const TEXT = "#E9F2EC";
const MUTED = "#9DB4A8";
const DIM = "#6E8378";
const LINE = "#1F2D27";

const ringCss = (ratio, from, to) =>
  `stroke-dasharray="${Math.round(ratio * 553)} 553" ${from && to ? "" : ""}`;

const CONCEPTS = {
  weather: {
    family: "halo",
    bg: "#0B1220", panel: "#111E30", accent: "#39C6FF", second: "#FFB020", alert: "#FF5C5C",
    meta: "LOCAL · BME280",
    hero: "21.4", unit: "°", sub: "PARTLY CLEAR", note: "RAIN ~18 MIN",
    segs: ["#39C6FF", "#39C6FF", "#3AF0A6", "#FFB020", "#39C6FF", "#7FD9FF", "#39C6FF", "#3AF0A6", "#FFB020", "#FFB020", "#39C6FF", "#39C6FF"],
    motion: [{ name: "sky", ms: 60000 }, { name: "rain", ms: 42000 }],
  },
  soil: {
    family: "ring",
    bg: "#0D120B", panel: "#16200F", accent: "#3AF0A6", second: "#C98A4B", alert: "#FF5C5C",
    meta: "ROOT ZONE · SOIL",
    hero: "58", unit: "%", sub: "HAPPY", note: "SOIL 21.0°",
    ratio: 0.58, arc: ["#FFB020", "#3AF0A6"], verdict: ["HAPPY", "#3AF0A6"],
    chips: [["MOISTURE", "58 %"], ["ROOT °C", "21.0"]],
    motion: [{ name: "drain", ms: 36000 }, { name: "pulse", ms: 12000 }],
  },
  shot: {
    family: "ring",
    bg: "#140D08", panel: "#241810", accent: "#FFB020", second: "#C98A4B", alert: "#FF5C5C",
    meta: "SHOT 07 · 1:2",
    hero: "18.2", unit: "g", sub: "0:27", note: "1.4 G/S",
    ratio: 0.68, arc: ["#C98A4B", "#FFB020"], ghost: 0.72,
    chips: [["TARGET", "36.0 g"], ["RATE", "1.4 g/s"]],
    motion: [{ name: "fill", ms: 26000 }],
  },
  room: {
    family: "ring",
    bg: "#0C110F", panel: "#17211C", accent: "#3AF0A6", second: "#FF5C5C", alert: "#FF5C5C",
    meta: "ROOM POD · CO₂ 620",
    hero: "FREE", unit: "", sub: "NEXT 14:00", note: "CO₂ 620 PPM",
    ratio: 0.36, arc: ["#3AF0A6", "#3AF0A6"], full: true,
    chips: [["PRESENCE", "clear"], ["BOOKING", "free"]],
    motion: [{ name: "breathe", ms: 8000 }],
  },
  cold: {
    family: "lanes",
    bg: "#04070A", panel: "#0A1210", accent: "#D9FFE9", second: "#8FD9B4", alert: "#FF5C5C",
    meta: "FRIDGE A · 6H",
    lanes: [{ label: "TEMP", value: "4.6", unit: "°C", trend: "in band" }],
    spark: [4.2, 4.4, 4.1, 4.8, 4.6, 5.1, 4.7, 4.4, 4.9, 4.6, 4.3, 4.5],
    band: [2, 8],
    bottom: "LOG 30S · SD OK",
    motion: [{ name: "scroll", ms: 60000 }],
  },
  hush: {
    family: "bars",
    bg: "#0B100E", panel: "#141C18", accent: "#3AF0A6", second: "#FFB020", alert: "#FF5C5C",
    meta: "HUSH · FOCUS",
    hero: "72", unit: "", sub: "FOCUS SCORE", note: "44 dB · CONTRACT 55",
    bars: 44, dash: 0.78,
    motion: [{ name: "bloom", ms: 3200 }],
  },
  ferment: {
    family: "lanes",
    bg: "#04070A", panel: "#0A1210", accent: "#D9FFE9", second: "#9FE8C5", alert: "#FFB020",
    meta: "BATCH 12 · DAY 3",
    lanes: [
      { label: "TEMP", value: "21.4", unit: "°C", trend: "+0.2" },
      { label: "pH", value: "3.6", unit: "", trend: "-0.1" },
    ],
    spark: [21.1, 21.0, 21.2, 21.4, 21.3, 21.5, 21.4, 21.6, 21.4, 21.3],
    bubbles: true,
    bottom: "DAY STRIP · 11/14",
    motion: [{ name: "bubbles", ms: 4000 }],
  },
  air: {
    family: "halo",
    bg: "#0A1210", panel: "#121A17", accent: "#3AF0A6", second: "#FFB020", alert: "#FF5C5C",
    meta: "AIR HALO · INDOOR",
    hero: "42", unit: "", sub: "GOOD · PM2.5", note: "CO₂ 640 · TVOC 120",
    segs: ["#3AF0A6", "#3AF0A6", "#3AF0A6", "#3AF0A6", "#FFB020", "#FFB020", "#3AF0A6", "#3AF0A6", "#3AF0A6", "#3AF0A6", "#FFB020", "#3AF0A6"],
    motion: [{ name: "crossfade", ms: 12000 }],
  },
  power: {
    family: "ring",
    bg: "#0A120F", panel: "#15211B", accent: "#3AF0A6", second: "#FFB020", alert: "#FF5C5C",
    meta: "HOUSE · NOW",
    hero: "1.24", unit: "kW", sub: "€0.31/h", note: "BUDGET 62% LEFT",
    ratio: 0.62, arc: ["#3AF0A6", "#FFB020"], ghost: 0.74,
    chips: [["PEAK", "3.1 kW"], ["TODAY", "8.4 kWh"]],
    motion: [{ name: "needle", ms: 3000 }],
  },
  hydro: {
    family: "lanes",
    bg: "#04070A", panel: "#0A1210", accent: "#D9FFE9", second: "#9FE8C5", alert: "#FFB020",
    meta: "HYDRO BENCH · RACK 2",
    lanes: [
      { label: "pH", value: "5.9", unit: "", trend: "-0.2" },
      { label: "EC", value: "1.8", unit: "mS", trend: "flat" },
      { label: "WATER", value: "22", unit: "°C", trend: "+0.4" },
    ],
    spark: [5.9, 6.0, 5.9, 5.8, 6.0, 5.9, 5.8, 5.9, 5.9, 5.8],
    block: { label: "TANK", value: "62%", ratio: 0.62 },
    bottom: "ALERT · DOSING DUE 18:00",
    motion: [{ name: "tick", ms: 10000 }],
  },
  hive: {
    family: "lanes",
    bg: "#04070A", panel: "#0A1210", accent: "#D9FFE9", second: "#9FE8C5", alert: "#FF5C5C",
    meta: "HIVE 03 · FIELD",
    lanes: [{ label: "SCALE", value: "42.6", unit: "kg", trend: "+0.3 today" }],
    spark: [38.1, 38.6, 39.2, 39.0, 40.1, 40.8, 41.4, 42.3, 42.6],
    bars: true,
    bottom: "BROOD BAND OK · 34.2°",
    motion: [{ name: "dawn", ms: 12000 }],
  },
  nursery: {
    family: "ring",
    bg: "#0D1211", panel: "#17211F", accent: "#7FD9FF", second: "#FF6B6B", alert: "#FF6B6B",
    meta: "NURSERY · NIGHT",
    hero: "21.2", unit: "°", sub: "IN BAND", note: "RH 48%",
    ratio: 0.44, arc: ["#7FD9FF", "#7FD9FF"], band: [0.32, 0.62],
    chips: [["BAND", "20–22 °C"], ["EVENTS", "2"]],
    motion: [{ name: "ease", ms: 8000 }],
  },
  dose: {
    family: "ring",
    bg: "#0C110F", panel: "#17211C", accent: "#3AF0A6", second: "#FFB020", alert: "#FFB020",
    meta: "DOSE · EVERY 8H",
    hero: "02:14", unit: "", sub: "NEXT DOSE", note: "DONE 09:00 · 17:00",
    ratio: 0.74, arc: ["#3AF0A6", "#3AF0A6"], ticks: 24,
    chips: [["WINDOW", "18:00–20:00"], ["MISSED", "0"]],
    motion: [{ name: "breathe", ms: 8000 }],
  },
  posture: {
    family: "glyph",
    bg: "#0B100E", panel: "#141C18", accent: "#3AF0A6", second: "#FFB020", alert: "#FF5C5C",
    meta: "DESK COACH · 42 CM",
    hero: "42", unit: "cm", sub: "SITTING 38 MIN", note: "SLOUCH 3× TODAY",
    glyph: `<path d="M42 16 C30 32 52 42 40 56 C30 68 46 78 40 88" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round"/>
      <circle cx="40" cy="10" r="7" fill="currentColor"/>`,
    glyphBox: "0 0 80 100",
    motion: [{ name: "mirror", ms: 4000 }],
  },
  orbit: {
    family: "glyph",
    bg: "#0A0E18", panel: "#121A2A", accent: "#FFB020", second: "#FFB020", alert: "#3AF0A6",
    meta: "ORBIT CLOCK · 09:41",
    hero: "09:41", unit: "", sub: "TUE 14 NOV", note: "NTP · HOURLY",
    glyph: `<g fill="none" stroke="currentColor" stroke-width="1.6" opacity=".55">
        <ellipse cx="60" cy="60" rx="46" ry="24"/><ellipse cx="60" cy="60" rx="34" ry="34"/><ellipse cx="60" cy="60" rx="22" ry="44"/></g>
      <circle cx="60" cy="60" r="4" fill="currentColor"/>
      <circle cx="96" cy="47" r="4" fill="currentColor" opacity=".9"/>
      <circle cx="34" cy="76" r="3" fill="currentColor" opacity=".8"/>`,
    glyphBox: "0 0 120 120",
    motion: [{ name: "orbit", ms: 60000 }],
  },
  moon: {
    family: "glyph",
    bg: "#0A0E18", panel: "#121A2A", accent: "#E9F2EC", second: "#39C6FF", alert: "#FFB020",
    meta: "MOON COMPASS · N",
    hero: "WAXING", unit: "", sub: "62% ILLUMINATED", note: "AZ 312° · N 0°",
    glyph: `<circle cx="60" cy="60" r="44" fill="currentColor" opacity=".16"/>
      <path d="M60 16 a44 44 0 0 1 0 88 a26 44 0 0 0 0 -88" fill="currentColor" opacity=".92"/>`,
    glyphBox: "0 0 120 120",
    ticks: 24,
    motion: [{ name: "parallax", ms: 20000 }],
  },
  critter: {
    family: "glyph",
    bg: "#0B100E", panel: "#141C18", accent: "#3AF0A6", second: "#FF4FA3", alert: "#FFB020",
    meta: "CRITTER · STREAK 7",
    hero: "3", unit: "", sub: "MOODS TODAY", note: "CARE STREAK 7 DAYS",
    glyph: `<g fill="currentColor">
        <rect x="34" y="34" width="52" height="44" rx="10"/>
        <rect x="20" y="26" width="16" height="16" rx="5"/><rect x="84" y="26" width="16" height="16" rx="5"/>
        <rect x="46" y="50" width="8" height="10" rx="3" fill="#0B100E"/><rect x="66" y="50" width="8" height="10" rx="3" fill="#0B100E"/>
        <rect x="50" y="66" width="20" height="5" rx="2.5" fill="#0B100E"/></g>`,
    glyphBox: "0 0 120 120",
    dots: 4,
    motion: [{ name: "idle", ms: 4000 }],
  },
  league: {
    family: "rows",
    bg: "#04070A", panel: "#0A1210", accent: "#D9FFE9", second: "#9FE8C5", alert: "#FF5C5C",
    meta: "LEAGUE · ROUND 4",
    rows: [
      { rank: 1, name: "MO", pts: "1240", delta: "+18" },
      { rank: 2, name: "RA", pts: "1218", delta: "+6" },
      { rank: 3, name: "SA", pts: "1196", delta: "-4" },
      { rank: 4, name: "LU", pts: "1171", delta: "0" },
    ],
    ticker: "WINS FLASH FOR 2S · IDLE DROPS TO ATTRACT MODE",
    motion: [{ name: "ticker", ms: 18000 }],
  },
  wax: {
    family: "media",
    bg: "#04070A", panel: "#0A1210", accent: "#D9FFE9", second: "#9FE8C5", alert: "#FF5C5C",
    meta: "WAX · 33 RPM",
    title: "SIDE A · 03",
    ticker: "NIGHT DRIVE · SAL7ONE · 5:20",
    analyzer: [5, 9, 14, 22, 18, 30, 24, 16, 11, 20, 13, 7],
    motion: [{ name: "spin", ms: 1818 }, { name: "levels", ms: 3000 }],
  },
  park: {
    family: "ring",
    bg: "#0C110F", panel: "#17211C", accent: "#3AF0A6", second: "#FFB020", alert: "#FF5C5C",
    meta: "PARK RIGHT · VL53L1X",
    hero: "42", unit: "cm", sub: "STOP", note: "CALIBRATED",
    ratio: 0.58, arc: ["#FFB020", "#3AF0A6"], full: true,
    chips: [["RING", "200 → 0 cm"], ["STATE", "STOP"]],
    motion: [{ name: "stop", ms: 3600 }],
  },
};

const DEVICE_OF = { round: "esp32-240", oled: "pi-oled-256x64" };
const CAT_LABEL = { env: "Environment", biz: "Business & Ops", home: "Home & Health", fun: "Fun & Ambient" };
const DEVICE_SIZE = { round: { w: 240, h: 240 }, oled: { w: 256, h: 64 } };

// ---------- shared helpers ----------
const esc = (value) =>
  String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

function firstSentence(text) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  const match = clean.match(/^(.{24,140}?[.!?])(\s|$)/);
  if (match) return match[1].trim();
  if (clean.length <= 120) return clean;
  // Cut on a word boundary: a card tagline must not end mid-word.
  const cut = clean.slice(0, 116);
  const space = cut.lastIndexOf(" ");
  return (space > 80 ? cut.slice(0, space) : cut).replace(/[,;:]$/, "") + "…";
}

function sensorsOf(idea) {
  return (idea.sensors || []).map((entry) =>
    Array.isArray(entry) ? { key: entry[0], name: entry[1], role: entry[2], bus: entry[3] } : { name: String(entry) },
  );
}

function tokens(config, idea) {
  const size = DEVICE_SIZE[idea.dev];
  const radius = idea.dev === "round" ? "50%" : "8px";
  return [
    `/* ${idea.title} — ${size.w} x ${size.h} ${idea.dev === "round" ? "round" : "wide"} panel.`,
    `   Palette taken from the deck's concept card. */`,
    ":root {",
    "  color-scheme: dark;",
    `  --screen: ${size.w}px;`,
    `  --screen-h: ${size.h}px;`,
    `  --screen-radius: ${radius};`,
    `  --safe: ${idea.dev === "round" ? 12 : 4}px;`,
    `  --lift: ${config.panel};`,
    `  --panel: ${config.panel};`,
    `  --border: ${LINE};`,
    `  --text: ${TEXT};`,
    `  --muted: ${MUTED};`,
    `  --dim: ${DIM};`,
    `  --accent: ${config.accent};`,
    `  --second: ${config.second};`,
    `  --alert: ${config.alert};`,
    `  --bg: ${config.bg};`,
    '  --font-body: "Space Grotesk", system-ui, -apple-system, sans-serif;',
    '  --font-display: "Space Grotesk", system-ui, -apple-system, sans-serif;',
    '  --font-mono: "IBM Plex Mono", ui-monospace, "JetBrains Mono", monospace;',
    "}",
    "",
  ].join("\n");
}

// ---------- layout families ----------
function ringStyles() {
  return `
.face { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; }
.dial { position: relative; width: 138px; height: 138px; }
.dial svg { width: 100%; height: 100%; transform: rotate(-90deg); }
.dial .track { fill: none; stroke: var(--border); stroke-width: 10; }
.dial .ghost { fill: none; stroke: var(--second); stroke-width: 2; stroke-dasharray: 3 5; opacity: .5; }
.dial .band { fill: none; stroke: var(--accent); stroke-width: 10; opacity: .18; }
.dial .value { fill: none; stroke: var(--accent); stroke-width: 10; stroke-linecap: round; filter: drop-shadow(0 0 6px color-mix(in srgb, var(--accent) 35%, transparent)); }
.dial .ticks { fill: none; stroke: var(--dim); stroke-width: 3; }
.centre { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; pointer-events: none; }
.hero { font: 300 30px/1 var(--font-display); font-variant-numeric: tabular-nums; color: var(--text); }
.hero .unit { font-size: 14px; color: var(--muted); margin-left: 2px; }
.sub { font: 600 8px/1.3 var(--font-mono); letter-spacing: .18em; text-transform: uppercase; color: var(--accent); }
.note { font: 500 9px/1.3 var(--font-mono); letter-spacing: .12em; text-transform: uppercase; color: var(--muted); }
.chips { display: flex; gap: 6px; margin-top: 2px; }
.chip { display: flex; flex-direction: column; align-items: center; gap: 1px; min-width: 58px; padding: 4px 7px; border-radius: 10px; background: color-mix(in srgb, var(--panel) 80%, transparent); box-shadow: inset 0 0 0 1px var(--border); }
.chip b { font: 600 11px/1 var(--font-mono); color: var(--text); }
.chip span { font: 500 7px/1 var(--font-mono); letter-spacing: .16em; text-transform: uppercase; color: var(--muted); }
`;

  // 240 round dial: r=88 -> circumference 553
}

function ringHtml(config, idea) {
  const circumference = 553;
  const ratio = Number(config.ratio) || 0.5;
  const value = Math.round(ratio * circumference);
  const ghost = config.ghost ? Math.round(Number(config.ghost) * circumference) : 0;
  const band = config.band ? Math.round((config.band[1] - config.band[0]) * circumference) : 0;
  const bandOffset = config.band ? Math.round(config.band[0] * circumference) : 0;
  const ticks = config.ticks
    ? Array.from({ length: config.ticks }, (_, i) => {
        const angle = (i / config.ticks) * 360;
        return `<line x1="100" y1="6" x2="100" y2="12" transform="rotate(${angle} 100 100)" />`;
      }).join("")
    : "";
  return `
      <div class="dial">
        <svg viewBox="0 0 200 200" aria-hidden="true">
          <circle class="track" cx="100" cy="100" r="88" />
          ${band ? `<circle class="band" cx="100" cy="100" r="88" stroke-dasharray="${band} ${circumference - band}" stroke-dashoffset="-${bandOffset}" />` : ""}
          ${ghost ? `<circle class="ghost" cx="100" cy="100" r="88" stroke-dasharray="${ghost} ${circumference}" />` : ""}
          ${ticks ? `<g class="ticks">${ticks}</g>` : ""}
          <circle class="value" cx="100" cy="100" r="88" stroke-dasharray="${value} ${circumference}" />
        </svg>
        <div class="centre">
          <span class="hero">${esc(config.hero)}<span class="unit">${esc(config.unit || "")}</span></span>
          <span class="sub">${esc(config.sub || "")}</span>
          ${config.note ? `<span class="note">${esc(config.note)}</span>` : ""}
        </div>
      </div>
      ${(config.chips || []).length ? `<div class="chips">${config.chips.map(([key, valueText]) => `<span class="chip"><b>${esc(valueText)}</b><span>${esc(key)}</span></span>`).join("")}</div>` : ""}`;
}

function haloStyles() {
  return `
.face { display: flex; flex-direction: column; align-items: center; justify-content: center; }
.halo { position: relative; width: 150px; height: 150px; }
.halo svg { width: 100%; height: 100%; transform: rotate(-90deg); }
.halo .rim { fill: none; stroke-width: 9; stroke-linecap: round; }
.halo .inner { fill: none; stroke: var(--border); stroke-width: 1; }
.halo .rain { fill: none; stroke: var(--accent); stroke-width: 3; opacity: .8; stroke-linecap: round; }
.centre { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; }
.hero { font: 300 32px/1 var(--font-display); font-variant-numeric: tabular-nums; }
.hero .unit { font-size: 16px; color: var(--muted); }
.sub { font: 600 8px/1.3 var(--font-mono); letter-spacing: .2em; text-transform: uppercase; color: var(--muted); }
.note { font: 600 9px/1.3 var(--font-mono); letter-spacing: .12em; text-transform: uppercase; color: var(--accent); }
`;
}

function haloHtml(config) {
  const segments = config.segs && config.segs.length ? config.segs : ["#39C6FF"];
  const circumference = 553;
  const step = circumference / segments.length;
  const arcs = segments
    .map((color, index) => {
      const start = Math.round(index * step + 1.2);
      const length = Math.round(step - 2.4);
      return `<circle class="rim" cx="100" cy="100" r="88" stroke="${color}" stroke-dasharray="${length} ${circumference - length}" stroke-dashoffset="-${start}" opacity=".9" />`;
    })
    .join("");
  return `
      <div class="halo">
        <svg viewBox="0 0 200 200" aria-hidden="true">
          ${arcs}
          <circle class="inner" cx="100" cy="100" r="74" />
          <circle class="rain" cx="100" cy="100" r="66" stroke-dasharray="180 415" />
        </svg>
        <div class="centre">
          <span class="hero">${esc(config.hero)}<span class="unit">${esc(config.unit || "")}</span></span>
          <span class="sub">${esc(config.sub || "")}</span>
          ${config.note ? `<span class="note">${esc(config.note)}</span>` : ""}
        </div>
      </div>`;
}

function barsStyles() {
  return `
.face { display: flex; flex-direction: column; align-items: center; justify-content: center; }
.bars { position: relative; width: 150px; height: 150px; }
.bars svg { width: 100%; height: 100%; }
.bars .bar { stroke-linecap: round; stroke: var(--accent); }
.bars .bar.hot { stroke: var(--second); }
.bars .contract { fill: none; stroke: var(--second); stroke-width: 1.5; stroke-dasharray: 3 5; opacity: .5; }
.centre { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; }
.hero { font: 300 30px/1 var(--font-display); }
.sub { font: 600 8px/1.3 var(--font-mono); letter-spacing: .18em; text-transform: uppercase; color: var(--muted); }
.note { font: 500 8px/1.3 var(--font-mono); letter-spacing: .12em; text-transform: uppercase; color: var(--muted); }
@keyframes bloom { 0%, 100% { transform: scaleY(.62); } 50% { transform: scaleY(1); } }
.bars svg { transform-origin: center; }
`;
}

function barsHtml(config) {
  const count = config.bars || 44;
  const bars = Array.from({ length: count }, (_, index) => {
    const angle = (index / count) * Math.PI * 2 - Math.PI / 2;
    const inner = 62;
    const outer = inner + 8 + ((index * 37) % 30);
    const x1 = 100 + Math.cos(angle) * inner;
    const y1 = 100 + Math.sin(angle) * inner;
    const x2 = 100 + Math.cos(angle) * outer;
    const y2 = 100 + Math.sin(angle) * outer;
    const hot = outer - inner > 24;
    return `<line class="bar${hot ? " hot" : ""}" x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke-width="4" style="animation: bloom ${(config.motion && config.motion[0] ? config.motion[0].ms : 3200) / 1000}s ease-in-out ${(index % 7) * 0.12}s infinite" />`;
  }).join("");
  return `
      <div class="bars">
        <svg viewBox="0 0 200 200" aria-hidden="true">
          ${bars}
          <circle class="contract" cx="100" cy="100" r="100" transform="rotate(0 100 100)" />
        </svg>
        <div class="centre">
          <span class="hero">${esc(config.hero)}</span>
          <span class="sub">${esc(config.sub || "")}</span>
        </div>
      </div>
      <span class="note">${esc(config.note || "")}</span>`;
}

function glyphStyles() {
  return `
.face { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; }
.glyph { position: relative; width: 104px; height: 104px; color: var(--accent); }
.glyph svg { width: 100%; height: 100%; }
.glyph .rim { fill: none; stroke: var(--border); stroke-width: 8; }
.glyph .progress { fill: none; stroke: var(--accent); stroke-width: 8; stroke-linecap: round; opacity: .9; }
.lines { display: flex; flex-direction: column; align-items: center; gap: 1px; }
.hero { font: 400 15px/1 var(--font-display); color: var(--text); }
.sub { font: 600 8px/1.3 var(--font-mono); letter-spacing: .18em; text-transform: uppercase; color: var(--accent); }
.note { font: 500 7px/1.3 var(--font-mono); letter-spacing: .08em; text-transform: uppercase; color: var(--muted); }
.dots { display: flex; gap: 5px; }
.dots i { width: 5px; height: 5px; border-radius: 50%; background: var(--accent); opacity: .35; }
.dots i.on { opacity: 1; }
`;
}

function glyphHtml(config) {
  const ticks = config.ticks
    ? Array.from({ length: config.ticks }, (_, index) => {
        const angle = (index / config.ticks) * 360;
        return `<line x1="89" y1="8" x2="89" y2="13" transform="rotate(${angle} 90 90)" stroke="currentColor" stroke-width="1.4" opacity=".35" />`;
      }).join("")
    : "";
  const dots = config.dots
    ? `<div class="dots">${Array.from({ length: config.dots }, (_, index) => `<i class="${index < 3 ? "on" : ""}"></i>`).join("")}</div>`
    : "";
  return `
      <div class="glyph">
        <svg viewBox="${config.glyphBox || "0 0 120 120"}" aria-hidden="true">
          ${ticks ? `<g>${ticks}</g>` : ""}
          ${config.glyph || ""}
        </svg>
      </div>
      <div class="lines">
        <span class="hero">${esc(config.hero)}${config.unit ? " " + esc(config.unit) : ""}</span>
        <span class="sub">${esc(config.sub || "")}</span>
        <span class="note">${esc(config.note || "")}</span>
      </div>
      ${dots}`;
}

function lanesStyles() {
  return `
.screen { padding: 0; }
.strip { width: 100%; height: 100%; display: flex; flex-direction: column; justify-content: center; gap: 1px; padding: 1px 3px; box-sizing: border-box; }
.top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.meta { font: 600 7px/1 var(--font-mono); letter-spacing: .16em; text-transform: uppercase; color: var(--muted); }
.lanes { display: flex; gap: 14px; align-items: flex-end; }
.lane { display: flex; flex-direction: column; gap: 1px; }
.lane b { font: 400 17px/1 var(--font-display); font-variant-numeric: tabular-nums; }
.lane b span { font-size: 9px; color: var(--muted); margin-left: 1px; }
.lane em { font: 600 6px/1 var(--font-mono); letter-spacing: .18em; text-transform: uppercase; font-style: normal; color: var(--muted); }
.lane u { font: 600 7px/1 var(--font-mono); text-decoration: none; color: var(--accent); }
.spark { flex: 1 1 auto; min-width: 56px; height: 19px; }
.spark polyline { fill: none; stroke: var(--accent); stroke-width: 1.2; }
.spark .band { stroke: var(--dim); stroke-width: .6; stroke-dasharray: 2 2; opacity: .6; }
.block { display: flex; flex-direction: column; align-items: flex-end; gap: 2px; }
.block .gauge { width: 5px; height: 30px; border-radius: 3px; background: var(--border); position: relative; overflow: hidden; }
.block .gauge i { position: absolute; bottom: 0; left: 0; right: 0; background: var(--accent); }
.bottom { font: 500 6.5px/1 var(--font-mono); letter-spacing: .1em; text-transform: uppercase; color: var(--accent); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.bubbles { display: flex; gap: 3px; align-items: flex-end; height: 22px; }
.bubbles i { width: 3px; border-radius: 2px; background: var(--accent); opacity: .7; }
@keyframes scroll { 0% { transform: translateX(0); } 100% { transform: translateX(-40%); } }
.spark { animation: scroll 60s linear infinite; }
`;
}

function lanesHtml(config) {
  const lanes = (config.lanes || []).map((lane) => `
        <div class="lane">
          <em>${esc(lane.label)}</em>
          <b>${esc(lane.value)}<span>${esc(lane.unit || "")}</span></b>
          <u>${esc(lane.trend || "")}</u>
        </div>`).join("");
  const points = (config.spark || []).map((value, index, list) => {
    const min = Math.min(...list);
    const max = Math.max(...list);
    const x = (index / Math.max(1, list.length - 1)) * 100;
    const y = 24 - ((value - min) / Math.max(0.001, max - min)) * 20;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");
  const bubbles = config.bubbles
    ? `<div class="bubbles">${Array.from({ length: 6 }, (_, index) => `<i style="height:${6 + ((index * 7) % 14)}px;animation: bloom ${2 + index * 0.4}s ease-in-out infinite"></i>`).join("")}</div>`
    : "";
  const block = config.block
    ? `<div class="block"><div class="gauge"><i style="height:${Math.round((config.block.ratio || 0.5) * 100)}%"></i></div><em style="font:600 6px/1 var(--font-mono);color:var(--muted)">${esc(config.block.label)}</em></div>`
    : "";
  return `
    <div class="strip">
      <div class="top"><span class="meta">${esc(config.meta)}</span></div>
      <div class="lanes">
        ${lanes}
        <svg class="spark" viewBox="0 0 100 26" preserveAspectRatio="none" aria-hidden="true">
          ${config.band ? `<line class="band" x1="0" x2="100" y1="${26 - ((config.band[1] - Math.min(...config.spark)) / Math.max(0.001, Math.max(...config.spark) - Math.min(...config.spark))) * 20}" y2="${26 - ((config.band[1] - Math.min(...config.spark)) / Math.max(0.001, Math.max(...config.spark) - Math.min(...config.spark))) * 20}" />` : ""}
          <polyline points="${points}" />
        </svg>
        ${bubbles}
        ${block}
      </div>
      <div class="bottom">${esc(config.bottom || "")}</div>
    </div>`;
}

function rowsStyles() {
  return `
.screen { padding: 0; }
.board { width: 100%; height: 100%; display: flex; flex-direction: column; justify-content: center; gap: 0; padding: 1px 3px; box-sizing: border-box; }
.head { display: flex; justify-content: space-between; font: 600 7px/1 var(--font-mono); letter-spacing: .16em; text-transform: uppercase; color: var(--muted); }
.row { display: grid; grid-template-columns: 12px 1fr 26px 22px; align-items: center; gap: 3px; font: 500 8px/1.35 var(--font-mono); }
.row .rank { color: var(--dim); }
.row .delta { text-align: right; color: var(--accent); }
.row .delta.down { color: var(--alert); }
.ticker { font: 500 7px/1 var(--font-mono); letter-spacing: .12em; text-transform: uppercase; color: var(--second); white-space: nowrap; overflow: hidden; }
@keyframes ticker { 0% { transform: translateX(60%); } 100% { transform: translateX(-100%); } }
.ticker span { display: inline-block; animation: ticker 18s linear infinite; }
`;
}

function rowsHtml(config) {
  return `
    <div class="board">
      <div class="head"><span>${esc(config.meta)}</span><span>PTS · Δ</span></div>
      ${(config.rows || []).map((row) => `<div class="row"><span class="rank">${row.rank}</span><span>${esc(row.name)}</span><span>${esc(row.pts)}</span><span class="delta${String(row.delta).startsWith("-") ? " down" : ""}">${esc(row.delta)}</span></div>`).join("")}
      <div class="ticker"><span>${esc(config.ticker || "")}</span></div>
    </div>`;
}

function mediaStyles() {
  return `
.screen { padding: 0; }
.deck { width: 100%; height: 100%; display: flex; align-items: center; gap: 6px; padding: 1px 3px; box-sizing: border-box; }
.disc { position: relative; flex: 0 0 auto; width: 40px; height: 40px; border-radius: 50%; background: repeating-radial-gradient(circle at 50% 50%, rgba(217,255,233,.14) 0 1px, transparent 1px 4px), radial-gradient(circle at 34% 30%, #16241c, #060b09 70%); box-shadow: inset 0 0 0 1px var(--border); animation: spin 1.82s linear infinite; }
.disc::after { content: ""; position: absolute; inset: 40%; border-radius: 50%; background: var(--accent); opacity: .85; }
.info { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.title { font: 500 11px/1 var(--font-display); color: var(--text); }
.meta { font: 600 6.5px/1 var(--font-mono); letter-spacing: .14em; text-transform: uppercase; color: var(--muted); }
.levels { display: flex; align-items: flex-end; gap: 3px; height: 18px; }
.levels i { width: 4px; border-radius: 2px; background: var(--accent); opacity: .8; }
.ticker { font: 500 7px/1 var(--font-mono); letter-spacing: .1em; text-transform: uppercase; color: var(--second); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
@keyframes spin { to { transform: rotate(360deg); } }
`;
}

function mediaHtml(config) {
  const max = Math.max(...(config.analyzer || [1]));
  return `
    <div class="deck">
      <div class="disc" aria-hidden="true"></div>
      <div class="info">
        <span class="title">${esc(config.title || "")}</span>
        <div class="levels">${(config.analyzer || []).map((value) => `<i style="height:${Math.max(3, Math.round((value / max) * 22))}px"></i>`).join("")}</div>
        <span class="ticker">${esc(config.ticker || "")}</span>
      </div>
    </div>`;
}

const FAMILIES = {
  ring: { styles: ringStyles(), html: ringHtml },
  halo: { styles: haloStyles(), html: haloHtml },
  bars: { styles: barsStyles(), html: barsHtml },
  glyph: { styles: glyphStyles(), html: glyphHtml },
  lanes: { styles: lanesStyles(), html: lanesHtml },
  rows: { styles: rowsStyles(), html: rowsHtml },
  media: { styles: mediaStyles(), html: mediaHtml },
};

// ---------- pack writer ----------
function promptOf(config, idea, family) {
  const sensors = sensorsOf(idea);
  const feeds = (idea.feeds || []).filter(Boolean);
  const cycles = (config.motion || []).map((cycle) => `${cycle.name} ${(cycle.ms / 1000).toFixed(cycle.ms % 1000 === 0 ? 0 : 3).replace(/0+$/, "").replace(/\.$/, "")}s`).join(" · ");
  const device = DEVICE_SIZE[idea.dev];
  const palette = (idea.pal || []).map(([hex, name]) => `| \`${hex}\` | ${name} |`).join("\n");
  return `# ${idea.title} — prompt pack

Imported from the TINYDECK micro-display concept deck (concept ${idea.id}, "${idea.title}").

## What it is

${idea.desc}

**Use it when:** ${CAT_LABEL[idea.cat] || idea.cat} · ${idea.dev === "round" ? "240 x 240 round panel" : "256 x 64 wide OLED strip"} · build effort ${idea.effort}/5 · BOM band ${"$".repeat(idea.bom || 1)}.

## Layout

${idea.layout}

## Palette

| hex | role in the deck |
| --- | --- |
${palette}

Tokens: \`--accent\` ${config.accent} · \`--second\` ${config.second} · \`--alert\` ${config.alert} · \`--bg\` ${config.bg}. Change \`--accent\` to recolour the screen; keep the rest quiet.

## Sensors and feeds

${sensors.length ? sensors.map((sensor) => `- **${sensor.name}** — ${sensor.role || "sensor"} (${sensor.bus || "bus"})`).join("\n") : "- none declared"}
${feeds.length ? "\nFeeds: " + feeds.join("; ") : ""}

## Motion cycles

${idea.motion}

Declared cycles for the Studio's motion marker: **${cycles || "none"}**. Keep every cycle slow enough to explain in one line; nothing should animate by accident.

## Cadence

${idea.cadence}

## Business note

${idea.biz}

## Copy-paste prompt

> Design "${idea.title}" for a ${device.w} x ${device.h} ${idea.dev === "round" ? "round" : "wide"} ${idea.dev === "round" ? "AMOLED/IPS" : "monochrome OLED"} panel on a black background.
> Layout: ${String(idea.layout).replace(/\s+/g, " ")}
> Palette: ${config.accent} accent, ${config.second} secondary, ${config.alert} alert, ${TEXT} text on ${config.bg}.
> Motion: ${String(idea.motion).replace(/\s+/g, " ")}
> Sensors available: ${sensors.map((sensor) => sensor.name).join(", ") || "none"}${feeds.length ? "; feeds: " + feeds.join(", ") : ""}.
> Keep everything inside the safe area, no scrolling, no hover. Demo data only, clearly labelled as sample data. Mockup only, no app logic.

## Iterate

- "Recolour to a warm amber accent and keep the layout."
- "Make the hero number the only large type; shrink every label by one step."
- "Add a ${idea.dev === "round" ? "second arc for a secondary metric" : "baseline ticker with the latest event"}."

## Constraints

- ${device.w} x ${device.h}, 1 CSS px = 1 panel px. No responsive breakpoints, no scrolling, no hover.
- ${idea.dev === "round" ? "Round glass: keep content inside the safe circle." : "Wide strip: one line of information plus a baseline detail, never three equal rows."}
- Demo data only: label sample values honestly; never invent a live reading.
`;
}

function htmlOf(config, idea, family) {
  const body = FAMILIES[family].html(config, idea);
  const wide = idea.dev === "oled";
  const chrome = wide
    ? ""
    : `      <header class="screen-bar"><span class="brand">${esc(config.meta || idea.title)}</span></header>
`;
  const foot = wide ? "" : `      <footer class="screen-foot">sample data</footer>
`;
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(idea.title)}</title>
  <link rel="stylesheet" href="../css/screen.css">
  <link rel="stylesheet" href="../css/style.css">
  <link rel="stylesheet" href="../css/token.css">
</head>
<body class="is-screen ${wide ? "is-wide" : "is-round"}">
  <main class="screen" data-ds-device="${DEVICE_OF[idea.dev]}" data-concept="${esc(idea.key)}">
    <div class="safe">
${chrome}      <section class="face" id="main">${body}
      </section>
${foot}    </div>
  </main>
  <script src="../js/app.js"></script>
</body>
</html>
`;
}

// The shell lives in _shared; packs only need their own radius/padding rules.
const SHELL_OVERRIDES = `
.screen { border-radius: var(--screen-radius, 50%); }
.safe { padding: 34px 12px 20px; }
.is-wide .safe { padding: 2px 6px; width: 100%; height: 100%; }
.is-wide .face { width: 100%; height: 100%; }
.screen-bar { justify-content: center; }
`
function styleOf(config, idea, family) {
  return `/* ${idea.title} — ${idea.dev === "round" ? "240 x 240 round" : "256 x 64 wide"} concept (TINYDECK ${idea.id}). */
${SHELL_OVERRIDES}${FAMILIES[family].styles}`;
}

function jsOf(config) {
  const cycles = (config.motion || []).map((cycle) => ({ name: cycle.name, ms: cycle.ms }));
  return `// ===== DEMO DATA ONLY — no fetches, no real endpoints =====
// Presentation only. The motion marker in the Studio reads these animations; a
// real device drives them from live sensor readings.
(function () {
  // Declared cycles, kept in one place so the brief and the code agree.
  var cycles = ${JSON.stringify(cycles)};
  if (typeof window !== "undefined") window.__dsMotion = cycles;
})();
`;
}

function manifestOf(config, idea, family) {
  const tags = [CAT_LABEL[idea.cat] || idea.cat, idea.dev === "round" ? "round" : "wide"]
    .concat(sensorsOf(idea).map((sensor) => sensor.name.split(/[ (]/)[0].toLowerCase()).slice(0, 4));
  return {
    id: "tiny-" + idea.key,
    name: idea.title,
    tagline: firstSentence(idea.desc),
    description: idea.desc,
    archetype: family,
    device: DEVICE_OF[idea.dev],
    tags: [...new Set(tags)].slice(0, 6),
    palette: {
      name: idea.title,
      colors: { bg: config.bg, panel: config.panel, accent: config.accent, text: TEXT, muted: MUTED },
    },
    sprites: true,
    motion: (config.motion || []).map((cycle) => ({ name: cycle.name, ms: cycle.ms, iterations: "infinite" })),
    pages: [{ id: "index", name: idea.title, path: "html/index.html" }],
    prompt: "prompt.md",
    source: { deck: "TINYDECK", concept: idea.id, key: idea.key, category: idea.cat, device: idea.dev },
  };
}

// ---------- run ----------
let written = 0;
const missing = [];
for (const idea of ideas) {
  const config = CONCEPTS[idea.key];
  if (!config) {
    missing.push(idea.key);
    continue;
  }
  const family = config.family;
  if (!FAMILIES[family]) throw new Error("unknown family " + family + " for " + idea.key);
  const id = "tiny-" + idea.key;
  const dir = join(outDir, id);
  mkdirSync(dir, { recursive: true });
  mkdirSync(join(dir, "html"), { recursive: true });
  mkdirSync(join(dir, "css"), { recursive: true });
  mkdirSync(join(dir, "js"), { recursive: true });
  const manifest = manifestOf(config, idea, family);
  writeFileSync(join(dir, "template.json"), JSON.stringify(manifest, null, 2) + "\n", "utf8");
  writeFileSync(join(dir, "html", "index.html"), htmlOf(config, idea, family), "utf8");
  writeFileSync(join(dir, "css", "token.css"), tokens(config, idea), "utf8");
  writeFileSync(join(dir, "css", "style.css"), styleOf(config, idea, family), "utf8");
  writeFileSync(join(dir, "js", "app.js"), jsOf(config), "utf8");
  writeFileSync(join(dir, "prompt.md"), promptOf(config, idea, family), "utf8");
  rmSync(join(dir, "template.json.bak"), { force: true });
  written += 1;
}

console.log("wrote " + written + " template packs to " + outDir);
if (missing.length) console.log("concepts without a mapping (skipped): " + missing.join(", "));
