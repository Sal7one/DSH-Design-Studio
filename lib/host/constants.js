// Shared host constants. Kept separate so every domain module imports the
// same values instead of re-declaring them.
export const STUDIO_DIR = "temp_design_folder";
export const KEY_REF = "OPENROUTER_API_KEY";
export const VISION_COOLDOWN_MS = 10 * 60 * 1000;
export const READ_CAP = 400 * 1024;
export const IMAGE_CAP = 12 * 1024 * 1024;
export const LOGO_CAP = 2 * 1024 * 1024;
export const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
export const VERIFY_DEBOUNCE_MS = 4000;
export const VERIFY_MAX_ARM_MS = 15 * 60 * 1000;

// Small-screen (device) targets. A device design is designed at the panel's
// real pixel grid, not a responsive web viewport: the Studio's Screen preview
// mirrors these numbers 1:1 and the scaffold is born at that size.
// lib/client/src/scaled-preview.js keeps the same numbers for the UI; the
// client test asserts both stay in sync.
export const DEVICES = {
  "esp32-466": {
    id: "esp32-466",
    label: "Neo 466",
    title: "Waveshare ESP32-S3-Touch-AMOLED-1.75",
    w: 466,
    h: 466,
    round: true,
    // Pixels from the panel edge that stay inside the round glass: text and
    // controls placed outside this circle get physically clipped.
    safe: 20,
    note: "1.75in 466x466 round AMOLED, ESP32-S3, LVGL 8, touch only",
    brief: "Type: body 12-16px, headings 20-30px, big numerals 40-56px. The board firmware renders Montserrat 20/48.",
  },
  "esp32-240": {
    id: "esp32-240",
    label: "Round 240",
    title: "GC9A01 240x240 round IPS",
    w: 240,
    h: 240,
    round: true,
    safe: 12,
    note: "1.28in 240x240 round IPS (GC9A01), ESP32, no touch on most builds",
    brief: "Type: body 9-12px, headings 14-20px, hero numerals 28-42px. A 1.28in panel is read at 30-60cm; keep one idea per screen.",
  },
  "pi-oled-256x64": {
    id: "pi-oled-256x64",
    label: "Wide 256×64",
    title: "SSD1322 256x64 wide OLED",
    w: 256,
    h: 64,
    round: false,
    safe: 4,
    note: "3.2in 256x64 wide monochrome OLED (SSD1322), Raspberry Pi 5",
    brief: "Type: 8-16px mono, one or two text rows. A 64px-tall strip holds one line of information plus a baseline detail; never stack three rows of equal weight.",
  },
};

export function deviceInfo(id) {
  if (typeof id !== "string" || !Object.hasOwn(DEVICES, id)) return null;
  const device = DEVICES[id];
  return device ? Object.assign({}, device) : null;
}
