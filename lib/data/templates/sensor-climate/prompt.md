# Sensor climate — prompt pack

## What it is

A readout for a round panel when the device has a climate sensor: two ring gauges
(temperature, humidity) and three small readings (power, motion, mic). No charts,
no axes, no scrolling — the panel is 466 px wide and read at arm's length.

**Use it when:** the board carries a DHT22, BME280, SHT3x or similar and the job
is "show me the room", or when you want a dashboard archetype that stays calm.

## Palette (css/token.css)

| token      | value   | use                              |
| ---------- | ------- | -------------------------------- |
| `--accent` | #7BE0B0 | gauge arc, sensor glyphs         |
| `--panel`  | #142C28 | metric row bodies                |
| `--border` | #265046 | gauge track, metric outlines     |
| `--text`   | #ECEEF4 | the numbers                      |
| `--muted`  | #7E9C94 | labels, footer                   |

Swap `--accent` per sensor (amber for power, ice for air quality) but keep one.

## Layout

- centred bar: title + unit pill (°C / °F)
- two 118px ring gauges, 26px apart, each with a glyph, the value and a 9px label
- metric row: three 92px pills with glyph, value and label
- footer: provenance line (`sample reading · demo data`)

## Ring gauges

`stroke-dasharray` on a 120-viewBox circle, r=52 (circumference 327):

| percent | dash  | example        |
| ------- | ----- | -------------- |
| 58%     | 190   | humidity       |
| 68%     | 222   | temperature    |
| 84%     | 275   | battery        |

Write the pair as `stroke-dasharray="222 327"`. Rotate the svg -90deg so the arc
starts at the top. Round the cap; the track is the same circle at 55% opacity.

## Sprites

`sprites/icons.svg` — `thermometer`, `droplet`, `battery`, `pulse`, `mic`.
`wind` fits a pressure or air-quality gauge.

## Honest data

Every number in this template is demo data and the footer says so. When you
implement it, keep that honesty: show `--` or `reading…` until the sensor answers,
and never invent a value to fill the ring.

## Copy-paste prompt

> Design a climate readout for a 466 x 466 round AMOLED panel, black background.
> Two 118px ring gauges side by side: temperature 24.6° with a thermometer glyph,
> humidity 58° with a droplet glyph. Each ring is an 8px mint (#7BE0B0) arc on a
> #265046 track, starting at 12 o'clock, with the value inside at 30px weight 300.
> Below, a row of three compact pills: battery 3.94 V, motion "still", mic 0.012,
> each with a 16px icon. A unit pill °C/°F top centre and a "sample reading · demo
> data" footer. Everything inside a 20px-inset circle. Mockup only.

## Iterate

- "Add a third ring for CO₂ and let the gauges sit smaller at 100px."
- "Turn the metric row into a horizontal sparkline of the last hour."
- "Make the temperature ring amber when it passes 28°."

## Motion cycles

None by design. A sensor readout that animates implies live data and draws the eye
away from the numbers; the gauges are static and the only change is a new value.
If you add a pulse on a threshold crossing, keep it a one-shot under 250ms and
mark it here instead of looping.

## Constraints

- 466 x 466, no breakpoints, no scroll, no hover.
- Nothing outside the safe circle; touch targets 44 x 44 px.
- Labels are 9-11px mono; the values are the only big type.
- Demo data only; never invent a live reading.
