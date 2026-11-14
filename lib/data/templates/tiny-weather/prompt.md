# Weather Orb — prompt pack

Imported from the TINYDECK micro-display concept deck (concept 1, "Weather Orb").

## What it is

A desk-sized sky. The outer ring paints the day's forecast as a slow gradient, the centre holds one calm temperature, and a thin arc counts down to the next rain.

**Use it when:** Environment · 240 x 240 round panel · build effort 2/5 · BOM band $.

## Layout

One hero number at 96 px; the rim carries a 12-hour forecast as hue segments; pressure trend becomes a single arrow, not a chart.

## Palette

| hex | role in the deck |
| --- | --- |
| `#39C6FF` | Sky |
| `#FFB020` | Dawn |
| `#0B1220` | Night |
| `#E9F2EC` | Cloud |

Tokens: `--accent` #39C6FF · `--second` #FFB020 · `--alert` #FF5C5C · `--bg` #0B1220. Change `--accent` to recolour the screen; keep the rest quiet.

## Sensors and feeds

- **BME280** — local temp · humidity · pressure (I²C)
- **BH1750** — ambient light → auto-dim (I²C)

Feeds: Open-Meteo forecast over Wi-Fi

## Motion cycles

Sky gradient drifts a degree per minute; the rain arc eases; a storm code earns one lightning flicker — nothing else moves.

Declared cycles for the Studio's motion marker: **sky 6s · rain 42s**. Keep every cycle slow enough to explain in one line; nothing should animate by accident.

## Cadence

Forecast API every 15 min · local sensor every 30 s · render 30 fps.

## Business note

Boutique desk object and café counter piece. White-label the ring palette to a brand; sell seasonal ‘sky packs’ like watch faces.

## Copy-paste prompt

> Design "Weather Orb" for a 240 x 240 round AMOLED/IPS panel on a black background.
> Layout: One hero number at 96 px; the rim carries a 12-hour forecast as hue segments; pressure trend becomes a single arrow, not a chart.
> Palette: #39C6FF accent, #FFB020 secondary, #FF5C5C alert, #E9F2EC text on #0B1220.
> Motion: Sky gradient drifts a degree per minute; the rain arc eases; a storm code earns one lightning flicker — nothing else moves.
> Sensors available: BME280, BH1750; feeds: Open-Meteo forecast over Wi-Fi.
> Keep everything inside the safe area, no scrolling, no hover. Demo data only, clearly labelled as sample data. Mockup only, no app logic.

## Iterate

- "Recolour to a warm amber accent and keep the layout."
- "Make the hero number the only large type; shrink every label by one step."
- "Add a second arc for a secondary metric."

## Constraints

- 240 x 240, 1 CSS px = 1 panel px. No responsive breakpoints, no scrolling, no hover.
- Round glass: keep content inside the safe circle.
- Demo data only: label sample values honestly; never invent a live reading.
