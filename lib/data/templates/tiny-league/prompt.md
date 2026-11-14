# League Board — prompt pack

Imported from the TINYDECK micro-display concept deck (concept 18, "League Board").

## What it is

The office foosball or darts league, official: an RFID badge tap logs a match, the OLED runs a live leaderboard with streaks, and a ticker talks gentle trash.

**Use it when:** Fun & Ambient · 256 x 64 wide OLED strip · build effort 3/5 · BOM band $$.

## Layout

Top-four rows with rank, name, points and delta arrows; a scrolling ticker on the baseline; wins flash inverse for two seconds.

## Palette

| hex | role in the deck |
| --- | --- |
| `#D9FFE9` | Leader |
| `#9FE8C5` | Streak |
| `#31584A` | Row |
| `#04070A` | Board |

Tokens: `--accent` #D9FFE9 · `--second` #9FE8C5 · `--alert` #FF5C5C · `--bg` #04070A. Change `--accent` to recolour the screen; keep the rest quiet.

## Sensors and feeds

- **RC522** — RFID player badges (SPI)
- **Arcade buttons ×2** — score · confirm (GPIO)
- **PIR motion** — attract-mode wake (GPIO)

Feeds: Pi 5 ELO engine

## Motion cycles

Rows slide when the order changes — the reorder is the drama. Idle drops into an attract-mode scroll.

Declared cycles for the Studio's motion marker: **ticker 18s**. Keep every cycle slow enough to explain in one line; nothing should animate by accident.

## Cadence

Event-driven taps · Pi keeps ELO and season history · PIR wakes the attract loop.

## Business note

Bars and office-culture kits. League nights sell drinks, so venues happily pay for the box; offices buy team packs.

## Copy-paste prompt

> Design "League Board" for a 256 x 64 wide monochrome OLED panel on a black background.
> Layout: Top-four rows with rank, name, points and delta arrows; a scrolling ticker on the baseline; wins flash inverse for two seconds.
> Palette: #D9FFE9 accent, #9FE8C5 secondary, #FF5C5C alert, #E9F2EC text on #04070A.
> Motion: Rows slide when the order changes — the reorder is the drama. Idle drops into an attract-mode scroll.
> Sensors available: RC522, Arcade buttons ×2, PIR motion; feeds: Pi 5 ELO engine.
> Keep everything inside the safe area, no scrolling, no hover. Demo data only, clearly labelled as sample data. Mockup only, no app logic.

## Iterate

- "Recolour to a warm amber accent and keep the layout."
- "Make the hero number the only large type; shrink every label by one step."
- "Add a baseline ticker with the latest event."

## Constraints

- 256 x 64, 1 CSS px = 1 panel px. No responsive breakpoints, no scrolling, no hover.
- Wide strip: one line of information plus a baseline detail, never three equal rows.
- Demo data only: label sample values honestly; never invent a live reading.
