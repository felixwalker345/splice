# Credits

Every asset in this repository, with its source, author, and licence. Nothing generated
by an image model is used anywhere, and nothing is included whose licence could not be
read in full.

## Part glyphs

**SBOL Visual**, from the SBOL developers.
Source: <https://github.com/SynBioDex/SBOL-visual>, at commit
`f6b2f53a22105c768d376ecf68d67cc7f4516115`.

Files used, all from `Glyphs/SequenceFeatures/`:

| Source file | Used as |
|---|---|
| `promoter/promoter.svg` | `assets/glyphs/promoter.svg` |
| `ribosome-entry-site/ribosome-entry-site.svg` | `assets/glyphs/rbs.svg` |
| `cds/cds.svg` | `assets/glyphs/cds.svg` |
| `terminator/terminator.svg` | `assets/glyphs/terminator.svg` |

### Licence, read in full from `LICENSE.html` in that repository

The licence is in two parts, and the distinction matters:

> Except as noted below, this work is licensed under a Creative Commons Attribution 4.0
> International License.
>
> Exception: to the extent possible under law, the SBOL developers have waived all
> copyright and related or neighboring rights to SBOL Visual glyphs. This work is
> published from: United States.

So the repository as a whole is CC BY 4.0, and **the glyphs specifically carry a CC0
waiver**. Only glyphs are used here, so only the CC0 exception applies. No specification
text, PDF, or other material from that repository is included. The attribution above is
given regardless, because it costs nothing and tells a reader where the shapes come from.

### What was changed

The shapes are exactly as published. No outline was redrawn and no path data was edited.
Two things were done to each glyph:

1. **Alignment.** Each glyph was shifted vertically so its backbone sits at a common
   position. The offsets were taken from the backbone guide line in each glyph's own
   `*-specification.svg`, not judged by eye:

   | Glyph | Backbone guide y | Shift applied |
   |---|---|---|
   | promoter | 41.179821 | +3.820179 |
   | ribosome entry site | 33.914 | +11.086 |
   | CDS | 22.499997 | +22.500003 |
   | terminator | 36.685499 | +8.314501 |

   The guide line meets the outer edge of the 3 unit stroke, which is why it sits a
   little below the path itself.

2. **Colour.** Stroke is set to `currentColor` so the page can colour each glyph by part
   type: promoters gold, ribosome entry sites cyan, genes green, terminators coral. Each
   file also carries a `color` attribute, so opening one on its own shows the right
   colour.

## Sprites

**RNA polymerase, ribosome, and protein particle**: hand authored for this project, as
SVG rects on a 16 by 16 integer grid. In `assets/ui/`. No open pack covers molecular
biology at sprite scale, so these three are drawn rather than sourced. Released under
the same terms as the rest of this repository.

**Creatures and the petri dish**: drawn in code, pixel by pixel, by
`js/creature-view.js`, from the palette colours and a 4 by 4 Bayer dither. No image
files are used and none were generated. Released under the same terms as the rest of
this repository.

## Palette

**Endesga 32**, by Endesga. Source: <https://lospec.com/palette-list/endesga-32>.
Lospec records the palette as free to use. All thirty two colours are used. They are
declared once in the `:root` block of `css/splice.css` and once in `js/pixelart.js`,
and `test/pixelart.test.mjs` checks that the stylesheet uses no other colour and that
everything the pixel art layer draws comes from that list.

The first version used eight of the thirty two. The pixel art redesign (cool dark stone
and cytoplasm lit by warm glowing light) needs ramps, dark to light, for stone, teal
shadow, firelight, glow green, red and cyan, and eight colours cannot make a ramp of
more than two or three steps. Taking the rest of the same palette keeps the single
source of truth and the existing credit, and adds no new licence.

The eight original names and values are unchanged: `--ink #181425`, `--panel #262b44`,
`--slate #3a4466`, `--paper #c0cbdc`, `--gold #feae34`, `--cyan #2ce8f5`,
`--green #63c74d`, `--coral #f6757a`.

## Pixel art

Everything pixel art in the interface, the backdrop, the title card, the cell view,
the panel textures and stone frames, the part glows and the particle effects, is drawn
by code in `js/pixelart.js`, a pixel at a time, from the palette above. There are no
image files for any of it. It is original to this project and carries the same terms as
the rest of the repository. The reference that set the mood was a picture Felix shared;
nothing was copied or traced from it, and no image model was used.

## Fonts

