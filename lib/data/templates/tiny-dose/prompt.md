# Dose Dial — prompt pack

Imported from the TINYDECK micro-display concept deck (concept 13, "Dose Dial").

## What it is

A medication cap companion: the ring is the countdown to the next dose, one big word says TAKE or WAIT, and lifting the lid flips it to a satisfying taken-check.

**Use it when:** Home & Health · 240 x 240 round panel · build effort 3/5 · BOM band $.

## Layout

A 24-hour ring with dose ticks; countdown in the centre under a single state word; drug name tiny at the bottom.

## Palette

| hex | role in the deck |
| --- | --- |
| `#3AF0A6` | Wait |
| `#FFB020` | Due |
| `#39C6FF` | Schedule |
| `#E9F2EC` | Taken |

Tokens: `--accent` #3AF0A6 · `--second` #FFB020 · `--alert` #FFB020 · `--bg` #0C110F. Change `--accent` to recolour the screen; keep the rest quiet.

## Sensors and feeds

- **A3144 hall + magnet** — lid-open event (GPIO)
- **MPU6050** — pickup motion (I²C)
- **DS3231** — drift-free schedule (I²C)


## Motion cycles

The check burst fires only when the lid opens inside the window. A missed dose breathes amber slowly — never alarm-red.

Declared cycles for the Studio's motion marker: **breathe 8s**. Keep every cycle slow enough to explain in one line; nothing should animate by accident.

## Cadence

Event-driven wakes · RTC keeps schedule offline · sync when in Wi-Fi range.

## Business note

Pharmacies and eldercare providers. Consent-first adherence reports are the service; the cap is the Trojan horse.

## Copy-paste prompt

> Design "Dose Dial" for a 240 x 240 round AMOLED/IPS panel on a black background.
> Layout: A 24-hour ring with dose ticks; countdown in the centre under a single state word; drug name tiny at the bottom.
> Palette: #3AF0A6 accent, #FFB020 secondary, #FFB020 alert, #E9F2EC text on #0C110F.
> Motion: The check burst fires only when the lid opens inside the window. A missed dose breathes amber slowly — never alarm-red.
> Sensors available: A3144 hall + magnet, MPU6050, DS3231.
> Keep everything inside the safe area, no scrolling, no hover. Demo data only, clearly labelled as sample data. Mockup only, no app logic.

## Iterate

- "Recolour to a warm amber accent and keep the layout."
- "Make the hero number the only large type; shrink every label by one step."
- "Add a second arc for a secondary metric."

## Constraints

- 240 x 240, 1 CSS px = 1 panel px. No responsive breakpoints, no scrolling, no hover.
- Round glass: keep content inside the safe circle.
- Demo data only: label sample values honestly; never invent a live reading.
