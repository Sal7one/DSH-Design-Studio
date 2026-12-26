# Air Halo — prompt pack

Imported from the TINYDECK micro-display concept deck (concept 8, "Air Halo").

## What it is

An ambient air-quality lamp you can read across the room: the halo shifts green → amber → red with AQI while a fine drift of dots thickens with particulate.

**Use it when:** Environment · 240 x 240 round panel · build effort 2/5 · BOM band $$.

## Layout

The halo is the worst-of index; the centre holds the AQI number and the dominant pollutant tag. That's the whole screen.

## Palette

| hex | role in the deck |
| --- | --- |
| `#3AF0A6` | Good |
| `#FFB020` | Fair |
| `#FF5C5C` | Poor |
| `#39C6FF` | Info |

Tokens: `--accent` #3AF0A6 · `--second` #FFB020 · `--alert` #FF5C5C · `--bg` #0A1210. Change `--accent` to recolour the screen; keep the rest quiet.

## Sensors and feeds

- **PMS5003** — PM1 · PM2.5 · PM10 (UART)
- **SGP30** — VOC index (I²C)
- **SCD41** — CO₂ (I²C)


## Motion cycles

Dot density maps PM2.5; the halo crossfades over two seconds and never strobes. Readable from across a classroom.

Declared cycles for the Studio's motion marker: **crossfade 12s**. Keep every cycle slow enough to explain in one line; nothing should animate by accident.

## Cadence

Sensor fusion every 5 s · halo easing continuous · nightly auto-calibration.

## Business note

Schools, clinics, and ‘healthy home’ kits handed over with new apartments. Real-estate developers buy in bulk.

## Copy-paste prompt

> Design "Air Halo" for a 240 x 240 round AMOLED/IPS panel on a black background.
> Layout: The halo is the worst-of index; the centre holds the AQI number and the dominant pollutant tag. That's the whole screen.
> Palette: #3AF0A6 accent, #FFB020 secondary, #FF5C5C alert, #E9F2EC text on #0A1210.
> Motion: Dot density maps PM2.5; the halo crossfades over two seconds and never strobes. Readable from across a classroom.
> Sensors available: PMS5003, SGP30, SCD41.
> Keep everything inside the safe area, no scrolling, no hover. Demo data only, clearly labelled as sample data. Mockup only, no app logic.

## Iterate

- "Recolour to a warm amber accent and keep the layout."
- "Make the hero number the only large type; shrink every label by one step."
- "Add a second arc for a secondary metric."

## Constraints

- 240 x 240, 1 CSS px = 1 panel px. No responsive breakpoints, no scrolling, no hover.
- Round glass: keep content inside the safe circle.
- Demo data only: label sample values honestly; never invent a live reading.
