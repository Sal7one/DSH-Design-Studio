# Menu tiles — prompt pack

## What it is

The hub screen for a small round panel: six tiles in a 2 x 3 grid, each with an
icon, a name and its current value, plus one wide accent action. Round glass means
a list is a bad idea — tiles keep every target inside the safe circle.

**Use it when:** the device has settings (brightness, volume, mode, clock, device
check) and you need a navigable hub without scrolling.

## Palette (css/token.css)

| token      | value   | use                                |
| ---------- | ------- | ---------------------------------- |
| `--accent` | #B79CFF | icons, selected tile, the wide CTA |
| `--panel`  | #1E1B33 | tile bodies                        |
| `--border` | #332C55 | tile outlines                      |
| `--text`   | #ECEEF4 | tile names                         |
| `--muted`  | #918BA8 | values, footer                     |

The accent-filled wide button is the only solid colour on the screen. Keep it that
way; two filled actions make a menu look like a store page.

## Layout

- centred bar: title + item count
- grid: 2 columns of 152px tiles, 10px gap, 62px tall
- each tile: 24px sprite (spans both rows), name (13px/600), value (11px mono)
- selected tile: 1px accent ring + a soft 18px glow, never a fill
- wide action: 210px minimum, 48px tall, accent fill, dark label
- footer: one gesture hint

## Sprites

`sprites/icons.svg` — `sun`, `volume`, `smile`, `clock`, `gear`, `battery`.
`chevron` is for a "more" tile; `alert` for a fault tile.

## Touch

- Every tile is at least 62 x 152 px; the wide button is 48px tall.
- No hover-only affordances in the firmware; the mockup may brighten on hover.
- A tap highlights the tile; opening the next screen is the firmware's job.

## Copy-paste prompt

> Design a settings hub for a 466 x 466 round AMOLED panel, black background. A
> centred top bar with "SETTINGS · 6 items". A 2 x 3 grid of 152 x 62 px tiles,
> each with a 24px violet (#B79CFF) icon, a 13px name and an 11px mono value:
> Light 60%, Sound 20%, Mood calm, Clock 09:41, Device check, Power 78%. One wide
> filled violet button "Back to the face" at the bottom. Selected tile gets a 1px
> accent ring, not a fill. Everything inside a 20px-inset circle. Mockup only, no
> settings logic.

## Iterate

- "Add a second page for the Device tile using the same tile language."
- "Turn the grid into two rows of three with wider tiles."
- "Use a 4px accent bar on the left edge of each tile instead of an icon."

## Motion cycles

None. A menu must be still: the selected tile gets a ring and a soft glow, not a
pulse. Any transition you add is under 150ms and one-shot, and the Studio's motion
marker should show "none running" while the menu is idle.

## Constraints

- 466 x 466, no breakpoints, no scroll, no hover in the firmware.
- Touch targets 44 x 44 px minimum; tiles are well above it.
- Nothing outside the safe circle.
- Demo data only; a menu that pretends to change settings is a mockup, not a bug.
