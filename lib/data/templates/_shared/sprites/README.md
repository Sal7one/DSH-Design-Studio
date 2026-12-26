# Sprite system

One SVG file per design, symbols only: `sprites/icons.svg`. A page references a
symbol by URL fragment, so a design ships one sprite sheet, not twenty files.

```html
<svg class="sprite"><use href="../sprites/icons.svg#sun"/></svg>
<svg class="sprite lg"><use href="../sprites/icons.svg#pause"/></svg>
```

`css/screen.css` owns the sizing and colour:

| class        | size | use for                          |
| ------------ | ---- | -------------------------------- |
| `.sprite.sm` | 16px | inline beside 10-11px text       |
| `.sprite`    | 20px | default icon in a row or a tile  |
| `.sprite.lg` | 28px | a button or a hero metric        |
| `.sprite.xl` | 40px | the one icon a screen is about   |

Colour is inherited: `fill: currentColor`. Set `color` on the parent and the
sprite follows. Never add a second fill colour inside a symbol — the panel draws
one colour at a time, and two-tone artwork cannot be recoloured by CSS.

## Rules for a 466 x 466 panel

- Draw icons in a 24 x 24 box. At 1:1 panel pixels, 20px is the practical floor;
  a 24px icon at 16px is already soft on this panel.
- Keep strokes >= 2px of the 24 grid. Hairlines disappear behind round glass.
- Prefer solid shapes over outlined ones. The AMOLED leaves no room for
  anti-aliased 1px detail.
- The eye symbols are the exception: they keep their own box (96x120 etc.)
  because they are the face, and they are meant to be 90-120px.

## Adding a symbol

1. Add a `<symbol id="name" viewBox="0 0 24 24">` inside `icons.svg`.
2. Keep geometry on the 24 grid; keep it monochrome.
3. Mention it in the design's `design_prompts_forcoders.md` so the coding agent
   knows the sheet exists and what the names mean.

## Firmware export

LVGL has no SVG renderer. The sheet is the design source:

- Icons: export each used symbol to PNG at 1x and 2x (`lv_img`), or draw them
  with LVGL primitives if the shape is simple.
- Eyes: they are shapes, not art — the firmware already draws them as rounded
  rectangles. Match the geometry in this sheet when you review the panel.

Do not ship the SVG sheet into the firmware binary; export what you use.
