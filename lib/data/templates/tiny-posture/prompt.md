# Desk Coach — prompt pack

Imported from the TINYDECK micro-display concept deck (concept 14, "Desk Coach").

## What it is

A posture and break nudger: a small spine glyph straightens as you do, the rim fills toward your next stand-up, and a 20-second stretch mini-game breaks the loop.

**Use it when:** Home & Health · 240 x 240 round panel · build effort 2/5 · BOM band $.

## Layout

The spine glyph is the hero — it bends with your real distance trace; sit-time rim around it; slouch tally as tiny ticks.

## Palette

| hex | role in the deck |
| --- | --- |
| `#3AF0A6` | Upright |
| `#FFB020` | Slouch |
| `#39C6FF` | Break |
| `#0B100E` | Desk |

Tokens: `--accent` #3AF0A6 · `--second` #FFB020 · `--alert` #FF5C5C · `--bg` #0B100E. Change `--accent` to recolour the screen; keep the rest quiet.

## Sensors and feeds

- **VL53L0X** — chest distance → slouch (I²C)
- **PIR motion** — presence gate (GPIO)


## Motion cycles

The glyph mirrors you continuously; the stand nudge is one 5-second ring sweep, then silence. Nudges, not notifications.

Declared cycles for the Studio's motion marker: **mirror 4s**. Keep every cycle slow enough to explain in one line; nothing should animate by accident.

## Cadence

Distance 10 Hz · state machine 1 min · presence-gated so it sleeps when you leave.

## Business note

Workplace wellness programs buy fleets; anonymised sit/stand stats per team. The mini-game is the retention hook.

## Copy-paste prompt

> Design "Desk Coach" for a 240 x 240 round AMOLED/IPS panel on a black background.
> Layout: The spine glyph is the hero — it bends with your real distance trace; sit-time rim around it; slouch tally as tiny ticks.
> Palette: #3AF0A6 accent, #FFB020 secondary, #FF5C5C alert, #E9F2EC text on #0B100E.
> Motion: The glyph mirrors you continuously; the stand nudge is one 5-second ring sweep, then silence. Nudges, not notifications.
> Sensors available: VL53L0X, PIR motion.
> Keep everything inside the safe area, no scrolling, no hover. Demo data only, clearly labelled as sample data. Mockup only, no app logic.

## Iterate

- "Recolour to a warm amber accent and keep the layout."
- "Make the hero number the only large type; shrink every label by one step."
- "Add a second arc for a secondary metric."

## Constraints

- 240 x 240, 1 CSS px = 1 panel px. No responsive breakpoints, no scrolling, no hover.
- Round glass: keep content inside the safe circle.
- Demo data only: label sample values honestly; never invent a live reading.
