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

# The in-between shades: one midpoint between neighbours on each Endesga ramp, plus ten bridges
# from the greens toward the browns and ambers (olive and moss for foliage). 128 colours in all.
MIDS = ['171717', '212121', '323232', '4d4d4d', '717171', '9d9d9d', 'dadada', 'e3e7ee', 'adb8cb', '7c8aa6', '546080',
        '363e5e', '222440', '141027', '2b191f', '4b2625', '743a2f', 'a55c40', 'd3865a', 'eeb384', 'f8d8b7', 'e79044',
        'd35d2e', 'aa3521', 'f6630a', 'f68c14', 'ffb51d', 'ffda3e', 'b6f16f', '7ad657', '47af4d', '29844e', '195e4e',
        '103d48', '00518c', '0081c3', '00b3eb', '06dffc', '50f7ff', 'f8aef1', 'e764f9', 'ab24fc', '5506ea', '1e03b6',
        '1f1741', '4f1c52', '7b2e78', 'af45ac', 'df6987', 'f66b72', 'f0444d', 'd72b36', 'a7212e', '701d29', '142030',
        '263637', '3e4e3c', '5f7041', '8d9a4d', 'c0c164', 'e9e252', 'ccc43a', 'a49e32', '7d6f38']
E128 = E64 + MIDS

import functools
@functools.lru_cache(maxsize=None)
def snap(h):
    """The nearest colour in the 128 palette, so a derived shade never leaves it."""
    if h in E128: return h
    r, g, b = (int(h[i:i + 2], 16) for i in (0, 2, 4))
    return min(E128, key=lambda k: (int(k[0:2], 16) - r) ** 2 * 3 + (int(k[2:4], 16) - g) ** 2 * 4 + (int(k[4:6], 16) - b) ** 2 * 2)

class Ramp(list):
    """A colour ramp that clamps its index, so 'one shade lighter' at the top stays the top."""
    def __getitem__(self, i):
        if isinstance(i, int): return list.__getitem__(self, max(0, min(len(self) - 1, i)))
        return list.__getitem__(self, i)

