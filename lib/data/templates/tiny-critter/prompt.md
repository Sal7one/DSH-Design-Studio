# Desk Critter — prompt pack

Imported from the TINYDECK micro-display concept deck (concept 17, "Desk Critter").

## What it is

A tamagotchi for your desk that lives on real sensor data: it shivers when the room is cold, sleeps when the lights drop, and you feed it by shaking — mood as UI.

**Use it when:** Fun & Ambient · 240 x 240 round panel · build effort 3/5 · BOM band $$.

## Layout

A pixel critter owns the circle; mood glyphs orbit it; a 7-day care-streak rim gives the long game. Status line, one word.

## Palette

| hex | role in the deck |
| --- | --- |
| `#3AF0A6` | Pet |
| `#FF4FA3` | Cheek |
| `#FFB020` | Mood |
| `#0B100E` | Room |

Tokens: `--accent` #3AF0A6 · `--second` #FF4FA3 · `--alert` #FFB020 · `--bg` #0B100E. Change `--accent` to recolour the screen; keep the rest quiet.

## Sensors and feeds

- **BME280** — room climate = pet mood (I²C)
- **INMP441** — clap · blow interactions (I²S)
- **MPU6050** — shake to play (I²C)
- **BH1750** — sleeps when dark (I²C)


## Motion cycles

Eight-frame sprite loops, slow idle blinks, a full screen-shake on play. Its comfort is literally your BME280 reading.

Declared cycles for the Studio's motion marker: **idle 4s**. Keep every cycle slow enough to explain in one line; nothing should animate by accident.

## Cadence

30 fps · sensor-driven state machine · streak persists to flash.

## Business note

Brand mascots as merch — companies license their own character into it. Care streaks do the retention work for free.

## Copy-paste prompt

> Design "Desk Critter" for a 240 x 240 round AMOLED/IPS panel on a black background.
> Layout: A pixel critter owns the circle; mood glyphs orbit it; a 7-day care-streak rim gives the long game. Status line, one word.
> Palette: #3AF0A6 accent, #FF4FA3 secondary, #FFB020 alert, #E9F2EC text on #0B100E.
> Motion: Eight-frame sprite loops, slow idle blinks, a full screen-shake on play. Its comfort is literally your BME280 reading.
> Sensors available: BME280, INMP441, MPU6050, BH1750.
> Keep everything inside the safe area, no scrolling, no hover. Demo data only, clearly labelled as sample data. Mockup only, no app logic.

## Iterate

- "Recolour to a warm amber accent and keep the layout."
- "Make the hero number the only large type; shrink every label by one step."
- "Add a second arc for a secondary metric."

## Constraints

- 240 x 240, 1 CSS px = 1 panel px. No responsive breakpoints, no scrolling, no hover.
- Round glass: keep content inside the safe circle.
- Demo data only: label sample values honestly; never invent a live reading.
