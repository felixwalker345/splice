"""The player's bases (SpriteCook, sprites/player/, approved 2026-12-13 14:58).

One drawing per hair style, all on the same body, in marker colours: hair flat magenta, coat
flat cyan, skin warm tan. js/look-view.js recolours them to the player's look at load. This
scales each to 48 art px tall (32 room px, the cast's height) and writes
assets/world/base-<hair>.png. Run from the repo root: python3 tools/art/player_bases.py
"""
import os
import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
SRC = os.path.join(ROOT, 'assets', 'world', 'spritecook')
OUT = os.path.join(ROOT, 'assets', 'world')
HAIRS = ['short', 'long', 'curly', 'buzz', 'tails']
H = 48

for hair in HAIRS:
    im = Image.open(os.path.join(SRC, 'base-' + hair + '.png')).convert('RGBA')
    im = im.crop(im.getbbox())
    w = max(2, round(im.width * H / im.height))
    im = im.resize((w, H), Image.LANCZOS)
    a = np.array(im)
    a[..., 3] = np.where(a[..., 3] > 110, 255, 0)
    Image.fromarray(a).save(os.path.join(OUT, 'base-' + hair + '.png'))
