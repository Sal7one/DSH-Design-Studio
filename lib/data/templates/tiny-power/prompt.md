# Power Peek — prompt pack

Imported from the TINYDECK micro-display concept deck (concept 9, "Power Peek").

## What it is

The household meter, honest and instant: live watts sweep the arc, a small ticker converts it to money per hour, and the day's budget closes in from the rim.

**Use it when:** Home & Health · 240 x 240 round panel · build effort 3/5 · BOM band $$.

## Layout

A 270° watts arc with a peak ghost-tick; kW in the centre; €/hour below; the outer rim is the day's remaining budget.

## Palette

| hex | role in the deck |
| --- | --- |
| `#3AF0A6` | Draw |
| `#FFB020` | Spend |
| `#39C6FF` | Budget |
| `#FF5C5C` | Over |

Tokens: `--accent` #3AF0A6 · `--second` #FFB020 · `--alert` #FF5C5C · `--bg` #0A120F. Change `--accent` to recolour the screen; keep the rest quiet.

## Sensors and feeds

- **SCT-013 clamp** — current, non-invasive (ADC)
- **ZMPT101B** — mains voltage module (ADC)

Feeds: Tariff API (optional)

## Motion cycles

The needle damps in 300 ms so kettle spikes read as events; over-budget pulses amber once per crossing.

Declared cycles for the Studio's motion marker: **needle 3s**. Keep every cycle slow enough to explain in one line; nothing should animate by accident.

## Cadence

2 Hz sampling · tariff API daily · clamp-on install, no mains wiring.

## Business note

Energy consultants and landlord kits. Pair with a tariff API for real currency; the money ticker is what people photograph.

## Copy-paste prompt

> Design "Power Peek" for a 240 x 240 round AMOLED/IPS panel on a black background.
> Layout: A 270° watts arc with a peak ghost-tick; kW in the centre; €/hour below; the outer rim is the day's remaining budget.
> Palette: #3AF0A6 accent, #FFB020 secondary, #FF5C5C alert, #E9F2EC text on #0A120F.
> Motion: The needle damps in 300 ms so kettle spikes read as events; over-budget pulses amber once per crossing.
> Sensors available: SCT-013 clamp, ZMPT101B; feeds: Tariff API (optional).
> Keep everything inside the safe area, no scrolling, no hover. Demo data only, clearly labelled as sample data. Mockup only, no app logic.

## Iterate

- "Recolour to a warm amber accent and keep the layout."
- "Make the hero number the only large type; shrink every label by one step."
- "Add a second arc for a secondary metric."

## Constraints

- 240 x 240, 1 CSS px = 1 panel px. No responsive breakpoints, no scrolling, no hover.
- Round glass: keep content inside the safe circle.
- Demo data only: label sample values honestly; never invent a live reading.
