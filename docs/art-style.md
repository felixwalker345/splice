# Splice art style guide

The walkable rooms are pixel art. This guide is what keeps one room consistent with the
next. Sheets live in `assets/world/` and are drawn by `tools/art/`.

## Pixel size

- Every sheet is drawn at **1.5 art pixels per room pixel** (a tile is 24×24 art pixels; Felix chose this middle ground).
- Everything is drawn **natively at that size**. Never upscale old art, never mix
  pixel sizes in one picture.
- The renderer shows each art pixel as a whole number of device pixels.

## Palette and ramps

Only the 32 Endesga colours. Each material uses its own short ramp, dark to light,
and shadows lean purple while highlights lean gold:

| Material | Outline | Shadow | Base | Light | Highlight |
|---|---|---|---|---|---|
| Wood | plum | umber | leather | tan | sand |
| Floorboards | (seams) umber | — | leather | fawn | — |
| Plaster | — | tan | sand | — | white, sparingly |
| Metal | panel | slate | steel | mist | paper / white |
| Enamel (white goods) | steel | mist | paper | white | white |
| Glass | steel | paper | white | — | cyan tint |
| Green fabric, leaves | abyss | pine | moss | green | lemon, sparingly |
| Red fabric | plum | wine | red | coral | — |
| Skin | umber | fawn | blush | sand | — |
| Hair (brown) | plum | umber | leather | tan | sand |

## Light

- One light, from the **top left**. Lit edges on top and left, shade on the bottom
  and right, in every sprite.
- Shading follows the form (a cylinder shades along its side, a box per face). No
  pillow shading (light in the middle, dark all round).
- Room light is drawn in **steps**: two or three bands with a dithered edge, never a
  smooth gradient. Glows from screens and jars are the same, tinted.
- Each floor object has a **hand-shaped contact shadow** (a flat dithered oval at its
  feet), not a rectangle.

## Lines

- Outer outline in the darkest colour of the object's own ramp. Ink (#181425) only on
  the character, for readability, and on the very bottom edge where things meet the floor.
- No black lines inside an object: inner edges (drawers, doors, seams) use the ramp's
  shadow colour.
- No stray single pixels ("noise"). Texture is made of deliberate clusters of 2 to 6
  pixels.

## Angle and scale

- Top-down with fronts showing: every floor object shows its **top and its front** at
  the same angle (the top is about half the depth of the front for furniture).
  Wall objects are seen flat-on.
- Everything is sized against the character (16×32 room pixels, 24×48 art pixels):
  a bench top at waist height, a stool at knee height, an armchair wider than the
  character, a door a little taller.

## Floors and focus

- Floors are quiet: low contrast, few seams, no repeating dark dots.
- Contrast and saturation are saved for the things you can use.
