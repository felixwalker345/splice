"""Fit approved SpriteCook sprites into the props sheet.

Run: python3 tools/art/spritecook.py && node tools/build-world-art.mjs

Sources are the full-size originals in assets/world/spritecook/ (credited in CREDITS.md).
Each is shrunk to the game's 24 px tiles (1.5 sheet px per room px), its alpha made hard,
and pasted into a row at the foot of props.png. props.json gets its atlas entry, in room px.
Code only fits and packs here; it draws nothing (docs/rules.md). These keep SpriteCook's own
colours (Felix chose a new look, 2026-12-13), so the palette test skips them.
"""
import json
import math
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
    'dininghall': (0, ROW + 544, 352, 138),
    'arch': (0, ROW + 682, 129, 127),
    'range': (130, ROW + 682, 56, 183),
    'library': (190, ROW + 682, 139, 139),
    'punt': (0, ROW + 866, 174, 35),
    'wall': (180, ROW + 866, 80, 82, 119),   # tileable: the left 119 source px, five tiles
    # batch 5 came already drawn at the lodge's pixel size: 1:1 with their sources, rounded to
    # even room px so each lands on whole sheet pixels
    'statue': (0, ROW + 948, 22, 60),
    'campusbench': (22, ROW + 948, 44, 24),
    'lamppost': (66, ROW + 948, 16, 68),     # replaces the older v4 lamppost everywhere
    'busstop': (82, ROW + 948, 50, 48),      # replaces the older v4 bus stop
    'noticeboard': (132, ROW + 948, 46, 42),
    # the lab (batch 6): bench.png is two benches side by side, the second mirrored
    'bench': (0, ROW + 1018, 104, 32),
    'scope': (170, ROW + 1018, 10, 18),
    'incubator': (104, ROW + 1018, 22, 36),
    'shelf': (126, ROW + 1018, 26, 52),
    'culturetank': (152, ROW + 1018, 18, 42),
    # batch 7: the lab building, the gardens, the trees, the stand and the bridge
    'labhouse': (0, ROW + 1070, 258, 140),
    'oak': (258, ROW + 1070, 82, 84),
    'greenhouse': (0, ROW + 1210, 138, 126),
    'willow': (138, ROW + 1210, 76, 78),
    'booth': (214, ROW + 1210, 56, 52),
    'shed': (270, ROW + 1210, 52, 48),
    'pond': (0, ROW + 1336, 64, 58),
    'glowstones': (64, ROW + 1336, 68, 56),
    'bridge': (132, ROW + 1336, 32, 80),
    'appletree': (164, ROW + 1336, 58, 64),
    'fountain': (222, ROW + 1336, 50, 54),
    'observatory': (272, ROW + 1336, 60, 100),
    # batch 8: the lab room's own furniture (lab-*, so the other rooms keep theirs for now)
    'lab-till': (0, ROW + 1436, 60, 30),
    'lab-sink': (60, ROW + 1436, 30, 28),
    'lab-gel': (90, ROW + 1436, 26, 30),
    'lab-tv': (116, ROW + 1436, 34, 34),
    'lab-armchair': (150, ROW + 1436, 26, 30),
    'lab-lamp': (176, ROW + 1436, 14, 46),
    'lab-plant-tall': (190, ROW + 1436, 18, 34),
    'lab-plant-small': (208, ROW + 1436, 16, 16),
    'lab-bin': (224, ROW + 1436, 10, 12),
    'lab-stool': (234, ROW + 1436, 10, 16),
    'lab-radio': (244, ROW + 1436, 12, 10),
    'lab-window': (256, ROW + 1436, 32, 54),
    'lab-rug': (0, ROW + 1490, 110, 62),
    'lab-wall-frames': (112, ROW + 1490, 12, 32),
    'lab-wall-coat': (124, ROW + 1490, 16, 28),
    'lab-wall-map': (140, ROW + 1490, 44, 32),
    'lab-wall-clock': (184, ROW + 1490, 14, 16),
    'lab-wall-poster': (198, ROW + 1490, 16, 24),
    'lab-wall-whiteboard': (214, ROW + 1490, 48, 28),
    'lab-wall-noticeboard': (262, ROW + 1490, 32, 28),
    # the cast (people/, approved 14:41): front-facing idles at native size; Pellet is the cat
    'npc-ode': (0, ROW + 1554, 18, 32),
    'npc-vance': (18, ROW + 1554, 16, 32),
    'npc-priya': (34, ROW + 1554, 16, 32),
    'npc-morag': (50, ROW + 1554, 18, 32),
    'npc-agnes': (68, ROW + 1554, 20, 32),
    'npc-iain': (88, ROW + 1554, 18, 30),
    'npc-lorna': (106, ROW + 1554, 16, 30),
    'npc-coll': (122, ROW + 1554, 18, 32),
    'npc-bex': (140, ROW + 1554, 18, 32),
    'npc-sandy': (158, ROW + 1554, 18, 32),
    'npc-eilidh': (176, ROW + 1554, 16, 32),
    'npc-rab': (192, ROW + 1554, 16, 32),
    'npc-pellet': (208, ROW + 1554, 12, 16),
    # doors (doors/, approved 14:49): the corridor's doors and the doormat in a front wall
    'door': (220, ROW + 1554, 32, 48),
    'doorshut': (252, ROW + 1554, 32, 48),
    'doormat': (284, ROW + 1554, 30, 16),
    # batch 11 (approved 14:56): the wider ivory tower, and the rooms' last old pieces
    'tower': (0, ROW + 1840, 134, 182),   # its own row: the interiors' rows were packed over its old spot
    'kettle': (134, ROW + 1604, 10, 10),
    'desk': (144, ROW + 1604, 32, 18),
    'plaque': (176, ROW + 1604, 12, 16),
    'freezer': (188, ROW + 1604, 20, 32),
    'boxes': (208, ROW + 1604, 10, 16),
    'chalkboard': (218, ROW + 1604, 48, 26),
    'lectern': (266, ROW + 1604, 16, 30),
    'books': (282, ROW + 1604, 32, 30),
    'globe': (314, ROW + 1604, 12, 32),
    'bigdesk': (326, ROW + 1604, 48, 30),
    'allotments': (134, ROW + 1636, 48, 24),
    'market': (182, ROW + 1636, 48, 32),
    # the pet that follows you: the cast's cat (Pellet's drawing) and the dog, at pet size
    'pet-cat': (230, ROW + 1636, 12, 16),
    'pet-dog': (242, ROW + 1636, 12, 18),
    # the side ranges' porch (doors/, 15:21): as drawn for the west range, mirrored for the east
    'range-porch': (254, ROW + 1636, 24, 38),
    'range-porch-m': (278, ROW + 1636, 24, 38),
    # the building interiors (interiors/, sprites thread 15:30)
    'lodge-pigeonholes': (0, ROW + 1680, 56, 32),
    'lodge-keyrack': (56, ROW + 1680, 32, 30),
    'library-readingtable': (88, ROW + 1680, 64, 30),
    'library-catalogue': (152, ROW + 1680, 32, 30),
    'chapel-altar': (184, ROW + 1680, 44, 48),
    'chapel-pew': (228, ROW + 1680, 48, 28),
    'hall-hightable': (276, ROW + 1680, 80, 32),
    'hall-refectory': (356, ROW + 1680, 28, 48),
    'hall-founder': (0, ROW + 1728, 26, 32),
    'buttery-counter': (26, ROW + 1728, 104, 32),
    'buttery-shelf': (130, ROW + 1728, 46, 32),
    'buttery-cafetable': (176, ROW + 1728, 48, 28),
    'tower-stair': (224, ROW + 1728, 40, 64),
    'tower-portrait-student': (264, ROW + 1728, 26, 32),
    'tower-portrait-postdoc': (290, ROW + 1728, 24, 32),
    'tower-portrait-lecturer': (314, ROW + 1728, 26, 32),
    'tower-portrait-professor': (340, ROW + 1728, 26, 32),
    'room-bed': (366, ROW + 1728, 32, 48),
    'room-wardrobe': (0, ROW + 1792, 30, 48),
    'common-fireplace': (30, ROW + 1792, 54, 48),
    'common-sofa': (84, ROW + 1792, 64, 32),
    'common-coffeetable': (148, ROW + 1792, 30, 16),
    'common-cardtable': (178, ROW + 1792, 48, 26),
    # the third pet, the axolotl (pets/, 15:45), at the cat's scale
    'pet-axolotl': (226, ROW + 1792, 16, 16),
    # the late shop (sprites/late-game/, 17:52): pieces sold only to a Head of Department or a Dean
    'deco-orrery': (242, ROW + 1792, 15, 24),
    'deco-portrait-oils': (257, ROW + 1792, 18, 25),
    'deco-gown-stand': (275, ROW + 1792, 14, 34),
    # bench work (benchwork/, 20:31): the cold room's 42 degree water bath, a sink's size
    'waterbath': (289, ROW + 1792, 30, 30),
    # the shop's older decorations, redrawn (deco/, 2026-12-13 evening): kept to their own proportions
    'deco-plant-spider': (0, ROW + 2030, 18, 18),
    'deco-plant-cactus': (18, ROW + 2030, 10, 16),
    'deco-mug': (28, ROW + 2030, 8, 10),
    'deco-lamp-desk': (36, ROW + 2030, 12, 16),
    'deco-lamp-lava': (48, ROW + 2030, 8, 24),
    'deco-meteorite': (56, ROW + 2030, 14, 16),
    'deco-poster-palette': (70, ROW + 2030, 14, 24),
    'deco-poster-cell': (84, ROW + 2030, 12, 22),
    'deco-poster-creature': (96, ROW + 2030, 12, 22),
    'deco-photo-ode': (108, ROW + 2030, 14, 24),
    'deco-trophy-wall': (122, ROW + 2030, 30, 30),
    'deco-lamp-neon': (152, ROW + 2030, 32, 6),
    'deco-rug': (184, ROW + 2030, 48, 28),
    # the bursary in the ivory tower (2026-12-13 evening): the grants office moved out of the corridor
    'grants-desk': (232, ROW + 2030, 48, 30),
    'grants-safe': (280, ROW + 2030, 16, 22),
    'npc-bursar': (296, ROW + 2030, 16, 32),
    # the chapel's candles and organ
    'chapel-candles': (312, ROW + 2030, 14, 32),
    'chapel-organ': (326, ROW + 2030, 26, 38),
}


