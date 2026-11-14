# Moon Compass — prompt pack

Imported from the TINYDECK micro-display concept deck (concept 16, "Moon Compass").

## What it is

A pocket planetarium: the current moon phase renders with a real terminator, stars drift at sidereal rate, and the magnetometer turns it into a point-at-the-sky finder.

**Use it when:** Fun & Ambient · 240 x 240 round panel · build effort 3/5 · BOM band $.

## Layout

The moon disc dominates; compass ticks live on the rim with north in amber; phase name and illumination sit below.

## Palette

| hex | role in the deck |
| --- | --- |
| `#E9F2EC` | Moon |
| `#39C6FF` | Star |
| `#FFB020` | North |
| `#0A0E18` | Sky |

Tokens: `--accent` #E9F2EC · `--second` #39C6FF · `--alert` #FFB020 · `--bg` #0A0E18. Change `--accent` to recolour the screen; keep the rest quiet.

## Sensors and feeds

- **QMC5883L** — compass heading (I²C)
- **MPU6050** — tilt parallax (I²C)
- **BH1750** — night mode (I²C)

Feeds: On-device ephemeris

## Motion cycles

Stars parallax with tilt; demo mode sweeps the full terminator cycle. The phase maths runs on-device — no API needed.

Declared cycles for the Studio's motion marker: **parallax 2s**. Keep every cycle slow enough to explain in one line; nothing should animate by accident.

## Cadence

30 fps render · ephemeris recomputed hourly · night mode below 5 lux.

## Business note

Museum gift shops and outdoor brands. It's the natural round-display showpiece — put it in the shop window.

## Copy-paste prompt

> Design "Moon Compass" for a 240 x 240 round AMOLED/IPS panel on a black background.
> Layout: The moon disc dominates; compass ticks live on the rim with north in amber; phase name and illumination sit below.
> Palette: #E9F2EC accent, #39C6FF secondary, #FFB020 alert, #E9F2EC text on #0A0E18.
> Motion: Stars parallax with tilt; demo mode sweeps the full terminator cycle. The phase maths runs on-device — no API needed.
> Sensors available: QMC5883L, MPU6050, BH1750; feeds: On-device ephemeris.
> Keep everything inside the safe area, no scrolling, no hover. Demo data only, clearly labelled as sample data. Mockup only, no app logic.

## Iterate

- "Recolour to a warm amber accent and keep the layout."
- "Make the hero number the only large type; shrink every label by one step."
- "Add a second arc for a secondary metric."

## Constraints

- 240 x 240, 1 CSS px = 1 panel px. No responsive breakpoints, no scrolling, no hover.
- Round glass: keep content inside the safe circle.
- Demo data only: label sample values honestly; never invent a live reading.
