# Hush Meter — prompt pack

Imported from the TINYDECK micro-display concept deck (concept 6, "Hush Meter").

## What it is

A library-quiet dial for open offices. Radial sound bars bloom with the room's dB, the centre keeps a rolling focus score, and the rim blushes when chatter crosses the line.

**Use it when:** Business & Ops · 240 x 240 round panel · build effort 2/5 · BOM band $$.

## Layout

44 radial bars = live sound energy; centre = focus score 0–100; a dashed ring marks the 55 dB social contract.

## Palette

| hex | role in the deck |
| --- | --- |
| `#3AF0A6` | Calm |
| `#FFB020` | Chatter |
| `#39C6FF` | Score |
| `#0B100E` | Hush |

Tokens: `--accent` #3AF0A6 · `--second` #FFB020 · `--alert` #FF5C5C · `--bg` #0B100E. Change `--accent` to recolour the screen; keep the rest quiet.

## Sensors and feeds

- **INMP441** — sound level only — never records (I²S)
- **SCD40** — CO₂ as a stuffiness proxy (I²C)


## Motion cycles

Bars fall with a soft decay so speech reads as blooms, not jitter; the score eases over minutes.

Declared cycles for the Studio's motion marker: **bloom 3.2s**. Keep every cycle slow enough to explain in one line; nothing should animate by accident.

## Cadence

Audio envelope 20 fps · score updates 1 min · nothing is ever recorded.

## Business note

Coworking chains and libraries buy fleets; ‘quiet hours’ analytics for workplace teams. Privacy-by-design is the pitch.

## Copy-paste prompt

> Design "Hush Meter" for a 240 x 240 round AMOLED/IPS panel on a black background.
> Layout: 44 radial bars = live sound energy; centre = focus score 0–100; a dashed ring marks the 55 dB social contract.
> Palette: #3AF0A6 accent, #FFB020 secondary, #FF5C5C alert, #E9F2EC text on #0B100E.
> Motion: Bars fall with a soft decay so speech reads as blooms, not jitter; the score eases over minutes.
> Sensors available: INMP441, SCD40.
> Keep everything inside the safe area, no scrolling, no hover. Demo data only, clearly labelled as sample data. Mockup only, no app logic.

## Iterate

- "Recolour to a warm amber accent and keep the layout."
- "Make the hero number the only large type; shrink every label by one step."
- "Add a second arc for a secondary metric."

## Constraints

- 240 x 240, 1 CSS px = 1 panel px. No responsive breakpoints, no scrolling, no hover.
- Round glass: keep content inside the safe circle.
- Demo data only: label sample values honestly; never invent a live reading.