def fit(name, w, h, crop=None):
    im = Image.open(os.path.join(WORLD, 'spritecook', name + '.png')).convert('RGBA')
    im = im.crop(im.getbbox())
    if crop:
        im = im.crop((0, 0, crop, im.height))
    im = im.resize((round(w * SCALE), round(h * SCALE)), Image.LANCZOS)
    a = np.array(im)
    a[..., 3] = np.where(a[..., 3] > 110, 255, 0)
    return Image.fromarray(a)


def overlaps():
    """Two sprites packed over each other would draw as one mess: refuse to pack."""
    items = list(SPRITES.items())
    for i, (a, (ax, ay, aw, ah, *_)) in enumerate(items):
        for b, (bx, by, bw, bh, *_) in items[i + 1:]:
            if ax < bx + bw and bx < ax + aw and ay < by + bh and by < ay + ah:
                raise SystemExit('atlas overlap: %s and %s' % (a, b))


def main():
    overlaps()
    sheet = Image.open(os.path.join(WORLD, 'props.png')).convert('RGBA')
    atlas = json.load(open(os.path.join(WORLD, 'props.json')))
    bottom = math.ceil(max(v[1] + v[3] for v in SPRITES.values()) * SCALE)
    right = math.ceil(max(v[0] + v[2] for v in SPRITES.values()) * SCALE)
    if sheet.height < bottom or sheet.width < right:
        grown = Image.new('RGBA', (max(sheet.width, right), max(sheet.height, bottom)))
        grown.paste(sheet, (0, 0))
        sheet = grown
    for name, (x, y, w, h, *crop) in SPRITES.items():
        box = (round(x * SCALE), round(y * SCALE), round((x + w) * SCALE), round((y + h) * SCALE))
        old = atlas.get(name)
        if old and old != [x, y, w, h]:     # an older drawing this replaces: clear it off the sheet
            ob = [round(v * SCALE) for v in (old[0], old[1], old[0] + old[2], old[1] + old[3])]
            sheet.paste(Image.new('RGBA', (ob[2] - ob[0], ob[3] - ob[1])), ob[:2])
        sheet.paste(Image.new('RGBA', (box[2] - box[0], box[3] - box[1])), box[:2])
        sheet.paste(fit(name, w, h, *crop), box[:2])
        atlas[name] = [x, y, w, h]
    sheet.save(os.path.join(WORLD, 'props.png'))
    with open(os.path.join(WORLD, 'props.json'), 'w') as f:
        json.dump(atlas, f, indent=1)


if __name__ == '__main__':
    main()
