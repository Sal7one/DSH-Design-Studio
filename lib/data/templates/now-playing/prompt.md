# Now playing — prompt pack

## What it is

A media screen for a round panel: a layered vinyl disc (no album art to licence or
fetch), one track, one artist, a progress line and a transport row. The disc spins
only while the mockup is "playing".

**Use it when:** the device plays audio — Bluetooth speaker, car head unit, desk
player — and the round panel should feel like a piece of hardware, not a phone app.

## Palette (css/token.css)

| token      | value   | use                              |
| ---------- | ------- | -------------------------------- |
| `--accent` | #FF8A5B | disc rim, progress, play button  |
| `--panel`  | #2A1A18 | transport hit areas              |
| `--border` | #4A2B26 | rims and outlines                |
| `--text`   | #ECEEF4 | track name                       |
| `--muted`  | #A08A86 | artist, times, footer            |

Coral reads warm on OLED black. Ice or amber work for a colder player.

## Layout

- centred bar: "Playing" + a `bluetooth` chip
- 168px disc: radial grooves, a 62% progress line underneath, time labels on both sides
- track (17px, 600) and artist (10px mono, uppercase)
- transport: 44px buttons for prev / next / like, a 58px filled play button
- footer: battery + remaining time

## Sprites

`sprites/icons.svg` — `prev`, `play`, `pause`, `next`, `heart`. The play button
swaps its `<use href>` between `play` and `pause`; do the same in the firmware by
swapping two LVGL images.

## Motion

The disc rotates 360° in 24s and pauses with `animationPlayState`. Keep it slow:
a fast spin on a 1.75in panel reads as a loading spinner, not a record.

## Copy-paste prompt

> Design a now-playing screen for a 466 x 466 round AMOLED panel, black
> background. Top centre: "PLAYING · bluetooth". A 168px vinyl disc drawn with CSS
> radial gradients and groove rings, coral #FF8A5B rim, a small monogram in the
> middle, rotating slowly. Below it: track "Neon Dunes", artist "SAL7ONE · NIGHT
> DRIVE" in mono uppercase, a thin progress bar at 62% with 3:41 / -1:39, and a
> transport row with prev, a filled 58px play button, next and a heart. Footer:
> "78% · 2m 40s left". Everything inside a 20px-inset circle. Mockup only, no
> audio, no timers.

## Iterate

- "Use a blurred photo of the album cover behind the whole panel at 20% opacity."
- "Turn the progress line into a ring around the disc."
- "Add a queue strip of three upcoming track titles under the transport."

## Motion cycles

| animation | cycle | loops | what it marks                       |
| --------- | ----- | ----- | ----------------------------------- |
| `spin`    | 24s   | yes   | one full disc rotation while playing |

The cycle pauses when the centre button is pressed. 24s is deliberately slow: a
faster spin on a 1.75in disc reads as a loading spinner. The Studio marks the
cycle under the panel preview and Pause all freezes it on a frame.

## Constraints

- 466 x 466, no breakpoints, no scroll, no hover.
- Touch targets 44 x 44 px; the play button is the only accent-filled target.
- Nothing outside the safe circle; the disc rim is the widest element.
- Demo data only; never imply real audio or a real position.
