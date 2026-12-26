# Clock · Riyadh — prompt pack

## What it is

A single-purpose clock face for a 466 x 466 round panel: one time, one date, two
one-tap timers, and a bilingual greeting line. The greeting is the point — this
template shows Arabic on the panel properly, with the RTL layout, not Arabic text
squeezed into an LTR frame.

**Use it when:** the device's main job is telling time, running a countdown, or
showing a morning/salah greeting next to the time.

## Palette (css/token.css)

| token      | value   | use                        |
| ---------- | ------- | -------------------------- |
| `--accent` | #8FD8FF | clock icon, active timer   |
| `--panel`  | #122A33 | chip bodies                |
| `--border` | #24505C | chip outlines              |
| `--text`   | #ECEEF4 | the numerals               |
| `--muted`  | #7E96A0 | greeting, date, footer     |

Ice reads as "time" without shouting; swap `--accent` for amber for a warmer face.

## Layout

- centred top bar: only the language pill (no left/right split — round glass clips)
- greeting line, 17px, muted, `dir="rtl" lang="ar"` for Arabic
- time: 84px, weight 200, tabular numerals, blinking colon every 4s
- date: 11px mono, uppercase, 0.14em tracking
- two 44px chips: `5 min` (accent outline) and `25 min`
- footer: battery / charging line

## Arabic rules

- `dir="rtl"` on the line, not a translated LTR frame.
- Use a Naskh-capable stack: `"Segoe UI", "Noto Naskh Arabic", serif`.
- Arabic words are shorter than their transliteration; leave the line height free.
- Do not letter-space Arabic. Uppercase and tracking are for the mono instruments.

## Sprites

`sprites/icons.svg` — this template uses `clock`. `sun` / `moon` fit a
morning/evening greeting; `bell` fits the countdown.

## Copy-paste prompt

> Design a clock face for a 466 x 466 round AMOLED panel. Black background. A
> centred language pill at the top. A muted greeting line (Arabic, RTL, with
> dir="rtl"). A huge tabular time 09:41 at 84px weight 200 with a blinking colon.
> A small mono uppercase date line. Two 44px timer chips (5 min, 25 min). A
> battery line at the bottom. Everything inside a 20px-inset circle. Ice accent
> #8FD8FF. Mockup only, no clock logic, no ticking.

## Iterate

- "Replace the greeting with the next prayer name and a small moon glyph."
- "Make the time amber and add a thin progress arc for the running timer."
- "Show the date in Arabic numerals with the Hijri date underneath."

## Motion cycles

| animation | cycle | loops | what it marks                  |
| --------- | ----- | ----- | ------------------------------ |
| `tick`    | 4s    | yes   | the colon's on/off step, 50/50 |

One cycle only. A clock face that moves more than its colon reads as broken; the
Studio marks the cycle under the panel preview so you can pause and check the
colon's contrast at both states.

## Constraints

- 466 x 466, no breakpoints, no scroll, no hover.
- Touch targets 44 x 44 px; nothing outside the safe circle.
- Firmware renders Montserrat 20/48 — keep the mockup's weights available.
- Demo data only; never invent a live time or a real countdown.
