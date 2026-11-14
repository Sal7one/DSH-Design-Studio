# Hive Scale — prompt pack

Imported from the TINYDECK micro-display concept deck (concept 11, "Hive Scale").

## What it is

A beehive's quiet accountant: weight climbs with the nectar flow, brood heat holds its band, and a listening mic flags the swarm hum before the bees leave.

**Use it when:** Environment · 256 x 64 wide OLED strip · build effort 4/5 · BOM band $$$.

## Layout

Left: kilograms, huge, plus today's delta. Right: a 7-day step chart. Baseline: brood band status; swarm alerts own the whole panel.

## Palette

| hex | role in the deck |
| --- | --- |
| `#D9FFE9` | Yield |
| `#9FE8C5` | Step |
| `#31584A` | Band |
| `#04070A` | Hive |

Tokens: `--accent` #D9FFE9 · `--second` #9FE8C5 · `--alert` #FF5C5C · `--bg` #04070A. Change `--accent` to recolour the screen; keep the rest quiet.

## Sensors and feeds

- **HX711 + 4× load cells** — hive weight (2-wire)
- **SHT31** — brood temp · RH (I²C)
- **INMP441** — swarm acoustics (I²S)

Feeds: LoRa / Wi-Fi uplink from the field

## Motion cycles

The daily delta animates once at dawn. The swarm banner is rare, inverse and unmissable — motion reserved for money.

Declared cycles for the Studio's motion marker: **dawn 12s**. Keep every cycle slow enough to explain in one line; nothing should animate by accident.

## Cadence

Weight 10 min · audio features 1 min · solar + deep sleep between reads.

## Business note

Apiaries and honey brands; pollination contracts make swarm-loss alerts genuinely valuable. A beautiful agritech flagship.

## Copy-paste prompt

> Design "Hive Scale" for a 256 x 64 wide monochrome OLED panel on a black background.
> Layout: Left: kilograms, huge, plus today's delta. Right: a 7-day step chart. Baseline: brood band status; swarm alerts own the whole panel.
> Palette: #D9FFE9 accent, #9FE8C5 secondary, #FF5C5C alert, #E9F2EC text on #04070A.
> Motion: The daily delta animates once at dawn. The swarm banner is rare, inverse and unmissable — motion reserved for money.
> Sensors available: HX711 + 4× load cells, SHT31, INMP441; feeds: LoRa / Wi-Fi uplink from the field.
> Keep everything inside the safe area, no scrolling, no hover. Demo data only, clearly labelled as sample data. Mockup only, no app logic.

## Iterate

- "Recolour to a warm amber accent and keep the layout."
- "Make the hero number the only large type; shrink every label by one step."
- "Add a baseline ticker with the latest event."

## Constraints

- 256 x 64, 1 CSS px = 1 panel px. No responsive breakpoints, no scrolling, no hover.
- Wide strip: one line of information plus a baseline detail, never three equal rows.
- Demo data only: label sample values honestly; never invent a live reading.
