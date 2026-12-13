"""Fit approved SpriteCook sprites into the props sheet.

Run: python3 tools/art/spritecook.py && node tools/build-world-art.mjs

Sources are the full-size originals in assets/world/spritecook/ (credited in CREDITS.md).
Each is shrunk to the game's 24 px tiles (1.5 sheet px per room px), its alpha made hard,
and pasted into a row at the foot of props.png. props.json gets its atlas entry, in room px.
Code only fits and packs here; it draws nothing (docs/rules.md). These keep SpriteCook's own
colours (Felix chose a new look, 2026-12-13), so the palette test skips them.
"""
import json
import os

import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
WORLD = os.path.join(ROOT, 'assets', 'world')
SCALE = 1.5

ROW = 740          # room px: the first free row under the older sprites

# name: (atlas x in room px, width in room px, height in room px)
SPRITES = {
    'lodge': (0, 144, 126),
    'signpost': (144, 24, 42),
}


def fit(name, w, h):
    im = Image.open(os.path.join(WORLD, 'spritecook', name + '.png')).convert('RGBA')
    im = im.crop(im.getbbox()).resize((round(w * SCALE), round(h * SCALE)), Image.LANCZOS)
    a = np.array(im)
    a[..., 3] = np.where(a[..., 3] > 110, 255, 0)
    return Image.fromarray(a)


def main():
    sheet = Image.open(os.path.join(WORLD, 'props.png')).convert('RGBA')
    atlas = json.load(open(os.path.join(WORLD, 'props.json')))
    bottom = round((ROW + max(h for _, _, h in SPRITES.values())) * SCALE)
    if sheet.height < bottom:
        grown = Image.new('RGBA', (sheet.width, bottom))
        grown.paste(sheet, (0, 0))
        sheet = grown
    for name, (x, w, h) in SPRITES.items():
        box = (round(x * SCALE), round(ROW * SCALE), round((x + w) * SCALE), round((ROW + h) * SCALE))
        sheet.paste(Image.new('RGBA', (box[2] - box[0], box[3] - box[1])), box[:2])
        sheet.paste(fit(name, w, h), box[:2])
        atlas[name] = [x, ROW, w, h]
    sheet.save(os.path.join(WORLD, 'props.png'))
    with open(os.path.join(WORLD, 'props.json'), 'w') as f:
        json.dump(atlas, f, indent=1)


if __name__ == '__main__':
    main()
