"""The player's walk frames (SpriteCook character animations, 2026-12-13 evening).

For each hair style SpriteCook animated the drawn base walking down, up and left, 8 frames
each, still in the marker colours (hair magenta, coat cyan, skin tan), so js/look-view.js
recolours them exactly like the standing base. This only fits and packs: it scales every
frame by the same amount so the figure stands 48 art px tall (as the base does), keeps the
feet on the bottom of the cell, mirrors the left walk for the right one, and writes
assets/world/walk-<hair>.png with rows down, up, left, right and 8 columns.
Run from the repo root: python3 tools/art/player_walk.py
"""
import os
import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
SRC = os.path.join(ROOT, 'assets', 'world', 'spritecook', 'walk')
OUT = os.path.join(ROOT, 'assets', 'world')
HAIRS = ['short', 'long', 'curly', 'buzz', 'tails']
FRAMES, H, CELL = 8, 48, 52


def frames(hair, way):
    sheet = Image.open(os.path.join(SRC, hair + '-' + way + '.png')).convert('RGBA')
    f = sheet.height
    return [sheet.crop((i * f, 0, (i + 1) * f, f)) for i in range(FRAMES)]


for hair in HAIRS:
    rows = {w: frames(hair, w) for w in ('down', 'up', 'left')}
    rows['right'] = [im.transpose(Image.FLIP_LEFT_RIGHT) for im in rows['left']]
    # one scale for the whole set: the tallest standing figure in the walk down is H px
    tall = max(im.getbbox()[3] - im.getbbox()[1] for im in rows['down'])
    k = H / tall
    out = Image.new('RGBA', (CELL * FRAMES, CELL * 4))
    for r, way in enumerate(('down', 'up', 'left', 'right')):
        for c, im in enumerate(rows[way]):
            s = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
            a = np.array(s)
            a[..., 3] = np.where(a[..., 3] > 110, 255, 0)
            s = Image.fromarray(a)
            box = s.getbbox()
            bottom = box[3] if box else s.height
            out.paste(s, (c * CELL + (CELL - s.width) // 2, r * CELL + CELL - bottom), s)
    out.save(os.path.join(OUT, 'walk-' + hair + '.png'))
    print(hair, round(k, 3))
