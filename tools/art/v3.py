"""
Sprites drawn natively at 24px tiles: 1.5 art pixels per 16px room pixel, so a tile
is 24x24 and the character 24x48. Follows docs/art-style.md. Nothing is upscaled.
"""
from draw import Pen

S = 1.5   # art pixels per room pixel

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

def clear(p, x, y, w, h): p.rect(x, y, w, h, '.')

# ------------------------------------------------------------------ tiles (24x24)

def floor(p, ox, v):
    p.rect(ox, 0, 24, 24, 'L')
    for b in range(4):                       # four boards of 6px
        y = b * 6
        p.hline(ox, y, 24, 'u')
        gx = (b * 7 + v * 5) % 16
        p.hline(ox + gx, y + 3, 5, 'f'); p.hline(ox + gx + 2, y + 2 + (b % 2) * 2, 3, 'f')
    for (b, jx) in [(), ((1, 7),), ((3, 17),)][v]:
        p.vline(ox + jx, b * 6 + 1, 5, 'u')

def plaster(p, ox, top):
    p.rect(ox, 0, 24, 24, 'S')
    for (x, y) in ((3, 5), (14, 2), (19, 11), (7, 16), (16, 20)):
        p.hline(ox + x, y, 3, 'T'); p.px(ox + x + 1, y + 1, 'T')
    if top:
        p.hline(ox, 0, 24, 'u'); p.hline(ox, 1, 24, 'T')
        for x in range(0, 24, 3): p.px(ox + x, 2, 'T')

def wainscot(p, ox):
    p.rect(ox, 0, 24, 24, 'L')
    p.hline(ox, 0, 24, 'S'); p.hline(ox, 1, 24, 'T'); p.hline(ox, 2, 24, 'u')
    x0, y0, w, h = ox + 2, 5, 20, 11
    p.hline(x0, y0, w, 'u'); p.vline(x0, y0, h, 'u'); p.hline(x0 + 1, y0 + h - 1, w - 1, 'T'); p.vline(x0 + w - 1, y0 + 1, h - 1, 'T')
    p.hline(x0 + 4, y0 + 4, 7, 'f')
    p.hline(ox, 18, 24, 'u'); p.rect(ox, 19, 24, 4, 'i'); p.hline(ox, 19, 24, 'R'); p.hline(ox, 23, 24, 'k')

def walltop(p, ox):
    p.rect(ox, 0, 24, 24, 'q'); p.hline(ox, 0, 24, 'k')
    for i, k in enumerate(('u', 'O', 'G', 'r', 'u')): p.hline(ox, 7 + i, 24, k)
    p.rect(ox + 15, 6, 3, 7, 'p'); p.vline(ox + 15, 6, 7, 't')
    for i, k in enumerate(('u', 'L', 'T', 'S', 'L', 'u')): p.hline(ox, 17 + i, 24, k)
    p.hline(ox, 23, 24, 'q')

def tiles(img):
    p = HPen(img)
    floor(p, 0, 0); floor(p, 24, 1); floor(p, 48, 2)
    walltop(p, 72); plaster(p, 96, True); plaster(p, 120, False); wainscot(p, 144)
    import v3b; v3b.walls(img)

# ------------------------------------------------------------------ props

