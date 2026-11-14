# Face companion — prompt pack

A screen family, a palette and a prompt you can hand to any coding agent.

## What it is

The character screen of a small round device: two amber eyes on black glass, one
mood chip, and the two gestures the panel really has (tap, long-press). It is the
first screen of a desk companion or a watch face, not a dashboard.

**Use it when:** the product is a "presence" — a companion, a pet, a status orb —
and the screen should feel alive rather than informative.

## Palette (css/token.css)

| token       | value   | use                                   |
| ----------- | ------- | ------------------------------------- |
| `--accent`  | #FFBE24 | the eyes, the active chip             |
| `--panel`   | #172E34 | pill and chip bodies                  |
| `--border`  | #2A4A52 | outlines on black                     |
| `--text`    | #ECEEF4 | captions                              |
| `--muted`   | #8A98A0 | hints, wordmark                       |
| `--bg`      | #000000 | the panel itself; black is the frame  |

Change `--accent` to recolour the whole character. Keep exactly one accent hue.

## Layout

- centred bar: wordmark + mood chip (never left/right split — round glass clips)
- eyes centred: 94 x 108 px each, 44 px gap
- a legend row: tap / hold glyphs from the sprite sheet
- footer: one short hint

## Sprites

`sprites/icons.svg` (copy of the kit). This screen uses `tap` and `hand-hold`;
add `sun`, `moon`, `bell` if the character reacts to time or alarms.

## Geometry that must match the firmware

The eye shapes are the product's identity. If you implement this on LVGL, keep:

| mood      | width | height | upper lid | lower lid | y    |
| --------- | ----- | ------ | --------- | --------- | ---- |
| calm      | 94    | 108    | 47%       | 0         | 0    |
| happy     | 100   | 94     | 0         | 52%       | -7   |
| sleepy    | 98    | 92     | 76%       | 0         | +16  |
| surprised | 112   | 132    | 0         | 0         | -8   |

Eyes sit at x = ±72 from the panel centre, rounded to min(w,h)/2.

## Copy-paste prompt

> Design a face screen for a 466 x 466 round AMOLED panel with a black background.
> Two amber (#FFBE24) capsule eyes with an upper lid that covers 47% of the eye
> (calm), 44px apart, centred. A centred top bar with the word "NEO" and a
> lowercase mood chip (calm / happy / sleepy / surprised). Below the eyes a small
> monospace legend with a tap glyph and a hold glyph. A one-line hint at the
> bottom. Everything must stay inside a circle inset 20px from the panel edge —
> no element may be clipped by the round glass. Type: 11-13px monospace
> instruments, no large headings. Mockup only, no app logic.

## Iterate

- "Make it sad: upper lid 60%, eyes 6px lower, accent #8FD8FF, keep the rest."
- "Add a 6px amber ring at 70% opacity around the panel edge as a breathing outline."
- "Show the mood as three dots under the bar instead of a chip."

## Motion cycles

A round companion is judged over its loop. These are the declared cycles:

| animation | cycle | loops | what it marks                        |
| --------- | ----- | ----- | ------------------------------------ |
| `breathe` | 6.4s  | yes   | slow scaleY on each eye, the "alive" hint |
| `blink`   | 9s    | yes   | a single 6% squash at 93% of the cycle |

The Studio lists both under the panel preview; click one to pause it, or Pause
all to freeze a frame. Keep cycles long and sparse: two loops are enough for a
calm face, and a third reading animation is noise on a 1.75in panel.

## Constraints

- 466 x 466, 1 CSS px = 1 panel px. No responsive breakpoints, no scrolling, no hover.
- Nothing important outside the safe circle; touch targets 44 x 44 px minimum.
- The firmware draws Montserrat 20/48; do not depend on other weights.
- Mockup only: no game or app logic, no persistence, no network calls.