def between(r):
    """A ramp with the in-between shade slotted between each neighbour pair: 7 shades become 13."""
    out = []
    for a, b in zip(r, r[1:]):
        out += [a, snap(''.join('%02x' % ((int(a[i:i + 2], 16) + int(b[i:i + 2], 16) + 1) // 2) for i in (0, 2, 4)))]
    return Ramp(out + [r[-1]])

def rgb(h): return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 255)

# ramps, dark to light
LEAF = ['0c2e44', '134c4c', '1e6f50', '33984b', '5ac54f', '99e65f', 'd3fc7e']
WOOD = ['1c121c', '391f21', '5d2c28', '8a4836', 'bf6f4a', 'e69c69', 'f6ca9f']
STONE = ['1a1932', '2a2f4e', '424c6e', '657392', '92a1b9', 'c7cfdd', 'ffffff']
WATER = ['03193f', '00396d', '0069aa', '0098dc', '00cdf9', '94fdff', 'ffffff']
LEAF13, WOOD13 = between(LEAF), between(WOOD)
def _m(a, b): return ''.join('%02x' % ((int(a[i:i + 2], 16) + int(b[i:i + 2], 16) + 1) // 2) for i in (0, 2, 4))
# olive and moss, dark to light: the greens pulled toward the browns
MOSS = [_m('0c2e44', '1c121c'), _m('134c4c', '391f21'), _m('1e6f50', '5d2c28'), _m('33984b', '8a4836'),
        _m('5ac54f', 'bf6f4a'), _m('99e65f', 'e69c69'), _m('d3fc7e', 'ffc825')]
AMBER = [_m('33984b', 'c64524'), _m('5ac54f', 'ed7614'), _m('99e65f', 'ffa214')]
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
        if 0 <= x < self.w and 0 <= y < self.h: self.pix[x, y] = rgb(snap(k) if isinstance(k, str) else k)
    def get(self, x, y): return self.pix[x, y]

BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]

def ground_campus(tiles):
    W, H = len(tiles[0]) * T, len(tiles) * T
    c = Canvas(W, H)
    def ch(tx, ty):
        if 0 <= ty < len(tiles) and 0 <= tx < len(tiles[0]): return tiles[ty][tx]
        return 'T'
    # Paths are traced softly, not tile by tile: how much path is near a pixel is blended
    # from the four nearest tile centres, so a stepped run of tiles reads as one curve with
    # rounded, ragged edges (Felix, 2026-12-13: paths not so straight and defined).
    def is_path(tx, ty): return 1.0 if ch(tx, ty) == '=' else 0.0
    def path_here(x, y):
        fx, fy = (x - T / 2) / T, (y - T / 2) / T
        tx, ty = int(fx // 1), int(fy // 1)
        u, v = fx - tx, fy - ty
        u, v = u * u * (3 - 2 * u), v * v * (3 - 2 * v)
        a = is_path(tx, ty) * (1 - u) + is_path(tx + 1, ty) * u
        b = is_path(tx, ty + 1) * (1 - u) + is_path(tx + 1, ty + 1) * u
        return a * (1 - v) + b * v > 0.5 + (noise(x, y, 11, 57) - 0.5) * 0.35
    def kind(x, y):
        k = ch(x // T, y // T)
        if k in '.,=':
            return 'path' if path_here(x, y) else 'grass'
        return {'T': 'hedge', '~': 'water', 'r': 'river', 'b': 'bridge', ':': 'soil'}[k]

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
    if any(all(ch(tx, ty) in 'rb' for tx in range(len(tiles[0]))) for ty in range(len(tiles))):
        # a river running east to west: paint it on the canvas turned corner to corner
        river_bridge_soil(Turned(c), H, W, lambda tx, ty: ch(ty, tx), lambda x, y: kind(y, x))
    else:
        river_bridge_soil(c, W, H, ch, kind)
    return c.img

class Turned:
    """A canvas seen corner to corner (x and y swapped), so a river running east to west
    paints with the same code as one running north to south."""
    def __init__(self, c): self.c = c; self.w, self.h = c.h, c.w
    def px(self, x, y, k): self.c.px(y, x, k)
    def get(self, x, y): return self.c.get(y, x)

def river_bridge_soil(c, W, H, ch, kind):
    """The river (banks of mud and stones, deeper in its middle, current streaks, reeds), the
    footbridge over it, and the allotment beds."""
    under = lambda k: k in ('river', 'bridge')
    raw = {}
    for y in range(H):
        xs = [x for x in range(W) if under(kind(x, y))]
        if xs: raw[y] = (min(xs), max(xs))
    def smooth(y, i):   # the tile-stepped banks, averaged over a tile up and down, so they curve
        vals = [raw[yy][i] for yy in range(y - T, y + T + 1) if yy in raw]
        return int(round(sum(vals) / len(vals)))
    for y in range(H):
        if y not in raw: continue
        x0, x1 = smooth(y, 0), smooth(y, 1)
        wob0 = int(noise(x0, y, 9, 71) * 4) - 1; wob1 = int(noise(x1, y, 9, 72) * 4) - 1
        for x in range(x0 - 3, x1 + 4):
            d = min(x - (x0 + wob0), (x1 - wob1) - x)
            if d < -2: continue
            if d < 0: c.px(x, y, WOOD[3] if d == -1 else LEAF[1]); continue      # wet earth bank
            if d < 2: c.px(x, y, WOOD[2]); continue
            if d < 3: c.px(x, y, WATER[1]); continue
            mid = (x0 + x1) / 2; half = (x1 - x0) / 2
            t = 1 - abs(x - mid) / half + BAYER[y % 4][x % 4] / 40
            c.px(x, y, WATER[3] if t < 0.35 else WATER[2] if t < 0.75 else WATER[1])
    for i in range(70):   # small ripples on the current, and a few glints
        hh = h32(i, 313)
        y = hh % H
        if y not in raw: continue
        x0, x1 = smooth(y, 0) + 6, smooth(y, 1) - 6
        if x1 - x0 < 8: continue
        x = x0 + (hh >> 12) % (x1 - x0 - 5)
        ln = 3 + (hh >> 20) % 3
        for j in range(ln): c.px(x + j, y, WATER[4] if 0 < j < ln - 1 else WATER[3])
        c.px(x + 1, y + 1, WATER[1])
        if i % 7 == 0: c.px(x + 1, y - 1, WATER[6])
    for i in range(140):   # bank stones and reeds
        hh = h32(i, 317)
        y = hh % H; xs = [x for x in range(W) if kind(x, y) == 'river']
        if not xs: continue
        x = (min(xs) - 4 - (hh >> 10) % 4) if i % 2 else (max(xs) + 3 + (hh >> 10) % 4)
        if kind(x, y) != 'grass' or kind(x, y + 6) == 'path': continue
        if i % 3 == 0:
            for (dx, dy, k) in ((0, 0, STONE[4]), (1, 0, STONE[5]), (2, 0, STONE[4]), (0, 1, STONE[3]), (1, 1, STONE[3]), (2, 1, STONE[2]), (3, 1, LEAF[1])):
                c.px(x + dx, y + dy, k)
        else:
            for j in range(5 + hh % 4):
                c.px(x, y - j, LEAF[3] if j % 2 else LEAF[4]); c.px(x + 1, y - j + 2, LEAF[2])
            if hh & 16: c.px(x, y - 6 - hh % 4, WOOD[2]); c.px(x, y - 7 - hh % 4, WOOD[3])
    # the footbridge: boards across the walkway, a rail of posts along each side
    rows = sorted({y for y in range(2, H, T) if any(kind(x, y) == 'bridge' for x in range(0, W, T))})
    bx = [x for x in range(W) if kind(x, rows[len(rows) // 2]) == 'bridge'] if rows else []
    by = [y for y in range(H) if kind(bx[0], y) == 'bridge'] if bx else []
    if bx:
        x0, x1, y0, y1 = min(bx) - 4, max(bx) + 4, min(by), max(by)
        for y in range(y0 - 2, y1 + 4):        # shadow on the water
            for x in range(x0, x1 + 1):
                if y > y1 and kind(x, y) == 'river': c.px(x, y, WATER[0] if y < y1 + 3 else WATER[1])
        for x in range(x0, x1 + 1):
            b = (x - x0) // 4; i = 7 - (h32(b, 3) % 3)
            for y in range(y0 + 2, y1 - 1):
                k = WOOD13[i] if (x - x0) % 4 else WOOD13[2]
                if (x - x0) % 4 == 1 and k != WOOD13[2]: k = WOOD13[i + 2]
                if noise(x, y * 3, 5, b) > 0.8: k = WOOD13[i - 1]
                c.px(x, y, k)
            for (yy, ks) in ((y0 - 2, (4, 9, 11)), (y1 - 4, (4, 8, 10))):   # rails: shade, wood, lit top
                c.px(x, yy + 2, WOOD13[ks[0]]); c.px(x, yy + 1, WOOD13[ks[1]]); c.px(x, yy, WOOD13[ks[2]])
                c.px(x, yy + 3, WOOD13[1])
            if (x - x0) % 12 == 0:
                for (yy, top) in ((y0 - 4, 1), (y1 - 6, 1)):
                    for j in range(7):
                        c.px(x, yy + j, WOOD13[10 if j == 0 else 7]); c.px(x + 1, yy + j, WOOD13[5]); c.px(x + 2, yy + j, WOOD13[3])
                    c.px(x + 1, yy + 2, STONE[4])   # a nail head
        for y in range(y0, y1 + 1):              # mossy abutments on each bank
            for x in (x0 - 1, x0 - 2, x1 + 1, x1 + 2):
                if kind(x, y) != 'path': c.px(x, y, STONE[3] if (x + y) % 3 else MOSS[3])
    # the allotment beds: ridges and furrows, sprouts, the odd pumpkin or cabbage
    for y in range(H):
        for x in range(W):
            if kind(x, y) != 'soil': continue
            r = (y // 4) % 2
            k = WOOD[3] if r == 0 else WOOD[2]
            if r == 0 and y % 4 == 0: k = WOOD[4]
            if noise(x, y, 4, 91) > 0.82: k = WOOD[1] if r else WOOD[2]
            edge = any(kind(x + dx, y + dy) != 'soil' for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))
            c.px(x, y, WOOD13[4] if edge else k)
    tiles_h, tiles_w = H // T, W // T
    for ty in range(tiles_h):
        for tx in range(tiles_w):
            if ch(tx, ty) != ':': continue
            for i in range(6):
                hh = h32(tx, ty, i, 97)
                x = tx * T + 3 + (i % 3) * 7 + hh % 2; y = ty * T + (i // 3) * 12 + 4
                crop = (hh >> 8) % 7
                if crop == 0:     # a pumpkin
                    for (dx, dy, k) in ((0, 0, 'e07438'), (1, 0, 'ffa214'), (2, 0, 'e07438'), (-1, 1, 'b33831'), (0, 1, 'e07438'),
                                        (1, 1, 'ed7614'), (2, 1, 'e07438'), (3, 1, 'b33831'), (0, 2, 'b33831'), (1, 2, '8a4836'), (2, 2, 'b33831'), (1, -1, LEAF[2])):
                        c.px(x + dx, y + dy, k)
                elif crop == 1:   # a cabbage
                    for (dx, dy, k) in ((0, 0, LEAF[4]), (1, 0, LEAF[5]), (2, 0, LEAF[4]), (-1, 1, LEAF[3]), (0, 1, LEAF[5]), (1, 1, LEAF[6]),
                                        (2, 1, LEAF[4]), (3, 1, LEAF[3]), (0, 2, LEAF[2]), (1, 2, LEAF[3]), (2, 2, LEAF[2])):
                        c.px(x + dx, y + dy, k)
                else:             # sprouts
                    c.px(x, y + 1, LEAF[3]); c.px(x, y, LEAF[4]); c.px(x - 1, y - 1, LEAF[5]); c.px(x + 1, y - 1, LEAF[4])
                    c.px(x, y + 2, WOOD[1])

# ------------------------------------------------------------------ the tree

# foliage by light level, dark to light: each level has a main colour and an alternative, so
# neighbouring leaves differ a little in hue, cool in the shade and olive-gold in the sun
FOLIAGE = [('142030', '0c2e44'), ('134c4c', '263637'), (LEAF13[3], '134c4c'), ('1e6f50', '3e4e3c'),
           (LEAF13[5], '1e6f50'), ('33984b', '5f7041'), (LEAF13[7], '8d9a4d'), ('5ac54f', '8d9a4d'), (LEAF13[9], 'c0c164'),
           (LEAF13[10], 'c0c164')]
# small leaves, each drawn as a lit top row over a shaded row
LEAVES = [(((0, 0), (1, 0)), ((0, 1), (1, 1), (2, 1))), (((1, 0), (2, 0)), ((0, 1), (1, 1), (2, 1))),
          (((0, 0), (1, 0), (2, 0)), ((1, 1), (2, 1))), (((1, 0),), ((0, 1), (1, 1), (2, 1), (1, 2))),
          (((0, 0), (1, 0)), ((0, 1), (1, 1), (1, 2))), (((0, 0), (0, 1)), ((1, 1), (1, 2), (0, 2))),
          (((1, 0), (1, 1)), ((0, 1), (0, 2), (1, 2))), (((0, 0), (1, 0), (1, 1)), ((0, 2), (1, 2), (2, 1)))]

def tree(img, ox, oy):
    """48x72: a crown of hundreds of small leaves lit from the top left, no outline; a tapered
    trunk with bark and flared roots; a small soft shadow."""
    c = Canvas(48, 72)
    cx, cy, R = 24, 25, 21.0
    def light(x, y):
        nx, ny = (x - cx) / R, (y - cy) / (R * 1.02)
        d = nx * nx + ny * ny
        nz = max(0, 1 - d) ** 0.5
        lam = max(0, -0.55 * nx - 0.62 * ny + 0.56 * nz)
        lumps = noise(x, y, 6, 5) - 0.5  # big leaf masses under the small leaves
        return lam * 0.9 + lumps * 0.75 + 0.05 - max(0, ny - 0.55) * 0.35 + 0.06
    def edge(x, y):  # the crown's ragged rim
        nx, ny = (x - cx) / R, (y - cy) / (R * 1.02)
        return nx * nx + ny * ny - (noise(x, y, 5, 9) - 0.5) * 0.35
    # shadow on the grass, then the trunk, then the leaves over it
    for y in range(63, 71):
        for x in range(8, 42):
            d = ((x - 25) / 16.0) ** 2 + ((y - 67) / 3.6) ** 2
            if d <= 1: c.px(x, y, LEAF13[3] if d < 0.5 else LEAF13[4])
    for y in range(36, 68):
        t = (y - 36) / 31.0
        lean = 1.2 * (1 - t)
        half = 3.0 + t * 1.2 + max(0, t - 0.72) ** 1.6 * 22
        mx = 24 + lean
        for x in range(int(mx - half), int(mx + half) + 1):
            u = (x - (mx - half)) / (2 * half)
            i = 8 if u < 0.16 else 7 if u < 0.32 else 6 if u < 0.55 else 4 if u < 0.78 else 2
            if noise(x * 4, y * 0.5, 3, 71) > 0.62: i -= 2  # bark grooves run up the trunk
            if noise(x * 4, y * 0.5, 3, 72) > 0.72 and u < 0.6: i += 1
            if y < 47: i -= 3 - (y - 36) // 4  # in the crown's shade
            c.px(x, y, WOOD13[max(1, min(10, i))])
    # roots: spread out over the ground, lit along the top
    for (dx, length, drop) in ((-1, 9, 2), (1, 10, 2), (-1, 5, 3), (1, 6, 3)):
        for i in range(length):
            x = int(24 + dx * (3 + i)); y = 64 + drop * i // length + (1 if i > length - 3 else 0)
            c.px(x, y, WOOD13[7 if dx < 0 else 5]); c.px(x, y + 1, WOOD13[4 if dx < 0 else 3])
    # leaves: a dark bed, then layer on layer of small leaves, each lighter layer only where the light reaches
    for y in range(0, 50):
        for x in range(48):
            if edge(x, y) < 0.86: c.px(x, y, FOLIAGE[1 if light(x, y) > 0.25 else 0][0])
    for layer, (count, lo) in enumerate(((520, -1), (460, 0.2), (380, 0.42), (260, 0.62), (90, 0.8))):
        spots = []
        for n in range(count):
            hh = h32(n, layer, 61)
            spots.append((1 + (hh >> 8) % 48, 1 + hh % 46, hh))
        for (y, x, hh) in sorted(spots):  # top to bottom, so lower leaves overlap the ones above
            if edge(x, y) > (0.98 if layer < 2 else 0.8): continue
            v = light(x, y) + ((hh >> 16) % 100 - 50) / 900.0
            if v < lo: continue
            lv = max(1, min(8, int(v * 7.4) + 1)) + (1 if layer == 4 and v > 0.86 else 0)
            alt = (hh >> 24) % 6 == 0
            top, under = LEAVES[(hh >> 20) % len(LEAVES)]
            for (sx, sy) in top: c.px(x + sx, y + sy, FOLIAGE[lv][alt])
            for (sx, sy) in under: c.px(x + sx, y + sy, FOLIAGE[lv - 1][alt])
    for y in range(72):
        for x in range(48):
            img.putpixel((ox + x, oy + y), c.get(x, y))

def build(out_dir, props_img, atlas, end):
    here = os.path.dirname(__file__)
    tiles = json.load(open(os.path.join(here, 'campus.json')))
    ground_campus(tiles).save(os.path.join(out_dir, 'ground-campus.png'))
    a = atlas['tree']
    tree(props_img, int(a[0] * 1.5), int(a[1] * 1.5))
    buildings(props_img, atlas)
    for name, fn in (('bench', labbench), ('scope', labscope), ('incubator', labincubator), ('fountain', fountain), ('market', market), ('booth', booth), ('shed', shed), ('dome', dome), ('note', note), ('parkbench', parkbench), ('lamppost', lamppost), ('signpost', signpost)):
        a = atlas[name]; fn(props_img, int(a[0] * 1.5), int(a[1] * 1.5))
    # Until each older prop is redrawn, it at least gets the coloured outline of the finishing layer.
    done = {'tree', 'labhouse', 'library', 'greenhouse', 'bench', 'scope', 'incubator', 'fountain', 'market', 'booth',
            'shed', 'dome', 'note', 'parkbench', 'lamppost', 'signpost', 'statue', 'gate', 'busstop', 'stone'}
    # new campus pieces, in a row below everything else (1x units, even so art pixels land whole)
    y1 = -(-end * 2 // 3); y1 += y1 % 2
    x1 = 0
    for name, paint in (('culturetank', between(['391f21', '5d2c28', '8a4836', 'bf6f4a', 'e69c69'])),
                        ('culturetank2', between(['00396d', '0069aa', '0098dc', '00cdf9', '94fdff'])),
                        ('culturetank3', between(['3b1443', '6b3e75', '905ea9', 'a884f3', 'eaaded']))):
        a = atlas[name]; culturetank(props_img, int(a[0] * 1.5), int(a[1] * 1.5), paint)
        done.add(name)
    for name, shut in (('door', False), ('doorshut', True)):
        a = atlas[name]; door(props_img, int(a[0] * 1.5), int(a[1] * 1.5), shut); done.add(name)
    for name, fn in DECO_V4.items():
        a = atlas[name]; fn(props_img, int(a[0] * 1.5), int(a[1] * 1.5)); done.add(name)
    for name, fn in (('boxes', boxes), ('bin', labbin), ('radio', radio)):
        a = atlas[name]; fn(props_img, int(a[0] * 1.5), int(a[1] * 1.5)); done.add(name)
    for name, fn, w, h in (('statue', statue, 32, 48), ('gate', gate, 64, 48), ('busstop', busstop, 32, 32), ('stone', stone, 16, 32)):
        atlas[name] = [x1, y1, w, h]
        fn(props_img, int(x1 * 1.5), int(y1 * 1.5))
        x1 += w
    end = int((y1 + 48) * 1.5)
    for name, a in atlas.items():
        if name in done: continue
        x0, y0, w, h = (int(v * 1.5) for v in a)
        c = Canvas(w, h)
        for y in range(h):
            for x in range(w): c.pix[x, y] = props_img.getpixel((x0 + x, y0 + y))
        selout(c)
        put(props_img, c, x0, y0)
    return end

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
                k = WATER[5] if (y - fy) < 4 else WATER[4] if (y - fy) < 20 else WATER[3]
                if (x + (y - fy)) % 23 == 0: k = WATER[5]
                if x % 16 == 0 or (y - fy) % 16 == 0: k = TRIM[3] if x % 16 == 0 else TRIM[2]
            else:
                b = (y - fy) % 5            # clapboard: lit top edge, shadowed lap
                k = wall[4] if b == 0 else wall[3] if b < 3 else wall[2] if b == 3 else wall[1]
            c.px(x, y, k)
    if glass: glass_plants(c, W, H, fy)
    for x in range(W):                      # shadow under the eaves, stepped
        c.px(x, fy, wall[0]); c.px(x, fy + 1, wall[1]); 
        if x % 2: c.px(x, fy + 2, wall[1])
    for y in range(fy, H): c.px(0, y, wall[1]); c.px(W - 1, y, wall[0])
    # windows: white frames, sky in the glass with a streak of reflection, shutters, flower boxes
    for wx in windows:
        x0, y0 = wx, fy + 10
        for (sx) in ((x0 - 6, x0 + 22) if not glass else ()):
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
    dt = max(fy + 4, H - 64)  # a door about 1.3 times a person's height
    for y in range(dt, H):
        for x in range(dx - 4, dx + dw + 4):
            c.px(x, y, TRIM[0] if x in (dx - 4, dx + dw + 3) else TRIM[2] if x < dx else TRIM[1] if x >= dx + dw else WOOD[2])
    for half in (0, 1):
        hx = dx + 1 + half * (dw // 2)
        hw = dw // 2 - 2
        for y in range(dt + 2, H - 4):
            for x in range(hx, hx + hw):
                k = WOOD[3]
                if x == hx: k = WOOD[4]
                if x == hx + hw - 1: k = WOOD[1]
                c.px(x, y, k)
        for (py, ph) in ((dt + 5, 12), (dt + 21, H - dt - 29)):     # top glazed, bottom panel
            for y in range(py, py + ph):
                for x in range(hx + 3, hx + hw - 3):
                    if py == dt + 5:
                        k = WATER[3] if (x + y) % 9 else WATER[5]
                        if y == py or x == hx + 3: k = WOOD[1]
                    else:
                        k = WOOD[2] if (y == py or x == hx + 3) else WOOD[4] if (y == py + ph - 1 or x == hx + hw - 4) else WOOD[3]
                    c.px(x, y, k)
        kx = hx + hw - 4 if half == 0 else hx + 2
        c.px(kx, dt + 30, 'ffc825'); c.px(kx + 1, dt + 30, 'ffa214'); c.px(kx, dt + 31, 'ed7614')
    for y in range(H - 4, H):
        for x in range(dx - 6, dx + dw + 6): c.px(x, y, STONE[5] if y == H - 4 else STONE[4] if y < H - 1 else STONE[2])
    # the sign over the door: a board with painted letters
    tw = len(sign) * 4 + 5
    sx = dx + dw // 2 - tw // 2
    for y in range(dt - 12, dt - 3):
        for x in range(sx, sx + tw):
            c.px(x, y, WOOD[1] if y in (dt - 12, dt - 4) or x in (sx, sx + tw - 1) else WOOD[3])
    for i, ch in enumerate(sign):
        for r, line in enumerate(FONT[ch]):
            for q, v in enumerate(line):
                if v == '#': c.px(sx + 3 + i * 4 + q, dt - 10 + r, 'f9e6cf')
    # a stone plinth along the foot, with shrubs against it between the windows
    for y in range(H - 6, H):
        for x in range(W):
            if dx - 6 <= x < dx + dw + 6: continue
            k = STONE[3] if (x + ((y - H) // 3) * 5) % 10 else STONE[1]
            if y == H - 6: k = STONE[4]
            if y == H - 1: k = STONE[0]
            c.px(x, y, k)
    dress(c, W, H, fy, wall, roof, dx, dw, windows, glass, brick)
    for wx in windows:
        bush(c, wx + 11, H - 7, 10, 6, wx)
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

# ------------------------------------------------------------------ street furniture

IRON = between(['0e071b', '1a1932', '2a2f4e', '424c6e', '657392'])  # 9 shades of painted cast iron
BOTTLE = between(['0c2e44', '134c4c', '1e6f50', '33984b', '5ac54f'])   # painted iron, park green
NAVY = between(['0e071b', '03193f', '00396d', '0069aa', '0098dc'])     # painted iron, deep blue
BRASS = Ramp(['5d2c28', '8a4836', 'e07438', 'edab50', 'ffc825', 'ffeb57'])
BLUEPAINT = between(['03193f', '00396d', '0069aa', '0098dc', '00cdf9'])
REDPAINT = between(['571c27', '891e2b', 'c42430', 'ea323c', 'f5555d'])
LAMPLIGHT = ['ed7614', 'ffa214', 'ffc825', 'ffeb57', 'f9e6cf', 'ffffff']
CONTACT = ('263637', '3e4e3c')  # the shade right under a thing standing on the ground

def slat(c, x0, y0, w, rows, seed):
    """One wooden slat seen from the front-top: lit top edge, grain along its length, a dark end grain."""
    for x in range(x0, x0 + w):
        for j, base in enumerate(rows):
            i = base
            g = noise(x, y0 * 7 + j * 3, 5, seed)
            if 0 < j < len(rows) - 1 and g > 0.68: i -= 1
            if 0 < j < len(rows) - 1 and g < 0.18: i += 1
            if x in (x0, x0 + w - 1): i = min(i, rows[-1] + 1)
            c.px(x, y0 + j, WOOD13[i])
    k = x0 + 5 + h32(seed, 7) % (w - 10)  # a knot
    c.px(k, y0 + len(rows) // 2, WOOD13[rows[-1]]); c.px(k + 1, y0 + len(rows) // 2, WOOD13[rows[-1] + 1])

def parkbench(img, ox, oy):
    """48x36: slatted oak on cast-iron ends with scroll arms."""
    c = Canvas(48, 36)
    P = BOTTLE
    for x in range(5, 44):  # contact shade under the seat and feet
        for y in (33, 34):
            if (x + y) % 2 == 0 or 8 < x < 40: c.px(x, y, CONTACT[0] if y == 33 else CONTACT[1])
    # back legs and uprights behind the backrest
    for x0 in (6, 39):
        for y in range(2, 32):
            c.px(x0, y, P[5]); c.px(x0 + 1, y, P[3]); c.px(x0 + 2, y, P[1])
        c.px(x0, 1, P[6]); c.px(x0 + 1, 1, P[4]); c.px(x0 + 1, 0, P[5])  # finial
    slat(c, 3, 3, 42, (11, 9, 8, 6), 11)
    slat(c, 3, 9, 42, (10, 8, 7, 5), 12)
    for x0 in (6, 39):  # bolts through the back slats
        for y in (4, 10): c.px(x0 + 1, y, P[2]); c.px(x0 + 1, y + 1, P[6])
    # under the backrest, the seat's shadowed back
    for x in range(3, 45): c.px(x, 14, WOOD13[2]); c.px(x, 15, WOOD13[3])
    # seat: three slats seen from above, front slat with its edge showing
    slat(c, 2, 16, 44, (10, 8), 13)
    slat(c, 2, 19, 44, (11, 9), 14)
    slat(c, 2, 22, 44, (12, 10, 9), 15)
    for x in range(3, 45): c.px(x, 18, WOOD13[3]); c.px(x, 21, WOOD13[4])  # gaps between the seat slats
    for x in range(2, 46): c.px(x, 25, WOOD13[5]); c.px(x, 26, WOOD13[3])
    # cast-iron ends: arm rail with a scroll, a curved front leg, a foot
    for x0, d in ((4, 1), (43, -1)):
        for i in range(7): c.px(x0 + d * i, 15, P[6] if i else P[7]); c.px(x0 + d * i, 16, P[3])
        c.px(x0, 17, P[5]); c.px(x0 - d, 17, P[3]); c.px(x0 - d, 18, P[2]); c.px(x0, 19, P[4])  # the scroll
        for y in range(19, 33):
            bow = 1 if 23 < y < 29 else 0
            x = x0 + d * (1 - bow)
            c.px(x, y, P[6] if d > 0 else P[4]); c.px(x + d, y, P[3]); c.px(x + 2 * d, y, P[1])
        for i in range(-1, 4): c.px(x0 + d * i, 33, P[2]); c.px(x0 + d * i, 32, P[5] if i < 2 else P[3])
    # a brass plate on the backrest, two fallen leaves on the seat, moss on a foot
    for x in range(20, 29):
        c.px(x, 10, BRASS[4] if x < 27 else BRASS[3]); c.px(x, 11, BRASS[3]); c.px(x, 12, BRASS[2])
    c.px(20, 10, BRASS[5]); c.px(22, 11, BRASS[1]); c.px(23, 11, BRASS[1]); c.px(25, 11, BRASS[1]); c.px(26, 11, BRASS[1])
    for (x, y, k) in ((12, 19, 'e07438'), (13, 19, 'edab50'), (13, 20, 'c64524'), (14, 20, 'e07438'),
                      (33, 23, 'c42430'), (34, 23, 'ea323c'), (34, 22, 'f5555d'), (35, 23, '891e2b')):
        c.px(x, y, k)
    for (x, y, k) in ((41, 31, '5ac54f'), (42, 32, '33984b'), (40, 32, '99e65f'), (5, 32, '33984b'), (6, 31, '5ac54f')):
        c.px(x, y, k)
    selout(c)
    put(img, c, ox, oy)

def lamppost(img, ox, oy):
    """18x60: a lit lantern on a fluted cast-iron column with a ladder bar and a stepped plinth."""
    c = Canvas(18, 60)
    P = NAVY
    # lantern: cap, finial, four glowing panes split by mullions, a cone below
    c.px(8, 0, P[6]); c.px(9, 0, P[4]); c.px(8, 1, P[5]); c.px(9, 1, P[3])
    for y, (a, b) in enumerate(((6, 11), (4, 13), (2, 15))):
        for x in range(a, b + 1): c.px(x, 2 + y, P[7] if x < 8 and y < 2 else P[5] if x < 10 else P[3])
    for x in range(2, 16): c.px(x, 5, P[1])
    for y in range(6, 15):
        w = 6 - (y - 6) // 4  # the panes taper a touch toward the bottom
        for x in range(9 - w, 9 + w):
            d = abs(x - 8.5) + abs(y - 9.5) * 0.7
            k = LAMPLIGHT[5] if d < 1.4 else LAMPLIGHT[4] if d < 2.4 else LAMPLIGHT[3] if d < 3.6 else LAMPLIGHT[2] if d < 4.8 else LAMPLIGHT[1]
            if x in (9 - w, 8 + w): k = P[4] if x < 9 else P[2]
            elif x in (6, 11) and y > 6: k = P[3]  # mullions
            c.px(x, y, k)
    c.px(9 - 6, 6, P[6])
    for y, (a, b) in enumerate(((4, 13), (5, 12), (6, 11), (7, 10))):
        for x in range(a, b + 1): c.px(x, 15 + y, P[6] if x < 8 else P[4] if x < 10 else P[2])
    # column, lit on the left, with fluting, a ladder bar and two collars
    for y in range(19, 52):
        for x, k in ((7, P[7]), (8, P[5]), (9, P[4]), (10, P[2])): c.px(x, y, k)
        if y % 3 == 0: c.px(9, y, P[3])
    for x in range(4, 15): c.px(x, 22, P[6] if x < 9 else P[3]); c.px(x, 23, P[1])
    c.px(4, 21, P[5]); c.px(14, 21, P[3])
    for y0 in (30, 44):
        for x in range(6, 12): c.px(x, y0, BRASS[5] if x == 6 else BRASS[4] if x < 9 else BRASS[2]); c.px(x, y0 + 1, BRASS[1])
    # plinth: three steps, each lit on its top edge
    for (y0, a, b) in ((52, 6, 11), (54, 5, 12), (56, 4, 13)):
        for x in range(a, b + 1):
            c.px(x, y0, P[7] if x < 9 else P[5]); c.px(x, y0 + 1, P[4] if x < 9 else P[2])
    for x in range(3, 16): c.px(x, 58, CONTACT[0]); c.px(x, 59, CONTACT[1] if 4 < x < 14 else CONTACT[0])
    for x in range(4, 14): c.px(x, 5, BRASS[3] if x < 9 else BRASS[2])  # brass band under the cap
    c.px(8, 0, BRASS[5]); c.px(9, 0, BRASS[3])
    # a basket of flowers hung from the ladder bar
    c.px(14, 24, BRASS[2]); c.px(14, 25, BRASS[2])
    for (y, a, b) in ((26, 12, 16), (27, 12, 16), (28, 13, 15)):
        for x in range(a, b + 1): c.px(x, y, WOOD13[6] if (x + y) % 2 else WOOD13[4])
    for (x, y, k) in ((11, 25, '33984b'), (12, 25, 'f389f5'), (13, 24, 'db3ffd'), (14, 23, 'fdd2ed'), (15, 25, 'f389f5'),
                      (16, 24, '5ac54f'), (17, 25, '33984b'), (16, 26, 'ffeb57'), (11, 26, '1e6f50'), (11, 27, '5ac54f'),
                      (11, 28, '1e6f50'), (17, 27, '33984b'), (17, 28, '1e6f50'), (13, 25, 'ffffff')):
        c.px(x, y, k)
    # ivy climbing the foot of the column
    for (x, y, k) in ((7, 51, '33984b'), (8, 50, '5ac54f'), (10, 49, '1e6f50'), (7, 48, '5ac54f'), (8, 47, '99e65f'),
                      (10, 46, '33984b'), (9, 48, '1e6f50'), (7, 45, '33984b'), (10, 52, '1e6f50'), (6, 53, '5ac54f')):
        c.px(x, y, k)
    c.px(14, 8, 'f9e6cf'); c.px(15, 7, 'c7cfdd')  # a moth at the light
    selout(c)
    put(img, c, ox, oy)

FONT['D'] = ['##.', '#.#', '#.#', '#.#', '##.']
FONT.update({'F': ['###', '#..', '##.', '#..', '#..'], 'I': ['###', '.#.', '.#.', '.#.', '###'],
             'R': ['##.', '#.#', '##.', '#.#', '#.#'], 'E': ['###', '#..', '##.', '#..', '###']})

def board(c, x0, y0, w, h, point, word, seed, paint=None):
    """An arrow board of two planks, nailed, with carved letters painted cream."""
    for y in range(y0, y0 + h):
        a, b = x0, x0 + w - 1
        t = abs(y - (y0 + (h - 1) / 2))
        if point > 0: b += int((h // 2) - t)
        else: a -= int((h // 2) - t)
        for x in range(a, b + 1):
            j = y - y0
            i = 10 if j == 0 else 4 if j == h - 1 else 7 if j < h // 2 else 6
            if j == h // 2: i = 5  # the seam between the planks
            if 0 < j < h - 1 and j != h // 2:
                g = noise(x, y * 5, 4, seed)
                if g > 0.7: i -= 1
                elif g < 0.15: i += 1
            if x in (a, b): i = min(i, 4)
            if paint and x not in (a, b) and 0 < j < h - 1 and noise(x, y, 3, seed + 5) < 0.78:
                c.px(x, y, paint[max(1, min(8, i - 2))])  # painted, chipped back to wood here and there
            else: c.px(x, y, WOOD13[i])
    for nx in (x0 + 2, x0 + w - 3):
        for ny in (y0 + 2, y0 + h - 3): c.px(nx, ny, IRON[4]); c.px(nx, ny + 1, IRON[1]) if False else None
    tx = x0 + (w - (len(word) * 4 - 1)) // 2
    for n, ch in enumerate(word):
        for r, row in enumerate(FONT[ch]):
            for k, on in enumerate(row):
                if on == '#':
                    c.px(tx + n * 4 + k, y0 + 2 + r, 'f9e6cf'); c.px(tx + n * 4 + k, y0 + 3 + r, (paint or WOOD13)[1]) if r == 4 else None

def signpost(img, ox, oy):
    """36x42: a weathered post with two arrow boards, moss and a tuft at its foot."""
    c = Canvas(36, 42)
    for x in range(10, 27):
        c.px(x, 40, CONTACT[0]); c.px(x, 41, CONTACT[1] if 12 < x < 25 else CONTACT[0])
    for y in range(3, 41):  # the post, lit on the left, grain running up it
        for x, i in ((16, 9), (17, 7), (18, 6), (19, 4)):
            if noise(x * 5, y, 4, 33) > 0.7: i -= 1
            c.px(x, y, WOOD13[i])
    for x, i in ((16, 11), (17, 10), (18, 8), (19, 6)): c.px(x, 2, WOOD13[i])  # cut top
    board(c, 3, 5, 27, 10, 1, 'LAB', 41, BLUEPAINT)
    board(c, 8, 18, 25, 10, -1, 'POND', 42, REDPAINT)
    for (x, y, k) in ((15, 39, '1e6f50'), (16, 38, '33984b'), (14, 38, '5ac54f'), (20, 39, '33984b'), (21, 38, '1e6f50'),
                      (13, 39, '33984b'), (22, 39, '5ac54f'), (17, 36, '5f7041'), (18, 37, '3e4e3c'), (16, 37, '8d9a4d')):
        c.px(x, y, k)
    for (x, y) in ((24, 39), (25, 39), (25, 38)): c.px(x, y, STONE[4] if y == 38 else STONE[3])
    # a robin on the post top
    for (x, y, k) in ((17, 0, '5d2c28'), (18, 0, '8a4836'), (16, 1, '391f21'), (17, 1, 'ea323c'), (18, 1, '8a4836'),
                      (19, 1, '5d2c28'), (20, 1, '391f21'), (15, 1, 'edab50'), (17, 2, 'c42430'), (18, 2, 'f9e6cf'), (16, 0, '1c121c')):
        c.px(x, y, k)
    # flowers at the foot
    for (x, y, k) in ((11, 38, 'ffeb57'), (11, 39, '33984b'), (25, 37, 'fdd2ed'), (26, 37, 'f389f5'), (25, 38, 'f389f5'),
                      (25, 39, '33984b'), (12, 37, 'ffffff'), (10, 37, 'ffffff'), (11, 36, 'ffffff'), (27, 39, '1e6f50')):
        c.px(x, y, k)
    selout(c)
    put(img, c, ox, oy)

# ------------------------------------------------------------------ lab furniture

STONE13 = between(STONE)
RESIN = between(['0e071b', '0c2e44', '134c4c', '1e6f50', '33984b'])  # teal lab worktop
GLASS = ['c7cfdd', 'ffffff', '92a1b9']
MINT = between(['134c4c', '1e6f50', '33984b', '5ac54f', '99e65f', 'd3fc7e'])
CREAMP = between(['5d2c28', '8a4836', 'bf6f4a', 'e69c69', 'f6ca9f', 'f9e6cf'])

def box(c, x, y, w, h, k):
    for j in range(y, y + h):
        for i in range(x, x + w): c.px(i, j, k)

def oak_front(c, x0, y0, w, h, seed):
    """A panel of oak, grain running across, lit top edge, shaded bottom."""
    for y in range(y0, y0 + h):
        for x in range(x0, x0 + w):
            j = y - y0
            i = 9 if j == 0 else 3 if j == h - 1 else 7
            g = noise(x, y * 6, 6, seed)
            if 0 < j < h - 1: i += 1 if g > 0.8 else -1 if g < 0.14 else 0
            if x == x0: i = max(i, 9)
            if x == x0 + w - 1: i = 4
            c.px(x, y, WOOD13[i])

def handle(c, x, y, w):
    for i in range(w): c.px(x + i, y, BRASS[4] if i < w - 1 else BRASS[2]); c.px(x + i, y + 1, BRASS[1])
    c.px(x, y, BRASS[5])

def labbench(img, ox, oy):
    """144x66: a teal resin worktop on oak drawers, covered in the bits of a working lab."""
    c = Canvas(144, 66)
    # worktop: the top seen from above, flecked, with a lit back edge and a rounded front lip
    for y in range(22, 44):
        for x in range(2, 142):
            i = 3 if y < 25 else 4
            if y == 22: i = 6
            if h32(x, y, 5) % 67 == 0: i = 6
            elif h32(x, y, 6) % 89 == 0: i = 2
            c.px(x, y, RESIN[i])
    for x in range(2, 142): c.px(x, 44, RESIN[7]); c.px(x, 45, RESIN[5]); c.px(x, 46, RESIN[2])
    for (x, y) in ((128, 25), (129, 25), (130, 26), (130, 27), (129, 28), (128, 28), (127, 27), (127, 26)): c.px(x, y, RESIN[6])  # a mug ring
    for i in range(7): c.px(46 + i, 41 - (i % 2), RESIN[5])  # a scuff
    base = {(x, y): c.get(x, y) for y in range(22, 44) for x in range(2, 142)}
    # drawers
    box(c, 2, 47, 140, 17, WOOD13[2])
    for n, x0 in enumerate((4, 51, 98)):
        oak_front(c, x0, 48, 44, 14, 20 + n)
        handle(c, x0 + 18, 53, 8)
        box(c, x0 + 15, 50, 14, 2, 'f9e6cf'); tiny(c, x0 + 16, 50, ('GLASS', 'TIPS ', 'GELS ')[n].replace('S', 'S ')[:12], '424c6e')
        for (sx, sy) in ((x0 + 1, 49), (x0 + 42, 49), (x0 + 1, 60), (x0 + 42, 60)): c.px(sx, sy, STONE13[9]); c.px(sx + 1, sy + 1, WOOD13[2]) if sx < x0 + 40 else None
    for x in range(2, 142): c.px(x, 64, CONTACT[0]); c.px(x, 65, CONTACT[1])
    # test-tube rack (oak) with five tubes of colour, back left
    tubes = (('5ac54f', '33984b', '99e65f'), ('00cdf9', '0098dc', '94fdff'), ('ffa214', 'e07438', 'ffc825'),
             ('db3ffd', '93388f', 'f389f5'), ('ea323c', 'c42430', 'f5555d'))
    for n, (k, d, l) in enumerate(tubes):
        x = 14 + n * 6
        for y in range(6, 24):
            c.px(x, y, GLASS[0]); c.px(x + 2, y, GLASS[2]); c.px(x + 1, y, 'ffffff' if y < 9 else GLASS[0])
        for y in range(13 + n % 3 * 2, 24): c.px(x, y, l if y == 13 + n % 3 * 2 else k); c.px(x + 1, y, k); c.px(x + 2, y, d)
        c.px(x, 5, d); c.px(x + 1, 5, k); c.px(x + 2, 5, d)  # caps
    for y in range(20, 28):
        for x in range(11, 45): c.px(x, y, WOOD13[9] if y == 20 else WOOD13[7] if y < 24 else WOOD13[5] if y < 27 else WOOD13[3])
    # chunky cream monitor showing a circuit, with a sticky note
    for y in range(2, 30):
        for x in range(50, 88):
            c.px(x, y, CREAMP[10] if y == 2 or x == 50 else CREAMP[6] if x == 87 or y == 29 else CREAMP[8])
    for y in range(5, 26):
        for x in range(54, 84): c.px(x, y, '0c2e44' if (y // 2) % 2 else '134c4c')
    for x in range(57, 81): c.px(x, 16, '0098dc')
    for (x, y, k) in ((59, 13, '5ac54f'), (59, 14, '5ac54f'), (59, 15, '5ac54f'), (60, 13, '5ac54f'), (61, 13, '5ac54f'),
                      (64, 14, 'ffc825'), (65, 14, 'ffc825'), (64, 15, 'ffc825'), (65, 15, 'ffc825')):
        c.px(x, y, k)
    box(c, 68, 13, 7, 5, '00cdf9'); box(c, 69, 14, 5, 1, '94fdff')
    for (x, y) in ((77, 12), (78, 12), (79, 12), (78, 13), (78, 14), (78, 15)): c.px(x, y, 'ea323c')
    for x in range(56, 70): c.px(x, 8, '5ac54f' if x < 64 else '33984b')
    for x in range(56, 64): c.px(x, 10, '33984b')
    box(c, 80, 4, 6, 6, 'ffeb57'); box(c, 80, 9, 6, 1, 'ffc825'); c.px(81, 6, 'ffa214'); c.px(82, 6, 'ffa214'); c.px(83, 6, 'ffa214')
    c.px(84, 27, '5ac54f'); c.px(85, 27, '99e65f')  # power light
    box(c, 64, 30, 10, 3, CREAMP[6]); box(c, 60, 33, 18, 2, CREAMP[5])
    # keyboard
    for y in range(36, 42):
        for x in range(56, 84):
            k = CREAMP[9] if y == 36 else CREAMP[5] if y == 41 else CREAMP[8] if (x + (y % 2)) % 3 else CREAMP[6]
            c.px(x, y, k)
    # red mug with steam and a tea tag
    for y in range(28, 37):
        for x in range(92, 99): c.px(x, y, 'f5555d' if x == 92 else 'ea323c' if x < 96 else 'c42430' if x < 98 else '891e2b')
    for x in range(93, 98): c.px(x, 28, '571c27')
    for (x, y) in ((99, 30), (100, 31), (100, 32), (99, 33)): c.px(x, y, 'c42430')
    c.px(97, 29, 'f6ca9f'); c.px(97, 30, 'ffffff'); c.px(98, 31, 'ffffff')
    for (x, y) in ((94, 26), (95, 25), (94, 24), (96, 22), (95, 23)): c.px(x, y, 'c7cfdd' if y > 23 else 'ffffff')
    # conical flask, green and bubbling
    for y in range(8, 34):
        if y < 18:
            for x in (110, 113): c.px(x, y, GLASS[2] if x == 113 else GLASS[0])
            c.px(111, y, 'ffffff' if y < 12 else GLASS[0]); c.px(112, y, GLASS[0])
        else:
            w = (y - 18) // 2 + 2
            for x in range(111 - w, 113 + w):
                liquid = y > 23
                k = ('99e65f' if x < 110 else '5ac54f' if x < 115 else '33984b') if liquid else GLASS[0]
                if x == 111 - w: k = 'ffffff' if not liquid else 'd3fc7e'
                if x == 112 + w: k = GLASS[2] if not liquid else '1e6f50'
                c.px(x, y, k)
    for (x, y) in ((110, 26), (113, 28), (111, 21), (112, 15), (111, 6)): c.px(x, y, 'd3fc7e')
    for x in range(102, 122): c.px(x, 34, RESIN[2])
    # open lab notebook with handwriting and a pencil
    for y in range(26, 41):
        for x in range(118, 140):
            k = 'f9e6cf' if x < 128 else 'ffffff' if x > 129 else CREAMP[6]
            if y == 40: k = CREAMP[5]
            c.px(x, y, k)
    for y in range(29, 39, 2):
        for x in range(120, 127):
            if h32(x, y, 3) % 4: c.px(x, y, '424c6e')
        for x in range(131, 138):
            if h32(x, y, 4) % 3: c.px(x, y, '424c6e')
    box(c, 131, 29, 3, 3, '5ac54f')
    for i in range(12): c.px(122 + i, 41 - i // 4, 'ffc825' if i > 1 else 'f9e6cf'); c.px(122 + i, 42 - i // 4, 'e07438')
    c.px(121, 42, '3d3d3d')
    # petri dish with colonies, and a pipette lying by it
    for y in range(36, 42):
        for x in range(10, 24):
            d = ((x - 16.5) / 7) ** 2 + ((y - 38.5) / 3) ** 2
            if d <= 1: c.px(x, y, GLASS[2] if d > 0.7 else 'fdd2ed')
    for (x, y, k) in ((14, 38, 'ffc825'), (17, 37, 'ea323c'), (19, 39, '5ac54f'), (15, 40, 'f389f5'), (18, 39, 'ffc825')): c.px(x, y, k)
    for i in range(16): c.px(28 + i, 38, GLASS[0] if i < 12 else '0098dc'); c.px(28 + i, 39, GLASS[2] if i < 12 else '00396d')
    c.px(28, 38, 'ffffff')
    # tube rack holes, tube labels
    for n in range(5):
        x = 14 + n * 6
        c.px(x - 1, 20, WOOD13[4]); c.px(x + 3, 20, WOOD13[4]); box(c, x, 17, 3, 1, 'ffffff'); c.px(x + 2, 17, GLASS[0])
    tiny(c, 16, 25, 'PLASMIDS  01-05', WOOD13[3])
    # monitor: vents, glare, badge, cable to the wall
    for x in range(56, 82, 3): c.px(x, 3, CREAMP[6])
    for i in range(5): c.px(76 + i, 22 - i, '1e6f50'); c.px(77 + i, 22 - i, '1e6f50')
    box(c, 66, 27, 6, 1, CREAMP[5]); c.px(66, 27, 'ea323c')
    for (x, y) in ((88, 20), (89, 21), (90, 22), (91, 23), (92, 23), (93, 22)): c.px(x, y, '1a1932')
    # mug: bounce light on its shadow side and the tea-bag tag
    for y in range(30, 36): c.px(97, y, 'c42430')
    c.px(91, 30, 'f9e6cf'); c.px(91, 31, 'ffc825'); c.px(92, 29, 'f9e6cf')
    # flask graduations and a cork
    for y in (26, 29, 32): c.px(108 if y > 28 else 109, y, 'ffffff')
    box(c, 110, 6, 4, 2, WOOD13[7]); c.px(110, 6, WOOD13[10]); c.px(113, 7, WOOD13[4])
    # notebook ribbon
    for y in range(40, 44): c.px(133, y, 'ea323c' if y < 43 else 'c42430')
    cast(c, (2, 22, 142, 44), base)
    selout(c)
    put(img, c, ox, oy)

def labscope(img, ox, oy):
    """48x66: a cream and teal microscope with brass-ringed lenses, its sample glowing, on an oak cabinet."""
    c = Canvas(48, 66)
    # cabinet: oak top, one drawer, plinth
    for x in range(4, 44): c.px(x, 36, WOOD13[10]); c.px(x, 37, WOOD13[8]); c.px(x, 38, WOOD13[6])
    box(c, 4, 39, 40, 24, WOOD13[2])
    oak_front(c, 6, 40, 36, 10, 31); handle(c, 20, 44, 8)
    oak_front(c, 6, 52, 36, 9, 32)
    for x in range(4, 44): c.px(x, 63, CONTACT[0]); c.px(x, 64, CONTACT[1]); c.px(x, 62, WOOD13[3])
    # foot of the scope
    for y in range(30, 36):
        for x in range(10, 38): c.px(x, y, CREAMP[10] if y == 30 else CREAMP[8] if x < 30 else CREAMP[6])
    for x in range(10, 38): c.px(x, 35, CREAMP[4]); c.px(x, 31, MINT[6])
    # arm: a curved cream pillar up the back
    for y in range(8, 31):
        bend = 0 if y > 14 else (14 - y) // 3
        for i, k in enumerate((CREAMP[10], CREAMP[9], CREAMP[8], CREAMP[6], CREAMP[4])): c.px(28 - bend + i, y, k)
    # focus knobs
    for (x, y) in ((33, 20), (33, 24)):
        box(c, x, y, 4, 3, STONE13[6]); c.px(x, y, 'ffffff'); c.px(x + 3, y + 2, STONE13[3])
    # stage with its light and slide; the sample glows blue
    for x in range(6, 32): c.px(x, 22, STONE13[10]); c.px(x, 23, STONE13[7]); c.px(x, 24, STONE13[4])
    box(c, 11, 21, 14, 1, 'c7cfdd'); box(c, 15, 20, 6, 2, '00cdf9'); c.px(16, 20, '94fdff'); c.px(19, 21, '0098dc')
    for y in range(25, 30):
        for x in range(15, 21): c.px(x, y, 'ffeb57' if y < 26 else CREAMP[8] if x < 18 else CREAMP[6])
    # head and tube, eyepiece in black with a glint
    for y in range(4, 12):
        for x in range(14, 31): c.px(x, y, CREAMP[10] if y == 4 else CREAMP[8] if x < 24 else CREAMP[6])
    for x in range(14, 31): c.px(x, 10, MINT[7]); c.px(x, 11, MINT[4])
    for y in range(0, 5):
        for x in range(16, 22): c.px(x, y, '1b1b1b' if x > 19 else '3d3d3d')
    c.px(17, 1, 'ffffff'); box(c, 15, 4, 8, 1, BRASS[3])
    # turret with two objectives, brass rings, a glint on each lens
    for y in range(12, 15):
        for x in range(13, 26): c.px(x, y, STONE13[8] if y == 12 else STONE13[5])
    for (x0, ln) in ((15, 5), (21, 4)):
        for y in range(15, 15 + ln):
            c.px(x0, y, STONE13[9]); c.px(x0 + 1, y, STONE13[6]); c.px(x0 + 2, y, STONE13[3])
        c.px(x0, 15 + ln // 2, BRASS[4]); c.px(x0 + 1, 15 + ln // 2, BRASS[3]); c.px(x0 + 2, 15 + ln // 2, BRASS[2])
        c.px(x0 + 1, 14 + ln, '94fdff')
    # a teal badge on the arm and a slide box on the cabinet
    box(c, 29, 15, 2, 3, MINT[9]); c.px(29, 15, 'ffffff')
    for y in range(31, 36):
        for x in range(38, 45): c.px(x, y, 'ea323c' if y == 31 else 'c42430' if x < 43 else '891e2b')
    for (x, y) in ((7, 41), (40, 41), (7, 53), (40, 53)): c.px(x, y, STONE13[9])
    for (x, y) in ((35, 31), (36, 32), (37, 33), (38, 34), (39, 35)): c.px(x, y, '1a1932')  # the lamp lead
    tiny(c, 29, 33, '40X', CREAMP[4])
    selout(c)
    put(img, c, ox, oy)

def labincubator(img, ox, oy):
    """48x66: a mint enamel incubator, warm inside, shelves of glowing dishes, a dial reading 37."""
    c = Canvas(48, 66)
    for y in range(2, 62):
        for x in range(4, 44):
            k = MINT[9] if x == 4 or y == 2 else MINT[7] if x < 40 else MINT[5] if x < 43 else MINT[3]
            c.px(x, y, k)
    for x in range(4, 44): c.px(x, 1, MINT[10]); c.px(x, 0, MINT[8])
    # rounded corners
    for (x, y) in ((4, 0), (43, 0), (4, 61), (43, 61)): c.px(x, y, (0, 0, 0, 0)) if False else None
    # window with a chrome frame, warm light inside, three shelves of dishes
    for y in range(6, 40):
        for x in range(8, 36):
            edge = x in (8, 35) or y in (6, 39)
            c.px(x, y, STONE13[10] if edge and (x == 8 or y == 6) else STONE13[5] if edge else
                 ('ffc825' if y < 9 else 'edab50' if y < 20 else 'e07438' if y < 30 else 'c64524'))
    for y0 in (16, 26, 36):
        for x in range(9, 35): c.px(x, y0, STONE13[8]); c.px(x, y0 + 1, STONE13[4])
        for n, col in enumerate((('5ac54f', '99e65f'), ('00cdf9', '94fdff'), ('f389f5', 'fdd2ed'), ('ffeb57', 'ffffff'))):
            x = 11 + n * 6 + (y0 // 13) % 2
            for i in range(5): c.px(x + i, y0 - 1, GLASS[0])
            c.px(x + 1, y0 - 2, col[0]); c.px(x + 2, y0 - 2, col[1]); c.px(x + 3, y0 - 2, col[0])
    for (x, y) in ((10, 8), (11, 8), (10, 9)): c.px(x, y, 'ffffff')  # glass glint
    for i in range(6): c.px(30 - i, 8 + i, 'f9e6cf')
    # chrome handle
    for y in range(14, 32): c.px(38, y, 'ffffff' if y < 16 else STONE13[9]); c.px(39, y, STONE13[5])
    c.px(38, 13, STONE13[6]); c.px(38, 32, STONE13[3])
    # control panel: LED readout "37", a red dial, two lights
    box(c, 8, 43, 28, 12, MINT[3]); box(c, 9, 44, 26, 10, '0e071b')
    for (x, y) in ((11, 46), (12, 46), (13, 46), (13, 47), (12, 48), (13, 49), (13, 50), (11, 51), (12, 51), (13, 51),
                   (15, 46), (16, 46), (17, 46), (17, 47), (17, 48), (16, 49), (16, 50), (16, 51)):
        c.px(x, y, '5ac54f')
    c.px(19, 46, '5ac54f')
    for y in range(45, 53):
        for x in range(23, 31):
            d = (x - 26.5) ** 2 + (y - 48.5) ** 2
            if d < 13: c.px(x, y, 'f5555d' if d < 4 and x < 27 else 'ea323c' if d < 9 else 'c42430')
    c.px(27, 46, 'ffffff'); c.px(32, 46, 'ea323c'); c.px(32, 49, '5ac54f')
    # a sticky note with a doodle, feet
    box(c, 30, 4, 7, 7, 'f389f5'); box(c, 30, 10, 7, 1, 'db3ffd'); c.px(32, 6, '93388f'); c.px(34, 7, '93388f'); c.px(33, 8, '93388f')
    for x0 in (6, 38):
        box(c, x0, 62, 4, 2, STONE13[4]); c.px(x0, 62, STONE13[8])
    for x in range(4, 44): c.px(x, 64, CONTACT[0]); c.px(x, 65, CONTACT[1])
    for y in range(4, 41): c.px(6, y, MINT[4]) if y % 12 else c.px(6, y, STONE13[7])  # door seam and hinges
    for y in (8, 20, 32): c.px(5, y, STONE13[9]); c.px(5, y + 1, STONE13[5])
    box(c, 15, 57, 14, 3, STONE13[8]); tiny(c, 16, 58, 'INCU-37', STONE13[3])
    for (x, y) in ((6, 4), (41, 4), (6, 59), (41, 59)): c.px(x, y, STONE13[9])
    selout(c)
    put(img, c, ox, oy)

# ------------------------------------------------------------------ finishing passes

def shade(k, f, shift=(0.0, -0.02, 0.06)):
    """A darker (f < 1) or lighter (f > 1) palette colour, pulled cool in shadow and warm in light."""
    r, g, b = k[:3]
    if f < 1: r, g, b = r * f + 255 * shift[0], g * f + 255 * shift[1], b * f + 255 * shift[2]
    else: r, g, b = r + (255 - r) * (f - 1), g + (255 - g) * (f - 1) * 0.9, b + (255 - b) * (f - 1) * 0.6
    h = '%02x%02x%02x' % tuple(max(0, min(255, int(v))) for v in (r, g, b))
    return snap(h)

def selout(c):
    """A coloured outline: each edge pixel takes a darker shade of its own colour, softer on the lit top left."""
    edge = []
    for y in range(c.h):
        for x in range(c.w):
            k = c.get(x, y)
            if k[3] == 0: continue
            out = [(dx, dy) for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))
                   if not (0 <= x + dx < c.w and 0 <= y + dy < c.h) or c.get(x + dx, y + dy)[3] == 0]
            if out: edge.append((x, y, k, out))
    for (x, y, k, out) in edge:
        lit = all(d in ((-1, 0), (0, -1)) for d in out)
        c.px(x, y, shade(k, 0.72 if lit else 0.45))

def cast(c, region, base, dx=2, dy=1):
    """Shadows thrown down-right onto a surface by anything standing on it. base: the surface pixels before."""
    x0, y0, x1, y1 = region
    before = {k: c.get(*k) for k in base}
    for y in range(y0, y1):
        for x in range(x0, x1):
            if before.get((x, y)) != base.get((x, y)): continue
            sx, sy = x - dx, y - dy
            if (sx, sy) in base and before[(sx, sy)] != base[(sx, sy)]:
                c.px(x, y, shade(c.get(x, y), 0.6))

def tiny(c, x, y, text, k):
    """A 1-pixel-high scribble standing for printed text: dashes of varying length."""
    for i, ch in enumerate(text):
        if ch != ' ': c.px(x + i, y, k)

def glass_plants(c, W, H, fy):
    """Plants crowding up behind the panes, then the glazing bars over them."""
    for n in range(14):
        hh = h32(n, 909)
        bush(c, 6 + hh % (W - 12), H - 10 - (hh >> 8) % 26, 6 + (hh >> 16) % 6, 5 + (hh >> 20) % 4, n * 3 + 1)
    for y in range(fy + 2, H - 6):
        for x in range(W):
            if x % 16 == 0: c.px(x, y, TRIM[3]); c.px(x + 1, y, TRIM[1])
            elif (y - fy) % 16 == 0: c.px(x, y, TRIM[2])
            elif (x + (y - fy)) % 29 == 0: c.px(x, y, WATER[6])

def bush(c, cx, cy, rx, ry, seed):
    """A leafy shrub: a dark bed, then small lit leaves, densest and brightest at the top left."""
    def inside(x, y):
        return ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1 - (noise(x, y, 3, seed) - 0.5) * 0.5
    for y in range(cy - ry - 1, cy + ry + 1):
        for x in range(cx - rx - 1, cx + rx + 2):
            if inside(x, y): c.px(x, y, FOLIAGE[1][0] if y > cy else FOLIAGE[2][0])
    for n in range(int(rx * ry * 1.6)):
        hh = h32(n, seed, 77)
        x, y = cx - rx + hh % (2 * rx), cy - ry + (hh >> 8) % (2 * ry)
        if not inside(x, y): continue
        v = 0.75 - (x - cx) / rx * 0.25 - (y - cy) / ry * 0.45 + ((hh >> 16) % 100 - 50) / 300
        lv = max(1, min(8, int(v * 7.5)))
        top, under = LEAVES[(hh >> 20) % len(LEAVES)]
        alt = (hh >> 24) % 5 == 0
        for (sx, sy) in top: c.px(x + sx, y + sy, FOLIAGE[lv][alt])
        for (sx, sy) in under: c.px(x + sx, y + sy, FOLIAGE[lv - 1][alt])
    if seed % 2:  # a few blossoms
        for n in range(4):
            hh = h32(n, seed, 78); x, y = cx - rx // 2 + hh % rx, cy - ry // 2 + (hh >> 8) % ry
            if inside(x, y): c.px(x, y, ('fdd2ed', 'ffffff', 'f389f5', 'ffeb57')[n]); c.px(x + 1, y + 1, 'db3ffd' if n % 2 else 'edab50')
    for x in range(cx - rx, cx + rx + 1): c.px(x, cy + ry, CONTACT[0])

CURTAIN = {'cream': ('ea323c', 'c42430'), 'brick': ('ffc825', 'e07438'), 'glass': ('5ac54f', '33984b')}

def dress(c, W, H, fy, wall, roof, dx, dw, windows, glass, brick):
    """The finishing layer for a building: weathered boards, moss on the roof, curtains, a drainpipe,
    a lamp by the door, a letterbox and number, ivy, and the shade low on the wall."""
    top = 6
    # roof: moss and lichen on the tiles, heavier toward the bottom and the shaded right
    if not glass:
        for y in range(top + 1, fy - 1):
            for x in range(W):
                m = noise(x, y, 4, 401) + (y - top) / 120.0 + x / W * 0.08
                if m > 0.97: c.px(x, y, MOSS[4] if noise(x, y, 2, 402) > 0.55 else MOSS[3])
                elif m > 0.94 and h32(x, y, 403) % 3 == 0: c.px(x, y, MOSS[3])
        for x in range(0, W, 2): c.px(x, top, roof[4] if x % 4 else roof[3])
    # wall: some boards a touch lighter or darker, the odd nail, weather staining, shade low down
    if not glass:
        for y in range(fy + 3, H - 6):
            for x in range(1, W - 1):
                k = c.get(x, y)
                if not brick and (y - fy) % 5 in (1, 2) and h32(x // 14, (y - fy) // 5, 9) % 5 == 0: c.px(x, y, shade(k, 1.06))
                if y > H - 14 and (x + y) % 2 == 0 and c.get(x, y) in (rgb(wall[3]), rgb(wall[4]), rgb(wall[2])): c.px(x, y, shade(k, 0.88))
    # curtains in every window, tied back, and a pot plant on one sill inside
    kind = 'glass' if glass else 'brick' if brick else 'cream'
    a, b = CURTAIN[kind]
    for n, wx in enumerate(windows):
        y0 = fy + 12
        for y in range(y0, y0 + 18):
            w = 3 if y < y0 + 10 else 2
            for i in range(w):
                c.px(wx + 2 + i, y, a if i == 0 else b); c.px(wx + 19 - i, y, a if i == w - 1 else b)
        c.px(wx + 4, y0 + 9, BRASS[4]); c.px(wx + 17, y0 + 9, BRASS[4])
        if n % 2 == 0:
            box(c, wx + 9, y0 + 15, 4, 3, 'c64524'); c.px(wx + 9, y0 + 15, 'e07438')
            for (px_, py_) in ((10, 13), (11, 12), (12, 13), (9, 14), (11, 14), (13, 14)): c.px(wx + px_, y0 + py_, '33984b' if py_ > 12 else '5ac54f')
    # drainpipe at the right corner with brackets, a hopper at the top and a shoe at the foot
    px0 = W - 7
    for y in range(fy - 1, H - 2):
        c.px(px0, y, STONE13[9]); c.px(px0 + 1, y, STONE13[6]); c.px(px0 + 2, y, STONE13[3])
        if (y - fy) % 16 == 8: c.px(px0 - 1, y, STONE13[4]); c.px(px0 + 3, y, STONE13[2])
    box(c, px0 - 1, fy - 2, 5, 3, STONE13[6]); c.px(px0 - 1, fy - 2, STONE13[10])
    c.px(px0 + 3, H - 3, STONE13[5]); c.px(px0 + 4, H - 3, STONE13[3])
    # a lamp beside the door: brass bracket, warm glass
    lx, ly = dx + dw + 8, H - 58
    if lx + 5 < W - 8:
        c.px(lx, ly + 3, BRASS[2]); c.px(lx + 1, ly + 3, BRASS[3])
        box(c, lx + 2, ly, 4, 7, BRASS[2]); box(c, lx + 3, ly + 1, 2, 5, 'ffeb57'); c.px(lx + 3, ly + 1, 'ffffff')
        c.px(lx + 3, ly - 1, BRASS[4]); c.px(lx + 4, ly - 1, BRASS[3])
    # door: a brass letterbox, a house number, a kick plate, a doormat on the step
    dt = max(fy + 4, H - 64)
    box(c, dx + 3, dt + 36, 10, 2, BRASS[3]); c.px(dx + 3, dt + 36, BRASS[5]); box(c, dx + 4, dt + 37, 8, 1, BRASS[1])
    box(c, dx + dw // 2 + 6, dt + 22, 5, 5, BRASS[3]); c.px(dx + dw // 2 + 6, dt + 22, BRASS[5]); c.px(dx + dw // 2 + 8, dt + 23, BRASS[1]); c.px(dx + dw // 2 + 8, dt + 24, BRASS[1]); c.px(dx + dw // 2 + 8, dt + 25, BRASS[1])
    for half in (0, 1):
        box(c, dx + 2 + half * (dw // 2), H - 8, dw // 2 - 4, 3, BRASS[2]); c.px(dx + 2 + half * (dw // 2), H - 8, BRASS[4])
    for y in range(H - 3, H):
        for x in range(dx + 4, dx + dw - 4): c.px(x, y, ('891e2b', 'c42430')[(x // 2 + y) % 2] if y < H - 1 else '571c27')
    # ivy up the left corner
    for n in range(40):
        hh = h32(n, W, 501)
        x, y = 1 + hh % 14, H - 7 - (hh >> 8) % max(8, (H - fy) - 10)
        if x > 12 - (H - y) // 8: continue
        top_, under = LEAVES[(hh >> 20) % len(LEAVES)]
        for (sx, sy) in top_: c.px(x + sx, y + sy, ('33984b', '5ac54f', '1e6f50')[(hh >> 16) % 3])
        for (sx, sy) in under: c.px(x + sx, y + sy, '134c4c')
    selout(c)

# ------------------------------------------------------------------ campus pieces

def ellipse_fill(c, cx, cy, rx, ry, fn):
    for y in range(int(cy - ry) - 1, int(cy + ry) + 2):
        for x in range(int(cx - rx) - 1, int(cx + rx) + 2):
            d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2
            if d <= 1: fn(x, y, d)

def fountain(img, ox, oy):
    """72x60: a stone basin with clear water, a carved column, an upper bowl spilling over, coins and a pigeon."""
    c = Canvas(72, 60)
    ellipse_fill(c, 36, 50, 34, 9, lambda x, y, d: c.px(x, y, CONTACT[0] if d > 0.8 else CONTACT[1]))
    # the basin wall (front face), then its rim seen from above, then the water inside
    ellipse_fill(c, 36, 44, 33, 12, lambda x, y, d: c.px(x, y, STONE13[7] if x < 30 else STONE13[5] if x < 56 else STONE13[3]))
    for x in range(3, 70):
        for y in range(44, 52):
            if ((x - 36) / 33) ** 2 + ((y - 44) / 12) ** 2 <= 1 and y > 44 + 7 * (1 - ((x - 36) / 33) ** 2) ** 0.5 - 1:
                k = STONE13[6] if x < 30 else STONE13[4] if x < 56 else STONE13[2]
                if (x // 6 + y // 3) % 2 == 0 and y % 3 == 0: k = STONE13[3]
                c.px(x, y, k)
    ellipse_fill(c, 36, 40, 33, 11, lambda x, y, d: c.px(x, y, STONE13[11] if y < 36 and x < 40 else STONE13[9] if d > 0.82 else STONE13[8]))
    def water(x, y, d):
        k = WATER[2] if d > 0.8 else WATER[3]
        if y < 37 and d > 0.7: k = WATER[1]  # the inner wall's shadow on the water
        if (y % 3 == 0) and h32(x // 3, y, 21) % 4 == 0: k = WATER[4]
        if (x - 2 * y) % 17 == 0 and d < 0.7: k = WATER[5]
        c.px(x, y, k)
    ellipse_fill(c, 36, 41, 29, 8, water)
    for (x, y) in ((18, 42), (47, 44), (28, 45)): c.px(x, y, BRASS[4]); c.px(x + 1, y, BRASS[2])  # wishes
    for (x, y) in ((52, 39), (53, 39), (54, 40), (52, 40), (53, 40)): c.px(x, y, '33984b')
    c.px(53, 39, '5ac54f'); c.px(52, 39, 'fdd2ed')  # lily pad and flower
    ellipse_fill(c, 36, 43, 8, 2.5, lambda x, y, d: c.px(x, y, WATER[5] if d > 0.6 else WATER[4]))  # ripples at the column's foot
    # column with carved bands
    for y in range(14, 44):
        for x, k in ((33, STONE13[11]), (34, STONE13[9]), (35, STONE13[8]), (36, STONE13[7]), (37, STONE13[6]), (38, STONE13[4]), (39, STONE13[3])):
            if y in (24, 25, 34) and x != 39: k = STONE13[4] if y == 25 else STONE13[10]
            c.px(x, y, k)
    # upper bowl
    ellipse_fill(c, 36, 15, 13, 4, lambda x, y, d: c.px(x, y, STONE13[11] if x < 33 and y < 15 else STONE13[8] if d > 0.6 else WATER[4]))
    for x in range(23, 50):
        c.px(x, 18, STONE13[5] if x < 44 else STONE13[3]); c.px(x, 19, STONE13[3])
    # jets and falling water, splashes where it lands
    for y in range(3, 14): c.px(36, y, WATER[5] if y % 3 else WATER[6]); c.px(35, y + 1, WATER[4] if y > 6 else WATER[5])
    c.px(36, 2, WATER[6]); c.px(35, 3, WATER[5]); c.px(37, 3, WATER[5])
    for side in (-1, 1):
        for i in range(18):
            x = 36 + side * (12 + i // 5); y = 18 + i
            c.px(x, y, WATER[6] if i % 4 == 0 else WATER[5] if i % 2 else WATER[4])
        for (dx_, dy_) in ((0, 0), (1, -1), (-1, -1), (2, 0)): c.px(36 + side * 15 + dx_, 37 + dy_, WATER[6])
    # a pigeon on the rim
    for (x, y, k) in ((8, 34, '657392'), (9, 34, '92a1b9'), (10, 34, '92a1b9'), (9, 33, '657392'), (8, 33, '424c6e'),
                      (7, 33, 'edab50'), (11, 34, '424c6e'), (9, 35, 'e07438'), (10, 35, 'e07438'), (8, 32, '424c6e'), (9, 32, '33984b')):
        c.px(x, y, k)
    # moss at the foot
    for n in range(14):
        hh = h32(n, 333); x = 8 + hh % 56
        if ((x - 36) / 33) ** 2 < 0.9: c.px(x, 53 + (hh >> 8) % 2, ('33984b', '5ac54f', '1e6f50')[n % 3])
    selout(c)
    put(img, c, ox, oy)

def market(img, ox, oy):
    """72x60: a striped awning over crates of fruit, a chalk price board, a brass scale and strings of garlic."""
    c = Canvas(72, 60)
    for x in range(4, 68): c.px(x, 58, CONTACT[0]); c.px(x, 59, CONTACT[1])
    # posts
    for x0 in (6, 64):
        for y in range(10, 58): c.px(x0, y, WOOD13[8]); c.px(x0 + 1, y, WOOD13[5]); c.px(x0 + 2, y, WOOD13[3])
    # awning: stripes, lit along the top, shaded underside and a scalloped hem
    for y in range(2, 16):
        for x in range(2, 70):
            red = (x // 6) % 2 == 0
            r = REDPAINT if red else CREAMP
            i = 9 if y < 4 else 7 if y < 10 else 5
            if not red: i = min(11, i + 1)
            if y == 2: i = 10
            c.px(x, y, r[min(i, len(r) - 1)])
    for x in range(2, 70):
        red = (x // 6) % 2 == 0
        dip = 2 if x % 6 in (2, 3) else 1 if x % 6 in (1, 4) else 0
        for y in range(16, 17 + dip): c.px(x, y, (REDPAINT if red else CREAMP)[5 if red else 7])
        c.px(x, 17 + dip, (REDPAINT if red else CREAMP)[2])
    for x in range(8, 64): c.px(x, 20, WOOD13[2]); c.px(x, 21, WOOD13[1])  # shade under the awning
    # garlic strings
    for x0 in (10, 58):
        for y in range(19, 30):
            c.px(x0, y, 'f9e6cf' if y % 3 else 'e69c69'); c.px(x0 + 1, y, 'c7cfdd' if y % 3 else '92a1b9')
    # chalk price board
    box(c, 26, 22, 20, 12, WOOD13[6]); box(c, 27, 23, 18, 10, '1e6f50')
    tiny(c, 29, 25, 'APPLES 2', 'ffffff'); tiny(c, 29, 27, 'PEARS  3', 'f9e6cf'); tiny(c, 29, 29, 'CARROT 1', 'ffffff'); c.px(41, 31, 'ffeb57')
    # the table and its oak front
    for x in range(4, 68): c.px(x, 36, WOOD13[10]); c.px(x, 37, WOOD13[8])
    oak_front(c, 4, 46, 64, 9, 61)
    for x in range(4, 68): c.px(x, 55, WOOD13[2])
    # crates of produce, each fruit lit on its top left
    crops = (('ea323c', 'c42430', 'f5555d'), ('99e65f', '5ac54f', 'd3fc7e'), ('ed7614', 'e07438', 'ffa214'), ('ffeb57', 'ffc825', 'ffffff'))
    for n, (k, d, l) in enumerate(crops):
        x0 = 6 + n * 15
        for y in range(38, 46):
            for x in range(x0, x0 + 14):
                c.px(x, y, WOOD13[9] if y == 38 else WOOD13[7] if (y - 38) % 3 else WOOD13[4])
        for i in range(10):
            hh = h32(n, i, 71); fx, fy_ = x0 + 1 + hh % 11, 34 + (hh >> 8) % 4
            c.px(fx, fy_, l); c.px(fx + 1, fy_, k); c.px(fx, fy_ + 1, k); c.px(fx + 1, fy_ + 1, d)
            if n < 2 and i % 3 == 0: c.px(fx + 1, fy_ - 1, '1e6f50')
    # brass scale at the right end
    box(c, 60, 32, 6, 4, BRASS[3]); c.px(60, 32, BRASS[5]); box(c, 62, 28, 2, 4, BRASS[2]); box(c, 59, 27, 8, 1, BRASS[4])
    selout(c)
    put(img, c, ox, oy)

def booth(img, ox, oy):
    """72x66: the event stand: bunting, a painted banner, a red-and-white counter with a trophy, flyers and a balloon."""
    c = Canvas(72, 66)
    for x in range(4, 68): c.px(x, 64, CONTACT[0]); c.px(x, 65, CONTACT[1])
    for x0 in (4, 65):
        for y in range(4, 64): c.px(x0, y, WOOD13[8]); c.px(x0 + 1, y, WOOD13[5]); c.px(x0 + 2, y, WOOD13[3])
        c.px(x0, 3, WOOD13[10]); c.px(x0 + 1, 3, WOOD13[8])
    # bunting on a sagging line
    for x in range(6, 66):
        y = 6 + int(4 * (1 - ((x - 36) / 30) ** 2))
        c.px(x, y, WOOD13[3])
        if x % 7 == 3:
            col = (('ea323c', 'c42430'), ('ffc825', 'ed7614'), ('0098dc', '00396d'), ('5ac54f', '1e6f50'), ('f389f5', '93388f'))[(x // 7) % 5]
            for j in range(5):
                for i in range(-2 + j // 2, 3 - (j + 1) // 2): c.px(x + i, y + 1 + j, col[0] if i < 1 else col[1])
    # painted banner
    box(c, 14, 16, 44, 12, BLUEPAINT[3])
    for x in range(14, 58): c.px(x, 16, BLUEPAINT[6]); c.px(x, 27, BLUEPAINT[1])
    for i, ch in enumerate('FAIR'):
        for r, row in enumerate(FONT.get(ch, FONT['A'])):
            for q, v in enumerate(row):
                if v == '#': c.px(28 + i * 5 + q, 19 + r, 'ffeb57'); c.px(28 + i * 5 + q, 20 + r, BLUEPAINT[1]) if r == 4 else None
    for (x, y) in ((16, 18), (55, 18), (16, 25), (55, 25)): c.px(x, y, STONE13[9])
    # counter top and striped front
    for x in range(6, 66): c.px(x, 40, 'ffffff'); c.px(x, 41, 'c7cfdd'); c.px(x, 42, '92a1b9')
    for y in range(43, 62):
        for x in range(6, 66):
            red = (x // 6) % 2 == 0
            c.px(x, y, (REDPAINT[7] if x % 6 == 0 else REDPAINT[6] if y < 58 else REDPAINT[4]) if red else ('ffffff' if y < 50 else 'c7cfdd' if y < 58 else '92a1b9'))
    for x in range(6, 66): c.px(x, 62, REDPAINT[2]); c.px(x, 43, REDPAINT[3] if (x // 6) % 2 == 0 else '92a1b9')
    # a gold trophy, a stack of flyers, a flask, a balloon on a string
    for (y, a, b) in ((30, 30, 37), (31, 30, 37), (32, 31, 36), (33, 32, 35), (34, 33, 34), (35, 33, 34), (36, 32, 35), (37, 31, 36)):
        for x in range(a, b + 1): c.px(x, y, BRASS[5] if x == a else BRASS[4] if x < (a + b) // 2 + 1 else BRASS[2])
    c.px(29, 31, BRASS[3]); c.px(38, 31, BRASS[2]); c.px(31, 30, 'ffffff')
    for i in range(4): box(c, 14 + i, 37 - i, 10, 1, ('f9e6cf', 'ffffff', 'fdd2ed', 'ffffff')[i])
    tiny(c, 16, 34, 'OPEN', 'c42430')
    for y in range(31, 40): c.px(48, y, GLASS[0] if y < 35 else '00cdf9'); c.px(49, y, GLASS[2] if y < 35 else '0098dc')
    box(c, 46, 37, 6, 3, '00cdf9'); c.px(46, 37, '94fdff')
    ellipse_fill(c, 60, 6, 4, 5, lambda x, y, d: c.px(x, y, 'f5555d' if x < 59 and y < 5 else 'ea323c' if d < 0.7 else 'c42430'))
    c.px(58, 3, 'ffffff')
    for y in range(11, 40): c.px(60 - (y > 20) + (y > 30), y, 'c7cfdd')
    selout(c)
    put(img, c, ox, oy)

def shed(img, ox, oy):
    """72x60: a plank shed with a mossy slate roof, a cobwebbed window, a braced door with a padlock, tools and pots."""
    c = Canvas(72, 60)
    for x in range(2, 70): c.px(x, 58, CONTACT[0]); c.px(x, 59, CONTACT[1])
    # walls: vertical planks with grain and the odd lighter board
    for y in range(20, 58):
        for x in range(6, 66):
            p_ = (x - 6) // 5
            i = 6 if (x - 6) % 5 else 3
            if (x - 6) % 5 == 1: i = 8
            if h32(p_, 41) % 4 == 0 and (x - 6) % 5: i += 1
            if noise(x * 4, y, 5, 42 + p_) > 0.75: i -= 1
            if y > 52: i -= 1
            c.px(x, y, WOOD13[max(1, i)])
    # roof: slate rows, moss, a lit front edge
    for y in range(4, 22):
        w = 6 + (21 - y) // 6
        for x in range(2 + (21 - y) // 3, 70 - (21 - y) // 3):
            row = (y - 4) // 4
            k = STONE13[5] if (x + row * 3) % 9 else STONE13[2]
            if (y - 4) % 4 == 0: k = STONE13[7]
            if noise(x, y, 4, 77) > 0.8: k = MOSS[3] if (x + y) % 2 else MOSS[4]
            c.px(x, y, k)
    for x in range(2, 70): c.px(x, 21, WOOD13[9]); c.px(x, 22, WOOD13[5]); c.px(x, 23, WOOD13[2])
    # window with a cobweb and a pot on the sill
    box(c, 12, 28, 16, 12, WOOD13[3]); box(c, 13, 29, 14, 10, '0c2e44')
    for x in range(13, 27): c.px(x, 33, WOOD13[5])
    c.px(20, 29, WOOD13[5]); [c.px(20, y, WOOD13[5]) for y in range(29, 39)]
    for (x, y) in ((14, 30), (15, 31), (16, 32), (14, 32), (16, 30), (15, 30)): c.px(x, y, 'c7cfdd')
    for x in range(11, 30): c.px(x, 40, WOOD13[9]); c.px(x, 41, WOOD13[4])
    box(c, 23, 37, 4, 3, 'c64524'); c.px(23, 37, 'e07438'); c.px(24, 35, '5ac54f'); c.px(25, 36, '33984b'); c.px(25, 34, 'ea323c')
    # the door: planks, a Z brace, black hinges, a brass padlock
    for y in range(26, 58):
        for x in range(36, 54):
            i = 7 if (x - 36) % 6 else 4
            if (x - 36) % 6 == 1: i = 9
            c.px(x, y, WOOD13[i])
    for i in range(18):
        c.px(36 + i, 30, WOOD13[10]); c.px(36 + i, 31, WOOD13[5]); c.px(36 + i, 52, WOOD13[10]); c.px(36 + i, 53, WOOD13[5])
        y = 52 - int(i * 21 / 17); c.px(36 + i, y, WOOD13[10]); c.px(36 + i, y + 1, WOOD13[5])
    for y in (30, 52): box(c, 36, y, 5, 2, '1a1932')
    box(c, 50, 40, 3, 4, BRASS[3]); c.px(50, 40, BRASS[5]); c.px(51, 39, STONE13[8]); c.px(51, 38, STONE13[8]); c.px(52, 39, STONE13[5])
    # a bird box under the eaves
    box(c, 58, 26, 5, 6, WOOD13[7]); c.px(60, 28, '1c121c'); c.px(60, 30, WOOD13[4]); c.px(58, 25, WOOD13[10]); c.px(62, 25, WOOD13[4])
    # a rake leaning on the wall, a watering can and stacked pots
    for i in range(30): c.px(31 + i // 10, 27 + i, WOOD13[8] if i % 2 else WOOD13[6])
    for x in range(28, 36): c.px(x, 25 + (x - 28) // 4, STONE13[7]);
    for x in range(28, 36, 2): c.px(x, 24 + (x - 28) // 4, STONE13[5])
    box(c, 57, 49, 8, 8, '33984b'); box(c, 58, 50, 6, 1, '5ac54f'); c.px(64, 50, '1e6f50')
    for i in range(5): c.px(65 + i // 2, 48 - i, '1e6f50')
    box(c, 7, 50, 7, 4, 'c64524'); box(c, 8, 46, 6, 4, 'e07438'); box(c, 9, 42, 5, 4, 'c64524'); c.px(8, 46, 'edab50'); c.px(7, 50, 'e07438')
    selout(c)
    put(img, c, ox, oy)

def dome(img, ox, oy):
    """48x42: the observatory dome, ribbed copper gone green, an open slit and a brass telescope peeping out."""
    c = Canvas(48, 42)
    # drum: white render with a ring of portholes
    for y in range(28, 41):
        for x in range(4, 44): c.px(x, y, 'f9e6cf' if x < 12 else CREAMP[9] if x < 34 else CREAMP[7])
    for x in range(4, 44): c.px(x, 28, CREAMP[11]); c.px(x, 40, CREAMP[4])
    for x0 in (9, 17, 25, 33):
        box(c, x0, 32, 4, 4, '0069aa'); c.px(x0, 32, '94fdff'); c.px(x0 + 3, 35, '00396d')
        box(c, x0 - 1, 31, 6, 1, BRASS[3])
    # dome: verdigris copper, ribs, lit top left
    def dome_px(x, y, d):
        if y > 28: return
        lx = (x - 17) ** 2 + (y - 10) ** 2
        k = 'd3fc7e' if lx < 16 else '99e65f' if lx < 60 else '5ac54f' if lx < 160 else '33984b' if lx < 300 else '1e6f50'
        if (x - 24) % 6 == 0 and k not in ('d3fc7e',): k = '1e6f50' if lx > 160 else '33984b'
        c.px(x, y, k)
    ellipse_fill(c, 24, 28, 19, 24, dome_px)
    # the slit and the telescope
    for y in range(6, 28):
        for x in range(26, 31): c.px(x, y, '0e071b' if x > 26 else '1a1932')
    for i in range(14):
        x, y = 27 + i // 2, 14 - i
        c.px(x, y, BRASS[4]); c.px(x + 1, y, BRASS[2]); c.px(x + 2, y, BRASS[1])
    c.px(34, 0, BRASS[5]); c.px(35, 0, BRASS[3]); c.px(34, 1, '94fdff')
    # a weather vane
    for y in range(0, 6): c.px(14, y, '1a1932')
    c.px(12, 1, '1a1932'); c.px(13, 1, '1a1932'); c.px(15, 1, '1a1932'); c.px(16, 1, '1a1932'); c.px(17, 2, '1a1932')
    selout(c)
    put(img, c, ox, oy)

def note(img, ox, oy):
    """12x9: a scribbled note with a red pin and a curled corner."""
    c = Canvas(12, 9)
    box(c, 1, 1, 10, 7, 'f9e6cf'); box(c, 1, 1, 10, 1, 'ffffff')
    for y in (3, 5): tiny(c, 2, y, 'xx xxx x'[:8].replace('x', '#'), '424c6e')
    c.px(10, 7, CREAMP[6]); c.px(9, 7, CREAMP[8]); c.px(10, 6, CREAMP[8])
    c.px(5, 0, 'ea323c'); c.px(6, 0, 'c42430'); c.px(5, 1, 'f5555d')
    selout(c)
    put(img, c, ox, oy)

# ------------------------------------------------------------------ finishing passes

def shade(k, f, shift=(0.0, -0.02, 0.06)):
    """A darker (f < 1) or lighter (f > 1) palette colour, pulled cool in shadow and warm in light."""
    r, g, b = k[:3]
    if f < 1: r, g, b = r * f + 255 * shift[0], g * f + 255 * shift[1], b * f + 255 * shift[2]
    else: r, g, b = r + (255 - r) * (f - 1), g + (255 - g) * (f - 1) * 0.9, b + (255 - b) * (f - 1) * 0.6
    h = '%02x%02x%02x' % tuple(max(0, min(255, int(v))) for v in (r, g, b))
    return snap(h)

def selout(c):
    """A coloured outline: each edge pixel takes a darker shade of its own colour, softer on the lit top left."""
    edge = []
    for y in range(c.h):
        for x in range(c.w):
            k = c.get(x, y)
            if k[3] == 0: continue
            out = [(dx, dy) for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))
                   if not (0 <= x + dx < c.w and 0 <= y + dy < c.h) or c.get(x + dx, y + dy)[3] == 0]
            if out: edge.append((x, y, k, out))
    for (x, y, k, out) in edge:
        lit = all(d in ((-1, 0), (0, -1)) for d in out)
        c.px(x, y, shade(k, 0.72 if lit else 0.45))

def cast(c, region, base, dx=2, dy=1):
    """Shadows thrown down-right onto a surface by anything standing on it. base: the surface pixels before."""
    x0, y0, x1, y1 = region
    before = {k: c.get(*k) for k in base}
    for y in range(y0, y1):
        for x in range(x0, x1):
            if before.get((x, y)) != base.get((x, y)): continue
            sx, sy = x - dx, y - dy
            if (sx, sy) in base and before[(sx, sy)] != base[(sx, sy)]:
                c.px(x, y, shade(c.get(x, y), 0.6))

def tiny(c, x, y, text, k):
    """A 1-pixel-high scribble standing for printed text: dashes of varying length."""
    for i, ch in enumerate(text):
        if ch != ' ': c.px(x + i, y, k)

def glass_plants(c, W, H, fy):
    """Plants crowding up behind the panes, then the glazing bars over them."""
    for n in range(14):
        hh = h32(n, 909)
        bush(c, 6 + hh % (W - 12), H - 10 - (hh >> 8) % 26, 6 + (hh >> 16) % 6, 5 + (hh >> 20) % 4, n * 3 + 1)
    for y in range(fy + 2, H - 6):
        for x in range(W):
            if x % 16 == 0: c.px(x, y, TRIM[3]); c.px(x + 1, y, TRIM[1])
            elif (y - fy) % 16 == 0: c.px(x, y, TRIM[2])
            elif (x + (y - fy)) % 29 == 0: c.px(x, y, WATER[6])

def bush(c, cx, cy, rx, ry, seed):
    """A leafy shrub: a dark bed, then small lit leaves, densest and brightest at the top left."""
    def inside(x, y):
        return ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1 - (noise(x, y, 3, seed) - 0.5) * 0.5
    for y in range(cy - ry - 1, cy + ry + 1):
        for x in range(cx - rx - 1, cx + rx + 2):
            if inside(x, y): c.px(x, y, FOLIAGE[1][0] if y > cy else FOLIAGE[2][0])
    for n in range(int(rx * ry * 1.6)):
        hh = h32(n, seed, 77)
        x, y = cx - rx + hh % (2 * rx), cy - ry + (hh >> 8) % (2 * ry)
        if not inside(x, y): continue
        v = 0.75 - (x - cx) / rx * 0.25 - (y - cy) / ry * 0.45 + ((hh >> 16) % 100 - 50) / 300
        lv = max(1, min(8, int(v * 7.5)))
        top, under = LEAVES[(hh >> 20) % len(LEAVES)]
        alt = (hh >> 24) % 5 == 0
        for (sx, sy) in top: c.px(x + sx, y + sy, FOLIAGE[lv][alt])
        for (sx, sy) in under: c.px(x + sx, y + sy, FOLIAGE[lv - 1][alt])
    if seed % 2:  # a few blossoms
        for n in range(4):
            hh = h32(n, seed, 78); x, y = cx - rx // 2 + hh % rx, cy - ry // 2 + (hh >> 8) % ry
            if inside(x, y): c.px(x, y, ('fdd2ed', 'ffffff', 'f389f5', 'ffeb57')[n]); c.px(x + 1, y + 1, 'db3ffd' if n % 2 else 'edab50')
    for x in range(cx - rx, cx + rx + 1): c.px(x, cy + ry, CONTACT[0])

CURTAIN = {'cream': ('ea323c', 'c42430'), 'brick': ('ffc825', 'e07438'), 'glass': ('5ac54f', '33984b')}

def dress(c, W, H, fy, wall, roof, dx, dw, windows, glass, brick):
    """The finishing layer for a building: weathered boards, moss on the roof, curtains, a drainpipe,
    a lamp by the door, a letterbox and number, ivy, and the shade low on the wall."""
    top = 6
    # roof: moss and lichen on the tiles, heavier toward the bottom and the shaded right
    if not glass:
        for y in range(top + 1, fy - 1):
            for x in range(W):
                m = noise(x, y, 4, 401) + (y - top) / 120.0 + x / W * 0.08
                if m > 0.97: c.px(x, y, MOSS[4] if noise(x, y, 2, 402) > 0.55 else MOSS[3])
                elif m > 0.94 and h32(x, y, 403) % 3 == 0: c.px(x, y, MOSS[3])
        for x in range(0, W, 2): c.px(x, top, roof[4] if x % 4 else roof[3])
    # wall: some boards a touch lighter or darker, the odd nail, weather staining, shade low down
    if not glass:
        for y in range(fy + 3, H - 6):
            for x in range(1, W - 1):
                k = c.get(x, y)
                if not brick and (y - fy) % 5 in (1, 2) and h32(x // 14, (y - fy) // 5, 9) % 5 == 0: c.px(x, y, shade(k, 1.06))
                if y > H - 14 and (x + y) % 2 == 0 and c.get(x, y) in (rgb(wall[3]), rgb(wall[4]), rgb(wall[2])): c.px(x, y, shade(k, 0.88))
    # curtains in every window, tied back, and a pot plant on one sill inside
    kind = 'glass' if glass else 'brick' if brick else 'cream'
    a, b = CURTAIN[kind]
    for n, wx in enumerate(windows):
        y0 = fy + 12
        for y in range(y0, y0 + 18):
            w = 3 if y < y0 + 10 else 2
            for i in range(w):
                c.px(wx + 2 + i, y, a if i == 0 else b); c.px(wx + 19 - i, y, a if i == w - 1 else b)
        c.px(wx + 4, y0 + 9, BRASS[4]); c.px(wx + 17, y0 + 9, BRASS[4])
        if n % 2 == 0:
            box(c, wx + 9, y0 + 15, 4, 3, 'c64524'); c.px(wx + 9, y0 + 15, 'e07438')
            for (px_, py_) in ((10, 13), (11, 12), (12, 13), (9, 14), (11, 14), (13, 14)): c.px(wx + px_, y0 + py_, '33984b' if py_ > 12 else '5ac54f')
    # drainpipe at the right corner with brackets, a hopper at the top and a shoe at the foot
    px0 = W - 7
    for y in range(fy - 1, H - 2):
        c.px(px0, y, STONE13[9]); c.px(px0 + 1, y, STONE13[6]); c.px(px0 + 2, y, STONE13[3])
        if (y - fy) % 16 == 8: c.px(px0 - 1, y, STONE13[4]); c.px(px0 + 3, y, STONE13[2])
    box(c, px0 - 1, fy - 2, 5, 3, STONE13[6]); c.px(px0 - 1, fy - 2, STONE13[10])
    c.px(px0 + 3, H - 3, STONE13[5]); c.px(px0 + 4, H - 3, STONE13[3])
    # a lamp beside the door: brass bracket, warm glass
    lx, ly = dx + dw + 8, H - 58
    if lx + 5 < W - 8:
        c.px(lx, ly + 3, BRASS[2]); c.px(lx + 1, ly + 3, BRASS[3])
        box(c, lx + 2, ly, 4, 7, BRASS[2]); box(c, lx + 3, ly + 1, 2, 5, 'ffeb57'); c.px(lx + 3, ly + 1, 'ffffff')
        c.px(lx + 3, ly - 1, BRASS[4]); c.px(lx + 4, ly - 1, BRASS[3])
    # door: a brass letterbox, a house number, a kick plate, a doormat on the step
    dt = max(fy + 4, H - 64)
    box(c, dx + 3, dt + 36, 10, 2, BRASS[3]); c.px(dx + 3, dt + 36, BRASS[5]); box(c, dx + 4, dt + 37, 8, 1, BRASS[1])
    box(c, dx + dw // 2 + 6, dt + 22, 5, 5, BRASS[3]); c.px(dx + dw // 2 + 6, dt + 22, BRASS[5]); c.px(dx + dw // 2 + 8, dt + 23, BRASS[1]); c.px(dx + dw // 2 + 8, dt + 24, BRASS[1]); c.px(dx + dw // 2 + 8, dt + 25, BRASS[1])
    for half in (0, 1):
        box(c, dx + 2 + half * (dw // 2), H - 8, dw // 2 - 4, 3, BRASS[2]); c.px(dx + 2 + half * (dw // 2), H - 8, BRASS[4])
    for y in range(H - 3, H):
        for x in range(dx + 4, dx + dw - 4): c.px(x, y, ('891e2b', 'c42430')[(x // 2 + y) % 2] if y < H - 1 else '571c27')
    # ivy up the left corner
    for n in range(40):
        hh = h32(n, W, 501)
        x, y = 1 + hh % 14, H - 7 - (hh >> 8) % max(8, (H - fy) - 10)
        if x > 12 - (H - y) // 8: continue
        top_, under = LEAVES[(hh >> 20) % len(LEAVES)]
        for (sx, sy) in top_: c.px(x + sx, y + sy, ('33984b', '5ac54f', '1e6f50')[(hh >> 16) % 3])
        for (sx, sy) in under: c.px(x + sx, y + sy, '134c4c')
    selout(c)

# ------------------------------------------------------------------ campus pieces

def ellipse_fill(c, cx, cy, rx, ry, fn):
    for y in range(int(cy - ry) - 1, int(cy + ry) + 2):
        for x in range(int(cx - rx) - 1, int(cx + rx) + 2):
            d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2
            if d <= 1: fn(x, y, d)

def fountain(img, ox, oy):
    """72x60: a stone basin with clear water, a carved column, an upper bowl spilling over, coins and a pigeon."""
    c = Canvas(72, 60)
    ellipse_fill(c, 36, 50, 34, 9, lambda x, y, d: c.px(x, y, CONTACT[0] if d > 0.8 else CONTACT[1]))
    # the basin wall (front face), then its rim seen from above, then the water inside
    ellipse_fill(c, 36, 44, 33, 12, lambda x, y, d: c.px(x, y, STONE13[7] if x < 30 else STONE13[5] if x < 56 else STONE13[3]))
    for x in range(3, 70):
        for y in range(44, 52):
            if ((x - 36) / 33) ** 2 + ((y - 44) / 12) ** 2 <= 1 and y > 44 + 7 * (1 - ((x - 36) / 33) ** 2) ** 0.5 - 1:
                k = STONE13[6] if x < 30 else STONE13[4] if x < 56 else STONE13[2]
                if (x // 6 + y // 3) % 2 == 0 and y % 3 == 0: k = STONE13[3]
                c.px(x, y, k)
    ellipse_fill(c, 36, 40, 33, 11, lambda x, y, d: c.px(x, y, STONE13[11] if y < 36 and x < 40 else STONE13[9] if d > 0.82 else STONE13[8]))
    def water(x, y, d):
        k = WATER[2] if d > 0.8 else WATER[3]
        if y < 37 and d > 0.7: k = WATER[1]  # the inner wall's shadow on the water
        if (y % 3 == 0) and h32(x // 3, y, 21) % 4 == 0: k = WATER[4]
        if (x - 2 * y) % 17 == 0 and d < 0.7: k = WATER[5]
        c.px(x, y, k)
    ellipse_fill(c, 36, 41, 29, 8, water)
    for (x, y) in ((18, 42), (47, 44), (28, 45)): c.px(x, y, BRASS[4]); c.px(x + 1, y, BRASS[2])  # wishes
    for (x, y) in ((52, 39), (53, 39), (54, 40), (52, 40), (53, 40)): c.px(x, y, '33984b')
    c.px(53, 39, '5ac54f'); c.px(52, 39, 'fdd2ed')  # lily pad and flower
    ellipse_fill(c, 36, 43, 8, 2.5, lambda x, y, d: c.px(x, y, WATER[5] if d > 0.6 else WATER[4]))  # ripples at the column's foot
    # column with carved bands
    for y in range(14, 44):
        for x, k in ((33, STONE13[11]), (34, STONE13[9]), (35, STONE13[8]), (36, STONE13[7]), (37, STONE13[6]), (38, STONE13[4]), (39, STONE13[3])):
            if y in (24, 25, 34) and x != 39: k = STONE13[4] if y == 25 else STONE13[10]
            c.px(x, y, k)
    # upper bowl
    ellipse_fill(c, 36, 15, 13, 4, lambda x, y, d: c.px(x, y, STONE13[11] if x < 33 and y < 15 else STONE13[8] if d > 0.6 else WATER[4]))
    for x in range(23, 50):
        c.px(x, 18, STONE13[5] if x < 44 else STONE13[3]); c.px(x, 19, STONE13[3])
    # jets and falling water, splashes where it lands
    for y in range(3, 14): c.px(36, y, WATER[5] if y % 3 else WATER[6]); c.px(35, y + 1, WATER[4] if y > 6 else WATER[5])
    c.px(36, 2, WATER[6]); c.px(35, 3, WATER[5]); c.px(37, 3, WATER[5])
    for side in (-1, 1):
        for i in range(18):
            x = 36 + side * (12 + i // 5); y = 18 + i
            c.px(x, y, WATER[6] if i % 4 == 0 else WATER[5] if i % 2 else WATER[4])
        for (dx_, dy_) in ((0, 0), (1, -1), (-1, -1), (2, 0)): c.px(36 + side * 15 + dx_, 37 + dy_, WATER[6])
    # a pigeon on the rim
    for (x, y, k) in ((8, 34, '657392'), (9, 34, '92a1b9'), (10, 34, '92a1b9'), (9, 33, '657392'), (8, 33, '424c6e'),
                      (7, 33, 'edab50'), (11, 34, '424c6e'), (9, 35, 'e07438'), (10, 35, 'e07438'), (8, 32, '424c6e'), (9, 32, '33984b')):
        c.px(x, y, k)
    # moss at the foot
    for n in range(14):
        hh = h32(n, 333); x = 8 + hh % 56
        if ((x - 36) / 33) ** 2 < 0.9: c.px(x, 53 + (hh >> 8) % 2, ('33984b', '5ac54f', '1e6f50')[n % 3])
    selout(c)
    put(img, c, ox, oy)

def market(img, ox, oy):
    """72x60: a striped awning over crates of fruit, a chalk price board, a brass scale and strings of garlic."""
    c = Canvas(72, 60)
    for x in range(4, 68): c.px(x, 58, CONTACT[0]); c.px(x, 59, CONTACT[1])
    # posts
    for x0 in (6, 64):
        for y in range(10, 58): c.px(x0, y, WOOD13[8]); c.px(x0 + 1, y, WOOD13[5]); c.px(x0 + 2, y, WOOD13[3])
    # awning: stripes, lit along the top, shaded underside and a scalloped hem
    for y in range(2, 16):
        for x in range(2, 70):
            red = (x // 6) % 2 == 0
            r = REDPAINT if red else CREAMP
            i = 9 if y < 4 else 7 if y < 10 else 5
            if not red: i = min(11, i + 1)
            if y == 2: i = 10
            c.px(x, y, r[min(i, len(r) - 1)])
    for x in range(2, 70):
        red = (x // 6) % 2 == 0
        dip = 2 if x % 6 in (2, 3) else 1 if x % 6 in (1, 4) else 0
        for y in range(16, 17 + dip): c.px(x, y, (REDPAINT if red else CREAMP)[5 if red else 7])
        c.px(x, 17 + dip, (REDPAINT if red else CREAMP)[2])
    for x in range(8, 64): c.px(x, 20, WOOD13[2]); c.px(x, 21, WOOD13[1])  # shade under the awning
    # garlic strings
    for x0 in (10, 58):
        for y in range(19, 30):
            c.px(x0, y, 'f9e6cf' if y % 3 else 'e69c69'); c.px(x0 + 1, y, 'c7cfdd' if y % 3 else '92a1b9')
    # chalk price board
    box(c, 26, 22, 20, 12, WOOD13[6]); box(c, 27, 23, 18, 10, '1e6f50')
    tiny(c, 29, 25, 'APPLES 2', 'ffffff'); tiny(c, 29, 27, 'PEARS  3', 'f9e6cf'); tiny(c, 29, 29, 'CARROT 1', 'ffffff'); c.px(41, 31, 'ffeb57')
    # the table and its oak front
    for x in range(4, 68): c.px(x, 36, WOOD13[10]); c.px(x, 37, WOOD13[8])
    oak_front(c, 4, 46, 64, 9, 61)
    for x in range(4, 68): c.px(x, 55, WOOD13[2])
    # crates of produce, each fruit lit on its top left
    crops = (('ea323c', 'c42430', 'f5555d'), ('99e65f', '5ac54f', 'd3fc7e'), ('ed7614', 'e07438', 'ffa214'), ('ffeb57', 'ffc825', 'ffffff'))
    for n, (k, d, l) in enumerate(crops):
        x0 = 6 + n * 15
        for y in range(38, 46):
            for x in range(x0, x0 + 14):
                c.px(x, y, WOOD13[9] if y == 38 else WOOD13[7] if (y - 38) % 3 else WOOD13[4])
        for i in range(10):
            hh = h32(n, i, 71); fx, fy_ = x0 + 1 + hh % 11, 34 + (hh >> 8) % 4
            c.px(fx, fy_, l); c.px(fx + 1, fy_, k); c.px(fx, fy_ + 1, k); c.px(fx + 1, fy_ + 1, d)
            if n < 2 and i % 3 == 0: c.px(fx + 1, fy_ - 1, '1e6f50')
    # brass scale at the right end
    box(c, 60, 32, 6, 4, BRASS[3]); c.px(60, 32, BRASS[5]); box(c, 62, 28, 2, 4, BRASS[2]); box(c, 59, 27, 8, 1, BRASS[4])
    selout(c)
    put(img, c, ox, oy)

def booth(img, ox, oy):
    """72x66: the event stand: bunting, a painted banner, a red-and-white counter with a trophy, flyers and a balloon."""
    c = Canvas(72, 66)
    for x in range(4, 68): c.px(x, 64, CONTACT[0]); c.px(x, 65, CONTACT[1])
    for x0 in (4, 65):
        for y in range(4, 64): c.px(x0, y, WOOD13[8]); c.px(x0 + 1, y, WOOD13[5]); c.px(x0 + 2, y, WOOD13[3])
        c.px(x0, 3, WOOD13[10]); c.px(x0 + 1, 3, WOOD13[8])
    # bunting on a sagging line
    for x in range(6, 66):
        y = 6 + int(4 * (1 - ((x - 36) / 30) ** 2))
        c.px(x, y, WOOD13[3])
        if x % 7 == 3:
            col = (('ea323c', 'c42430'), ('ffc825', 'ed7614'), ('0098dc', '00396d'), ('5ac54f', '1e6f50'), ('f389f5', '93388f'))[(x // 7) % 5]
            for j in range(5):
                for i in range(-2 + j // 2, 3 - (j + 1) // 2): c.px(x + i, y + 1 + j, col[0] if i < 1 else col[1])
    # painted banner
    box(c, 14, 16, 44, 12, BLUEPAINT[3])
    for x in range(14, 58): c.px(x, 16, BLUEPAINT[6]); c.px(x, 27, BLUEPAINT[1])
    for i, ch in enumerate('FAIR'):
        for r, row in enumerate(FONT.get(ch, FONT['A'])):
            for q, v in enumerate(row):
                if v == '#': c.px(28 + i * 5 + q, 19 + r, 'ffeb57'); c.px(28 + i * 5 + q, 20 + r, BLUEPAINT[1]) if r == 4 else None
    for (x, y) in ((16, 18), (55, 18), (16, 25), (55, 25)): c.px(x, y, STONE13[9])
    # counter top and striped front
    for x in range(6, 66): c.px(x, 40, 'ffffff'); c.px(x, 41, 'c7cfdd'); c.px(x, 42, '92a1b9')
    for y in range(43, 62):
        for x in range(6, 66):
            red = (x // 6) % 2 == 0
            c.px(x, y, (REDPAINT[7] if x % 6 == 0 else REDPAINT[6] if y < 58 else REDPAINT[4]) if red else ('ffffff' if y < 50 else 'c7cfdd' if y < 58 else '92a1b9'))
    for x in range(6, 66): c.px(x, 62, REDPAINT[2]); c.px(x, 43, REDPAINT[3] if (x // 6) % 2 == 0 else '92a1b9')
    # a gold trophy, a stack of flyers, a flask, a balloon on a string
    for (y, a, b) in ((30, 30, 37), (31, 30, 37), (32, 31, 36), (33, 32, 35), (34, 33, 34), (35, 33, 34), (36, 32, 35), (37, 31, 36)):
        for x in range(a, b + 1): c.px(x, y, BRASS[5] if x == a else BRASS[4] if x < (a + b) // 2 + 1 else BRASS[2])
    c.px(29, 31, BRASS[3]); c.px(38, 31, BRASS[2]); c.px(31, 30, 'ffffff')
    for i in range(4): box(c, 14 + i, 37 - i, 10, 1, ('f9e6cf', 'ffffff', 'fdd2ed', 'ffffff')[i])
    tiny(c, 16, 34, 'OPEN', 'c42430')
    for y in range(31, 40): c.px(48, y, GLASS[0] if y < 35 else '00cdf9'); c.px(49, y, GLASS[2] if y < 35 else '0098dc')
    box(c, 46, 37, 6, 3, '00cdf9'); c.px(46, 37, '94fdff')
    ellipse_fill(c, 60, 6, 4, 5, lambda x, y, d: c.px(x, y, 'f5555d' if x < 59 and y < 5 else 'ea323c' if d < 0.7 else 'c42430'))
    c.px(58, 3, 'ffffff')
    for y in range(11, 40): c.px(60 - (y > 20) + (y > 30), y, 'c7cfdd')
    selout(c)
    put(img, c, ox, oy)

def shed(img, ox, oy):
    """72x60: a plank shed with a mossy slate roof, a cobwebbed window, a braced door with a padlock, tools and pots."""
    c = Canvas(72, 60)
    for x in range(2, 70): c.px(x, 58, CONTACT[0]); c.px(x, 59, CONTACT[1])
    # walls: vertical planks with grain and the odd lighter board
    for y in range(20, 58):
        for x in range(6, 66):
            p_ = (x - 6) // 5
            i = 6 if (x - 6) % 5 else 3
            if (x - 6) % 5 == 1: i = 8
            if h32(p_, 41) % 4 == 0 and (x - 6) % 5: i += 1
            if noise(x * 4, y, 5, 42 + p_) > 0.75: i -= 1
            if y > 52: i -= 1
            c.px(x, y, WOOD13[max(1, i)])
    # roof: slate rows, moss, a lit front edge
    for y in range(4, 22):
        w = 6 + (21 - y) // 6
        for x in range(2 + (21 - y) // 3, 70 - (21 - y) // 3):
            row = (y - 4) // 4
            k = STONE13[5] if (x + row * 3) % 9 else STONE13[2]
            if (y - 4) % 4 == 0: k = STONE13[7]
            if noise(x, y, 4, 77) > 0.8: k = MOSS[3] if (x + y) % 2 else MOSS[4]
            c.px(x, y, k)
    for x in range(2, 70): c.px(x, 21, WOOD13[9]); c.px(x, 22, WOOD13[5]); c.px(x, 23, WOOD13[2])
    # window with a cobweb and a pot on the sill
    box(c, 12, 28, 16, 12, WOOD13[3]); box(c, 13, 29, 14, 10, '0c2e44')
    for x in range(13, 27): c.px(x, 33, WOOD13[5])
    c.px(20, 29, WOOD13[5]); [c.px(20, y, WOOD13[5]) for y in range(29, 39)]
    for (x, y) in ((14, 30), (15, 31), (16, 32), (14, 32), (16, 30), (15, 30)): c.px(x, y, 'c7cfdd')
    for x in range(11, 30): c.px(x, 40, WOOD13[9]); c.px(x, 41, WOOD13[4])
    box(c, 23, 37, 4, 3, 'c64524'); c.px(23, 37, 'e07438'); c.px(24, 35, '5ac54f'); c.px(25, 36, '33984b'); c.px(25, 34, 'ea323c')
    # the door: planks, a Z brace, black hinges, a brass padlock
    for y in range(26, 58):
        for x in range(36, 54):
            i = 7 if (x - 36) % 6 else 4
            if (x - 36) % 6 == 1: i = 9
            c.px(x, y, WOOD13[i])
    for i in range(18):
        c.px(36 + i, 30, WOOD13[10]); c.px(36 + i, 31, WOOD13[5]); c.px(36 + i, 52, WOOD13[10]); c.px(36 + i, 53, WOOD13[5])
        y = 52 - int(i * 21 / 17); c.px(36 + i, y, WOOD13[10]); c.px(36 + i, y + 1, WOOD13[5])
    for y in (30, 52): box(c, 36, y, 5, 2, '1a1932')
    box(c, 50, 40, 3, 4, BRASS[3]); c.px(50, 40, BRASS[5]); c.px(51, 39, STONE13[8]); c.px(51, 38, STONE13[8]); c.px(52, 39, STONE13[5])
    # a bird box under the eaves
    box(c, 58, 26, 5, 6, WOOD13[7]); c.px(60, 28, '1c121c'); c.px(60, 30, WOOD13[4]); c.px(58, 25, WOOD13[10]); c.px(62, 25, WOOD13[4])
    # a rake leaning on the wall, a watering can and stacked pots
    for i in range(30): c.px(31 + i // 10, 27 + i, WOOD13[8] if i % 2 else WOOD13[6])
    for x in range(28, 36): c.px(x, 25 + (x - 28) // 4, STONE13[7]);
    for x in range(28, 36, 2): c.px(x, 24 + (x - 28) // 4, STONE13[5])
    box(c, 57, 49, 8, 8, '33984b'); box(c, 58, 50, 6, 1, '5ac54f'); c.px(64, 50, '1e6f50')
    for i in range(5): c.px(65 + i // 2, 48 - i, '1e6f50')
    box(c, 7, 50, 7, 4, 'c64524'); box(c, 8, 46, 6, 4, 'e07438'); box(c, 9, 42, 5, 4, 'c64524'); c.px(8, 46, 'edab50'); c.px(7, 50, 'e07438')
    selout(c)
    put(img, c, ox, oy)

def dome(img, ox, oy):
    """48x42: the observatory dome, ribbed copper gone green, an open slit and a brass telescope peeping out."""
    c = Canvas(48, 42)
    # drum: white render with a ring of portholes
    for y in range(28, 41):
        for x in range(4, 44): c.px(x, y, 'f9e6cf' if x < 12 else CREAMP[9] if x < 34 else CREAMP[7])
    for x in range(4, 44): c.px(x, 28, CREAMP[11]); c.px(x, 40, CREAMP[4])
    for x0 in (9, 17, 25, 33):
        box(c, x0, 32, 4, 4, '0069aa'); c.px(x0, 32, '94fdff'); c.px(x0 + 3, 35, '00396d')
        box(c, x0 - 1, 31, 6, 1, BRASS[3])
    # dome: verdigris copper, ribs, lit top left
    def dome_px(x, y, d):
        if y > 28: return
        lx = (x - 17) ** 2 + (y - 10) ** 2
        k = 'd3fc7e' if lx < 16 else '99e65f' if lx < 60 else '5ac54f' if lx < 160 else '33984b' if lx < 300 else '1e6f50'
        if (x - 24) % 6 == 0 and k not in ('d3fc7e',): k = '1e6f50' if lx > 160 else '33984b'
        c.px(x, y, k)
    ellipse_fill(c, 24, 28, 19, 24, dome_px)
    # the slit and the telescope
    for y in range(6, 28):
        for x in range(26, 31): c.px(x, y, '0e071b' if x > 26 else '1a1932')
    for i in range(14):
        x, y = 27 + i // 2, 14 - i
        c.px(x, y, BRASS[4]); c.px(x + 1, y, BRASS[2]); c.px(x + 2, y, BRASS[1])
    c.px(34, 0, BRASS[5]); c.px(35, 0, BRASS[3]); c.px(34, 1, '94fdff')
    # a weather vane
    for y in range(0, 6): c.px(14, y, '1a1932')
    c.px(12, 1, '1a1932'); c.px(13, 1, '1a1932'); c.px(15, 1, '1a1932'); c.px(16, 1, '1a1932'); c.px(17, 2, '1a1932')
    selout(c)
    put(img, c, ox, oy)

def note(img, ox, oy):
    """12x9: a scribbled note with a red pin and a curled corner."""
    c = Canvas(12, 9)
    box(c, 1, 1, 10, 7, 'f9e6cf'); box(c, 1, 1, 10, 1, 'ffffff')
    for y in (3, 5): tiny(c, 2, y, 'xx xxx x'[:8].replace('x', '#'), '424c6e')
    c.px(10, 7, CREAMP[6]); c.px(9, 7, CREAMP[8]); c.px(10, 6, CREAMP[8])
    c.px(5, 0, 'ea323c'); c.px(6, 0, 'c42430'); c.px(5, 1, 'f5555d')
    selout(c)
    put(img, c, ox, oy)

# ------------------------------------------------------------------ people

E32 = {'ink': '181425', 'slate': '3a4466', 'umber': '733e39', 'leather': 'b86f50', 'tan': 'e4a672', 'sand': 'ead4aa',
       'fawn': 'c28569', 'navy': '124e89', 'white': 'ffffff', 'paper': 'c0cbdc', 'mist': '8b9bb4', 'blush': 'e8b796'}

def finish_player(img):
    """The finishing layer on the player and people sheet (see v3p for the block layout). Works on the
    colours the game swaps, so every look still recolours: coloured outlines (skin and hair take their own
    darkest shade), iris and nose, hair sheen, and fixed-colour detail on the coat: a lanyard and ID card,
    pens in the pocket, cuffs; laces on the shoes."""
    from v3p import HAIRS, EXTRAS
    px = img.load()
    K = {k: rgb(v) for k, v in E32.items()}
    blocks = ['under', 'coat', 'skin'] + list(HAIRS) + list(EXTRAS)
    for b, layer in enumerate(blocks):
        for r, d in enumerate(('down', 'left', 'right', 'up')):
            for f in range(5):
                x0, y0 = f * 24, b * 192 + r * 48
                def get(x, y): return px[x0 + x, y0 + y] if 0 <= x < 24 and 0 <= y < 48 else (0, 0, 0, 0)
                def put_(x, y, k):
                    if 0 <= x < 24 and 0 <= y < 48: px[x0 + x, y0 + y] = rgb(k) if isinstance(k, str) else k
                bob = 1 if f in (1, 3) else 0
                if layer in ('skin',) or layer in HAIRS:
                    for y in range(48):
                        for x in range(24):
                            if get(x, y) == K['ink']:
                                n_in = sum(1 for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)) if get(x + dx, y + dy)[3] == 0)
                                if n_in: put_(x, y, E32['umber'])  # outline: the layer's own darkest shade
                if layer in ('coat', 'under'):
                    for y in range(48):
                        for x in range(24):
                            if get(x, y) == K['ink']: put_(x, y, E32['slate'])
                if layer in HAIRS:  # sheen: strands of the light shade through the mid shade
                    for y in range(48):
                        for x in range(24):
                            if get(x, y) == K['leather'] and (x + 2 * y) % 6 == 0 and y < 12: put_(x, y, E32['tan'])
                            elif get(x, y) == K['leather'] and (x - y) % 7 == 0: put_(x, y, E32['umber'])
                if layer == 'skin' and d == 'down':
                    for ex in (8, 15):  # iris below the catchlight
                        if get(ex, 13 + bob) == K['ink']: put_(ex, 13 + bob, E32['navy'])
                if layer in HAIRS and d == 'down' and f != 4:  # brows, in the hair's dark shade
                    for x in (7, 8, 9, 14, 15, 16): put_(x, 9 + bob, E32['umber'])
                if layer in HAIRS and d == 'right':
                    for x in (16, 17, 18): put_(x, 9 + bob, E32['umber'])
                if layer == 'coat' and d == 'down':  # a tie down the shirt, cuffs, a deeper fold on the right
                    for y in range(23, 38):
                        if get(16, y + bob) == K['white']: put_(16, y + bob, E32['mist']) if y % 4 == 0 else None
                if layer == 'skin' and d in ('left', 'right'):
                    xe = 17 if d == 'right' else 6
                    if get(xe, 13 + bob) == K['ink']: put_(xe, 13 + bob, E32['navy'])
                if layer == 'coat' and d == 'down':
                    for y in range(21, 30): put_(10 + (y - 21) // 4, y + bob, '0098dc'); put_(13 - (y - 21) // 4, y + bob, '0098dc')
                    for (x, y, k) in ((10, 30, 'ffffff'), (11, 30, 'ffffff'), (12, 30, 'ffffff'), (13, 30, 'c7cfdd'),
                                      (10, 31, 'ffffff'), (11, 31, 'ea323c'), (12, 31, '424c6e'), (13, 31, 'c7cfdd'),
                                      (10, 32, 'c7cfdd'), (11, 32, 'c7cfdd'), (12, 32, 'c7cfdd'), (13, 32, '92a1b9')):
                        put_(x, y + bob, k)
                if layer == 'coat' and d in ('left', 'right'):
                    xb = 14 if d == 'right' else 9
                    put_(xb, 21 + bob, '0098dc'); put_(xb, 22 + bob, '0098dc'); put_(xb, 23 + bob, 'ffffff')
                if layer == 'under' and d == 'down':
                    for y in range(44, 48):
                        for x in range(24):
                            if get(x, y) == K['tan'] and x % 3 == 1: put_(x, y, E32['sand'])
    return img


# ------------------------------------------------------------------ the wider campus

def statue(img, ox, oy):
    """48x72: the founder in bronze gone green, holding up a flask, on a stone plinth with a plaque."""
    c = Canvas(48, 72)
    VERD = between(['1c121c', '134c4c', '1e6f50', '33984b', '8d9a4d' if False else '5ac54f', '99e65f'])
    for x in range(6, 44):   # contact shadow
        for y in (69, 70): c.px(x, y, CONTACT[0] if 9 < x < 41 else CONTACT[1])
    # plinth: two steps and a block, lit top-left
    for (x0, x1, y0, y1) in ((8, 40, 62, 69), (11, 37, 56, 62), (13, 35, 36, 56)):
        for y in range(y0, y1):
            for x in range(x0, x1):
                k = STONE13[8] if x < x0 + 2 else STONE13[5] if x > x1 - 3 else STONE13[7]
                if y == y0: k = STONE13[10]
                if noise(x, y, 3, 207) > 0.84: k = STONE13[6]
                if noise(x, y, 5, 208) > 0.86 and y > y0 + 1: k = MOSS[3] if (x + y) % 2 else MOSS[2]
                c.px(x, y, k)
    for x in range(16, 32):   # brass plaque with a line of text
        for y in range(43, 50): c.px(x, y, BRASS[3] if 16 < x < 31 and 43 < y < 49 else BRASS[1])
    tiny(c, 18, 45, 'II III IIII', BRASS[1]); tiny(c, 19, 47, 'III II II', BRASS[1]); c.px(17, 44, BRASS[5])
    # the figure: a long coat, round head, one arm raised holding a flask
    def body(x, y):
        if 26 <= y <= 36: return abs(x - 24) <= 4 + (y - 26) // 3
        if 14 <= y < 26: return abs(x - 24) <= 4
        return False
    for y in range(4, 37):
        for x in range(10, 40):
            inside = body(x, y) or ((x - 24) ** 2 + (y - 10) ** 2 <= 14)
            arm = 27 <= x <= 29 and 6 <= y <= 18 or 19 <= x <= 21 and 15 <= y <= 25
            if not (inside or arm): continue
            lit = 0.55 - (x - 22) / 14 - (y - 4) / 70 + (noise(x, y, 4, 211) - 0.5) * 0.3
            k = VERD[8] if lit > 0.55 else VERD[6] if lit > 0.2 else VERD[4] if lit > -0.2 else VERD[2]
            c.px(x, y, k)
    for y in range(20, 36): c.px(24, y, VERD[2])          # coat opening
    for (x, y) in ((22, 9), (26, 9)): c.px(x, y, VERD[1])  # eyes worn smooth
    for (x, y, k) in ((27, 3, VERD[6]), (28, 3, VERD[8]), (29, 3, VERD[6]), (27, 2, VERD[4]), (28, 1, VERD[8]), (28, 2, VERD[8]),
                      (26, 4, VERD[4]), (27, 4, VERD[6]), (28, 4, VERD[8]), (29, 4, VERD[6]), (30, 4, VERD[4])):
        c.px(x, y, k)
    c.px(28, 0, 'd3fc7e')  # a glint of the old gilding
    for (x, y) in ((20, 31), (29, 22), (23, 14)): c.px(x, y + 1, VERD[1]); c.px(x, y, '99e65f')   # streaks of verdigris
    # flowers left at the foot, and a pigeon on the head
    for (x, y, k) in ((14, 61, 'f5555d'), (15, 60, 'f68187'), (16, 61, 'ffeb57'), (15, 61, LEAF[3]), (33, 61, 'ffffff'), (34, 60, 'fdd2ed'), (34, 61, LEAF[3]),
                      (22, 1, '657392'), (23, 1, '92a1b9'), (24, 1, '92a1b9'), (24, 0, '657392'), (25, 0, '424c6e'), (21, 2, '424c6e'), (23, 2, '657392'), (26, 0, 'ffa214')):
        c.px(x, y, k)
    selout(c); put(img, c, ox, oy)

def gate(img, ox, oy):
    """96x72: two stone gateposts with lamps, an iron arch with the Institute's name, gates swung open."""
    c = Canvas(96, 72)
    for x in range(0, 96):
        for y in (69, 70): c.px(x, y, CONTACT[0] if 4 < x < 92 else CONTACT[1])
    for (x0, x1) in ((2, 18), (78, 94)):
        for y in range(22, 70):
            for x in range(x0, x1):
                k = STONE13[8] if x < x0 + 3 else STONE13[4] if x > x1 - 4 else STONE13[6]
                if (y - 22) % 8 == 0 or ((x - x0 + (4 if (y - 22) // 8 % 2 else 0)) % 8 == 0): k = STONE13[3]
                if noise(x, y, 4, 223) > 0.85: k = MOSS[3] if (x + y) % 2 else MOSS[4]
                c.px(x, y, k)
        for x in range(x0 - 2, x1 + 2):   # capstone
            for y in range(18, 23): c.px(x, y, STONE13[11] if y == 18 else STONE13[8] if y < 21 else STONE13[3])
        # a lantern on each cap, lit warm
        cx = (x0 + x1) // 2
        for y in range(8, 18):
            for x in range(cx - 3, cx + 4):
                k = NAVY[2] if abs(x - cx) == 3 or y in (8, 17) else ('ffeb57' if y < 12 else 'ffc825' if y < 15 else 'ffa214')
                c.px(x, y, k)
        c.px(cx, 6, NAVY[3]); c.px(cx, 7, NAVY[2]); c.px(cx - 1, 7, NAVY[2]); c.px(cx + 1, 7, NAVY[2]); c.px(cx - 1, 10, 'ffffff')
    # the iron arch
    import math as _m
    for x in range(16, 80):
        t = (x - 48) / 32.0
        y = int(14 - 10 * (1 - t * t))
        for dy in range(2): c.px(x, y + dy, NAVY[4] if dy == 0 else NAVY[1])
        y2 = int(28 - 6 * (1 - t * t))
        c.px(x, y2, NAVY[3]); c.px(x, y2 + 1, NAVY[1])
        if x % 6 == 0:
            for yy in range(y + 2, y2): c.px(x, yy, NAVY[2])
    # the name board
    for x in range(30, 66):
        for y in range(9, 17): c.px(x, y, CREAMP[9] if 30 < x < 65 and 9 < y < 16 else BRASS[2])
    tiny(c, 32, 11, 'IIII III IIIIII', NAVY[3]); tiny(c, 34, 13, 'II IIIIII II', NAVY[2])
    # gates swung open against the posts: railings seen at an angle
    for (x0, d) in ((18, 1), (77, -1)):
        for i in range(10):
            x = x0 + i * d
            top = 34 + i
            for y in range(top, 66 - i // 2): c.px(x, y, NAVY[3] if i % 2 == 0 else NAVY[1])
            c.px(x, top - 1, BRASS[4] if i % 2 == 0 else NAVY[3])
        for y in (40, 58):
            for i in range(10): c.px(x0 + i * d, y + i // 2, NAVY[4])
    # ivy up the left post, a poster on the right
    for i in range(30):
        hh = h32(i, 229)
        x, y = 3 + hh % 6, 30 + (hh >> 8) % 38
        c.px(x, y, LEAF[3]); c.px(x + 1, y, LEAF[4]); c.px(x, y + 1, LEAF[2])
    for x in range(82, 90):
        for y in range(36, 46): c.px(x, y, 'f9e6cf' if y > 37 else 'f5555d')
    tiny(c, 83, 40, 'IIIII', '5d2c28'); tiny(c, 83, 42, 'III I', '8a4836')
    selout(c); put(img, c, ox, oy)

def busstop(img, ox, oy):
    """48x48: a bus stop sign on a pole, a little timetable, a bench with a dropped glove."""
    c = Canvas(48, 48)
    for x in range(4, 46):
        for y in (45, 46): c.px(x, y, CONTACT[0] if 7 < x < 43 else CONTACT[1])
    for y in range(6, 46):   # the pole
        c.px(8, y, IRON[6]); c.px(9, y, IRON[4]); c.px(10, y, IRON[2])
    for x in range(2, 17):   # the round sign
        for y in range(0, 15):
            d = (x - 9) ** 2 + (y - 7) ** 2
            if d <= 49: c.px(x, y, 'ffffff' if d <= 30 else 'c42430' if x + y < 18 else '891e2b')
    for (x, y) in ((6, 5), (7, 5), (8, 5), (9, 5), (10, 5), (11, 5), (12, 5), (6, 6), (12, 6), (6, 7), (7, 7), (8, 7), (9, 7), (10, 7), (11, 7), (12, 7), (7, 8), (11, 8)):
        c.px(x, y, '00396d')
    for x in range(11, 17):   # timetable
        for y in range(18, 27): c.px(x, y, 'f9e6cf' if 11 < x < 16 and 18 < y < 26 else IRON[3])
    tiny(c, 12, 20, 'III', IRON[3]); tiny(c, 12, 22, 'I II', IRON[3]); tiny(c, 12, 24, 'II', IRON[3])
    # the bench
    for x in range(18, 46):
        for y in (32, 33): c.px(x, y, WOOD13[10] if y == 32 else WOOD13[7])
        for y in (26, 27, 29): c.px(x, y, WOOD13[9] if y != 29 else WOOD13[6])
        if x in (20, 43):
            for y in range(26, 45): c.px(x, y, IRON[5]); c.px(x + 1, y, IRON[2])
    for (x, y, k) in ((36, 31, 'ea323c'), (37, 31, 'f5555d'), (38, 31, 'ea323c'), (37, 30, 'c42430'), (36, 30, 'c42430')):
        c.px(x, y, k)   # a dropped red glove
    for (x, y, k) in ((25, 44, LEAF[3]), (26, 43, LEAF[4]), (26, 44, LEAF[2]), (40, 44, LEAF[3]), (5, 44, LEAF[4]), (6, 43, 'ffeb57')):
        c.px(x, y, k)
    selout(c); put(img, c, ox, oy)

def stone(img, ox, oy):
    """24x48: a weathered standing stone, lichen and moss on it, carved with a faint ring."""
    c = Canvas(24, 48)
    for x in range(1, 23):
        for y in (44, 45): c.px(x, y, CONTACT[0] if 3 < x < 21 else CONTACT[1])
    for y in range(4, 45):
        half = 7 - max(0, 10 - y) * 0.45 + (y - 4) * 0.04
        for x in range(24):
            if abs(x - 11.5 + (y - 25) * 0.03) > half: continue
            if y < 3 + x * 0.55 + (noise(x, 0, 3, 244) - 0.5) * 3: continue   # a broken, slanting top
            lit = 0.5 - (x - 8) / 12 + (noise(x, y, 4, 241) - 0.5) * 0.5
            k = STONE13[9] if lit > 0.55 else STONE13[7] if lit > 0.15 else STONE13[5] if lit > -0.3 else STONE13[3]
            if noise(x, y, 3, 242) > 0.8: k = 'c0c164' if lit > 0 else '8d9a4d'   # lichen
            if y > 36 and noise(x, y, 4, 243) > 0.55: k = MOSS[3] if lit > 0 else MOSS[2]
            c.px(x, y, k)
    for a in range(16):   # the carved ring
        import math as _m
        x, y = int(11.5 + 4 * _m.cos(a / 16 * _m.tau)), int(20 + 5 * _m.sin(a / 16 * _m.tau))
        c.px(x, y, STONE13[2])
        if a % 4 == 0: c.px(x, y, '5ac54f')   # the moss in the carving that might glow
    for (x, y, k) in ((4, 43, LEAF[4]), (5, 42, LEAF[3]), (19, 43, LEAF[3]), (20, 42, 'ffffff'), (18, 42, LEAF[4])):
        c.px(x, y, k)
    selout(c); put(img, c, ox, oy)

# ------------------------------------------------------------------ lab: culture tanks

def culturetank(img, ox, oy, paint):
    """48x66: a glass growth tank (the game paints its contents) in a riveted frame, a lid with a
    vent and a hose, on a painted cabinet with a dial, a readout and a label."""
    c = Canvas(48, 66)
    for x in range(1, 47):
        for y in (63, 64): c.px(x, y, CONTACT[0] if 3 < x < 44 else CONTACT[1])
    # cabinet
    for y in range(44, 63):
        for x in range(3, 45):
            k = paint[7] if x < 6 else paint[3] if x > 41 else paint[5]
            if y == 44: k = paint[9]
            if y == 62: k = paint[1]
            if noise(x, y, 3, 301) > 0.88: k = paint[4]
            c.px(x, y, k)
    for x in range(7, 41):   # a door seam and a kick plate
        c.px(x, 59, paint[2]); c.px(x, 60, IRON[4])
    for y in range(47, 58): c.px(24, y, paint[2])
    for (hx) in (21, 27): c.px(hx, 52, BRASS[4]); c.px(hx, 53, BRASS[1])
    for x in range(8, 18):   # a little readout
        for y in range(47, 52): c.px(x, y, '0e071b' if 8 < x < 17 and 47 < y < 51 else IRON[5])
    tiny(c, 10, 49, 'II I', '5ac54f'); c.px(15, 48, 'ea323c')
    for (dx, dy) in ((0, 0), (1, 0), (-1, 1), (0, 1), (1, 1), (2, 1), (0, 2), (1, 2)): c.px(34 + dx, 48 + dy, IRON[7])
    c.px(35, 48, 'ea323c'); c.px(34, 50, IRON[3])   # the dial
    for x in range(29, 40):  # a paper label
        for y in range(53, 57): c.px(x, y, 'f9e6cf' if y > 53 else 'e69c69')
    tiny(c, 30, 55, 'III II', '8a4836')
    # frame round the glass: steel uprights with rivets
    for y in range(8, 45):
        for (x, k) in ((3, IRON[7]), (4, IRON[5]), (5, IRON[3]), (44, IRON[6]), (45, IRON[4]), (46, IRON[2])):
            c.px(x, y, k)
        if y % 7 == 3: c.px(4, y, STONE[5]); c.px(45, y, STONE[5])
    for x in range(3, 47): c.px(x, 44, IRON[2])
    # the glass itself (the game draws the culture over this)
    for y in range(9, 44):
        for x in range(6, 44): c.px(x, y, '0b5e65' if y < 14 else '134c4c')
    # lid: a dome of steel with a vent, a hose going over the side
    for y in range(1, 9):
        for x in range(2, 46):
            k = IRON[8] if y == 1 else IRON[6] if y < 4 else IRON[4] if y < 7 else IRON[2]
            if x < 4 or x > 43: k = IRON[3]
            c.px(x, y, k)
    for x in range(14, 34, 3): c.px(x, 4, IRON[1]); c.px(x, 5, IRON[1])
    for (x, y) in ((38, 0), (39, 0), (40, 0), (41, 1), (42, 2), (43, 3), (44, 4)): c.px(x, y, '1a1932'); c.px(x, y + 1, '424c6e')
    c.px(8, 2, '5ac54f'); c.px(10, 2, 'ffc825')   # status lights
    # a sticky note on the frame and a plant by the foot
    for x in range(38, 44):
        for y in range(12, 18): c.px(x, y, 'ffeb57' if y > 12 else 'ffc825')
    tiny(c, 39, 14, 'III', 'e07438'); tiny(c, 39, 16, 'II', 'e07438')
    selout(c)
    # glints on the glass after the outline so they stay bright
    for i in range(8): c.px(8 + i // 2, 12 + i, 'c7cfdd' if i % 3 else 'ffffff')
    put(img, c, ox, oy)

# ------------------------------------------------------------------ the lab floor

def floor_tiles(img):
    """Three 24x24 floorboard tiles: four boards each of their own tone, a dark gap with a lit
    lip, running grain, a knot here and there, nail heads by the joints, staggered ends."""
    for v in range(3):
        c = Canvas(24, 24)
        for b in range(4):
            y0 = b * 6
            joint = [(None,), (7,), (17,)][v][0] if b == (1 if v == 1 else 3) else None
            for seg, (xa, xb) in enumerate(((0, joint), (joint, 24)) if joint else ((0, 24),)):
                tone = 8 + (1 if h32(v, b, seg, 401) % 4 == 0 else 0)
                for y in range(y0, y0 + 6):
                    for x in range(xa, xb):
                        k = WOOD13[tone]
                        g = noise(x * 0.35, y * 3 + b * 17, 3, 402 + v)
                        if g > 0.74: k = WOOD13[tone + 1]
                        elif g < 0.22: k = WOOD13[tone - 1]
                        if y == y0: k = WOOD13[3]                  # the gap
                        elif y == y0 + 1: k = WOOD13[tone + 2]     # the lit lip
                        c.px(x, y, k)
                if joint:
                    for y in range(y0 + 1, y0 + 6): c.px(joint, y, WOOD13[3]); c.px(joint + 1, y, WOOD13[tone + 1])
                    c.px(joint - 2, y0 + 3, WOOD13[2]); c.px(joint + 3, y0 + 3, WOOD13[2])   # nail heads
            hh = h32(v, b, 409)
            if hh % 3 == 0:   # a knot with grain bending round it
                kx, ky = 3 + hh % 18, y0 + 3
                c.px(kx, ky, WOOD13[2]); c.px(kx + 1, ky, WOOD13[3]); c.px(kx, ky - 1, WOOD13[5]); c.px(kx + 1, ky + 1, WOOD13[5])
                c.px(kx - 1, ky - 1, WOOD13[6]); c.px(kx + 2, ky + 1, WOOD13[6])
        put(img, c, v * 24, 0)

# ------------------------------------------------------------------ lab: small things

CARD = between(['5d2c28', '8a4836', 'bf6f4a', 'e69c69', 'f6ca9f'])

def carton(c, x0, y0, w, h, seed):
    """A cardboard box seen from the front and a little above: lit top flaps, tape, a label."""
    top = 5
    for y in range(y0, y0 + h):
        for x in range(x0, x0 + w):
            if y < y0 + top: k = CARD[7] if x < x0 + w // 2 else CARD[6]
            else: k = CARD[5] if x > x0 + 2 else CARD[6]
            if noise(x, y, 3, seed) > 0.85: k = CARD[4]
            c.px(x, y, k)
    for x in range(x0, x0 + w): c.px(x, y0 + top, CARD[2])
    for y in range(y0, y0 + top): c.px(x0 + w // 2, y, CARD[3])
    for y in range(y0, y0 + h):    # tape down the middle
        c.px(x0 + w // 2 - 1, y, 'c7cfdd' if y < y0 + top else '92a1b9'); c.px(x0 + w // 2, y, 'ffffff' if y < y0 + top else 'c7cfdd')
    lx, ly = x0 + 3, y0 + top + 4
    for x in range(lx, lx + 7):
        for y in range(ly, ly + 5): c.px(x, y, 'f9e6cf')
    tiny(c, lx + 1, ly + 1, 'IIII', '391f21'); tiny(c, lx + 1, ly + 3, 'II I', '8a4836')

def boxes(img, ox, oy):
    """42x45: a stack of three cartons, one marked fragile with a red cross, a mug left on top."""
    c = Canvas(42, 45)
    for x in range(0, 42):
        for y in (43, 44): c.px(x, y, CONTACT[0] if 2 < x < 40 else CONTACT[1])
    carton(c, 1, 24, 20, 19, 411); carton(c, 21, 26, 19, 17, 412); carton(c, 6, 6, 19, 18, 413)
    for (dx, dy) in ((0, 1), (1, 0), (1, 1), (1, 2), (2, 1)): c.px(29 + dx, 33 + dy, 'c42430')   # fragile cross
    for x in range(12, 17):   # a mug on top
        for y in range(1, 6): c.px(x, y, 'ffffff' if x < 14 else 'c7cfdd')
    c.px(17, 2, 'c7cfdd'); c.px(17, 3, 'c7cfdd'); c.px(13, 1, '5d2c28'); c.px(14, 1, '391f21'); c.px(13, 3, 'ea323c')
    selout(c); put(img, c, ox, oy)

def labbin(img, ox, oy):
    """18x21: a mesh bin, a screwed-up page poking out of it."""
    c = Canvas(18, 21)
    for x in range(1, 17): c.px(x, 19, CONTACT[0]); c.px(x, 20, CONTACT[1])
    for y in range(4, 19):
        inset = (y - 4) // 8
        for x in range(2 + inset, 16 - inset):
            k = IRON[5] if (x + y) % 3 else IRON[3]
            if x < 4 + inset: k = IRON[7] if (x + y) % 3 else IRON[5]
            c.px(x, y, k)
    for x in range(1, 17): c.px(x, 4, IRON[8]); c.px(x, 5, IRON[4])
    for (x, y, k) in ((6, 1, 'ffffff'), (7, 1, 'f9e6cf'), (8, 2, 'ffffff'), (5, 2, 'c7cfdd'), (6, 3, 'f9e6cf'), (7, 3, 'ffffff'), (9, 3, 'c7cfdd'),
                      (11, 2, 'ffc825'), (12, 3, 'ffa214'), (11, 3, 'ffeb57')):
        c.px(x, y, k)
    selout(c); put(img, c, ox, oy)

def radio(img, ox, oy):
    """24x30: a walnut valve radio on a shelf bracket: cloth grille, a glowing dial, two knobs."""
    c = Canvas(24, 30)
    for y in range(4, 22):
        for x in range(1, 23):
            k = WOOD13[7] if x > 2 else WOOD13[9]
            if y == 4: k = WOOD13[10]
            if noise(x * 0.4, y * 2, 3, 421) > 0.75: k = WOOD13[6]
            c.px(x, y, k)
    for y in range(7, 19):    # cloth grille, an arch
        for x in range(3, 13):
            if y < 9 and (x < 4 or x > 11): continue
            c.px(x, y, CREAMP[7] if (x + y) % 2 else CREAMP[5])
    for x in range(14, 21):   # the dial, lit
        for y in range(7, 12): c.px(x, y, 'ffc825' if 14 < x < 20 and 7 < y < 11 else WOOD13[3])
    c.px(17, 9, 'c42430'); c.px(15, 9, 'e07438'); c.px(19, 9, 'e07438')
    for kx in (15, 19):
        c.px(kx, 15, BRASS[4]); c.px(kx + 1, 15, BRASS[2]); c.px(kx, 16, BRASS[2]); c.px(kx + 1, 16, BRASS[1])
    for (x, y) in ((11, 0), (12, 1), (13, 2), (14, 3)): c.px(x, y, IRON[4])   # an aerial
    c.px(10, 0, IRON[7])
    for x in range(0, 24): c.px(x, 22, WOOD13[11]); c.px(x, 23, WOOD13[5])   # the shelf
    for (x, y) in ((4, 24), (5, 25), (5, 24), (18, 24), (18, 25), (19, 24)): c.px(x, y, IRON[3])
    for (x, y, k) in ((21, 3, 'f5555d'), (22, 3, 'f68187'), (21, 2, 'ea323c')): c.px(x, y, k)   # a note on top
    selout(c); put(img, c, ox, oy)

# ------------------------------------------------------------------ indoor rooms: finishing pass on surfaces

def finish_surface(img, x0, y0, w, h, seed, lip=True):
    """Gives a flat tile the finishing layer: soft mottling, a lit lip along the top of every
    edge and a shaded one below it, and the odd scuff."""
    src = {(x, y): img.getpixel((x0 + x, y0 + y)) for y in range(h) for x in range(w)}
    for y in range(h):
        for x in range(w):
            k = src[(x, y)]
            if k[3] == 0: continue
            n = noise(x0 + x, y0 + y, 5, seed)
            out = k
            if lip and y > 0 and src[(x, y - 1)][:3] != k[:3] and sum(src[(x, y - 1)][:3]) < sum(k[:3]): out = shade(k, 1.12)
            elif lip and y < h - 1 and src[(x, y + 1)][:3] != k[:3] and sum(src[(x, y + 1)][:3]) < sum(k[:3]): out = shade(k, 0.86)
            elif n > 0.78: out = shade(k, 1.06)
            elif n < 0.2: out = shade(k, 0.93)
            img.putpixel((x0 + x, y0 + y), rgb(out) if isinstance(out, str) else out)
    for i in range(2):   # scuffs
        hh = h32(x0, y0, i, seed)
        sx, sy = hh % (w - 4), (hh >> 8) % (h - 2)
        for j in range(3 + hh % 3):
            k = img.getpixel((x0 + sx + j, y0 + sy + j // 2))
            if k[3]: img.putpixel((x0 + sx + j, y0 + sy + j // 2), rgb(shade(k, 0.9)))

def indoor_tiles(img, row0, rows):
    for r in range(rows):
        for cell in (0, 1, 2):
            finish_surface(img, cell * 24, row0 + r * 24, 24, 24, 500 + r)
        for cell in (4, 5):
            finish_surface(img, cell * 24, row0 + r * 24, 24, 24, 520 + r, lip=False)

# ------------------------------------------------------------------ doors

def door(img, ox, oy, shut):
    """48x72: a painted panel door in a moulded frame, a frosted window when open to you, brass
    handle and kick plate, a name plate; a shut one has a padlocked hasp."""
    c = Canvas(48, 72)
    paint = between(['391f21', '5d2c28', '8a4836', 'bf6f4a', 'e69c69']) if not shut else between(['1c121c', '391f21', '5d2c28', '8a4836', 'bf6f4a'])
    for y in range(8, 72):     # frame
        for x in range(2, 46):
            k = CREAMP[8] if x < 4 or y < 10 else CREAMP[4] if x > 43 else None
            if k: c.px(x, y, k)
    for y in range(10, 72):    # the door leaf
        for x in range(4, 44):
            k = paint[6]
            if x < 6: k = paint[8]
            if x > 41: k = paint[4]
            if noise(x * 0.3, y * 2, 3, 531) > 0.8: k = paint[5]
            c.px(x, y, k)
    for (py, ph) in ((15, 22), (42, 24)):   # sunk panels: shaded top-left, lit bottom-right
        for y in range(py, py + ph):
            for x in range(9, 39):
                if x in (9, 10) or y in (py, py + 1): c.px(x, y, paint[3])
                elif x in (37, 38) or y in (py + ph - 2, py + ph - 1): c.px(x, y, paint[9])
                else: c.px(x, y, paint[6] if (x + y * 3) % 17 else paint[7])
    if not shut:   # frosted window in the top panel, a hand-written notice taped to it
        for y in range(18, 34):
            for x in range(12, 36):
                c.px(x, y, 'c7cfdd' if (x * 3 + y) % 11 else 'ffffff')
        for y in range(18, 34): c.px(23, y, paint[4]); c.px(24, y, paint[7])
        for x in range(12, 36): c.px(x, 25, paint[4])
        for x in range(26, 33):
            for y in range(27, 33): c.px(x, y, 'f9e6cf')
        tiny(c, 27, 29, 'IIII', '0069aa'); tiny(c, 27, 31, 'II I', '0069aa')
    for x in range(6, 42):     # kick plate
        for y in range(64, 70): c.px(x, y, BRASS[3] if y > 64 else BRASS[5])
        if x % 5 == 0: c.px(x, 67, BRASS[2])
    for (x, y, k) in ((36, 44, BRASS[5]), (37, 44, BRASS[4]), (38, 44, BRASS[3]), (35, 45, BRASS[4]), (36, 45, BRASS[3]), (37, 45, BRASS[2]),
                      (39, 45, BRASS[1]), (36, 46, BRASS[1]), (37, 48, '1c121c'), (37, 49, '1c121c')):
        c.px(x, y, k)   # handle and keyhole
    if shut:   # hasp and padlock
        for x in range(30, 42): c.px(x, 48, IRON[6]); c.px(x, 49, IRON[3])
        for y in range(50, 58):
            for x in range(32, 40): c.px(x, y, BRASS[4] if x < 34 else BRASS[3] if x < 38 else BRASS[1])
        for (x, y) in ((33, 47), (33, 48), (33, 49), (38, 47), (38, 48), (38, 49), (34, 46), (35, 46), (36, 46), (37, 46)): c.px(x, y, IRON[7])
        c.px(35, 53, '1c121c'); c.px(35, 54, '1c121c')
    # the name plate
    for x in range(12, 36):
        for y in range(0, 9): c.px(x, y, BRASS[4] if 12 < x < 35 and 0 < y < 8 else BRASS[1])
    c.px(13, 1, BRASS[5]); tiny(c, 15, 3, 'IIII IIII III', BRASS[1]); tiny(c, 17, 5, 'III IIII', BRASS[2])
    c.px(13, 4, IRON[4]); c.px(34, 4, IRON[4])
    selout(c); put(img, c, ox, oy)

# ------------------------------------------------------------------ shop decorations

def _foot(c, x0, x1, y):
    for x in range(x0, x1):
        c.px(x, y, CONTACT[0]); c.px(x, y + 1, CONTACT[1] if x0 + 2 < x < x1 - 2 else CONTACT[0])

def side_table(c, top):
    """A little walnut side table, its top at row `top`, legs to the bottom of a 30-36 tall sprite."""
    for x in range(2, 22):
        c.px(x, top, WOOD13[11]); c.px(x, top + 1, WOOD13[8]); c.px(x, top + 2, WOOD13[5]); c.px(x, top + 3, WOOD13[3])
    for x in range(4, 20): c.px(x, top + 4, WOOD13[2])
    c.px(11, top + 2, BRASS[4]); c.px(12, top + 2, BRASS[2])   # drawer knob
    for y in range(top + 4, c.h - 2):
        for (x, k) in ((3, WOOD13[8]), (4, WOOD13[5]), (19, WOOD13[6]), (20, WOOD13[3])): c.px(x, y, k)
    _foot(c, 1, 23, c.h - 2)

def frame_poster(c, paint_fn, frame=None):
    frame = frame or WOOD13
    for y in range(c.h):
        for x in range(c.w):
            if x < 2 or y < 2 or x >= c.w - 2 or y >= c.h - 2:
                c.px(x, y, frame[9] if (x < 1 or y < 1) else frame[4] if (x >= c.w - 1 or y >= c.h - 1) else frame[6])
            else: paint_fn(x, y)
    c.px(c.w // 2, 0, IRON[6])   # the nail

def deco_poster_palette(img, ox, oy):
    c = Canvas(24, 42)
    bands = ['ffeb57', 'ffc825', 'ffa214', 'ed7614', 'e07438', 'ea323c', 'c42430', '891e2b']
    def f(x, y):
        if y < 6: c.px(x, y, 'f9e6cf'); return
        i = (y - 6) // 4
        if i >= len(bands): c.px(x, y, 'f9e6cf'); return
        c.px(x, y, bands[i] if (y - 6) % 4 else 'f9e6cf')
    frame_poster(c, f)
    tiny(c, 5, 3, 'IIII III', '5d2c28'); tiny(c, 5, 39, 'II III', '8a4836')
    for i in range(8): tiny(c, 17, 7 + i * 4, 'II', '391f21')
    c.px(20, 36, 'ea323c'); c.px(21, 36, 'f5555d')   # a pin
    put(img, c, ox, oy)

def deco_poster_cell(img, ox, oy):
    c = Canvas(24, 42)
    def f(x, y):
        d = ((x - 12) / 7.5) ** 2 + ((y - 19) / 13) ** 2
        if d > 1.0: c.px(x, y, '0c2e44' if (x + y) % 5 else '134c4c')
        elif d > 0.82: c.px(x, y, '33984b' if x < 12 else '1e6f50')
        else:
            n = noise(x, y, 3, 601)
            c.px(x, y, '1e6f50' if n < 0.5 else '134c4c')
    frame_poster(c, f, NAVY)
    for (x, y) in ((10, 16), (11, 16), (10, 17), (11, 17), (12, 17), (11, 18), (9, 17)): c.px(x, y, '5ac54f')   # nucleus
    c.px(10, 16, 'd3fc7e')
    for (x, y) in ((8, 24), (15, 12), (14, 27), (9, 11), (16, 21)): c.px(x, y, 'ffeb57'); c.px(x + 1, y, 'ffc825')
    for x in range(6, 18): c.px(x, 38, '00cdf9')
    tiny(c, 7, 36, 'III III', '94fdff')
    put(img, c, ox, oy)

def deco_poster_creature(img, ox, oy):
    c = Canvas(24, 42)
    def f(x, y): c.px(x, y, '0069aa' if y < 30 else '00396d') if (x * 7 + y * 3) % 31 else c.px(x, y, '0098dc')
    frame_poster(c, f, REDPAINT)
    for (cx, cy) in ((12, 19),):
        for y in range(13, 26):
            for x in range(4, 21):
                d = ((x - cx) / 7.5) ** 2 + ((y - cy) / 5.5) ** 2
                if d <= 1: c.px(x, y, '5ac54f' if d > 0.7 or y > cy + 1 else '99e65f' if d > 0.25 else 'd3fc7e')
    for (x, y, k) in ((9, 18, '0e071b'), (14, 18, '0e071b'), (9, 17, 'ffffff'), (14, 17, 'ffffff'), (11, 21, '1e6f50'), (12, 21, '1e6f50'),
                      (4, 15, 'ffeb57'), (19, 14, 'ffeb57'), (20, 22, '33984b'), (3, 21, '33984b'), (12, 12, '33984b'), (13, 11, '5ac54f')):
        c.px(x, y, k)
    for x in range(5, 19): c.px(x, 5, 'ffc825'); c.px(x, 6, 'ed7614')
    tiny(c, 6, 33, 'IIII II', 'f9e6cf'); tiny(c, 7, 35, 'III I', '94fdff')
    put(img, c, ox, oy)

def pot(c, x0, x1, top, bottom, ramp):
    for y in range(top, bottom):
        inset = (y - top) // 4
        for x in range(x0 + inset, x1 - inset):
            k = ramp[8] if x < x0 + inset + 2 else ramp[3] if x > x1 - inset - 3 else ramp[6]
            c.px(x, y, k)
    for x in range(x0 - 1, x1 + 1): c.px(x, top, ramp[9]); c.px(x, top + 1, ramp[7]); c.px(x, top + 2, ramp[4])

TERRA = between(['391f21', '5d2c28', '8a4836', 'bf6f4a', 'e69c69'])

def deco_plant_spider(img, ox, oy):
    c = Canvas(24, 30)
    _foot(c, 4, 20, 28)
    pot(c, 5, 19, 17, 28, CREAMP)
    for x in range(7, 17, 3): c.px(x, 22, '0069aa'); c.px(x + 1, 22, '0098dc')   # a painted band
    for i in range(14):   # arching striped leaves
        hh = h32(i, 611)
        dx = (i - 7) * 1.4
        for t in range(9):
            x = int(12 + dx * t / 6 + (hh % 3 - 1)); y = int(16 - t * 1.6 + (t * t) * 0.17 * abs(dx) / 6)
            c.px(x, y, LEAF13[7] if t < 6 else LEAF13[9]); c.px(x + (1 if dx > 0 else -1), y, 'f9e6cf' if t % 3 == 1 else LEAF13[5])
    for (x, y) in ((2, 20), (21, 21)):   # babies dangling on runners
        c.px(x, y, LEAF13[8]); c.px(x + 1, y, LEAF13[6]); c.px(x, y - 1, LEAF13[9])
    selout(c); put(img, c, ox, oy)

def deco_plant_cactus(img, ox, oy):
    c = Canvas(24, 30)
    _foot(c, 4, 20, 28)
    pot(c, 5, 19, 19, 28, TERRA)
    def arm(x0, x1, y0, y1):
        for y in range(y0, y1):
            for x in range(x0, x1):
                k = LEAF13[9] if x == x0 else LEAF13[4] if x == x1 - 1 else LEAF13[7] if (x - x0) % 2 else LEAF13[6]
                c.px(x, y, k)
    arm(10, 15, 3, 19); arm(5, 8, 8, 14); arm(16, 19, 6, 12)
    for y in (13, 14): c.px(8, y, LEAF13[6]); c.px(9, y, LEAF13[6])
    for y in (11, 12): c.px(15, y, LEAF13[6])
    for (x, y) in ((11, 6), (13, 9), (11, 12), (13, 15), (6, 10), (17, 8)): c.px(x, y, 'f9e6cf')   # spines
    for (x, y, k) in ((12, 1, 'f389f5'), (11, 2, 'f389f5'), (13, 2, 'ca52c9'), (12, 2, 'ffeb57')): c.px(x, y, k)   # a flower
    for x in range(7, 17): c.px(x, 19, '8a4836'); c.px(x, 20, '5d2c28')
    selout(c); put(img, c, ox, oy)

def deco_mug(img, ox, oy):
    c = Canvas(24, 30)
    side_table(c, 17)
    for y in range(8, 17):
        for x in range(7, 15): c.px(x, y, 'ea323c' if x > 8 else 'f5555d')
        c.px(14, y, 'c42430')
    for x in range(7, 15): c.px(x, 8, 'f68187')
    for x in range(8, 14): c.px(x, 9, '5d2c28')
    for (x, y) in ((15, 10), (16, 10), (17, 11), (17, 12), (17, 13), (16, 14), (15, 14)): c.px(x, y, 'c42430')
    tiny(c, 9, 12, 'III', 'ffffff')   # a slogan
    for (x, y) in ((10, 6), (11, 5), (10, 4), (11, 3), (12, 2), (11, 1)): c.px(x, y, 'c7cfdd')   # steam
    for (x, y, k) in ((17, 16, '8a4836'), (18, 16, 'bf6f4a'), (19, 16, '8a4836'), (18, 15, 'e69c69')): c.px(x, y, k)   # a biscuit
    selout(c); put(img, c, ox, oy)

def deco_lamp_desk(img, ox, oy):
    c = Canvas(24, 36)
    side_table(c, 23)
    for x in range(8, 17): c.px(x, 22, BRASS[2]); c.px(x, 21, BRASS[4])   # base
    for (x, y) in ((12, 20), (12, 19), (11, 18), (11, 17), (10, 16), (10, 15), (11, 14), (12, 13), (13, 12), (14, 11)): c.px(x, y, BRASS[3]); c.px(x + 1, y, BRASS[1])
    c.px(11, 16, BRASS[5])
    for y in range(3, 11):   # a green banker's shade
        for x in range(10 - (y - 3) // 2 + 4, 20 + (y - 3) // 3):
            c.px(x, y, '33984b' if y < 6 else '1e6f50' if y < 9 else '134c4c')
    for x in range(12, 21): c.px(x, 10, 'ffeb57'); c.px(x, 11, 'ffc825')
    c.px(15, 3, BRASS[5]); c.px(16, 4, '5ac54f')
    selout(c); put(img, c, ox, oy)

def deco_lamp_lava(img, ox, oy):
    c = Canvas(18, 36)
    for x in range(1, 17): c.px(x, 34, CONTACT[0]); c.px(x, 35, CONTACT[1])
    for y in range(26, 34):   # the cone base
        half = 3 + (y - 26) // 2
        for x in range(9 - half, 9 + half): c.px(x, y, NAVY[6] if x < 9 - half + 2 else NAVY[3] if x > 9 + half - 3 else NAVY[4])
    for y in range(5, 26):    # the glass: wax blobs rising through red
        half = 3 + min(y - 5, 25 - y) // 5
        for x in range(9 - half, 9 + half):
            k = 'ea323c' if x > 9 - half else 'f5555d'
            c.px(x, y, k)
    for (cx, cy, r) in ((8, 10, 2), (10, 18, 2.5), (8, 23, 2)):
        for y in range(int(cy - r), int(cy + r) + 1):
            for x in range(int(cx - r), int(cx + r) + 1):
                if (x - cx) ** 2 + (y - cy) ** 2 <= r * r: c.px(x, y, 'ffa214' if (x - cx) + (y - cy) > 0 else 'ffeb57')
    for y in range(1, 5):
        for x in range(7, 11): c.px(x, y, NAVY[5] if x < 9 else NAVY[3])
    for y in range(7, 22, 2): c.px(7, y, 'fdd2ed')
    selout(c); put(img, c, ox, oy)

def deco_meteorite(img, ox, oy):
    c = Canvas(24, 36)
    _foot(c, 2, 22, 34)
    for y in range(14, 34):   # a marble plinth
        for x in range(4, 20):
            k = 'ffffff' if x < 6 else 'c7cfdd' if x > 17 else 'f9e6cf' if noise(x, y, 3, 621) > 0.3 else 'c7cfdd'
            c.px(x, y, k)
    for x in range(3, 21): c.px(x, 14, 'ffffff'); c.px(x, 15, '92a1b9'); c.px(x, 32, '92a1b9')
    for x in range(8, 16):
        for y in range(22, 26): c.px(x, y, BRASS[4] if 8 < x < 15 and 22 < y < 25 else BRASS[1])
    tiny(c, 9, 23, 'II II', BRASS[1])
    for y in range(2, 14):   # the stone, pitted, with glinting crystals
        for x in range(4, 20):
            d = ((x - 12) / 7.5) ** 2 + ((y - 8.5) / 5.8) ** 2
            if d > 1 + (noise(x, y, 2, 622) - 0.5) * 0.4: continue
            lit = -(x - 12) / 8 - (y - 8) / 6 + (noise(x, y, 3, 623) - 0.5) * 0.6
            c.px(x, y, IRON[7] if lit > 0.5 else IRON[5] if lit > -0.1 else IRON[3] if lit > -0.6 else IRON[1])
    for (x, y, k) in ((9, 6, '00cdf9'), (10, 6, '94fdff'), (14, 9, '00cdf9'), (13, 4, 'ffffff'), (11, 11, '0098dc'), (16, 7, '94fdff')): c.px(x, y, k)
    selout(c); put(img, c, ox, oy)

def deco_trophy_wall(img, ox, oy):
    c = Canvas(48, 48)
    for y in range(48):
        for x in range(48):
            if x < 3 or y < 3 or x > 44 or y > 44:
                c.px(x, y, WOOD13[10] if (x < 1 or y < 1) else WOOD13[3] if (x > 46 or y > 46) else WOOD13[6])
            else: c.px(x, y, '134c4c' if (x + y * 2) % 13 else '1e6f50')
    for y in (22, 23, 42, 43):
        for x in range(3, 45): c.px(x, y, WOOD13[9] if y in (22, 42) else WOOD13[4])
    def cup(x, y, ramp):
        for (dx, dy) in [(i, 0) for i in range(8)] + [(i, 1) for i in range(1, 7)] + [(i, 2) for i in range(1, 7)] + [(i, 3) for i in range(2, 6)] + [(3, 4), (4, 4), (3, 5), (4, 5)] + [(i, 6) for i in range(2, 6)] + [(i, 7) for i in range(1, 7)]:
            c.px(x + dx, y + dy, ramp[2] if dx < 2 else ramp[0] if dx > 5 else ramp[1])
        c.px(x - 1, y + 1, ramp[0]); c.px(x + 8, y + 1, ramp[0]); c.px(x + 1, y + 1, 'ffffff')
    cup(6, 12, ('ed7614', 'ffc825', 'ffeb57')); cup(20, 11, ('657392', 'c7cfdd', 'ffffff')); cup(34, 12, ('5d2c28', 'bf6f4a', 'e69c69'))
    for (x, ramp) in ((9, ('0069aa', '0098dc', '94fdff')), (23, ('1e6f50', '5ac54f', 'd3fc7e')), (37, ('6b3e75', 'ca52c9', 'f389f5'))):
        for y in range(34, 42): c.px(x + 1, y, ramp[0])           # ribbons and medals
        for (dx, dy) in ((-1, 0), (0, 0), (1, 0), (2, 0), (3, 0), (-1, 1), (0, 1), (3, 1), (-1, 2), (0, 2), (1, 2), (2, 2), (3, 2), (0, 3), (1, 3), (2, 3)):
            c.px(x + dx, 29 + dy, ramp[1] if dx < 2 else ramp[0])
        c.px(x, 29, ramp[2]); c.px(x + 1, 33, ramp[1])
        for y in (26, 27, 28): c.px(x + 1, y, ramp[0])
    for y in range(4, 44): c.px(4, y, 'c7cfdd' if y % 9 else 'ffffff')   # glass glint
    c.px(24, 0, IRON[6])
    put(img, c, ox, oy)

def deco_lamp_neon(img, ox, oy):
    c = Canvas(48, 18)
    for y in range(18):
        for x in range(48):
            c.px(x, y, IRON[3] if 0 < x < 47 and 0 < y < 17 else IRON[1])
    for y in range(2, 16):
        for x in range(2, 46): c.px(x, y, '1a1932')
    pts = [(4 + i, int(9 - 4 * math.sin(i / 3.1))) for i in range(40)]
    for (x, y) in pts:
        c.px(x, y + 1, '6b3e75'); c.px(x, y - 1, '6b3e75'); c.px(x, y, 'f389f5')
    for (x, y) in pts[::7]: c.px(x, y, 'fdd2ed')
    for (x, y) in ((3, 3), (44, 3), (3, 14), (44, 14)): c.px(x, y, IRON[6])   # screws
    for x in range(20, 28): c.px(x, 17, IRON[2])
    put(img, c, ox, oy)

def deco_photo_ode(img, ox, oy):
    c = Canvas(24, 30)
    for y in range(30):
        for x in range(24):
            if x < 2 or y < 2 or x > 21 or y > 27: c.px(x, y, BRASS[4] if (x < 1 or y < 1) else BRASS[1] if (x > 22 or y > 28) else BRASS[3])
            elif x < 4 or y < 4 or x > 19 or y > 21: c.px(x, y, 'f9e6cf')
            else: c.px(x, y, '94fdff' if y < 10 else '33984b' if y > 17 else '5ac54f' if (x + y) % 3 else '99e65f')
    for y in range(8, 22):     # Ode in his coat, holding up a flask, by the lab door
        for x in range(8, 16):
            d = ((x - 11.5) / 3.2) ** 2 + ((y - 10) / 3) ** 2
            if d <= 1: c.px(x, y, 'e69c69' if x < 12 else 'bf6f4a')
            elif y >= 13: c.px(x, y, 'ffffff' if x < 12 else 'c7cfdd')
    for (x, y, k) in ((9, 7, 'c7cfdd'), (10, 7, 'ffffff'), (11, 6, 'ffffff'), (12, 6, 'c7cfdd'), (13, 7, 'c7cfdd'), (14, 8, '92a1b9'),
                      (10, 10, '1c121c'), (13, 10, '1c121c'), (11, 12, '8a4836'), (12, 12, '8a4836'), (16, 12, '5ac54f'), (17, 11, '5ac54f'), (16, 11, 'd3fc7e'),
                      (11, 15, '0069aa'), (12, 15, '0098dc')):
        c.px(x, y, k)
    tiny(c, 5, 24, 'II III II', '8a4836')   # a signature on the mount
    c.px(12, 0, IRON[6])
    put(img, c, ox, oy)

def deco_rug(img, ox, oy):
    c = Canvas(72, 48)
    for y in range(2, 46):
        for x in range(4, 68):
            ex, ey = min(x - 4, 67 - x), min(y - 2, 45 - y)
            e = min(ex, ey)
            if e < 2: k = '1c121c' if e == 0 else '0c2e44'
            elif e < 5: k = 'ffc825' if (x + y) % 4 else 'ed7614'
            elif e < 7: k = '00396d'
            else:
                dx, dy = abs(x - 36) / 28, abs(y - 24) / 15
                m = dx + dy
                k = 'ea323c' if m < 0.35 else 'ffc825' if m < 0.45 else '0069aa' if m < 0.85 else '00396d'
                if 0.6 < m < 0.66: k = 'f9e6cf'
            if noise(x, y, 3, 641) > 0.86: k = shade(rgb(snap(k)), 0.85)
            c.px(x, y, k)
    for y in range(2, 46, 2): c.px(2, y, 'f9e6cf'); c.px(3, y, 'e69c69'); c.px(68, y, 'f9e6cf'); c.px(69, y, 'e69c69')   # fringe
    put(img, c, ox, oy)

DECO_V4 = {'deco-poster-palette': deco_poster_palette, 'deco-poster-cell': deco_poster_cell, 'deco-poster-creature': deco_poster_creature,
           'deco-plant-spider': deco_plant_spider, 'deco-plant-cactus': deco_plant_cactus, 'deco-mug': deco_mug, 'deco-lamp-desk': deco_lamp_desk,
           'deco-lamp-lava': deco_lamp_lava, 'deco-meteorite': deco_meteorite, 'deco-trophy-wall': deco_trophy_wall, 'deco-lamp-neon': deco_lamp_neon,
           'deco-photo-ode': deco_photo_ode, 'deco-rug': deco_rug}