def bench(p, ox, oy):
    W, H = 144, 66
    clear(p, ox, oy, W, H)
    top = 20
    p.rect(ox, oy + top, W, 24, 'p'); p.rect(ox + 1, oy + top + 1, W - 2, 21, 's'); p.hline(ox + 1, oy + top + 1, W - 2, 't')
    for (x, y) in ((10, 6), (46, 11), (112, 5), (132, 15), (28, 17)):
        p.hline(ox + x, oy + top + y, 3, 'p'); p.px(ox + x + 1, oy + top + y - 1, 't')
    p.hline(ox + 1, oy + top + 21, W - 2, 'm'); p.hline(ox, oy + top + 23, W, 'p')
    fy = oy + top + 24
    p.rect(ox, fy, W, H - top - 24, 'q'); p.rect(ox + 1, fy, W - 2, H - top - 26, 'L'); p.hline(ox + 1, fy, W - 2, 'u')
    for dx in (4, 51, 98):
        x0, y0, w, h = ox + dx, fy + 3, 42, 15
        p.hline(x0, y0, w, 'T'); p.vline(x0, y0, h, 'T'); p.hline(x0, y0 + h - 1, w, 'u'); p.vline(x0 + w - 1, y0, h, 'u')
        p.hline(x0 + 5, y0 + 4, 10, 'f')
        p.rect(x0 + 16, y0 + 6, 10, 2, 'G'); p.hline(x0 + 16, y0 + 6, 10, 'l'); p.hline(x0 + 16, y0 + 8, 10, 'u')
    p.hline(ox, oy + H - 2, W, 'u'); p.hline(ox, oy + H - 1, W, 'k')
    # monitor
    mx, my = ox + 51, oy + 1
    p.rect(mx, my, 42, 29, 'p'); p.rect(mx + 1, my + 1, 40, 27, 's'); p.hline(mx + 1, my + 1, 40, 't')
    p.rect(mx + 3, my + 3, 36, 21, 'b'); p.hline(mx + 3, my + 3, 36, 'n')
    p.hline(mx + 5, my + 6, 9, 'y'); p.hline(mx + 5, my + 8, 6, 'n')
    p.hline(mx + 5, my + 16, 32, 'y')
    p.vline(mx + 8, my + 11, 5, 'g'); p.hline(mx + 8, my + 11, 4, 'g'); p.px(mx + 11, my + 10, 'g'); p.px(mx + 11, my + 12, 'g')
    p.rect(mx + 14, my + 13, 3, 3, 'l')
    p.rect(mx + 19, my + 13, 8, 6, 'c'); p.hline(mx + 20, my + 14, 6, 'W'); p.vline(mx + 27, my + 15, 2, 'c')
    p.vline(mx + 33, my + 12, 4, 'R'); p.hline(mx + 31, my + 12, 5, 'R')
    p.rect(mx + 34, my + 2, 5, 5, 'l'); p.hline(mx + 34, my + 6, 5, 'G')
    p.rect(mx + 19, my + 29, 4, 4, 't'); p.rect(mx + 13, my + 32, 16, 3, 'p'); p.hline(mx + 14, my + 32, 14, 'm')
    # keyboard and mouse
    kx, ky = ox + 55, oy + 37
    p.rect(kx, ky, 33, 7, 'p'); p.rect(kx + 1, ky + 1, 31, 4, 'm'); p.hline(kx + 1, ky + 1, 31, 'a')
    for c in range(10): p.hline(kx + 2 + c * 3, ky + 3, 2, 't')
    p.rect(ox + 92, oy + 38, 4, 5, 'm'); p.hline(ox + 92, oy + 38, 4, 'a')
    # test tubes
    rx, ry = ox + 9, oy + 4
    for i, c in enumerate(('g', 'c', 'G', 'z', 'R')):
        tx = rx + 2 + i * 6
        p.rect(tx, ry, 4, 2, c)
        p.rect(tx, ry + 2, 4, 17, 'm'); p.rect(tx + 1, ry + 2, 2, 16, 'W')
        p.rect(tx + 1, ry + 10 + (i % 3), 2, 8 - (i % 3), c)
    p.rect(rx, ry + 16, 33, 7, 'p'); p.rect(rx + 1, ry + 16, 31, 5, 't'); p.hline(rx + 1, ry + 16, 31, 'm')
    # flask
    fx, fy2 = ox + 106, oy + 10
    for j in range(14):
        w = 3 if j < 5 else 3 + (j - 5)
        x0 = fx + 6 - w // 2
        p.hline(x0, fy2 + j, w, 'a'); p.px(x0, fy2 + j, 't'); p.px(x0 + w - 1, fy2 + j, 't')
        if j >= 8: p.hline(x0 + 1, fy2 + j, w - 2, 'g' if j > 8 else 'l')
    p.hline(fx + 1, fy2 + 14, 11, 'o'); p.dots([(fx + 5, fy2 + 10), (fx + 7, fy2 + 12)], 'W')
    # mug, notebook, petri dish
    p.rect(ox + 96, oy + 28, 7, 8, 'i'); p.rect(ox + 97, oy + 28, 5, 7, 'R'); p.hline(ox + 97, oy + 28, 5, 'u'); p.rect(ox + 103, oy + 30, 2, 4, 'i')
    nx, ny = ox + 117, oy + 25
    p.rect(nx, ny, 23, 14, 'm'); p.rect(nx + 1, ny, 10, 13, 'W'); p.rect(nx + 12, ny, 10, 13, 'W'); p.vline(nx + 11, ny, 13, 'a')
    for j in range(3, 12, 3): p.hline(nx + 2, ny + j, 7, 'a'); p.hline(nx + 13, ny + j, 7, 'a')
    p.rect(nx + 2, ny + 2, 3, 2, 'g')
    for (x, y) in ellipse(5, 3, 5.2, 2.6): p.px(ox + 14 + x, oy + 32 + y, 'a')
    for (x, y) in ellipse(5, 3, 4, 1.6): p.px(ox + 14 + x, oy + 32 + y, 'W')
    p.dots([(ox + 17, oy + 32), (ox + 20, oy + 34), (ox + 22, oy + 32)], 'g')

