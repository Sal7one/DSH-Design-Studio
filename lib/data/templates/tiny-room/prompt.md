# Room Pod — prompt pack

Imported from the TINYDECK micro-display concept deck (concept 4, "Room Pod").

## What it is

A wall disc beside every meeting room: free, busy, or ‘air going stale’. Calendar colour owns the ring; CO₂ quietly negotiates longer breaks.

**Use it when:** Business & Ops · 240 x 240 round panel · build effort 3/5 · BOM band $$.

## Layout

Ring = booking state; centre = minutes remaining; CO₂ ppm sits small at the bottom with a stipple warning above 1000.

## Palette

| hex | role in the deck |
| --- | --- |
| `#3AF0A6` | Free |
| `#FF5C5C` | Busy |
| `#FFB020` | Stale |
| `#39C6FF` | Booking |

Tokens: `--accent` #3AF0A6 · `--second` #FF5C5C · `--alert` #FF5C5C · `--bg` #0C110F. Change `--accent` to recolour the screen; keep the rest quiet.

## Sensors and feeds

- **SCD41** — true CO₂ (photoacoustic) (I²C)
- **LD2410** — mmWave presence, still bodies (UART)
- **SHT31** — temp · RH (I²C)

Feeds: Google / Outlook room calendar API

## Motion cycles

A free room's ring breathes; an occupied one holds solid. Presence changes crossfade in 400 ms.

Declared cycles for the Studio's motion marker: **breathe 8s**. Keep every cycle slow enough to explain in one line; nothing should animate by accident.

## Cadence

Presence 1 s · CO₂ 5 s · calendar poll 60 s.

## Business note

Office fit-out hardware plus a per-room dashboard subscription. Facilities teams pay for the stale-air alerts alone.

## Copy-paste prompt

> Design "Room Pod" for a 240 x 240 round AMOLED/IPS panel on a black background.
> Layout: Ring = booking state; centre = minutes remaining; CO₂ ppm sits small at the bottom with a stipple warning above 1000.
> Palette: #3AF0A6 accent, #FF5C5C secondary, #FF5C5C alert, #E9F2EC text on #0C110F.
> Motion: A free room's ring breathes; an occupied one holds solid. Presence changes crossfade in 400 ms.
> Sensors available: SCD41, LD2410, SHT31; feeds: Google / Outlook room calendar API.
> Keep everything inside the safe area, no scrolling, no hover. Demo data only, clearly labelled as sample data. Mockup only, no app logic.

## Iterate

- "Recolour to a warm amber accent and keep the layout."
- "Make the hero number the only large type; shrink every label by one step."
- "Add a second arc for a secondary metric."

## Constraints

- 240 x 240, 1 CSS px = 1 panel px. No responsive breakpoints, no scrolling, no hover.
- Round glass: keep content inside the safe circle.
- Demo data only: label sample values honestly; never invent a live reading.
