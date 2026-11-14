# Shot Dial — prompt pack

Imported from the TINYDECK micro-display concept deck (concept 3, "Shot Dial").

## What it is

A barista's stopwatch with taste. Live shot weight fills the ring against a ghost of the target curve; the centre ticks grams and seconds in big, glove-readable digits.

**Use it when:** Business & Ops · 240 x 240 round panel · build effort 3/5 · BOM band $$.

## Layout

Ring = weight vs a dashed target ghost; grams and seconds share the centre; flow rate sits small at six o'clock.

## Palette

| hex | role in the deck |
| --- | --- |
| `#C98A4B` | Crema |
| `#FFB020` | Amber |
| `#140D08` | Roast |
| `#E9F2EC` | Steam |

Tokens: `--accent` #FFB020 · `--second` #C98A4B · `--alert` #FF5C5C · `--bg` #140D08. Change `--accent` to recolour the screen; keep the rest quiet.

## Sensors and feeds

- **HX711 + load cell** — shot weight, 0.1 g (2-wire)
- **MAX31855 + K-probe** — boiler temperature (SPI)


## Motion cycles

The ring fills in real time at 10 Hz; drifting ±15% off the recipe flashes amber once, then holds — no nagging.

Declared cycles for the Studio's motion marker: **fill 26s**. Keep every cycle slow enough to explain in one line; nothing should animate by accident.

## Cadence

10 Hz during extraction · idle shows last shot summary · tare on cup placement.

## Business note

Sell to specialty cafés as a training aid; every dial logs recipes to a headless Pi. Chain roasters license the recipe UI.

## Copy-paste prompt

> Design "Shot Dial" for a 240 x 240 round AMOLED/IPS panel on a black background.
> Layout: Ring = weight vs a dashed target ghost; grams and seconds share the centre; flow rate sits small at six o'clock.
> Palette: #FFB020 accent, #C98A4B secondary, #FF5C5C alert, #E9F2EC text on #140D08.
> Motion: The ring fills in real time at 10 Hz; drifting ±15% off the recipe flashes amber once, then holds — no nagging.
> Sensors available: HX711 + load cell, MAX31855 + K-probe.
> Keep everything inside the safe area, no scrolling, no hover. Demo data only, clearly labelled as sample data. Mockup only, no app logic.

## Iterate

- "Recolour to a warm amber accent and keep the layout."
- "Make the hero number the only large type; shrink every label by one step."
- "Add a second arc for a secondary metric."

## Constraints

- 240 x 240, 1 CSS px = 1 panel px. No responsive breakpoints, no scrolling, no hover.
- Round glass: keep content inside the safe circle.
- Demo data only: label sample values honestly; never invent a live reading.