def bigplant(p, ox, oy):
    W, H = 36, 36
    clear(p, ox, oy, W, H)
    leaves = [(18, 6, 4.5, 6.5), (10, 11, 5, 3.6), (26, 11, 5, 3.6), (7, 18, 6, 3), (29, 18, 6, 3), (17, 15, 5, 4.5), (21, 20, 4.5, 3.5)]
    pts = set()
    for (cx, cy, rx, ry) in leaves: pts |= ellipse(cx, cy, rx, ry)
    p.mask(pts, ox, oy, 'o', 'b')
    for (cx, cy, rx, ry) in leaves:
        for (x, y) in ellipse(cx - rx * 0.3, cy - ry * 0.35, rx * 0.5, ry * 0.42):
            if (x, y) in pts: p.px(ox + x, oy + y, 'g')
        for (x, y) in ellipse(cx + rx * 0.35, cy + ry * 0.45, rx * 0.45, ry * 0.35):
            if all(n in pts for n in ((x + 1, y), (x, y + 1), (x - 1, y))): p.px(ox + x, oy + y, 'P')
    for y in range(14, 27): p.px(ox + 18, oy + y, 'P')
    for j in range(10):
        w = 14 - j // 3; x0 = ox + 18 - w // 2
        p.hline(x0, oy + 25 + j, w, 'r'); p.px(x0, oy + 25 + j, 'q'); p.px(x0 + w - 1, oy + 25 + j, 'q')
        p.px(x0 + 2, oy + 25 + j, 'e'); p.px(x0 + w - 3, oy + 25 + j, 'u')
    p.hline(ox + 10, oy + 24, 16, 'q'); p.hline(ox + 11, oy + 25, 14, 'O'); p.hline(ox + 13, oy + 35, 10, 'k')

def armchair(p, ox, oy):
    W, H = 48, 42
    clear(p, ox, oy, W, H)
    back = {(x, y) for x in range(6, 42) for y in range(1, 22) if ((x - 24) / 18) ** 2 + ((y - 11) / 10.5) ** 2 <= 1.25}
    p.mask(back, ox, oy, 'o', 'b')
    for (x, y) in back:
        if y < 6 and (x, y - 2) in back: p.px(ox + x, oy + y, 'g')
    for (x, y) in ((15, 9), (24, 8), (33, 9), (19, 14), (29, 14)):
        p.px(ox + x, oy + y, 'P'); p.px(ox + x - 1, oy + y - 1, 'g')
    p.rect(ox + 8, oy + 21, 32, 11, 'b'); p.rect(ox + 9, oy + 22, 30, 9, 'o')
    p.rect(ox + 10, oy + 22, 28, 5, 'g'); p.hline(ox + 10, oy + 22, 28, 'l'); p.hline(ox + 10, oy + 27, 28, 'P')
    for x0 in (1, 38):
        p.rect(ox + x0, oy + 13, 9, 22, 'b'); p.rect(ox + x0 + 1, oy + 14, 7, 20, 'o')
        p.hline(ox + x0 + 1, oy + 14, 7, 'g'); p.vline(ox + x0 + 7, oy + 16, 18, 'P')
    p.rect(ox + 9, oy + 31, 30, 6, 'b'); p.rect(ox + 10, oy + 31, 28, 4, 'P')
    for x0 in (4, 40): p.rect(ox + x0, oy + 34, 3, 7, 'q'); p.vline(ox + x0 + 1, oy + 34, 5, 'L')
    p.hline(ox + 4, oy + 41, 40, 'k')
    p.rect(ox + 18, oy + 16, 12, 8, 'x'); p.rect(ox + 19, oy + 17, 10, 6, 'z'); p.hline(ox + 19, oy + 17, 10, 'C')

