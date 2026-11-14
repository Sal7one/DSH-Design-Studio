# Wax Player — prompt pack

Imported from the TINYDECK micro-display concept deck (concept 19, "Wax Player").

## What it is

A hi-fi companion that renders now-playing like hardware: dithered 1-bit album art spins on a disc, a spectrum analyzer dances beside it, and the track title ticks past.

**Use it when:** Fun & Ambient · 256 x 64 wide OLED strip · build effort 3/5 · BOM band $$.

## Layout

Left: a 64-px dithered art disc at 33 rpm. Right: a 12-band analyzer. Baseline: title ticker. Monochrome, and proud of it.

## Palette

| hex | role in the deck |
| --- | --- |
| `#D9FFE9` | Wax |
| `#9FE8C5` | Spectrum |
| `#31584A` | Groove |
| `#04070A` | Deck |

Tokens: `--accent` #D9FFE9 · `--second` #9FE8C5 · `--alert` #FF5C5C · `--bg` #04070A. Change `--accent` to recolour the screen; keep the rest quiet.

## Sensors and feeds

- **INMP441** — real-room SPL trims the VU (I²S)
- **Rotary encoder** — volume · browse (GPIO)
- **VS1838B** — IR remote (GPIO)

Feeds: Spotify / MPD on the Pi

## Motion cycles

Floyd–Steinberg dither is precomputed per track; analyzer bars fall at 6 dB/s; the disc never wobbles.

Declared cycles for the Studio's motion marker: **spin 1.818s · levels 3s**. Keep every cycle slow enough to explain in one line; nothing should animate by accident.

## Cadence

30 fps · art dithered once on track change · encoder for volume and browse.

## Business note

Hi-fi brands and record stores. The 1-bit dither pipeline itself is a licensable design asset — sell the craft.

## Copy-paste prompt

> Design "Wax Player" for a 256 x 64 wide monochrome OLED panel on a black background.
> Layout: Left: a 64-px dithered art disc at 33 rpm. Right: a 12-band analyzer. Baseline: title ticker. Monochrome, and proud of it.
> Palette: #D9FFE9 accent, #9FE8C5 secondary, #FF5C5C alert, #E9F2EC text on #04070A.
> Motion: Floyd–Steinberg dither is precomputed per track; analyzer bars fall at 6 dB/s; the disc never wobbles.
> Sensors available: INMP441, Rotary encoder, VS1838B; feeds: Spotify / MPD on the Pi.
> Keep everything inside the safe area, no scrolling, no hover. Demo data only, clearly labelled as sample data. Mockup only, no app logic.

## Iterate

- "Recolour to a warm amber accent and keep the layout."
- "Make the hero number the only large type; shrink every label by one step."
- "Add a baseline ticker with the latest event."

## Constraints

- 256 x 64, 1 CSS px = 1 panel px. No responsive breakpoints, no scrolling, no hover.
- Wide strip: one line of information plus a baseline detail, never three equal rows.
- Demo data only: label sample values honestly; never invent a live reading.
