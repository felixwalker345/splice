"""
Step four: the richer standard (docs/art-style.md, "v4"). Drawn in Endesga 64, which
gives every material a six or seven step ramp that bends in hue as it darkens (greens
go blue in shadow and yellow in light, woods go plum in shadow and peach in light).

The campus ground is no longer stamped from a few repeating tiles. It is painted once
as a whole picture (assets/world/ground-campus.png) from the campus tile map:
  - grass in broad patches of three tones, so the lawn has light and shade across it,
    with tufts in clumps, clover, pebbles and the odd flower scattered by a seeded hash;
  - the path as hand-laid flagstones of varied size and tone, with mortar, worn edges
    and moss in the cracks, and grass blades leaning over its borders;
  - the hedge as massed leaf clusters, dark at the root and lit on top;
  - the pond with a wet muddy margin, stones round the shore and light on the water;
  - flower beds as clusters of blooms on leaves.
Everything is seeded, so the picture is the same on every build.
"""
import math, json, os
from PIL import Image

E64 = ['ff0040', '131313', '1b1b1b', '272727', '3d3d3d', '5d5d5d', '858585', 'b4b4b4', 'ffffff', 'c7cfdd', '92a1b9',
       '657392', '424c6e', '2a2f4e', '1a1932', '0e071b', '1c121c', '391f21', '5d2c28', '8a4836', 'bf6f4a', 'e69c69',
       'f6ca9f', 'f9e6cf', 'edab50', 'e07438', 'c64524', '8e251d', 'ff5000', 'ed7614', 'ffa214', 'ffc825', 'ffeb57',
       'd3fc7e', '99e65f', '5ac54f', '33984b', '1e6f50', '134c4c', '0c2e44', '00396d', '0069aa', '0098dc', '00cdf9',
       '0cf1ff', '94fdff', 'fdd2ed', 'f389f5', 'db3ffd', '7a09fa', '3003d9', '0c0293', '03193f', '3b1443', '622461',
       '93388f', 'ca52c9', 'c85086', 'f68187', 'f5555d', 'ea323c', 'c42430', '891e2b', '571c27']

def rgb(h): return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 255)

# ramps, dark to light
LEAF = ['0c2e44', '134c4c', '1e6f50', '33984b', '5ac54f', '99e65f', 'd3fc7e']
WOOD = ['1c121c', '391f21', '5d2c28', '8a4836', 'bf6f4a', 'e69c69', 'f6ca9f']
STONE = ['1a1932', '2a2f4e', '424c6e', '657392', '92a1b9', 'c7cfdd', 'ffffff']
WATER = ['03193f', '00396d', '0069aa', '0098dc', '00cdf9', '94fdff', 'ffffff']
for k in LEAF + WOOD + STONE + WATER: assert k in E64, k

T = 24  # art pixels a tile

def h32(*a):
    """A small integer hash, so scatter is seeded and stable."""
    h = 2166136261
    for v in a:
        h ^= (v & 0xffffffff); h = (h * 16777619) & 0xffffffff
        h ^= h >> 13
    return h

def noise(x, y, scale, seed):
    """Smooth value noise in 0..1."""
    gx, gy = x / scale, y / scale
    x0, y0 = math.floor(gx), math.floor(gy)
    fx, fy = gx - x0, gy - y0
    fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    def v(i, j): return (h32(i, j, seed) & 1023) / 1023
    a = v(x0, y0) * (1 - fx) + v(x0 + 1, y0) * fx
    b = v(x0, y0 + 1) * (1 - fx) + v(x0 + 1, y0 + 1) * fx
    return a * (1 - fy) + b * fy

class Canvas:
    def __init__(self, w, h):
        self.img = Image.new('RGBA', (w, h), (0, 0, 0, 0)); self.w, self.h = w, h
        self.pix = self.img.load()
    def px(self, x, y, k):
        if 0 <= x < self.w and 0 <= y < self.h: self.pix[x, y] = rgb(k)
    def get(self, x, y): return self.pix[x, y]

BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]

