# Ferment Deck — prompt pack

Imported from the TINYDECK micro-display concept deck (concept 7, "Ferment Deck").

## What it is

A brewery bench dashboard: temperature and pH trend in stacked lanes, a CO₂ bubble column counts the ferment's heartbeat, and a phase strip says exactly which day you're in.

**Use it when:** Business & Ops · 256 x 64 wide OLED strip · build effort 4/5 · BOM band $$$.

## Layout

Two sparkline lanes with right-aligned values; a bubble column at the far right; a 14-cell day strip along the baseline.

## Palette

| hex | role in the deck |
| --- | --- |
| `#D9FFE9` | Wort |
| `#9FE8C5` | Trend |
| `#31584A` | Grid |
| `#04070A` | Mash |

Tokens: `--accent` #D9FFE9 · `--second` #9FE8C5 · `--alert` #FFB020 · `--bg` #04070A. Change `--accent` to recolour the screen; keep the rest quiet.

## Sensors and feeds

- **DS18B20 (sealed)** — wort temperature (1-Wire)
- **pH probe + ADS1115** — acidity, 16-bit (ADC)
- **SCD41** — headspace CO₂ = activity (I²C)

Feeds: Pi 5 batch log / CSV export

## Motion cycles

Bubbles rise at the CO₂ rate — activity you can feel. A plateau flips the label to ‘READY?’ in inverse.

Declared cycles for the Studio's motion marker: **bubbles 4s**. Keep every cycle slow enough to explain in one line; nothing should animate by accident.

## Cadence

Sample 60 s · batch state persists on the Pi · one alert per phase change.

## Business note

Craft breweries and kombucha kitchens. Batch reports export from the Pi; sell calibration and probes as consumables.

## Copy-paste prompt

> Design "Ferment Deck" for a 256 x 64 wide monochrome OLED panel on a black background.
> Layout: Two sparkline lanes with right-aligned values; a bubble column at the far right; a 14-cell day strip along the baseline.
> Palette: #D9FFE9 accent, #9FE8C5 secondary, #FFB020 alert, #E9F2EC text on #04070A.
> Motion: Bubbles rise at the CO₂ rate — activity you can feel. A plateau flips the label to ‘READY?’ in inverse.
> Sensors available: DS18B20 (sealed), pH probe + ADS1115, SCD41; feeds: Pi 5 batch log / CSV export.
> Keep everything inside the safe area, no scrolling, no hover. Demo data only, clearly labelled as sample data. Mockup only, no app logic.

## Iterate

- "Recolour to a warm amber accent and keep the layout."
- "Make the hero number the only large type; shrink every label by one step."
- "Add a baseline ticker with the latest event."

## Constraints

- 256 x 64, 1 CSS px = 1 panel px. No responsive breakpoints, no scrolling, no hover.
- Wide strip: one line of information plus a baseline detail, never three equal rows.
- Demo data only: label sample values honestly; never invent a live reading.