def props(img, atlas):
    p = HPen(img)
    import v3b
    fns = dict(bench=bench, bigplant=bigplant, armchair=armchair, **v3b.FLOOR)
    for name, fn in fns.items():
        a = atlas[name]; fn(p, int(a[0] * S), int(a[1] * S))

# ------------------------------------------------------------------ player (24x48)

def _head(p, x0, y0, d, blink):
    cx, cy, r = 11.5, 10, 9.4
    inside = {(x, y) for x in range(24) for y in range(21) if (x - cx) ** 2 + ((y - cy) * 1.08) ** 2 <= r * r}
    face = set()
    for (x, y) in inside:
        if d == 'down':
            fringe = 8 + (1 if ((x - 3) // 4) % 2 else 0)
            if y >= fringe and 4 <= x <= 19: face.add((x, y))
        elif d == 'right':
            if y >= 8 + (1 if (x // 3) % 2 else 0) and x >= 11 + max(0, (13 - y) // 2): face.add((x, y))
    if d == 'right':
        for y in range(11, 14): inside.add((21, y)); face.add((21, y))
    hair = inside - face
    for (x, y) in face:
        k = 'h'
        if (x + 1, y) not in inside or (x, y + 1) not in inside or (x, y - 1) in hair: k = 'f'
        p.px(x0 + x, y0 + y, k)
    for (x, y) in hair:
        k = 'L'
        if y <= 4 and x <= 13: k = 'T'
        if y <= 2 and 6 <= x <= 10: k = 'S'
        if x >= 18 or y >= 14 or (x >= 16 and y >= 8) or (x, y + 1) in face: k = 'u'
        p.px(x0 + x, y0 + y, k)
    for (x, y) in inside:
        if any((x + dx, y + dy) not in inside for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
            p.px(x0 + x, y0 + y, 'k')
    if d == 'down':
        for ex in (7, 14):
            if blink: p.hline(x0 + ex, y0 + 13, 3, 'u')
            else: p.rect(x0 + ex + 1, y0 + 11, 2, 3, 'k'); p.px(x0 + ex + 1, y0 + 11, 'W')
        p.hline(x0 + 5, y0 + 15, 2, 'C'); p.hline(x0 + 17, y0 + 15, 2, 'C')
        p.hline(x0 + 11, y0 + 16, 2, 'u')
    elif d == 'right':
        if blink: p.hline(x0 + 16, y0 + 13, 2, 'u')
        else: p.rect(x0 + 17, y0 + 11, 2, 3, 'k'); p.px(x0 + 17, y0 + 11, 'W')
        p.hline(x0 + 18, y0 + 15, 2, 'C'); p.hline(x0 + 19, y0 + 16, 2, 'u')
        p.rect(x0 + 12, y0 + 10, 2, 4, 'f')

def _legs(p, x0, y0, d, f):
    if d in ('down', 'up'):
        lift = {1: (2, 0), 3: (0, 2)}.get(f, (0, 0))
        for i, lx in enumerate((7, 13)):
            up = lift[i]
            p.rect(x0 + lx, y0 + 39, 5, 6 - up, 'k'); p.rect(x0 + lx + 1, y0 + 39, 3, 5 - up, 'n'); p.vline(x0 + lx + 3, y0 + 39, 5 - up, 'b')
            sy = y0 + 44 - up
            p.rect(x0 + lx - 1, sy, 6, 4, 'k'); p.hline(x0 + lx, sy + 1, 4, 'T' if d == 'down' else 'L'); p.hline(x0 + lx, sy + 2, 4, 'L' if d == 'down' else 'u')
    else:
        st = {1: 3, 3: -3}.get(f, 0)
        for off, shade in ((-st, 'b'), (st, 'n')):
            lx = 10 + off
            p.rect(x0 + lx, y0 + 39, 5, 6, 'k'); p.rect(x0 + lx + 1, y0 + 39, 3, 5, shade)
            p.rect(x0 + lx, y0 + 44, 7, 4, 'k'); p.hline(x0 + lx + 1, y0 + 45, 5, 'T'); p.hline(x0 + lx + 1, y0 + 46, 5, 'L')

def _coat(p, x0, y0, d, f):
    sw = {1: 2, 3: -2}.get(f, 0)
    if d in ('down', 'up'):
        body = {(x, y) for x in range(5, 19) for y in range(20, 40) if not (y == 20 and (x < 8 or x > 15)) and not (y == 21 and (x < 6 or x > 17))}
        p.mask(body, x0, y0, 'W', 'k')
        for y in range(21, 39): p.px(x0 + 17, y0 + y, 'a')
        p.hline(x0 + 6, y0 + 38, 12, 'a')
        if d == 'down':
            for j in range(5):
                p.hline(x0 + 10 + j // 2, y0 + 20 + j, 4 - j, 'y') if 4 - j > 0 else None
                p.px(x0 + 9 + j // 2, y0 + 20 + j, 'a'); p.px(x0 + 14 - j // 2, y0 + 20 + j, 'a')
            p.vline(x0 + 12, y0 + 25, 13, 'a')
            for y in (28, 32): p.px(x0 + 11, y0 + y, 'm')
            p.rect(x0 + 14, y0 + 31, 3, 3, 'a'); p.rect(x0 + 14, y0 + 23, 2, 2, 'y'); p.vline(x0 + 7, y0 + 31, 3, 'R')
        else:
            p.vline(x0 + 12, y0 + 32, 7, 'a'); p.hline(x0 + 8, y0 + 21, 8, 'a')
        for i, ax in enumerate((2, 18)):
            s = sw if i == 0 else -sw
            arm = {(x, y) for x in range(ax, ax + 4) for y in range(22, 34 + s) if not (y == 22 and x in (ax, ax + 3))}
            p.mask(arm, x0, y0, 'W', 'k')
            for y in range(23, 33 + s): p.px(x0 + ax + 2, y0 + y, 'a')
            p.rect(x0 + ax, y0 + 34 + s, 4, 3, 'k'); p.rect(x0 + ax + 1, y0 + 34 + s, 2, 2, 'h')
    else:
        body = {(x, y) for x in range(7, 17) for y in range(20, 40) if not (y == 20 and (x < 9 or x > 15))}
        p.mask(body, x0, y0, 'W', 'k')
        for y in range(21, 39): p.px(x0 + 8, y0 + y, 'a')
        p.hline(x0 + 8, y0 + 38, 8, 'a'); p.rect(x0 + 13, y0 + 21, 3, 2, 'y'); p.vline(x0 + 15, y0 + 30, 8, 'a')
        ax = 9 + {1: 3, 3: -3}.get(f, 0)
        arm = {(x, y) for x in range(ax, ax + 5) for y in range(22, 34) if not (y == 22 and x in (ax, ax + 4))}
        p.mask(arm, x0, y0, 'W', 'k')
        for y in range(23, 33): p.px(x0 + ax + 3, y0 + y, 'a')
        p.rect(x0 + ax, y0 + 34, 5, 3, 'k'); p.rect(x0 + ax + 1, y0 + 34, 3, 2, 'h')

def player():
    from PIL import Image
    img = Image.new('RGBA', (120, 192), (0, 0, 0, 0))
    for r, d in enumerate(('down', 'left', 'right', 'up')):
        for c in range(5):
            f = c if c < 4 else 0
            frame = Image.new('RGBA', (24, 48), (0, 0, 0, 0))
            p = HPen(frame)
            base = 'right' if d == 'left' else d
            bob = 1 if f in (1, 3) else 0
            _legs(p, 0, 0, base, f)
            _coat(p, 0, bob, base, f)
            p.rect(10 if base != 'right' else 11, 19 + bob, 4, 2, 'f')
            _head(p, 0, bob, base, blink=(c == 4))
            if d == 'left': frame = frame.transpose(Image.FLIP_LEFT_RIGHT)
            img.paste(frame, (c * 24, r * 48))
    return img