def ground_campus(tiles):
    W, H = len(tiles[0]) * T, len(tiles) * T
    c = Canvas(W, H)
    def ch(tx, ty):
        if 0 <= ty < len(tiles) and 0 <= tx < len(tiles[0]): return tiles[ty][tx]
        return 'T'
    def kind(x, y):
        k = ch(x // T, y // T)
        return 'grass' if k in '.,' else {'=': 'path', 'T': 'hedge', '~': 'water'}[k]

    # 1. grass: broad patches of three tones; the edges between them are jittered a
    #    pixel or two by fine noise, not dithered, so patches read as clean shapes
    for y in range(H):
        for x in range(W):
            n = noise(x, y, 64, 1) * 0.75 + noise(x, y, 19, 2) * 0.25 + (noise(x, y, 3, 9) - 0.5) * 0.06
            c.px(x, y, LEAF[2] if n < 0.22 else LEAF[3] if n < 0.74 else LEAF[4])

    # 2. tufts in clumps: where a clump noise is high, blades in light and dark pairs
    for ty in range(len(tiles)):
        for tx in range(len(tiles[0])):
            if ch(tx, ty) not in '.,': continue
            for i in range(9):
                hh = h32(tx, ty, i, 7)
                x, y = tx * T + hh % T, ty * T + (hh >> 8) % T
                if noise(x, y, 15, 3) < 0.55 and i > 2: continue
                base = c.get(x, y)
                dark = LEAF[1] if base == rgb(LEAF[2]) else LEAF[2]
                light = LEAF[5] if base != rgb(LEAF[2]) else LEAF[4]
                hgt = 2 + (hh >> 16) % 3
                for j in range(hgt):
                    c.px(x, y - j, light if j > 0 else dark)
                c.px(x - 1, y - hgt + 2, light); c.px(x + 1, y - hgt + 1, dark if hh & 1 else light)
                c.px(x + 1, y + 1, dark); c.px(x, y + 1, dark)
            # clover, pebbles, a stray flower: rare, and never two on one tile
            r = h32(tx, ty, 99) % 100
            x, y = tx * T + 4 + h32(tx, ty, 5) % 16, ty * T + 4 + h32(tx, ty, 6) % 16
            if r < 7:
                for (dx, dy) in ((0, 0), (1, 0), (0, 1), (1, 1), (2, 1), (1, 2)): c.px(x + dx, y + dy, LEAF[4])
                c.px(x + 1, y + 1, LEAF[5]); c.px(x + 1, y + 3, LEAF[1])
            elif r < 11:
                for (dx, dy, k) in ((0, 0, STONE[5]), (1, 0, STONE[4]), (0, 1, STONE[4]), (1, 1, STONE[3]), (2, 1, STONE[3]), (1, 2, LEAF[1]), (2, 2, LEAF[1])):
                    c.px(x + dx, y + dy, k)
            elif r < 14:
                col = ['ffeb57', 'ffffff', 'f389f5'][r % 3]
                c.px(x, y - 1, col); c.px(x - 1, y, col); c.px(x + 1, y, col); c.px(x, y + 1, col); c.px(x, y, 'ffa214')
                c.px(x, y + 2, LEAF[1])

    # 3. flower beds: leafy clumps with blooms
    for ty in range(len(tiles)):
        for tx in range(len(tiles[0])):
            if ch(tx, ty) != ',': continue
            for i in range(7):
                hh = h32(tx, ty, i, 11)
                x, y = tx * T + 2 + hh % 20, ty * T + 3 + (hh >> 8) % 18
                for (dx, dy) in ((-1, 1), (1, 1), (0, 2), (-2, 2), (2, 2)): c.px(x + dx, y + dy, LEAF[2])
                c.px(x, y + 3, LEAF[1]); c.px(x - 1, y + 3, LEAF[1]); c.px(x + 1, y + 3, LEAF[1])
                pal = [('f5555d', 'f68187', 'c42430'), ('ffc825', 'ffeb57', 'ed7614'), ('f389f5', 'fdd2ed', 'ca52c9'), ('ffffff', 'ffffff', 'c7cfdd')][(hh >> 16) % 4]
                for (dx, dy) in ((0, -1), (-1, 0), (1, 0), (0, 1)): c.px(x + dx, y + dy, pal[0])
                c.px(x - 1, y - 1, pal[1]); c.px(x + 1, y + 1, pal[2]); c.px(x, y, 'ffa214')

    # 4. the path: packed sandy gravel, darker and rutted at its edges, with pebbles
    #    and a few set stones, and grass blades leaning over its borders
    SAND = ['391f21', '5d2c28', '8a4836', 'bf6f4a', 'e69c69', 'f6ca9f', 'f9e6cf']
    def edge_dist(x, y):
        for d in range(1, 5):
            for (dx, dy) in ((0, -d), (0, d), (-d, 0), (d, 0)):
                if kind(x + dx, y + dy) == 'grass': return d
        return 9
    for y in range(H):
        for x in range(W):
            if kind(x, y) != 'path': continue
            n = noise(x, y, 7, 51)
            k = SAND[4] if n > 0.28 else SAND[3]
            e = edge_dist(x, y)
            bite = int(noise(x, y, 6, 53) * 4.2)          # 0..4 px of lawn over the edge
            if e <= bite: continue                        # leave the grass there
            if e <= bite + 2: k = SAND[3] if e == bite + 2 else SAND[2]
            c.px(x, y, k)
    for ty in range(len(tiles)):
        for tx in range(len(tiles[0])):
            if ch(tx, ty) != '=': continue
            for i in range(10):
                hh = h32(tx, ty, i, 61)
                x, y = tx * T + 1 + hh % 22, ty * T + 1 + (hh >> 8) % 22
                if kind(x, y) != 'path' or edge_dist(x, y) < 3: continue
                if i < 6:     # pebbles: lit top, shadow under
                    c.px(x, y, SAND[5]); c.px(x + 1, y, SAND[6] if i % 2 else SAND[5]); c.px(x, y + 1, SAND[2]); c.px(x + 1, y + 1, SAND[2])
                else:         # darker grit
                    c.px(x, y, SAND[3]); c.px(x + 1, y, SAND[3]); c.px(x + 1, y - 1, SAND[3])
    for y in range(H):
        for x in range(W):
            if kind(x, y) != 'path': continue
            if edge_dist(x, y) == int(noise(x, y, 6, 53) * 4.2) + 1 and h32(x, y, 21) % 3 == 0:
                c.px(x, y, LEAF[2])
                if h32(x, y, 22) % 2 == 0: c.px(x, y, LEAF[3])

    # 5. the hedge: masses of leaves, root shadow under them
    for ty in range(len(tiles)):
        for tx in range(len(tiles[0])):
            if ch(tx, ty) != 'T': continue
            for x in range(tx * T, tx * T + T):
                for y in range(ty * T, ty * T + T): c.px(x, y, LEAF[1])
    for ty in range(len(tiles)):
        for tx in range(len(tiles[0])):
            if ch(tx, ty) != 'T': continue
            for i in range(9):
                hh = h32(tx, ty, i, 31)
                cx, cy = tx * T + hh % T, ty * T + (hh >> 8) % T
                rr = 4 + (hh >> 16) % 3
                for y in range(cy - rr, cy + rr + 1):
                    for x in range(cx - rr, cx + rr + 1):
                        d = ((x - cx) ** 2 + (y - cy) ** 2) / (rr * rr)
                        if d > 1 or kind(x, y) != 'hedge': continue
                        lx, ly = (x - cx + rr * 0.4), (y - cy + rr * 0.5)
                        s = (lx * lx + ly * ly) / (rr * rr)
                        k = LEAF[4] if s < 0.18 else LEAF[3] if s < 0.55 else LEAF[2]
                        if d > 0.8 and (x + y) % 2: k = LEAF[1]
                        c.px(x, y, k)
                c.px(cx - 1, cy - 2, LEAF[5])
    for y in range(H):
        for x in range(W):
            if kind(x, y) == 'hedge' and kind(x, y + 1) == 'grass':
                c.px(x, y, LEAF[0])
                if (x + y) % 2 == 0: c.px(x, y + 1, LEAF[1])
                c.px(x, y + 2, LEAF[1]) if x % 3 == 0 else None

    # 6. the pond: deeper in the middle, a wet margin, shore stones, light on the water
    pond = [(x, y) for y in range(H) for x in range(W) if kind(x, y) == 'water']
    if pond:
        xs = [p[0] for p in pond]; ys = [p[1] for p in pond]
        cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
        rx, ry = (max(xs) - min(xs)) / 2 + 1, (max(ys) - min(ys)) / 2 + 1
        for (x, y) in pond:
            # round the square pond off: corners become bank
            d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2
            if d > 1.0: continue          # the square's corners stay lawn
            if d > 0.86: c.px(x, y, WOOD[2] if d > 0.93 else WOOD[1]); continue
            if d > 0.80: c.px(x, y, WATER[1]); continue
            t = (1 - d) * 3 + BAYER[y % 4][x % 4] / 16
            k = WATER[1] if t < 0.9 else WATER[2] if t < 2.0 else WATER[3]
            if y < cy - ry * 0.55 and d < 0.8: k = WATER[2]  # the far edge reflects the bank
            c.px(x, y, k)
        for i in range(10):
            a = i / 10 * math.tau + 0.3
            x, y = int(cx + math.cos(a) * rx * 0.95), int(cy + math.sin(a) * ry * 0.95)
            for (dx, dy, k) in ((0, 0, STONE[4]), (1, 0, STONE[5]), (2, 0, STONE[4]), (0, 1, STONE[3]), (1, 1, STONE[3]), (2, 1, STONE[2]), (1, 2, STONE[1])):
                c.px(x + dx, y + dy, k)
        for i in range(6):
            hh = h32(i, 41)
            x, y = int(cx - rx * 0.5 + hh % int(rx)), int(cy - ry * 0.4 + (hh >> 8) % int(ry))
            for j in range(3 + hh % 4): c.px(x + j, y, WATER[5] if j else WATER[6])
            c.px(x + 1, y + 1, WATER[4])
        # lily pads
        for i in range(3):
            hh = h32(i, 77)
            x, y = int(cx - rx * 0.6 + hh % int(rx * 1.2)), int(cy - ry * 0.3 + (hh >> 8) % int(ry * 0.8))
            for (dx, dy) in ((0, 0), (1, 0), (2, 0), (-1, 1), (0, 1), (1, 1), (2, 1), (3, 1), (0, 2), (1, 2), (2, 2)): c.px(x + dx, y + dy, LEAF[3])
            c.px(x + 1, y, LEAF[5]); c.px(x + 1, y + 1, LEAF[2]); c.px(x + 3, y + 2, LEAF[1])
            if i == 0: c.px(x + 2, y - 1, 'fdd2ed'); c.px(x + 3, y - 1, 'f389f5')
    return c.img

# ------------------------------------------------------------------ the tree

def tree(img, ox, oy):
    """48x72: a round crown of leaf masses, lit from the top left, on a rooted trunk."""
    c = Canvas(48, 72)
    # trunk with bark and roots
    for y in range(44, 70):
        for x in range(19, 29):
            k = WOOD[3] if x < 22 else WOOD[2] if x < 26 else WOOD[1]
            if (y * 3 + x) % 7 == 0: k = WOOD[1]
            c.px(x, y, k)
    for (x, y, w) in ((16, 66, 4), (28, 66, 5), (14, 68, 6), (28, 68, 7)):
        for i in range(w): c.px(x + i, y, WOOD[2]); c.px(x + i, y + 1, WOOD[1])
    c.px(20, 50, WOOD[4]); c.px(20, 51, WOOD[4]); c.px(20, 58, WOOD[4])
    # crown: overlapping masses, each shaded on its own, darker toward the bottom right
    masses = [(24, 13, 12), (13, 22, 10), (35, 22, 10), (19, 32, 11), (31, 33, 11), (9, 34, 7), (40, 34, 7), (24, 42, 9), (24, 25, 11)]
    inside = set()
    for (cx, cy, r) in masses:
        for y in range(cy - r, cy + r + 1):
            for x in range(cx - r, cx + r + 1):
                if (x - cx) ** 2 + ((y - cy) * 1.08) ** 2 <= r * r and 0 <= x < 48 and 0 <= y < 72: inside.add((x, y))
    for (x, y) in inside: c.px(x, y, LEAF[1])
    for (cx, cy, r) in sorted(masses, key=lambda m: m[1]):
        for y in range(cy - r, cy + r + 1):
            for x in range(cx - r, cx + r + 1):
                d = (x - cx) ** 2 + ((y - cy) * 1.08) ** 2
                if d > r * r: continue
                lx, ly = x - (cx - r * 0.35), y - (cy - r * 0.4)
                s = (lx * lx + ly * ly) / (r * r)
                k = LEAF[5] if s < 0.10 else LEAF[4] if s < 0.32 else LEAF[3] if s < 0.75 else LEAF[2]
                if d > r * r * 0.82: k = LEAF[1] if (x + y) % 2 or y > cy else LEAF[2]
                c.px(x, y, k)
    # leaf clusters breaking up the light areas, and a few lit leaf tips on the rim
    for i in range(40):
        hh = h32(i, 13)
        x, y = 6 + hh % 36, 3 + (hh >> 8) % 42
        if (x, y) not in inside: continue
        cur = c.get(x, y)
        k = LEAF[2] if cur in (rgb(LEAF[3]), rgb(LEAF[4])) else LEAF[3]
        c.px(x, y, k); c.px(x + 1, y, k); c.px(x, y + 1, LEAF[1] if k == LEAF[2] else LEAF[2])
    for i in range(14):
        hh = h32(i, 17)
        x, y = 8 + hh % 26, 4 + (hh >> 8) % 24
        if (x, y) in inside and (x - 1, y - 1) in inside: c.px(x, y, LEAF[6])
    # the outline: darkest green, broken where light hits the top left
    for (x, y) in inside:
        if any((x + dx, y + dy) not in inside for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
            c.px(x, y, LEAF[0] if (y > 20 or x > 26) else LEAF[1])
    # fruit or blossom, a little
    for (x, y) in ((16, 18), (30, 14), (36, 28), (14, 34)): c.px(x, y, 'f5555d'); c.px(x, y + 1, 'c42430')
    for y in range(72):
        for x in range(48):
            img.putpixel((ox + x, oy + y), c.get(x, y))

def build(out_dir, props_img, atlas):
    here = os.path.dirname(__file__)
    tiles = json.load(open(os.path.join(here, 'campus.json')))
    ground_campus(tiles).save(os.path.join(out_dir, 'ground-campus.png'))
    a = atlas['tree']
    tree(props_img, int(a[0] * 1.5), int(a[1] * 1.5))
    buildings(props_img, atlas)

# ------------------------------------------------------------------ buildings

FONT = {  # 3x5 capitals for the door signs
    'A': ['.#.', '#.#', '###', '#.#', '#.#'], 'B': ['##.', '#.#', '##.', '#.#', '##.'], 'L': ['#..', '#..', '#..', '#..', '###'],
    'O': ['###', '#.#', '#.#', '#.#', '###'], 'K': ['#.#', '#.#', '##.', '#.#', '#.#'], 'S': ['###', '#..', '###', '..#', '###'],
    'P': ['##.', '#.#', '##.', '#..', '#..'], 'N': ['#.#', '###', '###', '#.#', '#.#'], 'T': ['###', '.#.', '.#.', '.#.', '.#.'],
}
CREAM = ['391f21', '8a4836', 'e69c69', 'f6ca9f', 'f9e6cf']
TERRACOTTA = ['391f21', '8e251d', 'c64524', 'e07438', 'edab50']
SLATE = ['1a1932', '2a2f4e', '424c6e', '657392', '92a1b9']
BRICK = ['391f21', '5d2c28', '8a4836', 'bf6f4a', 'e69c69']
WHITEWASH = ['424c6e', '92a1b9', 'c7cfdd', 'ffffff', 'ffffff']
TRIM = ['1a1932', '92a1b9', 'c7cfdd', 'ffffff']
SHUTTER = ['0c2e44', '134c4c', '1e6f50', '33984b']

def building(W, H, wall, roof, door_at, windows, sign, brick=False, glass=False):
    c = Canvas(W, H)
    rh, top = 36, 6
    # roof: shingles of varied width and tone, each lit on its top edge, ridge on top
    for row in range(rh // 6):
        y0 = top + row * 6
        x = -((row * 5) % 9)
        while x < W:
            w = 9 + h32(row, x, 3) % 6
            tone = 2 + (h32(row, x, 4) % 3 == 0)
            for y in range(y0, y0 + 6):
                for xx in range(max(0, x), min(W, x + w)):
                    k = roof[tone]
                    if y == y0: k = roof[min(4, tone + 1)]
                    if y >= y0 + 4 or xx == x + w - 1: k = roof[tone - 1]
                    if y == y0 + 5 and (xx == x or xx == x + w - 1): k = roof[0]
                    if glass:
                        k = WATER[4] if (xx + y) % 13 else WATER[5]
                        if y >= y0 + 4: k = WATER[3]
                        if y == y0 or xx % 16 == 0: k = TRIM[3]
                    c.px(xx, y, k)
            x += w
    for x in range(W):
        c.px(x, top - 1, roof[0]); c.px(x, top, roof[4] if not glass else TRIM[3])
    # chimney: bricks, a cap, and a lit edge (a glasshouse has none)
    cx = W - 30
    for y in range(0, 14 if not glass else 0):
        for x in range(cx, cx + 12):
            k = BRICK[2] if (y % 3 == 2 or (x + (y // 3) * 3) % 6 == 0) else BRICK[3]
            if x == cx: k = BRICK[4]
            if x == cx + 11: k = BRICK[1]
            c.px(x, y, k)
    for x in range(cx - 1, cx + 13 if not glass else cx - 1): c.px(x, 0, STONE[4]); c.px(x, 1, STONE[2])
    # the face
    fy, fh = top + rh, H - rh - top
    for y in range(fy, H):
        for x in range(W):
            if brick:
                row = (y - fy) // 4
                k = wall[1] if (y - fy) % 4 == 3 or (x + (row % 2) * 4) % 8 == 0 else wall[3 if h32(x // 8, row, 5) % 3 else 2]
            elif glass:
                # panes of pale glass with leaves crowding up behind them
                n = noise(x, y, 9, 81)
                k = LEAF[3] if n > 0.62 else LEAF[2] if n > 0.5 else WATER[4] if (y - fy) < 14 else WATER[3]
                if (x + (y - fy)) % 23 == 0: k = WATER[5]
                if x % 16 == 0 or (y - fy) % 16 == 0: k = TRIM[3] if x % 16 == 0 else TRIM[2]
            else:
                b = (y - fy) % 5            # clapboard: lit top edge, shadowed lap
                k = wall[4] if b == 0 else wall[3] if b < 3 else wall[2] if b == 3 else wall[1]
            c.px(x, y, k)
    for x in range(W):                      # shadow under the eaves, stepped
        c.px(x, fy, wall[0]); c.px(x, fy + 1, wall[1]); 
        if x % 2: c.px(x, fy + 2, wall[1])
    for y in range(fy, H): c.px(0, y, wall[1]); c.px(W - 1, y, wall[0])
    # windows: white frames, sky in the glass with a streak of reflection, shutters, flower boxes
    for wx in windows:
        x0, y0 = wx, fy + 10
        for (sx) in (x0 - 6, x0 + 22):
            for y in range(y0, y0 + 22):
                for x in range(sx, sx + 6):
                    k = SHUTTER[2] if (y - y0) % 4 else SHUTTER[1]
                    if x == sx: k = SHUTTER[3]
                    if x == sx + 5: k = SHUTTER[0]
                    c.px(x, y, k)
        for y in range(y0, y0 + 22):
            for x in range(x0, x0 + 22):
                edge = x in (x0, x0 + 21) or y in (y0, y0 + 21)
                inner = x in (x0 + 1, x0 + 20) or y in (y0 + 1, y0 + 20)
                if edge: k = TRIM[0]
                elif inner: k = TRIM[3] if (x == x0 + 1 or y == y0 + 1) else TRIM[2]
                elif x == x0 + 10 or x == x0 + 11 or y == y0 + 10: k = TRIM[2]
                else:
                    k = WATER[3] if y < y0 + 10 else WATER[2]
                    if glass: k = LEAF[3] if y > y0 + 12 else WATER[3]
                    d = (x - x0) + (y - y0)
                    if d in (8, 9, 14): k = WATER[5]
                    if (x - x0) + (y - y0) == 26: k = WATER[5]
                c.px(x, y, k)
        for y in range(y0 + 22, y0 + 25):        # sill
            for x in range(x0 - 2, x0 + 24): c.px(x, y, TRIM[3] if y == y0 + 22 else TRIM[1] if y == y0 + 23 else wall[0])
        for y in range(y0 + 25, y0 + 30):        # flower box
            for x in range(x0, x0 + 22): c.px(x, y, WOOD[3] if y < y0 + 28 else WOOD[2])
        for i in range(7):
            fx = x0 + 1 + i * 3
            col = ['f5555d', 'ffc825', 'f389f5', 'ffffff'][(i + wx) % 4]
            c.px(fx, y0 + 24, LEAF[3]); c.px(fx + 1, y0 + 24, LEAF[2]); c.px(fx, y0 + 23, col); c.px(fx + 1, y0 + 22, col)
    # the door: panelled double doors in a trim frame, glazed tops, brass handles, a stone step
    dx, dw = door_at, 36
    for y in range(fy + 4, H):
        for x in range(dx - 4, dx + dw + 4):
            c.px(x, y, TRIM[0] if x in (dx - 4, dx + dw + 3) else TRIM[2] if x < dx else TRIM[1] if x >= dx + dw else WOOD[2])
    for half in (0, 1):
        hx = dx + 1 + half * (dw // 2)
        hw = dw // 2 - 2
        for y in range(fy + 6, H - 4):
            for x in range(hx, hx + hw):
                k = WOOD[3]
                if x == hx: k = WOOD[4]
                if x == hx + hw - 1: k = WOOD[1]
                c.px(x, y, k)
        for (py, ph) in ((fy + 9, 12), (fy + 25, fh - 33)):     # top glazed, bottom panel
            for y in range(py, py + ph):
                for x in range(hx + 3, hx + hw - 3):
                    if py == fy + 9:
                        k = WATER[3] if (x + y) % 9 else WATER[5]
                        if y == py or x == hx + 3: k = WOOD[1]
                    else:
                        k = WOOD[2] if (y == py or x == hx + 3) else WOOD[4] if (y == py + ph - 1 or x == hx + hw - 4) else WOOD[3]
                    c.px(x, y, k)
        kx = hx + hw - 4 if half == 0 else hx + 2
        c.px(kx, fy + 23, 'ffc825'); c.px(kx + 1, fy + 23, 'ffa214'); c.px(kx, fy + 24, 'ed7614')
    for y in range(H - 4, H):
        for x in range(dx - 6, dx + dw + 6): c.px(x, y, STONE[5] if y == H - 4 else STONE[4] if y < H - 1 else STONE[2])
    # the sign over the door: a board with painted letters
    tw = len(sign) * 4 + 5
    sx = dx + dw // 2 - tw // 2
    for y in range(fy - 3, fy + 6):
        for x in range(sx, sx + tw):
            c.px(x, y, WOOD[1] if y in (fy - 3, fy + 5) or x in (sx, sx + tw - 1) else WOOD[3])
    for i, ch in enumerate(sign):
        for r, line in enumerate(FONT[ch]):
            for q, v in enumerate(line):
                if v == '#': c.px(sx + 3 + i * 4 + q, fy - 1 + r, 'f9e6cf')
    # a stone plinth along the foot, with shrubs against it between the windows
    for y in range(H - 6, H):
        for x in range(W):
            if dx - 6 <= x < dx + dw + 6: continue
            k = STONE[3] if (x + ((y - H) // 3) * 5) % 10 else STONE[1]
            if y == H - 6: k = STONE[4]
            if y == H - 1: k = STONE[0]
            c.px(x, y, k)
    for wx in windows:
        for (bx, r) in ((wx + 4, 5), (wx + 14, 6)):
            for y in range(H - 12, H):
                for x in range(bx - r, bx + r + 1):
                    d = ((x - bx) / r) ** 2 + ((y - (H - 4)) / 7) ** 2
                    if d > 1: continue
                    s = ((x - bx + 2) / r) ** 2 + ((y - (H - 8)) / 5) ** 2
                    c.px(x, y, LEAF[4] if s < 0.25 else LEAF[3] if s < 0.7 else LEAF[2] if d < 0.85 else LEAF[1])
    return c

def put(img, c, ox, oy):
    for y in range(c.h):
        for x in range(c.w):
            img.putpixel((ox + x, oy + y), c.get(x, y))

def buildings(img, atlas):
    specs = {
        'labhouse': dict(W=240, H=144, wall=CREAM, roof=TERRACOTTA, door_at=102, windows=(12, 48, 168, 204), sign='LAB'),
        'library': dict(W=192, H=132, wall=BRICK, roof=SLATE, door_at=78, windows=(12, 42, 126, 156), sign='BOOKS', brick=True),
        'greenhouse': dict(W=192, H=120, wall=WHITEWASH, roof=WHITEWASH, door_at=78, windows=(12, 42, 126, 156), sign='PLANTS', glass=True),
    }
    for name, s in specs.items():
        a = atlas[name]
        put(img, building(**s), int(a[0] * 1.5), int(a[1] * 1.5))
