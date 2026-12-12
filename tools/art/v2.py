"""
Sprites drawn natively at full resolution (two art pixels per room pixel), following
docs/art-style.md. Coordinates are art pixels. Nothing here is upscaled.
"""
from draw import Pen

class HPen(Pen):
    def __init__(self, img):
        self.img = img; self.w, self.h = img.size
    def mask(self, pts, x0, y0, fill, edge=None):
        for (x, y) in pts: self.px(x0 + x, y0 + y, fill)
        if edge:
            for (x, y) in pts:
                if any((x + dx, y + dy) not in pts for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                    self.px(x0 + x, y0 + y, edge)

def ellipse(cx, cy, rx, ry):
    return {(x, y) for x in range(int(cx - rx) - 1, int(cx + rx) + 2) for y in range(int(cy - ry) - 1, int(cy + ry) + 2)
            if ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1}

# ------------------------------------------------------------------ tiles

def floor(p, ox, v):
    """Quiet boards: leather with fawn grain clusters and umber seams. No dots."""
    p.rect(ox, 0, 32, 32, 'L')
    for b in range(4):
        y = b * 8
        p.hline(ox, y, 32, 'u')
        # grain: two or three short clusters per board, close in value
        for i, gx in enumerate(((b * 11 + v * 7) % 24, (b * 11 + v * 7 + 13) % 26)):
            gy = y + 3 + (i + b) % 3
            p.hline(ox + gx, gy, 5 + (b + i) % 3, 'f')
            p.hline(ox + gx + 2, gy + 1, 3, 'f')
    ends = [(), ((1, 9),), ((3, 22),)][v]
    for (b, jx) in ends:
        p.vline(ox + jx, b * 8 + 1, 7, 'u')

def plaster(p, ox, top):
    p.rect(ox, 0, 32, 32, 'S')
    clusters = [(3, 6), (17, 3), (25, 14), (9, 20), (21, 26), (5, 29)]
    for (x, y) in clusters:
        p.hline(ox + x, y, 3, 'T'); p.px(ox + x + 1, y + 1, 'T')
    if top:
        p.hline(ox, 0, 32, 'u'); p.hline(ox, 1, 32, 'T'); p.hline(ox, 2, 32, 'T')
        for x in range(0, 32, 3): p.px(ox + x, 3, 'T')

def wainscot(p, ox):
    p.rect(ox, 0, 32, 32, 'L')
    p.hline(ox, 0, 32, 'S'); p.hline(ox, 1, 32, 'T'); p.hline(ox, 2, 32, 'T'); p.hline(ox, 3, 32, 'u')
    x0, y0, w, h = ox + 3, 7, 26, 14
    p.rect(x0, y0, w, h, 'L')
    p.hline(x0, y0, w, 'u'); p.vline(x0, y0, h, 'u')                 # recessed: shade top left
    p.hline(x0 + 1, y0 + h - 1, w - 1, 'T'); p.vline(x0 + w - 1, y0 + 1, h - 1, 'T')
    p.hline(x0 + 4, y0 + 5, 9, 'f'); p.hline(x0 + 14, y0 + 8, 7, 'f')
    p.hline(ox, 24, 32, 'u'); p.rect(ox, 25, 32, 6, 'i'); p.hline(ox, 25, 32, 'R'); p.hline(ox, 30, 32, 'q'); p.hline(ox, 31, 32, 'k')

def walltop(p, ox):
    p.rect(ox, 0, 32, 32, 'q')
    p.hline(ox, 0, 32, 'k')
    for i, k in enumerate(('u', 'O', 'G', 'O', 'r', 'r', 'u')):       # copper pipe, lit from above
        p.hline(ox, 9 + i, 32, k)
    p.rect(ox + 20, 7, 4, 11, 'p'); p.vline(ox + 20, 7, 11, 't'); p.px(ox + 22, 12, 'k')
    for i, k in enumerate(('u', 'L', 'T', 'S', 'T', 'L', 'u')):       # cornice
        p.hline(ox, 23 + i, 32, k)
    p.hline(ox, 30, 32, 'q'); p.hline(ox, 31, 32, 'u')

def tiles(img):
    p = HPen(img)
    floor(p, 0, 0); floor(p, 32, 1); floor(p, 64, 2)
    walltop(p, 96); plaster(p, 128, True); plaster(p, 160, False); wainscot(p, 192)

# ------------------------------------------------------------------ props

def bench(p, ox, oy):
    """Lab bench: dark epoxy top over oak drawers. Outlines from each ramp; ink only
    along the floor edge."""
    W, H = 192, 88
    p.rect(ox, oy, W, H, '.')
    top = 26
    # worktop: slate with a lit front edge and a few deliberate clusters
    p.rect(ox, oy + top, W, 32, 'p')
    p.rect(ox + 1, oy + top + 1, W - 2, 29, 's')
    p.hline(ox + 1, oy + top + 1, W - 2, 't')
    for (x, y) in ((14, 8), (60, 14), (150, 6), (176, 20), (36, 22), (110, 25)):
        p.hline(ox + x, oy + top + y, 3, 'p'); p.px(ox + x + 1, oy + top + y - 1, 't')
    p.hline(ox + 1, oy + top + 29, W - 2, 'm'); p.hline(ox + 1, oy + top + 30, W - 2, 't'); p.hline(ox, oy + top + 31, W, 'p')
    # oak front
    fy = oy + top + 32
    p.rect(ox, fy, W, H - (top + 32), 'q')
    p.rect(ox + 1, fy, W - 2, H - (top + 32) - 2, 'L')
    p.hline(ox + 1, fy, W - 2, 'u')
    for dx in (5, 68, 131):
        x0, y0, w, h = ox + dx, fy + 4, 56, 20
        p.rect(x0, y0, w, h, 'L')
        p.hline(x0, y0, w, 'T'); p.vline(x0, y0, h, 'T')
        p.hline(x0, y0 + h - 1, w, 'u'); p.vline(x0 + w - 1, y0, h, 'u')
        p.hline(x0 + 6, y0 + 6, 14, 'f'); p.hline(x0 + 30, y0 + 13, 16, 'f')
        p.rect(x0 + 22, y0 + 8, 12, 3, 'G'); p.hline(x0 + 22, y0 + 8, 12, 'l'); p.hline(x0 + 22, y0 + 11, 12, 'u')
    p.hline(ox, oy + H - 2, W, 'u'); p.hline(ox, oy + H - 1, W, 'k')
    # monitor
    mx, my = ox + 68, oy + 2
    p.rect(mx, my, 56, 38, 'p'); p.rect(mx + 1, my + 1, 54, 36, 's'); p.hline(mx + 1, my + 1, 54, 't')
    p.rect(mx + 4, my + 4, 48, 28, 'b'); p.hline(mx + 4, my + 4, 48, 'n')
    p.hline(mx + 7, my + 8, 12, 'y'); p.hline(mx + 7, my + 10, 8, 'n')
    p.hline(mx + 6, my + 21, 44, 'y')
    p.vline(mx + 10, my + 14, 7, 'g'); p.hline(mx + 10, my + 14, 6, 'g'); p.px(mx + 15, my + 13, 'g'); p.px(mx + 15, my + 15, 'g')
    p.rect(mx + 19, my + 18, 4, 3, 'l'); p.hline(mx + 20, my + 17, 2, 'l')
    p.rect(mx + 26, my + 17, 11, 8, 'c'); p.hline(mx + 27, my + 18, 9, 'W'); p.vline(mx + 37, my + 19, 4, 'c'); p.px(mx + 38, my + 21, 'c')
    p.vline(mx + 44, my + 15, 6, 'R'); p.hline(mx + 41, my + 15, 7, 'R')
    p.rect(mx + 46, my + 2, 7, 7, 'l'); p.hline(mx + 46, my + 8, 7, 'G')
    p.rect(mx + 25, my + 38, 6, 6, 't'); p.vline(mx + 25, my + 38, 6, 'm')
    p.rect(mx + 17, my + 43, 22, 4, 'p'); p.rect(mx + 18, my + 43, 20, 2, 'm')
    # keyboard and mouse, lying on the top
    kx, ky = ox + 74, oy + 49
    p.rect(kx, ky, 44, 9, 'p'); p.rect(kx + 1, ky + 1, 42, 6, 'm'); p.hline(kx + 1, ky + 1, 42, 'a')
    for r in range(2):
        for c in range(13): p.hline(kx + 3 + c * 3 + r, ky + 3 + r * 2, 2, 't')
    p.rect(ox + 122, oy + 50, 5, 7, 'm'); p.hline(ox + 122, oy + 50, 5, 'a'); p.hline(ox + 122, oy + 56, 5, 't')
    # test tubes in a steel rack
    rx, ry = ox + 12, oy + 6
    for i, c in enumerate(('g', 'c', 'G', 'z', 'R', 'y')):
        tx = rx + 3 + i * 7
        p.rect(tx, ry, 5, 3, c); p.hline(tx, ry, 5, 'W')
        p.rect(tx, ry + 3, 5, 22, 'm'); p.rect(tx + 1, ry + 3, 3, 21, 'W')
        p.rect(tx + 1, ry + 13 + (i % 3) * 2, 3, 11 - (i % 3) * 2, c)
    p.rect(rx, ry + 22, 46, 9, 'p'); p.rect(rx + 1, ry + 22, 44, 7, 't'); p.hline(rx + 1, ry + 22, 44, 'm')
    # erlenmeyer flask
    fx, fy2 = ox + 142, oy + 14
    for j in range(18):
        w = 4 if j < 6 else 4 + (j - 6)
        x0 = fx + 8 - w // 2
        p.hline(x0, fy2 + j, w, 'a')
        p.px(x0, fy2 + j, 't'); p.px(x0 + w - 1, fy2 + j, 't')
        if j >= 10: p.hline(x0 + 1, fy2 + j, w - 2, 'g' if j > 10 else 'l')
    p.hline(fx + 1, fy2 + 18, 14, 'o'); p.dots([(fx + 6, fy2 + 13), (fx + 9, fy2 + 15), (fx + 8, fy2 + 7)], 'W')
    # mug and notebook
    p.rect(ox + 128, oy + 38, 9, 10, 'i'); p.rect(ox + 129, oy + 38, 7, 9, 'R'); p.hline(ox + 129, oy + 38, 7, 'u')
    p.vline(ox + 128, oy + 39, 7, 'C'); p.rect(ox + 137, oy + 40, 2, 5, 'i')
    nx, ny = ox + 156, oy + 34
    p.rect(nx, ny, 30, 19, 'm'); p.rect(nx + 1, ny, 13, 18, 'W'); p.rect(nx + 15, ny, 14, 18, 'W'); p.vline(nx + 14, ny, 18, 'a')
    for j in range(4, 16, 3): p.hline(nx + 3, ny + j, 9, 'a'); p.hline(nx + 17, ny + j, 10, 'a')
    p.rect(nx + 3, ny + 3, 4, 3, 'g')
    # petri dish
    for (x, y) in ellipse(7, 4, 7, 3.5): p.px(ox + 18 + x, oy + 44 + y, 'a')
    for (x, y) in ellipse(7, 4, 5.5, 2.2): p.px(ox + 18 + x, oy + 44 + y, 'W')
    p.dots([(ox + 22, oy + 44), (ox + 26, oy + 46), (ox + 23, oy + 47), (ox + 29, oy + 44)], 'g')

def bigplant(p, ox, oy):
    """A leafy plant in a terracotta pot: leaves as shaded clusters, outlined in abyss."""
    W, H = 48, 48
    p.rect(ox, oy, W, H, '.')
    leaves = [(24, 8, 6, 9, -0.3), (14, 14, 7, 5, 0.5), (34, 14, 7, 5, -0.5), (10, 24, 8, 4, 0.3),
              (38, 24, 8, 4, -0.3), (22, 20, 7, 6, 0.1), (28, 26, 6, 5, -0.2), (17, 28, 6, 4, 0.2)]
    allpts = set()
    for (cx, cy, rx, ry, _) in leaves:
        allpts |= ellipse(cx, cy, rx, ry)
    p.mask(allpts, ox, oy, 'o', 'b')
    for (cx, cy, rx, ry, _) in leaves:
        for (x, y) in ellipse(cx - rx * 0.3, cy - ry * 0.35, rx * 0.55, ry * 0.45):
            if (x, y) in allpts: p.px(ox + x, oy + y, 'g')
        p.px(ox + int(cx - rx * 0.4), oy + int(cy - ry * 0.5), 'l')
        for (x, y) in ellipse(cx + rx * 0.35, cy + ry * 0.4, rx * 0.5, ry * 0.4):
            if (x, y) in allpts and (x + 1, y) in allpts and (x, y + 1) in allpts: p.px(ox + x, oy + y, 'P')
    for y in range(18, 36): p.px(ox + 24, oy + y, 'P')
    # pot
    for j in range(13):
        w = 18 - j // 3
        x0 = ox + 24 - w // 2
        p.hline(x0, oy + 34 + j, w, 'r')
        p.px(x0, oy + 34 + j, 'q'); p.px(x0 + w - 1, oy + 34 + j, 'q')
        p.px(x0 + 2, oy + 34 + j, 'e'); p.px(x0 + w - 3, oy + 34 + j, 'u')
    p.hline(ox + 14, oy + 33, 20, 'q'); p.hline(ox + 15, oy + 34, 18, 'O'); p.hline(ox + 15, oy + 35, 18, 'e')
    p.hline(ox + 17, oy + 47, 14, 'k')

def armchair(p, ox, oy):
    """A green wingback armchair, bigger than you are, cushion and tufting included."""
    W, H = 64, 56
    p.rect(ox, oy, W, H, '.')
    back = {(x, y) for x in range(8, 56) for y in range(2, 30)
            if ((x - 32) / 24) ** 2 + ((y - 14) / 14) ** 2 <= 1.25 and y < 30}
    p.mask(back, ox, oy, 'o', 'b')
    for (x, y) in back:
        if y < 8 and (x, y - 2) in back: p.px(ox + x, oy + y, 'g')
    for (x, y) in ((20, 12), (32, 10), (44, 12), (26, 18), (38, 18)):
        p.px(ox + x, oy + y, 'P'); p.px(ox + x - 1, oy + y - 1, 'g')
    # seat
    p.rect(ox + 10, oy + 28, 44, 14, 'b'); p.rect(ox + 11, oy + 29, 42, 12, 'o')
    p.rect(ox + 13, oy + 30, 38, 7, 'g'); p.hline(ox + 13, oy + 30, 38, 'l'); p.hline(ox + 13, oy + 37, 38, 'P')
    # arms
    for x0 in (2, 50):
        p.rect(ox + x0, oy + 18, 12, 28, 'b'); p.rect(ox + x0 + 1, oy + 19, 10, 26, 'o')
        p.hline(ox + x0 + 1, oy + 19, 10, 'g'); p.hline(ox + x0 + 2, oy + 20, 8, 'g')
        p.vline(ox + x0 + 10, oy + 21, 24, 'P')
    # front skirt and legs
    p.rect(ox + 12, oy + 41, 40, 8, 'b'); p.rect(ox + 13, oy + 41, 38, 6, 'P')
    for x0 in (6, 54): p.rect(ox + x0, oy + 46, 4, 8, 'q'); p.rect(ox + x0 + 1, oy + 46, 2, 6, 'L')
    p.hline(ox + 6, oy + 54, 52, 'k')
    # a cushion
    p.rect(ox + 24, oy + 22, 16, 10, 'x'); p.rect(ox + 25, oy + 23, 14, 8, 'z'); p.hline(ox + 25, oy + 23, 14, 'C')
    p.px(ox + 32, oy + 27, 'x')

def props(img, atlas):
    p = HPen(img)
    a = atlas['bench']; bench(p, a[0] * 2, a[1] * 2)
    a = atlas['bigplant']; bigplant(p, a[0] * 2, a[1] * 2)
    a = atlas['armchair']; armchair(p, a[0] * 2, a[1] * 2)

# ------------------------------------------------------------------ player
# 32x64 frames; rows down, left, right, up; columns walk 0-3 and an idle blink.
# The outer outline is ink (the one place the guide allows it), inner lines use ramps.

def _head(p, x0, y0, d, blink):
    cx, cy, r = 15.5, 13.5, 12.5
    inside = {(x, y) for x in range(32) for y in range(28) if (x - cx) ** 2 + ((y - cy) * 1.08) ** 2 <= r * r}
    face = set()
    for (x, y) in inside:
        if d == 'down':
            lock = (x - 4) // 5
            fringe = 11 + (2 if lock % 2 else 0) - (1 if x in (15, 16) else 0)
            if y >= fringe and 6 <= x <= 25: face.add((x, y))
        elif d == 'right':
            if y >= 11 + (1 if (x // 4) % 2 else 0) and x >= 15 + max(0, (18 - y) // 2): face.add((x, y))
        elif d == 'up':
            pass
    if d == 'right':
        for y in range(15, 19): inside.add((28, y)); face.add((28, y))
    hair = inside - face
    for (x, y) in face:
        k = 'h'
        if (x + 1, y) not in inside or (x, y + 1) not in inside: k = 'f'
        if (x, y - 1) in hair: k = 'f'                       # the fringe shades the brow
        p.px(x0 + x, y0 + y, k)
    for (x, y) in hair:
        k = 'L'
        rr = ((x - cx) ** 2 + ((y - cy) * 1.08) ** 2) ** 0.5
        if y <= 6 and x <= 18 and rr < r - 2: k = 'T'
        if y <= 4 and 8 <= x <= 14: k = 'S'
        if x >= 24 or y >= 18 or (x >= 21 and y >= 11): k = 'u'
        if (x, y + 1) in face: k = 'u'
        p.px(x0 + x, y0 + y, k)
    for (x, y) in inside:
        if any((x + dx, y + dy) not in inside for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
            p.px(x0 + x, y0 + y, 'k')
    if d == 'down':
        for ex in (10, 19):
            if blink: p.hline(x0 + ex, y0 + 18, 3, 'u')
            else:
                p.rect(x0 + ex, y0 + 15, 3, 4, 'q'); p.vline(x0 + ex + 1, y0 + 15, 4, 'k'); p.px(x0 + ex, y0 + 15, 'W')
        p.hline(x0 + 7, y0 + 20, 3, 'C'); p.hline(x0 + 22, y0 + 20, 3, 'C')
        p.hline(x0 + 14, y0 + 22, 4, 'u'); p.hline(x0 + 15, y0 + 23, 2, 'C')
    elif d == 'right':
        if blink: p.hline(x0 + 22, y0 + 18, 3, 'u')
        else: p.rect(x0 + 23, y0 + 15, 2, 4, 'k'); p.px(x0 + 23, y0 + 15, 'W')
        p.hline(x0 + 24, y0 + 20, 2, 'C'); p.hline(x0 + 25, y0 + 22, 3, 'u')
        p.rect(x0 + 16, y0 + 14, 3, 5, 'f'); p.px(x0 + 17, y0 + 15, 'h')

def _legs(p, x0, y0, d, f):
    """Trousers in navy with abyss shade, brown shoes; feet end on row 63."""
    if d in ('down', 'up'):
        lift = {1: (2, 0), 3: (0, 2)}.get(f, (0, 0))
        for i, lx in enumerate((10, 17)):
            up = lift[i]
            p.rect(x0 + lx, y0 + 52, 6, 8 - up, 'k'); p.rect(x0 + lx + 1, y0 + 52, 4, 7 - up, 'n'); p.vline(x0 + lx + 4, y0 + 52, 7 - up, 'b')
            sy = y0 + 59 - up
            p.rect(x0 + lx - 1, sy, 8, 5, 'k'); p.rect(x0 + lx, sy + 1, 6, 2, 'L' if d == 'down' else 'u'); p.hline(x0 + lx, sy + 1, 6, 'T' if d == 'down' else 'L')
    else:
        stride = {0: 0, 1: 4, 2: 0, 3: -4, 4: 0}[f]
        for i, (off, shade) in enumerate(((-stride, 'b'), (stride, 'n'))):
            lx = 13 + off
            p.rect(x0 + lx, y0 + 52, 6, 8, 'k'); p.rect(x0 + lx + 1, y0 + 52, 4, 7, shade)
            p.rect(x0 + lx, y0 + 59, 9, 5, 'k'); p.rect(x0 + lx + 1, y0 + 60, 7, 2, 'L'); p.hline(x0 + lx + 1, y0 + 60, 7, 'T')

def _coat(p, x0, y0, d, f):
    swing = {1: 2, 3: -2}.get(f, 0)
    if d in ('down', 'up'):
        body = {(x, y) for x in range(7, 25) for y in range(28, 54)
                if not (y == 28 and (x < 10 or x > 21)) and not (y == 29 and (x < 8 or x > 23))}
        p.mask(body, x0, y0, 'W', 'k')
        for y in range(29, 53):
            p.px(x0 + 23, y0 + y, 'a'); p.px(x0 + 22, y0 + y, 'a' if y > 40 else 'W')
        p.hline(x0 + 8, y0 + 52, 16, 'a')
        if d == 'down':
            for j in range(7):                                     # lapels and shirt
                p.hline(x0 + 13 + j // 2, y0 + 28 + j, 6 - j, 'y')
                p.px(x0 + 12 + j // 2, y0 + 28 + j, 'a'); p.px(x0 + 19 - j // 2, y0 + 28 + j, 'a')
            p.vline(x0 + 16, y0 + 35, 17, 'a')
            for y in (38, 43, 48): p.px(x0 + 15, y0 + y, 'm')
            p.rect(x0 + 18, y0 + 44, 5, 4, 'a'); p.hline(x0 + 18, y0 + 44, 5, 'm')
            p.rect(x0 + 19, y0 + 32, 3, 3, 'y')                   # name badge
            p.vline(x0 + 9, y0 + 43, 4, 'R'); p.px(x0 + 9, y0 + 42, 'W')   # pen in pocket
        else:
            p.vline(x0 + 16, y0 + 44, 9, 'a')
            p.hline(x0 + 10, y0 + 29, 12, 'a')
        for i, ax in enumerate((3, 25)):                            # arms
            s = swing if i == 0 else -swing
            arm = {(x, y) for x in range(ax, ax + 5) for y in range(30, 47 + s) if not (y == 30 and x in (ax, ax + 4))}
            p.mask(arm, x0, y0, 'W', 'k')
            for y in range(31, 46 + s): p.px(x0 + ax + 3, y0 + y, 'a')
            p.rect(x0 + ax, y0 + 47 + s, 5, 4, 'k'); p.rect(x0 + ax + 1, y0 + 47 + s, 3, 3, 'h'); p.px(x0 + ax + 3, y0 + 49 + s, 'f')
    else:
        body = {(x, y) for x in range(9, 23) for y in range(28, 54) if not (y == 28 and (x < 12 or x > 20))}
        p.mask(body, x0, y0, 'W', 'k')
        for y in range(29, 53): p.px(x0 + 10, y0 + y, 'a'); p.px(x0 + 11, y0 + y, 'a')
        p.hline(x0 + 10, y0 + 52, 12, 'a'); p.rect(x0 + 18, y0 + 29, 4, 3, 'y'); p.vline(x0 + 21, y0 + 40, 12, 'a')
        sw = {1: 4, 3: -4}.get(f, 0)
        ax = 13 + sw
        arm = {(x, y) for x in range(ax, ax + 6) for y in range(30, 46) if not (y == 30 and x in (ax, ax + 5))}
        p.mask(arm, x0, y0, 'W', 'k')
        for y in range(31, 45): p.px(x0 + ax + 4, y0 + y, 'a')
        p.hline(x0 + ax + 1, y0 + 44, 4, 'm')
        p.rect(x0 + ax, y0 + 46, 6, 4, 'k'); p.rect(x0 + ax + 1, y0 + 46, 4, 3, 'h'); p.hline(x0 + ax + 1, y0 + 48, 4, 'f')

def player():
    from PIL import Image
    img = Image.new('RGBA', (160, 256), (0, 0, 0, 0))
    for r, d in enumerate(('down', 'left', 'right', 'up')):
        for c in range(5):
            f = c if c < 4 else 0
            frame = Image.new('RGBA', (32, 64), (0, 0, 0, 0))
            p = HPen(frame)
            base = 'right' if d == 'left' else d
            bob = 1 if f in (1, 3) else 0
            _legs(p, 0, 0, base, f)
            _coat(p, 0, bob, base, f)
            p.rect(13 if base != 'right' else 15, 26 + bob, 6, 3, 'f')      # neck
            _head(p, 0, bob, base, blink=(c == 4))
            if d == 'left': frame = frame.transpose(Image.FLIP_LEFT_RIGHT)
            img.paste(frame, (c * 32, r * 64))
    return img
