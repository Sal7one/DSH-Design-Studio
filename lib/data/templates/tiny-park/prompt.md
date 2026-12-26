# Park Right — prompt pack

Imported from the TINYDECK micro-display concept deck (concept 20, "Park Right").

## What it is

A garage parking dial: the ring closes in as the bumper approaches, colour steps green → amber → red, and one enormous STOP lands exactly at your perfect spot.

**Use it when:** Home & Health · 240 x 240 round panel · build effort 1/5 · BOM band $.

## Layout

Distance ring plus a huge centimetre number; a calibration tick marks your stop point; the panel sleeps when the bay is clear.

## Palette

| hex | role in the deck |
| --- | --- |
| `#3AF0A6` | Far |
| `#FFB020` | Near |
| `#FF5C5C` | Stop |
| `#0C110F` | Garage |

Tokens: `--accent` #3AF0A6 · `--second` #FFB020 · `--alert` #FF5C5C · `--bg` #0C110F. Change `--accent` to recolour the screen; keep the rest quiet.

## Sensors and feeds

- **VL53L1X** — bumper distance, 4 m (I²C)
- **HC-SR04** — second zone / fallback (GPIO)
- **Cal button** — set the stop point (GPIO)


## Motion cycles

The ring maps 200 → 0 cm; STOP pulses three times then holds solid. Wake-to-first-pixel under 300 ms.

Declared cycles for the Studio's motion marker: **stop 3.6s**. Keep every cycle slow enough to explain in one line; nothing should animate by accident.

## Cadence

20 Hz when active · one-button calibration · deep sleep when clear.

## Business note

Smart-home installers add it to every garage job; at retail it's the ‘never hit the wall again’ gift. Highest margin-per-pixel in the deck.

## Copy-paste prompt

> Design "Park Right" for a 240 x 240 round AMOLED/IPS panel on a black background.
> Layout: Distance ring plus a huge centimetre number; a calibration tick marks your stop point; the panel sleeps when the bay is clear.
> Palette: #3AF0A6 accent, #FFB020 secondary, #FF5C5C alert, #E9F2EC text on #0C110F.
> Motion: The ring maps 200 → 0 cm; STOP pulses three times then holds solid. Wake-to-first-pixel under 300 ms.
> Sensors available: VL53L1X, HC-SR04, Cal button.
> Keep everything inside the safe area, no scrolling, no hover. Demo data only, clearly labelled as sample data. Mockup only, no app logic.

## Iterate

- "Recolour to a warm amber accent and keep the layout."
- "Make the hero number the only large type; shrink every label by one step."
- "Add a second arc for a secondary metric."

## Constraints

- 240 x 240, 1 CSS px = 1 panel px. No responsive breakpoints, no scrolling, no hover.
- Round glass: keep content inside the safe circle.
- Demo data only: label sample values honestly; never invent a live reading.
