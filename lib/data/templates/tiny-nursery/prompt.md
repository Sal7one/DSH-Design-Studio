# Nursery Dial — prompt pack

Imported from the TINYDECK micro-display concept deck (concept 12, "Nursery Dial").

## What it is

A baby-room guardian that whispers: a soft ring holds the comfort band for temp and humidity, a moon marks night mode, and sound events dot the rim — never a siren.

**Use it when:** Home & Health · 240 x 240 round panel · build effort 2/5 · BOM band $.

## Layout

Comfort band 20–22 °C shaded on the ring; current temp as a dot on it; RH small; latched event dots on the outer rim.

## Palette

| hex | role in the deck |
| --- | --- |
| `#7FD9FF` | Day |
| `#FF6B6B` | Night |
| `#E9F2EC` | Soft |
| `#0D1211` | Dim |

Tokens: `--accent` #7FD9FF · `--second` #FF6B6B · `--alert` #FF6B6B · `--bg` #0D1211. Change `--accent` to recolour the screen; keep the rest quiet.

## Sensors and feeds

- **SHT31** — temp · RH (I²C)
- **INMP441** — cry-level events only (I²S)
- **BH1750** — light → night mode (I²C)


## Motion cycles

Everything eases over a second or more. After dark the whole palette drops to red-on-black — the sketch demos it live.

Declared cycles for the Studio's motion marker: **ease 8s**. Keep every cycle slow enough to explain in one line; nothing should animate by accident.

## Cadence

2 s sampling · events latch 10 min · light sensor drives night mode.

## Business note

Nursery product line with a premium SKU: add a Pi for history and a gentle morning digest to parents' phones.

## Copy-paste prompt

> Design "Nursery Dial" for a 240 x 240 round AMOLED/IPS panel on a black background.
> Layout: Comfort band 20–22 °C shaded on the ring; current temp as a dot on it; RH small; latched event dots on the outer rim.
> Palette: #7FD9FF accent, #FF6B6B secondary, #FF6B6B alert, #E9F2EC text on #0D1211.
> Motion: Everything eases over a second or more. After dark the whole palette drops to red-on-black — the sketch demos it live.
> Sensors available: SHT31, INMP441, BH1750.
> Keep everything inside the safe area, no scrolling, no hover. Demo data only, clearly labelled as sample data. Mockup only, no app logic.

## Iterate

- "Recolour to a warm amber accent and keep the layout."
- "Make the hero number the only large type; shrink every label by one step."
- "Add a second arc for a secondary metric."

## Constraints

- 240 x 240, 1 CSS px = 1 panel px. No responsive breakpoints, no scrolling, no hover.
- Round glass: keep content inside the safe circle.
- Demo data only: label sample values honestly; never invent a live reading.
