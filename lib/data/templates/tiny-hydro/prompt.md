# Hydro Bench — prompt pack

Imported from the TINYDECK micro-display concept deck (concept 10, "Hydro Bench").

## What it is

A hydroponic reservoir's control strip: pH, EC and water temperature as three calm lanes with drift arrows, plus a block gauge for reservoir level before the pump runs dry.

**Use it when:** Environment · 256 x 64 wide OLED strip · build effort 4/5 · BOM band $$$.

## Layout

Three label-value-trend lanes; a vertical block gauge on the right; alerts take over the bottom row in inverse, one at a time.

## Palette

| hex | role in the deck |
| --- | --- |
| `#D9FFE9` | Value |
| `#9FE8C5` | Lane |
| `#31584A` | Track |
| `#04070A` | Sump |

Tokens: `--accent` #D9FFE9 · `--second` #9FE8C5 · `--alert` #FFB020 · `--bg` #04070A. Change `--accent` to recolour the screen; keep the rest quiet.

## Sensors and feeds

- **DS18B20 (sealed)** — water temperature (1-Wire)
- **pH probe + ADS1115** — acidity (ADC)
- **TDS / EC probe** — nutrient strength (ADC)
- **HC-SR04** — reservoir level (GPIO)
- **BH1750** — canopy light (I²C)


## Motion cycles

Values tick quietly; arrows appear only on a real 30-minute trend. Dosing reminders latch until acknowledged.

Declared cycles for the Studio's motion marker: **tick 1s**. Keep every cycle slow enough to explain in one line; nothing should animate by accident.

## Cadence

30 s sampling · probes temperature-compensated · weekly calibration prompt.

## Business note

Urban farms and grow shops. Recurring revenue from probe replacements and calibration service — the razor-blade model.

## Copy-paste prompt

> Design "Hydro Bench" for a 256 x 64 wide monochrome OLED panel on a black background.
> Layout: Three label-value-trend lanes; a vertical block gauge on the right; alerts take over the bottom row in inverse, one at a time.
> Palette: #D9FFE9 accent, #9FE8C5 secondary, #FFB020 alert, #E9F2EC text on #04070A.
> Motion: Values tick quietly; arrows appear only on a real 30-minute trend. Dosing reminders latch until acknowledged.
> Sensors available: DS18B20 (sealed), pH probe + ADS1115, TDS / EC probe, HC-SR04, BH1750.
> Keep everything inside the safe area, no scrolling, no hover. Demo data only, clearly labelled as sample data. Mockup only, no app logic.

## Iterate

- "Recolour to a warm amber accent and keep the layout."
- "Make the hero number the only large type; shrink every label by one step."
- "Add a baseline ticker with the latest event."

## Constraints

- 256 x 64, 1 CSS px = 1 panel px. No responsive breakpoints, no scrolling, no hover.
- Wide strip: one line of information plus a baseline detail, never three equal rows.
- Demo data only: label sample values honestly; never invent a live reading.
