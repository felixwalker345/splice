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

# name: (atlas x, atlas y, width, height), all in room px. Buildings keep the lodge's pixel
# size: 144/214 room px per source px (the lodge is 214 px wide at source, 9 tiles in game).
SPRITES = {
    'lodge': (0, ROW, 144, 126),
    'signpost': (144, ROW, 24, 42),
    'chapel': (0, ROW + 126, 122, 138),
    'buttery': (0, ROW + 264, 172, 94),
    'boathouse': (0, ROW + 358, 138, 128),
    'tower': (140, ROW + 358, 42, 184),
    'dininghall': (0, ROW + 544, 352, 138),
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
    bottom = round(max(y + h for _, y, _, h in SPRITES.values()) * SCALE)
    right = round(max(x + w for x, _, w, _ in SPRITES.values()) * SCALE)
    if sheet.height < bottom or sheet.width < right:
        grown = Image.new('RGBA', (max(sheet.width, right), max(sheet.height, bottom)))
        grown.paste(sheet, (0, 0))
        sheet = grown
    for name, (x, y, w, h) in SPRITES.items():
        box = (round(x * SCALE), round(y * SCALE), round((x + w) * SCALE), round((y + h) * SCALE))
        sheet.paste(Image.new('RGBA', (box[2] - box[0], box[3] - box[1])), box[:2])
        sheet.paste(fit(name, w, h), box[:2])
        atlas[name] = [x, y, w, h]
    sheet.save(os.path.join(WORLD, 'props.png'))
    with open(os.path.join(WORLD, 'props.json'), 'w') as f:
        json.dump(atlas, f, indent=1)


if __name__ == '__main__':
    main()