**Pixelify Sans**, by Stefie Justprince. Copyright 2021 The Pixelify Sans Project
Authors (<https://github.com/eifetx/Pixelify-Sans>). Used for reading text.

**Silkscreen**, by Jason Kottke. Copyright 2001 The Silkscreen Project Authors
(<https://github.com/googlefonts/silkscreen>). Used for headings, buttons and the
wordmark.

Both are licensed under the **SIL Open Font License, Version 1.1**, read in full; the
licence text for each is in `assets/fonts/` beside the font files, as the licence
requires. The files are the Latin subsets as packaged by Fontsource from Google Fonts,
fetched from the npm registry (`@fontsource/pixelify-sans@5.3.1`,
`@fontsource/silkscreen@5.3.1`), and are unmodified:

| File | Font |
|---|---|
| `assets/fonts/pixelify-sans-latin-400-normal.woff2` | Pixelify Sans, regular |
| `assets/fonts/pixelify-sans-latin-600-normal.woff2` | Pixelify Sans, semibold |
| `assets/fonts/silkscreen-latin-400-normal.woff2` | Silkscreen, regular |
| `assets/fonts/OFL-pixelify-sans.txt` | its licence |
| `assets/fonts/OFL-silkscreen.txt` | its licence |

## Asset licences that could not be read, and what was done instead

Three assets named in the brief could not be obtained in the environment this was built
in. Rather than ship an asset whose licence could not be read, or commit a file that was
never fetched, each was replaced with something written for this project. Every one is a
drop-in, and the notes below say exactly how to restore the intended asset.

### Interface chrome: Kenney Pixel UI Pack, not obtained

`kenney.nl` returned HTTP 403 to every scripted request made from this environment. The
403 came from that site's own server, not from a local network restriction. The pack is
CC0, and this is purely a fetching problem, not a licensing one.

**Instead:** all panels, buttons, bevels, the experience bar, and the padlock markers are
built in CSS, using hard-edged `box-shadow` insets with a light top edge and a dark
bottom edge. No raster tiles are used, so `assets/ui/` holds only the three hand drawn
sprites. This was not a downgrade in look, and it removed a dependency, but it is not
what the brief asked for and is recorded here as a substitution rather than a decision.

### Sound: Kenney Interface Sounds and Kenney Digital Audio, not obtained

Blocked the same way, by the same 403.

**Instead:** `js/audio.js` builds its sounds with the Web Audio API, as square waves with
hard gain envelopes. There are five: part placed, button pressed, part removed, error,
and a four note success fanfare. Square waves suit a pixel art arcade look, and nothing
needs to be downloaded or licensed. `assets/sfx/` therefore holds no audio files.

### Background music: generated, not a track on disk

No free-to-use track could be fetched or its licence read in the environment this was
built in, the same wall the sound packs above hit. Rather than name a track that could
not be verified, the background music is **composed in the browser by `js/audio.js`**.
It is not a loop. A small composer writes a whole song at a time, two to three
minutes long, then writes a different one: each song has its own key, mode, tempo,
swing, and instrument sounds (pulse, square, triangle, and filtered saw waves, plus
noise drums), and a form such as intro, verse, chorus, verse, chorus, bridge, chorus,
outro. Verses, choruses, and bridges each get their own chords, melody, bass line,
arpeggio, and groove; a returning section is varied, and the last chorus usually lifts
a whole step. `test/music.test.mjs` holds it to that: almost every bar in a song is
different, and no four bar stretch comes round more than twice. It is original to this
project, so it carries the same terms as the rest of the repository and needs no
licence and no download. It has its own toggle, separate from the effects, and is off
until asked for. `assets/sfx/` still holds no audio files.

The music now changes with the scene and the chapter, and some songs are written after
the Great Highland bagpipe, with a chanter over drones. The signature theme heard on the
title screen and quoted elsewhere, and the cues that answer events in the game, are
original to this project too, written for it note by note in `js/audio.js`. No existing
tune is quoted or arranged. The chanter and drone sounds are built from plain waves in the
browser, not recorded.

### Font: monogram by datagoblin, not bundled

The font's page at <https://datagoblin.itch.io/monogram> states its licence as **Creative
Commons Zero v1.0 Universal**. The TTF could not be downloaded in the environment this
was built in. Pixelify Sans and Silkscreen, above, now give the pixel look, so monogram
is no longer needed. It is not declared any more.

## Summary of licence checks

| Asset | Licence | Verified | In this repository |
|---|---|---|---|
| SBOL Visual glyphs | CC0, by explicit exception in a CC BY 4.0 repository | Yes, read in full from `LICENSE.html` | Yes |
| Endesga 32 palette | Free to use, per Lospec | Yes, read from the palette page | Yes, all 32 hex values |
| monogram font | CC0 | Yes, read from the font's page | No, could not download, and no longer used |
| Pixelify Sans font | SIL OFL 1.1 | Yes, read in full, included | Yes |
| Silkscreen font | SIL OFL 1.1 | Yes, read in full, included | Yes |
| Pixel art, title card, effects | Same terms as this repository | Drawn by code for this project | Yes |
| Kenney Pixel UI Pack | CC0 | Not read, site returned 403 | No |
| Kenney Interface Sounds | CC0 | Not read, site returned 403 | No |
| Kenney Digital Audio | CC0 | Not read, site returned 403 | No |
| Sprites, sounds, and music | Same terms as this repository | Written for this project | Yes |
