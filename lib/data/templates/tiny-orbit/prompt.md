# Orbit Clock — prompt pack

Imported from the TINYDECK micro-display concept deck (concept 15, "Orbit Clock").

## What it is

Time as a tiny solar system: hours, minutes and seconds ride three orbits, a second city ghost-runs beneath, and ambient light dims it to embers at night.

**Use it when:** Fun & Ambient · 240 x 240 round panel · build effort 2/5 · BOM band $.

## Layout

Three concentric orbits with planet-dots and short trails; a small digital fallback in the hub; the ghost city at 18% luminance.

## Palette

| hex | role in the deck |
| --- | --- |
| `#FFB020` | Hours |
| `#3AF0A6` | Minutes |
| `#39C6FF` | Seconds |
| `#0A0E18` | Orbit |

Tokens: `--accent` #FFB020 · `--second` #FFB020 · `--alert` #3AF0A6 · `--bg` #0A0E18. Change `--accent` to recolour the screen; keep the rest quiet.

## Sensors and feeds

- **BH1750** — auto-dim to embers (I²C)
- **MPU6050** — tap / flick to swap faces (I²C)
- **DS3231** — real-time clock (I²C)

Feeds: NTP hourly

## Motion cycles

Orbits track real time — the sketch runs on your actual clock. A tap wipes radially to the next face in 400 ms.

Declared cycles for the Studio's motion marker: **orbit 6s**. Keep every cycle slow enough to explain in one line; nothing should animate by accident.

## Cadence

60 fps render · RTC + hourly NTP · light sensor scales global brightness.

## Business note

Executive desk gift and hotel lobby series. Sell watch-face packs like apps — the platform is the business.

## Copy-paste prompt

> Design "Orbit Clock" for a 240 x 240 round AMOLED/IPS panel on a black background.
> Layout: Three concentric orbits with planet-dots and short trails; a small digital fallback in the hub; the ghost city at 18% luminance.
> Palette: #FFB020 accent, #FFB020 secondary, #3AF0A6 alert, #E9F2EC text on #0A0E18.
> Motion: Orbits track real time — the sketch runs on your actual clock. A tap wipes radially to the next face in 400 ms.
> Sensors available: BH1750, MPU6050, DS3231; feeds: NTP hourly.
> Keep everything inside the safe area, no scrolling, no hover. Demo data only, clearly labelled as sample data. Mockup only, no app logic.

## Iterate

- "Recolour to a warm amber accent and keep the layout."
- "Make the hero number the only large type; shrink every label by one step."
- "Add a second arc for a secondary metric."

## Constraints

- 240 x 240, 1 CSS px = 1 panel px. No responsive breakpoints, no scrolling, no hover.
- Round glass: keep content inside the safe circle.
- Demo data only: label sample values honestly; never invent a live reading.
