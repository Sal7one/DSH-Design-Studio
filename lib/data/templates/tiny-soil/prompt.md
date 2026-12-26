# Root Room — prompt pack

Imported from the TINYDECK micro-display concept deck (concept 2, "Root Room").

## What it is

A plant's vital-signs dial: moisture as a filling ring, root-zone temperature on an inner gauge, and a plain-language verdict — ‘happy’, ‘thirsty soon’, ‘water now’.

**Use it when:** Environment · 240 x 240 round panel · build effort 2/5 · BOM band $.

## Layout

Moisture % is the hero; soil °C rides a small 270° gauge with its ideal band shaded; the verdict word replaces jargon.

## Palette

| hex | role in the deck |
| --- | --- |
| `#3AF0A6` | Leaf |
| `#C98A4B` | Loam |
| `#FFB020` | Dry |
| `#FF5C5C` | Thirst |

Tokens: `--accent` #3AF0A6 · `--second` #C98A4B · `--alert` #FF5C5C · `--bg` #0D120B. Change `--accent` to recolour the screen; keep the rest quiet.

## Sensors and feeds

- **Capacitive soil v2** — moisture, corrosion-free (ADC)
- **DS18B20 (sealed)** — root-zone temperature (1-Wire)
- **SHT31** — canopy air temp · RH (I²C)


## Motion cycles

A droplet pulse fires when watering is detected; the ring drains across days — this is a long-state screen, not a dashboard.

Declared cycles for the Studio's motion marker: **drain 36s · pulse 12s**. Keep every cycle slow enough to explain in one line; nothing should animate by accident.

## Cadence

Sample every 5 min, deep-sleep between reads; wake-and-flash on watering events.

## Business note

Plant shops bundle one with every pot; greenhouses buy multi-packs with a Pi gateway. The verdict copy is the product.

## Copy-paste prompt

> Design "Root Room" for a 240 x 240 round AMOLED/IPS panel on a black background.
> Layout: Moisture % is the hero; soil °C rides a small 270° gauge with its ideal band shaded; the verdict word replaces jargon.
> Palette: #3AF0A6 accent, #C98A4B secondary, #FF5C5C alert, #E9F2EC text on #0D120B.
> Motion: A droplet pulse fires when watering is detected; the ring drains across days — this is a long-state screen, not a dashboard.
> Sensors available: Capacitive soil v2, DS18B20 (sealed), SHT31.
> Keep everything inside the safe area, no scrolling, no hover. Demo data only, clearly labelled as sample data. Mockup only, no app logic.

## Iterate

- "Recolour to a warm amber accent and keep the layout."
- "Make the hero number the only large type; shrink every label by one step."
- "Add a second arc for a secondary metric."

## Constraints

- 240 x 240, 1 CSS px = 1 panel px. No responsive breakpoints, no scrolling, no hover.
- Round glass: keep content inside the safe circle.
- Demo data only: label sample values honestly; never invent a live reading.
