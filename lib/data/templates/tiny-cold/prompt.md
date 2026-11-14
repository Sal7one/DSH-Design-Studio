# Cold Chain Sentinel — prompt pack

Imported from the TINYDECK micro-display concept deck (concept 5, "Cold Chain Sentinel").

## What it is

A fridge-door logger that argues in evidence: scrolling temperature history, a dotted compliance band, and the exact minutes spent out of range — audit-ready at a glance.

**Use it when:** Business & Ops · 256 x 64 wide OLED strip · build effort 3/5 · BOM band $$.

## Layout

Left third: current °C, huge. Right two-thirds: a 6-hour sparkline with the 2–8 °C band dotted; door events become ticks on the baseline.

## Palette

| hex | role in the deck |
| --- | --- |
| `#D9FFE9` | Phosphor |
| `#8FD9B4` | Mid |
| `#31584A` | Ghost |
| `#04070A` | Panel |

Tokens: `--accent` #D9FFE9 · `--second` #8FD9B4 · `--alert` #FF5C5C · `--bg` #04070A. Change `--accent` to recolour the screen; keep the rest quiet.

## Sensors and feeds

- **DS18B20 ×2** — fridge + ambient probes (1-Wire)
- **SHT31** — humidity (I²C)
- **Reed switch** — door-open events (GPIO)

Feeds: Pi 5 → cloud sheet / audit PDF

## Motion cycles

The trace scrolls one pixel a minute — calm, not chatty. Only an excursion blinks the band, in inverse.

Declared cycles for the Studio's motion marker: **scroll 6s**. Keep every cycle slow enough to explain in one line; nothing should animate by accident.

## Cadence

Log every 30 s to flash; Pi syncs to a sheet hourly; excursion math on-device.

## Business note

Pharmacies, florists, meal-delivery fleets. The hardware is cheap; the compliance PDF export is the subscription.

## Copy-paste prompt

> Design "Cold Chain Sentinel" for a 256 x 64 wide monochrome OLED panel on a black background.
> Layout: Left third: current °C, huge. Right two-thirds: a 6-hour sparkline with the 2–8 °C band dotted; door events become ticks on the baseline.
> Palette: #D9FFE9 accent, #8FD9B4 secondary, #FF5C5C alert, #E9F2EC text on #04070A.
> Motion: The trace scrolls one pixel a minute — calm, not chatty. Only an excursion blinks the band, in inverse.
> Sensors available: DS18B20 ×2, SHT31, Reed switch; feeds: Pi 5 → cloud sheet / audit PDF.
> Keep everything inside the safe area, no scrolling, no hover. Demo data only, clearly labelled as sample data. Mockup only, no app logic.

## Iterate

- "Recolour to a warm amber accent and keep the layout."
- "Make the hero number the only large type; shrink every label by one step."
- "Add a baseline ticker with the latest event."

## Constraints

- 256 x 64, 1 CSS px = 1 panel px. No responsive breakpoints, no scrolling, no hover.
- Wide strip: one line of information plus a baseline detail, never three equal rows.
- Demo data only: label sample values honestly; never invent a live reading.
