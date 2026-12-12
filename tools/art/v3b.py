"""
Floor props redrawn natively at 24px tiles (see v3.py and docs/art-style.md).
Each material has one ramp: outline, dark, mid, light, highlight. Light from the top left.
"""
from v3 import ellipse, clear

METAL = ('p', 's', 't', 'm', 'a')
WOOD = ('q', 'u', 'L', 'T', 'f')

def cabinet(p, x, y, w, top, front, R, lip=True):
    """A counter seen from the farm angle: a top surface, then its front face."""
    o, d, m, l, h = R
    p.rect(x, y, w, top, o); p.rect(x + 1, y + 1, w - 2, top - 2, l)
    p.hline(x + 1, y + 1, w - 2, h); p.vline(x + 1, y + 1, top - 2, h)
    if lip: p.hline(x + 1, y + top - 2, w - 2, m)
    fy = y + top
    p.rect(x, fy, w, front, o); p.rect(x + 1, fy, w - 2, front - 2, m)
    p.hline(x + 1, fy, w - 2, d); p.vline(x + w - 2, fy + 1, front - 3, d)
    p.hline(x + 1, fy + front - 1, w - 2, 'k')
    return fy

def door(p, x, y, w, h, R, knob='G'):
    o, d, m, l, h_ = R
    p.hline(x, y, w, d); p.vline(x, y, h, d); p.hline(x + 1, y + h - 1, w - 1, l); p.vline(x + w - 1, y + 1, h - 1, l)
    p.rect(x + w - 4, y + h // 2 - 1, 2, 3, knob)

def scope(p, ox, oy):
    clear(p, ox, oy, 48, 66)
    fy = cabinet(p, ox + 3, oy + 36, 42, 10, 20, METAL)
    door(p, ox + 6, fy + 3, 36, 13, METAL)
    p.rect(ox + 14, fy + 7, 20, 3, 'q'); p.rect(ox + 15, fy + 7, 18, 2, 'x'); p.hline(ox + 15, fy + 7, 18, 'z')
    # microscope: base, pillar, arm, tube, stage
    for (x, y) in ellipse(19, 4, 11, 3.2): p.px(ox + 5 + x, oy + 34 + y, 'p')
    for (x, y) in ellipse(19, 3, 9.5, 2.2): p.px(ox + 5 + x, oy + 34 + y, 's')
    p.hline(ox + 17, oy + 35, 8, 't')
    p.rect(ox + 28, oy + 14, 5, 22, 'p'); p.rect(ox + 29, oy + 14, 3, 21, 't'); p.vline(ox + 29, oy + 15, 19, 'm')
    for i in range(9):                         # the curved arm over to the tube
        p.rect(ox + 21 + i // 2, oy + 6 + i, 8 - i // 3, 2, 'p')
    for i in range(9): p.rect(ox + 22 + i // 2, oy + 7 + i, 5 - i // 3, 1, 't')
    p.rect(ox + 16, oy + 2, 7, 18, 'p'); p.rect(ox + 17, oy + 3, 5, 16, 'W'); p.vline(ox + 21, oy + 3, 16, 'm'); p.vline(ox + 17, oy + 3, 16, 'a')
    p.rect(ox + 15, oy + 0, 9, 3, 'p'); p.hline(ox + 16, oy + 1, 7, 't')
    p.rect(ox + 17, oy + 19, 5, 4, 'p'); p.rect(ox + 18, oy + 20, 3, 3, 't')
    p.rect(ox + 8, oy + 25, 24, 4, 'p'); p.rect(ox + 9, oy + 25, 22, 2, 'm'); p.hline(ox + 9, oy + 25, 22, 'a')
    p.rect(ox + 14, oy + 24, 11, 2, 'y'); p.hline(ox + 15, oy + 24, 9, 'c'); p.px(ox + 19, oy + 24, 'W')
    p.rect(ox + 33, oy + 22, 4, 5, 'p'); p.rect(ox + 34, oy + 23, 2, 3, 'O')
    p.rect(ox + 33, oy + 28, 3, 3, 'p'); p.px(ox + 34, oy + 29, 't')
    # slide box beside it
    p.rect(ox + 36, oy + 34, 7, 5, 'i'); p.hline(ox + 37, oy + 34, 5, 'C'); p.rect(ox + 37, oy + 35, 5, 3, 'R')

def incubator(p, ox, oy):
    clear(p, ox, oy, 48, 66)
    R = METAL
    p.rect(ox + 3, oy + 2, 42, 63, 'p'); p.rect(ox + 4, oy + 3, 40, 6, 'a'); p.hline(ox + 4, oy + 3, 40, 'W')
    p.hline(ox + 4, oy + 9, 40, 's')
    p.rect(ox + 4, oy + 10, 40, 53, 'm'); p.vline(ox + 4, oy + 10, 53, 'a'); p.vline(ox + 43, oy + 10, 53, 't')
    # glass door with shelves of glowing plates
    gx, gy = ox + 8, oy + 13
    p.rect(gx, gy, 28, 30, 's'); p.rect(gx + 1, gy + 1, 26, 28, 'b')
    for r, ys in enumerate((gy + 9, gy + 19, gy + 28)):
        p.hline(gx + 1, ys, 26, 't')
        for c in range(3):
            col = 'g' if (r + c) % 3 else ('c' if r != 1 else 'l')
            px = gx + 3 + c * 8
            p.hline(px, ys - 2, 6, 'm'); p.hline(px + 1, ys - 3, 4, col); p.px(px + 1, ys - 3, 'W')
    p.vline(gx + 1, gy + 1, 28, 'n'); p.px(gx + 2, gy + 2, 'y'); p.px(gx + 3, gy + 2, 'y'); p.px(gx + 2, gy + 3, 'y')
    p.rect(ox + 38, oy + 22, 3, 12, 's'); p.vline(ox + 38, oy + 22, 12, 'a')
    # display panel
    p.rect(ox + 8, oy + 47, 28, 9, 's'); p.rect(ox + 9, oy + 48, 26, 7, 'b')
    for i, k in enumerate('gggl'): p.rect(ox + 11 + i * 4, oy + 50, 3, 3, k)
    p.px(ox + 31, oy + 50, 'R'); p.px(ox + 31, oy + 52, 'g')
    p.hline(ox + 3, oy + 64, 42, 'k'); p.rect(ox + 6, oy + 63, 4, 1, 'b'); p.rect(ox + 38, oy + 63, 4, 1, 'b')

JARS = ('g', 'c', 'O', 'z', 'l', 'R', 'y', 'C')

def shelf(p, ox, oy):
    clear(p, ox, oy, 72, 78)
    o, d, m, l, h = WOOD
    p.rect(ox + 2, oy + 1, 68, 76, o); p.rect(ox + 3, oy + 2, 66, 4, l); p.hline(ox + 3, oy + 2, 66, h)
    p.rect(ox + 4, oy + 6, 64, 66, 'u')                # deep back of the case
    p.vline(ox + 3, oy + 6, 66, m); p.vline(ox + 68, oy + 6, 66, d)
    for s in range(3):
        sy = oy + 6 + s * 22
        p.rect(ox + 4, sy, 64, 2, 'q')                 # shadow under the shelf above
        base = sy + 19
        for j in range(6):
            k = JARS[(s * 3 + j * 5) % len(JARS)]
            jw = 7 if (j + s) % 3 else 8
            jh = 11 + (j * 7 + s * 3) % 5
            jx = ox + 6 + j * 10 + (s % 2)
            jy = base - jh
            p.rect(jx, jy, jw, jh, 'p'); p.rect(jx + 1, jy + 4, jw - 2, jh - 5, k)
            p.rect(jx + 1, jy + 1, jw - 2, 3, 'm'); p.hline(jx + 1, jy + 1, jw - 2, 'a')
            p.vline(jx + 1, jy + 5, jh - 7, 'W'); p.vline(jx + jw - 2, jy + 5, jh - 7, 'p')
            p.px(jx + 2, jy + jh - 4, 'a'); p.hline(jx + 2, jy + jh - 5, jw - 4, 'a')
        p.rect(ox + 3, base, 66, 3, l); p.hline(ox + 3, base, 66, h); p.hline(ox + 3, base + 2, 66, d)
    p.rect(ox + 4, oy + 72, 64, 4, m); p.hline(ox + 4, oy + 72, 64, d)
    p.hline(ox + 2, oy + 77, 68, 'k')

def till(p, ox, oy):
    clear(p, ox, oy, 48, 66)
    fy = cabinet(p, ox + 2, oy + 36, 44, 10, 20, WOOD)
    p.rect(ox + 6, fy + 4, 36, 11, 'u'); p.rect(ox + 7, fy + 5, 34, 9, 'L'); p.hline(ox + 7, fy + 5, 34, 'T')
    p.rect(ox + 20, fy + 8, 8, 2, 'G'); p.hline(ox + 20, fy + 8, 8, 'l')
    # register
    p.rect(ox + 8, oy + 18, 28, 20, 'q'); p.rect(ox + 9, oy + 19, 26, 18, 'r'); p.hline(ox + 9, oy + 19, 26, 'O')
    p.vline(ox + 9, oy + 20, 16, 'e')
    for r in range(3):
        for c in range(5):
            p.rect(ox + 11 + c * 5, oy + 23 + r * 4, 3, 2, 'S'); p.hline(ox + 11 + c * 5, oy + 24 + r * 4, 3, 'T')
    p.rect(ox + 12, oy + 8, 20, 10, 'q'); p.rect(ox + 13, oy + 9, 18, 8, 'b')
    p.hline(ox + 15, oy + 12, 4, 'l'); p.hline(ox + 21, oy + 12, 3, 'l'); p.hline(ox + 26, oy + 12, 3, 'G'); p.hline(ox + 14, oy + 10, 16, 'n')
    p.rect(ox + 20, oy + 17, 4, 2, 'u')
    p.rect(ox + 8, oy + 37, 28, 2, 'q')
    # little stack of coins
    for i in range(3):
        p.hline(ox + 39, oy + 36 - i * 2, 5, 'G'); p.hline(ox + 39, oy + 35 - i * 2, 5, 'l')
    p.px(ox + 38, oy + 36, 'u'); p.px(ox + 44, oy + 36, 'u')

def tank(p, ox, oy):
    clear(p, ox, oy, 48, 66)
    fy = cabinet(p, ox + 2, oy + 38, 44, 10, 18, METAL)
    door(p, ox + 5, fy + 3, 18, 11, METAL); door(p, ox + 25, fy + 3, 18, 11, METAL)
    # gel tank: lid, clear body, buffer, wells, glowing bands
    p.rect(ox + 5, oy + 8, 38, 32, 'n'); p.rect(ox + 6, oy + 9, 36, 30, 'b')
    p.rect(ox + 6, oy + 14, 36, 25, 'n'); p.hline(ox + 6, oy + 14, 36, 'y')
    p.rect(ox + 9, oy + 17, 30, 19, 'b')
    for c in range(5):
        x = ox + 11 + c * 6
        p.hline(x, oy + 18, 4, 'p')
        for (by, k) in ((22 + c % 2, 'g'), (27 + (c * 3) % 4, 'g'), (31, 'o')):
            p.hline(x, oy + by, 4, k)
        if c in (1, 3): p.hline(x, oy + 24, 4, 'l')
    p.vline(ox + 6, oy + 9, 30, 'y'); p.px(ox + 7, oy + 10, 'W')
    p.rect(ox + 3, oy + 3, 42, 6, 'p'); p.rect(ox + 4, oy + 4, 40, 3, 'c'); p.hline(ox + 4, oy + 4, 40, 'W')
    p.rect(ox + 7, oy + 0, 4, 4, 'p'); p.rect(ox + 8, oy + 1, 2, 2, 'R')
    p.rect(ox + 37, oy + 0, 4, 4, 'p'); p.rect(ox + 38, oy + 1, 2, 2, 'k')
    p.rect(ox + 4, oy + 39, 40, 1, 'p')

def tv(p, ox, oy):
    clear(p, ox, oy, 48, 66)
    fy = cabinet(p, ox + 2, oy + 38, 44, 8, 20, WOOD)
    door(p, ox + 5, fy + 3, 18, 14, WOOD); door(p, ox + 25, fy + 3, 18, 14, WOOD)
    p.rect(ox + 19, fy + 9, 2, 3, 'G'); p.rect(ox + 27, fy + 9, 2, 3, 'G')
    # set: wooden case, screen, dials, aerial
    p.vline(ox + 14, oy + 1, 9, 's'); p.vline(ox + 33, oy + 1, 9, 's'); p.px(ox + 13, oy + 0, 'm'); p.px(ox + 34, oy + 0, 'm')
    p.rect(ox + 21, oy + 8, 6, 3, 's')
    p.rect(ox + 5, oy + 10, 38, 29, 'q'); p.rect(ox + 6, oy + 11, 36, 27, 'L'); p.hline(ox + 6, oy + 11, 36, 'T')
    p.rect(ox + 8, oy + 13, 25, 22, 'p'); p.rect(ox + 9, oy + 14, 23, 20, 'b')
    p.hline(ox + 10, oy + 15, 21, 'P')
    # two creatures squaring up
    for (x, k, kk) in ((12, 'g', 'o'), (23, 'R', 'i')):
        for (a, b) in ellipse(3, 3, 3.2, 2.8): p.px(ox + x + a, oy + 22 + b, k)
        p.px(ox + x + 1, oy + 22, 'W'); p.hline(ox + x + 1, oy + 27, 5, kk)
    p.hline(ox + 19, oy + 25, 2, 'l'); p.hline(ox + 10, oy + 31, 21, 'n')
    p.vline(ox + 9, oy + 14, 20, 'n'); p.px(ox + 10, oy + 15, 'y')
    for i in range(3): p.rect(ox + 35, oy + 15 + i * 6, 4, 4, 'u'); p.px(ox + 36, oy + 16 + i * 6, 'T')
    p.rect(ox + 5, oy + 39, 38, 1, 'q')

def sink(p, ox, oy):
    clear(p, ox, oy, 48, 66)
    fy = cabinet(p, ox + 2, oy + 32, 44, 14, 20, METAL)
    door(p, ox + 5, fy + 3, 18, 14, METAL, 'p'); door(p, ox + 25, fy + 3, 18, 14, METAL, 'p')
    # basin set into the top
    p.rect(ox + 10, oy + 35, 28, 9, 'p'); p.rect(ox + 11, oy + 36, 26, 7, 's'); p.hline(ox + 11, oy + 36, 26, 'p')
    p.rect(ox + 13, oy + 38, 22, 4, 'n'); p.hline(ox + 13, oy + 38, 22, 'y'); p.px(ox + 23, oy + 40, 'p')
    # tap
    p.rect(ox + 22, oy + 24, 4, 11, 'p'); p.vline(ox + 23, oy + 25, 9, 'm')
    p.rect(ox + 22, oy + 22, 10, 4, 'p'); p.hline(ox + 23, oy + 23, 8, 'm'); p.rect(ox + 30, oy + 25, 2, 2, 'p')
    p.px(ox + 31, oy + 28, 'y'); p.px(ox + 31, oy + 31, 'c')
    p.rect(ox + 18, oy + 30, 3, 2, 'R'); p.rect(ox + 27, oy + 30, 3, 2, 'y')
    # soap and a drying flask
    p.rect(ox + 5, oy + 26, 5, 8, 'P'); p.rect(ox + 6, oy + 27, 3, 6, 'z'); p.vline(ox + 6, oy + 27, 6, 'W'); p.rect(ox + 6, oy + 23, 3, 3, 'p')
    p.rect(ox + 39, oy + 27, 5, 7, 't'); p.rect(ox + 40, oy + 27, 3, 6, 'W'); p.rect(ox + 40, oy + 24, 3, 3, 't')

def rug(p, ox, oy):
    W, H = 168, 84
    clear(p, ox, oy, W, H)
    for x in range(2, W - 2, 3):                       # fringe
        p.vline(ox + x, oy, 3, 'S'); p.vline(ox + x, oy + H - 3, 3, 'S')
    y0, y1 = oy + 3, oy + H - 3
    p.rect(ox, y0, W, y1 - y0, 'q')
    p.rect(ox + 2, y0 + 2, W - 4, y1 - y0 - 4, 'O')
    p.rect(ox + 5, y0 + 5, W - 10, y1 - y0 - 10, 'q')
    p.rect(ox + 6, y0 + 6, W - 12, y1 - y0 - 12, 'i')
    for x in range(8, W - 8, 4):                       # stitched band inside the border
        p.px(ox + x, y0 + 3, 'G'); p.px(ox + x, y1 - 4, 'G')
    for y in range(y0 + 5, y1 - 5, 4):
        p.px(ox + 3, y, 'G'); p.px(ox + W - 4, y, 'G')
    p.rect(ox + 12, y0 + 11, W - 24, y1 - y0 - 22, 'q')
    p.rect(ox + 13, y0 + 12, W - 26, y1 - y0 - 24, 'i')
    cx, cy = ox + W // 2, (y0 + y1) // 2
    for j in range(-16, 17):                           # centre medallion
        w = (16 - abs(j)) * 3
        if w <= 0: continue
        k = ('O', 'r', 'G', 'q', 'C')[(abs(j) // 2) % 5]
        p.hline(cx - w, cy + j, 2 * w, k)
    for j in range(-6, 7):
        w = (6 - abs(j)) * 2
        if w > 0: p.hline(cx - w, cy + j, 2 * w, 'l' if abs(j) < 2 else 'G')
    for (x, y) in ((ox + 20, y0 + 16), (ox + W - 25, y0 + 16), (ox + 20, y1 - 21), (ox + W - 25, y1 - 21)):
        p.rect(x, y, 5, 5, 'O'); p.rect(x + 1, y + 1, 3, 3, 'G'); p.px(x + 2, y + 2, 'q')
    p.hline(ox, y1 - 1, W, 'q')

FLOOR = dict(scope=scope, incubator=incubator, shelf=shelf, till=till, tank=tank, tv=tv, sink=sink, rug=rug)

# ------------------------------------------------------------------ small floor props

def stool(p, ox, oy):
    clear(p, ox, oy, 18, 18)
    for (x, y) in ellipse(8.5, 3.5, 8, 3.4): p.px(ox + x, oy + y, 'q')
    for (x, y) in ellipse(8.5, 3, 6.8, 2.4): p.px(ox + x, oy + y, 'T')
    p.hline(ox + 5, oy + 1, 6, 'f')
    for x in (3, 13): p.rect(ox + x, oy + 7, 2, 10, 's'); p.px(ox + x, oy + 7, 'm')
    p.rect(ox + 8, oy + 7, 2, 9, 'p')
    p.hline(ox + 4, oy + 12, 10, 's'); p.hline(ox + 3, oy + 17, 3, 'k'); p.hline(ox + 13, oy + 17, 3, 'k')

def bin_(p, ox, oy):
    clear(p, ox, oy, 18, 21)
    for j in range(17):
        w = 16 - j // 6; x0 = ox + 9 - w // 2
        p.hline(x0, oy + 3 + j, w, 's'); p.px(x0, oy + 3 + j, 'p'); p.px(x0 + w - 1, oy + 3 + j, 'p')
        if j % 4 == 2: p.hline(x0 + 2, oy + 3 + j, w - 4, 't')
    for x in range(3, 15, 3): p.vline(ox + x, oy + 6, 12, 'p')
    p.vline(ox + 2, oy + 5, 12, 'm')
    p.rect(ox + 0, oy + 2, 18, 3, 'p'); p.hline(ox + 1, oy + 2, 16, 'm')
    p.rect(ox + 6, oy + 0, 6, 3, 'a'); p.px(ox + 7, oy + 0, 'W'); p.px(ox + 10, oy + 1, 'm')
    p.hline(ox + 3, oy + 20, 12, 'k')

def boxes(p, ox, oy):
    clear(p, ox, oy, 42, 45)
    def box(x, y, w, h, top):
        p.rect(x, y, w, h, 'u'); p.rect(x + 1, y + 1, w - 2, top, 'f'); p.rect(x + 1, y + 1 + top, w - 2, h - top - 2, 'T')
        p.hline(x + 1, y + 1 + top, w - 2, 'L'); p.vline(x + w - 2, y + top + 2, h - top - 3, 'L')
        p.vline(x + w // 2, y + 1, top, 'S'); p.hline(x + 1, y + h - 1, w - 2, 'k')
        p.rect(x + 4, y + top + 5, w // 3, 5, 'S'); p.hline(x + 5, y + top + 7, w // 3 - 2, 'u')
    box(1, 0, 0, 0, 0) if False else None
    box(ox + 1, oy + 22, 20, 22, 6); box(ox + 21, oy + 24, 20, 20, 5)
    box(ox + 9, oy + 1, 18, 21, 5)
    p.rect(ox + 13, oy + 11, 4, 4, 'R'); p.rect(ox + 18, oy + 11, 4, 4, 'R'); p.px(ox + 14, oy + 12, 'W'); p.px(ox + 19, oy + 12, 'W')

def plant(p, ox, oy):
    clear(p, ox, oy, 24, 30)
    leaves = [(12, 4, 3, 4.5), (6, 9, 4, 2.6), (18, 9, 4, 2.6), (8, 14, 3.5, 2.2), (16, 14, 3.5, 2.2), (12, 11, 3, 3)]
    pts = set()
    for (cx, cy, rx, ry) in leaves: pts |= ellipse(cx, cy, rx, ry)
    p.mask(pts, ox, oy, 'o', 'b')
    for (cx, cy, rx, ry) in leaves:
        for (x, y) in ellipse(cx - rx * 0.3, cy - ry * 0.35, rx * 0.45, ry * 0.4):
            if (x, y) in pts: p.px(ox + x, oy + y, 'g')
    for j in range(11):
        w = 12 - j // 4; x0 = ox + 12 - w // 2
        p.hline(x0, oy + 18 + j, w, 'r'); p.px(x0, oy + 18 + j, 'q'); p.px(x0 + w - 1, oy + 18 + j, 'q'); p.px(x0 + 2, oy + 18 + j, 'e')
    p.hline(ox + 5, oy + 17, 14, 'q'); p.hline(ox + 6, oy + 18, 12, 'O'); p.hline(ox + 7, oy + 29, 10, 'k')

def radio(p, ox, oy):
    clear(p, ox, oy, 24, 30)
    p.vline(ox + 18, oy + 0, 9, 's'); p.px(ox + 18, oy + 0, 'a')
    p.rect(ox + 1, oy + 8, 22, 16, 'q'); p.rect(ox + 2, oy + 9, 20, 14, 'L'); p.hline(ox + 2, oy + 9, 20, 'T')
    p.rect(ox + 4, oy + 12, 9, 9, 'u')
    for y in range(13, 21, 2): p.hline(ox + 5, oy + y, 7, 'q')
    p.rect(ox + 15, oy + 12, 5, 3, 'b'); p.hline(ox + 16, oy + 13, 3, 'l')
    p.rect(ox + 15, oy + 17, 2, 2, 'S'); p.rect(ox + 18, oy + 17, 2, 2, 'S')
    # it sits on a little metal table
    p.rect(ox + 0, oy + 23, 24, 3, 'p'); p.hline(ox + 1, oy + 23, 22, 'm')
    for x in (2, 20): p.rect(ox + x, oy + 26, 2, 4, 's')
    p.hline(ox + 1, oy + 29, 22, 'k')

def floorlamp(p, ox, oy):
    clear(p, ox, oy, 18, 30)
    for j in range(7):
        w = 8 + j; x0 = ox + 9 - w // 2
        p.hline(x0, oy + j, w, 'l'); p.px(x0, oy + j, 'G'); p.px(x0 + w - 1, oy + j, 'O')
    p.hline(ox + 2, oy + 6, 14, 'G'); p.hline(ox + 5, oy + 1, 6, 'W')
    p.rect(ox + 8, oy + 7, 2, 20, 'p'); p.vline(ox + 8, oy + 7, 20, 't')
    for (x, y) in ellipse(4.5, 1.5, 4.6, 1.6): p.px(ox + 4 + x, oy + 27 + y, 'p')
    p.hline(ox + 6, oy + 27, 6, 't'); p.hline(ox + 4, oy + 29, 10, 'k')

# ------------------------------------------------------------------ wall pieces

def frame(p, x, y, w, h, edge='q', mat='T', hi='f'):
    p.rect(x, y, w, h, edge); p.rect(x + 1, y + 1, w - 2, h - 2, mat)
    p.hline(x + 1, y + 1, w - 2, hi); p.vline(x + 1, y + 1, h - 2, hi)
    p.hline(x + 1, y + h - 1, w - 1, 'k')

def clock(p, ox, oy):
    clear(p, ox, oy, 24, 24)
    for (x, y) in ellipse(11.5, 11, 11, 10.5): p.px(ox + x, oy + y, 'q')
    for (x, y) in ellipse(11.5, 11, 9.6, 9.1): p.px(ox + x, oy + y, 'T')
    for (x, y) in ellipse(11.5, 11, 8.2, 7.8): p.px(ox + x, oy + y, 'W')
    for (x, y) in ellipse(12.5, 12, 7, 6.5):
        if (x - 11.5) + (y - 11) > 6: p.px(ox + x, oy + y, 'a')
    for (x, y) in ((11, 4), (11, 17), (4, 11), (18, 11)): p.px(ox + x, oy + y, 'p'); p.px(ox + x + (1 if x in (4, 18) else 0), oy + y + (0 if x in (4, 18) else 1), 'p')
    p.vline(ox + 11, oy + 6, 6, 'k'); p.hline(ox + 11, oy + 11, 5, 'k'); p.px(ox + 11, oy + 11, 'R')
    p.hline(ox + 7, oy + 22, 10, 'q')

def frames(p, ox, oy):
    clear(p, ox, oy, 24, 48)
    frame(p, ox + 1, oy + 1, 22, 20, 'u', 'G', 'l')
    p.rect(ox + 4, oy + 4, 16, 14, 'W'); p.hline(ox + 6, oy + 7, 12, 'a'); p.hline(ox + 6, oy + 10, 9, 'a'); p.rect(ox + 14, oy + 13, 4, 4, 'R'); p.px(ox + 15, oy + 14, 'l')
    frame(p, ox + 1, oy + 25, 22, 20, 'p', 'm', 'a')
    p.rect(ox + 4, oy + 28, 16, 14, 'W'); p.hline(ox + 6, oy + 31, 12, 'a'); p.hline(ox + 6, oy + 34, 8, 'a'); p.rect(ox + 14, oy + 37, 4, 4, 'y'); p.px(ox + 15, oy + 38, 'W')

def map_(p, ox, oy):
    clear(p, ox, oy, 72, 48)
    frame(p, ox, oy, 72, 47, 'q', 'L', 'T')
    p.rect(ox + 3, oy + 3, 66, 41, 'T')
    for (x, y) in ((8, 9), (30, 4), (52, 30), (61, 12), (17, 36), (40, 22)):
        p.px(ox + x, oy + y, 'L'); p.px(ox + x + 1, oy + y + 1, 'L')
    path = [(10, 36), (20, 30), (30, 34), (40, 26), (50, 28), (60, 16)]
    for (a, b) in zip(path, path[1:]):
        n = max(abs(b[0] - a[0]), abs(b[1] - a[1]))
        for i in range(0, n, 2):
            p.px(ox + a[0] + (b[0] - a[0]) * i // n, oy + a[1] + (b[1] - a[1]) * i // n, 'i')
    for i, (x, y) in enumerate(path):
        k = 'W' if i < 4 else 'm'
        p.rect(ox + x - 3, oy + y - 3, 7, 6, 'S' if k == 'W' else 't'); p.rect(ox + x - 2, oy + y - 2, 5, 4, k)
        p.px(ox + x, oy + y - 3, 'R')
    p.rect(ox + 6, oy + 5, 14, 9, 'u'); p.rect(ox + 7, oy + 6, 12, 7, 'l'); p.hline(ox + 9, oy + 8, 8, 'G'); p.hline(ox + 9, oy + 10, 6, 'G')

def whiteboard(p, ox, oy):
    clear(p, ox, oy, 72, 45)
    p.rect(ox, oy, 72, 40, 'p'); p.rect(ox + 1, oy + 1, 70, 38, 'm'); p.rect(ox + 2, oy + 2, 68, 35, 'W')
    p.hline(ox + 2, oy + 2, 68, 'a'); p.vline(ox + 69, oy + 3, 34, 'a')
    p.hline(ox + 6, oy + 6, 20, 'y'); p.hline(ox + 6, oy + 9, 14, 'y')
    p.hline(ox + 46, oy + 6, 14, 'R')
    p.hline(ox + 6, oy + 26, 58, 't')
    p.vline(ox + 12, oy + 17, 9, 'o'); p.hline(ox + 12, oy + 17, 6, 'o'); p.px(ox + 17, oy + 16, 'o'); p.px(ox + 17, oy + 18, 'o')
    p.rect(ox + 22, oy + 20, 4, 6, 'n'); p.rect(ox + 30, oy + 18, 16, 8, 'y'); p.hline(ox + 31, oy + 19, 14, 'c')
    p.vline(ox + 55, oy + 17, 9, 'R'); p.hline(ox + 52, oy + 17, 7, 'R')
    p.dots([(ox + 8, oy + 31), (ox + 10, oy + 31), (ox + 9, oy + 32), (ox + 12, oy + 31)], 'x')
    p.rect(ox + 6, oy + 39, 60, 3, 'p'); p.hline(ox + 7, oy + 39, 58, 't')
    p.rect(ox + 12, oy + 37, 5, 2, 'R'); p.rect(ox + 19, oy + 37, 5, 2, 'y'); p.rect(ox + 50, oy + 37, 8, 2, 'a')
    p.hline(ox + 8, oy + 42, 56, 'k')

def poster(p, ox, oy):
    clear(p, ox, oy, 24, 42)
    p.rect(ox + 1, oy + 1, 22, 40, 'b'); p.rect(ox + 2, oy + 2, 20, 38, 'n')
    p.hline(ox + 5, oy + 4, 14, 'W'); p.hline(ox + 7, oy + 6, 10, 'y')
    for j in range(26):                                # a double helix
        import math
        a = j / 26 * math.pi * 2
        x1 = 12 + int(round(5 * math.sin(a))); x2 = 12 - int(round(5 * math.sin(a)))
        p.px(ox + x1, oy + 9 + j, 'c'); p.px(ox + x2, oy + 9 + j, 'C')
        if j % 3 == 0 and abs(x1 - x2) > 2: p.hline(ox + min(x1, x2) + 1, oy + 9 + j, abs(x1 - x2) - 1, 'y')
    p.hline(ox + 6, oy + 37, 12, 'y')
    p.px(ox + 11, oy + 0, 'R'); p.px(ox + 12, oy + 0, 'R'); p.hline(ox + 1, oy + 41, 22, 'k')

def coathook(p, ox, oy):
    clear(p, ox, oy, 24, 33)
    p.rect(ox + 2, oy + 0, 20, 3, 'u'); p.hline(ox + 3, oy + 0, 18, 'T')
    p.rect(ox + 11, oy + 2, 2, 3, 's')
    pts = set()
    for y in range(4, 32):
        w = 6 + min(y - 4, 6) if y < 12 else 11
        for x in range(12 - w, 12 + w): pts.add((x, y))
    p.mask(pts, ox, oy, 'W', 'm')
    for y in range(13, 31): p.px(ox + 11, oy + y, 'a'); p.px(ox + 12, oy + y, 'a')
    for y in range(6, 12): p.px(ox + 12 - (y - 4), oy + y, 'a'); p.px(ox + 11 + (y - 4), oy + y, 'a')
    p.rect(ox + 5, oy + 18, 4, 3, 'a'); p.rect(ox + 15, oy + 18, 4, 3, 'a'); p.px(ox + 16, oy + 16, 'y'); p.px(ox + 17, oy + 16, 'R')
    for x in range(1, 23):
        if (x, 31) in pts: p.px(ox + x, oy + 32, 'k')

def noticeboard(p, ox, oy):
    clear(p, ox, oy, 48, 45)
    frame(p, ox, oy, 48, 44, 'q', 'L', 'T')
    p.rect(ox + 3, oy + 3, 42, 38, 'P'); p.rect(ox + 3, oy + 3, 42, 1, 'b')
    for (x, y) in ((6, 30), (20, 8), (38, 36), (12, 18)): p.px(ox + x, oy + y, 'o')
    def card(x, y, w, h, k, ln, pin):
        p.rect(ox + x + 1, oy + y + 1, w, h, 'b'); p.rect(ox + x, oy + y, w, h, k)
        for j in range(3, h - 2, 3): p.hline(ox + x + 2, oy + y + j, w - 5 + (j % 2), ln)
        p.px(ox + x + w // 2, oy + y + 1, pin)
    card(6, 6, 14, 13, 'W', 'a', 'R'); card(25, 5, 16, 11, 'l', 'G', 'y')
    card(7, 23, 13, 15, 'C', 'i', 'y'); card(25, 20, 15, 18, 'm', 't', 'R')
    p.rect(ox + 33, oy + 31, 4, 4, 'O')

SMALL = dict(stool=stool, bin=bin_, boxes=boxes, plant=plant, radio=radio, floorlamp=floorlamp,
             clock=clock, frames=frames, map=map_, whiteboard=whiteboard, poster=poster, coathook=coathook, noticeboard=noticeboard)
FLOOR.update(SMALL)

# ------------------------------------------------------------------ wall tiles and windows

def side(p, ox, right):
    p.rect(ox, 0, 24, 24, 'q')
    ramp = ('u', 'L', 'T', 'L', 'u', 'k')
    for i, k in enumerate(ramp):
        p.vline(ox + (i if right else 23 - i), 0, 24, k if i < 5 else 'q')

def front(p, ox):
    p.rect(ox, 0, 24, 24, 'q')
    for i, k in enumerate(('k', 'u', 'T', 'L', 'L', 'u')): p.hline(ox, i, 24, k)

def mat(p, ox):
    """Tiles side by side, so the two door tiles make one long mat."""
    from v3 import floor
    floor(p, ox, 0)
    p.rect(ox, 3, 24, 18, 'P'); p.rect(ox, 4, 24, 16, 'o'); p.hline(ox, 4, 24, 'g')
    for x in range(1, 24, 3): p.vline(ox + x, 6, 12, 'P')
    for x in range(0, 24, 2): p.px(ox + x, 2, 'S'); p.px(ox + x, 21, 'S')

def window(p, ox, oy, night):
    clear(p, ox, oy, 72, 72)
    gx, gy, gw, gh = ox + 14, oy + 9, 44, 52
    p.rect(gx - 3, gy - 3, gw + 6, gh + 5, 'u'); p.rect(gx - 2, gy - 2, gw + 4, gh + 3, 'L'); p.hline(gx - 2, gy - 2, gw + 4, 'T')
    sky, sky2 = ('n', 'b') if night else ('c', 'y')
    p.rect(gx, gy, gw, gh, sky); p.rect(gx, gy, gw, 12, sky2)
    for x in range(0, gw, 2): p.px(gx + x, gy + 12, sky2); p.px(gx + x + 1, gy + 11, sky)
    if night:
        for (x, y) in ((5, 4), (16, 9), (30, 3), (9, 18), (38, 14), (24, 22)): p.px(gx + x, gy + y, 'W')
        for (x, y) in ellipse(4, 4, 4, 4.2): p.px(gx + 31 + x, gy + 6 + y, 'S')
        for (x, y) in ellipse(4, 4, 3.2, 3.6): p.px(gx + 33 + x, gy + 5 + y, sky)
    else:
        for (cx, cy, w) in ((8, 8, 10), (30, 16, 12)):
            p.hline(gx + cx, gy + cy, w, 'W'); p.hline(gx + cx + 2, gy + cy - 1, w - 5, 'W'); p.hline(gx + cx + 1, gy + cy + 1, w - 1, 'a')
    hill = 'P' if night else 'o'; tree = 'b' if night else 'P'; lit = 'P' if night else 'g'
    for x in range(gw):
        import math
        h = 30 + int(3 * math.sin(x / 5)) + int(2 * math.sin(x / 2.3))
        p.vline(gx + x, gy + h, gh - h, hill)
        if (x // 6) % 2: p.vline(gx + x, gy + h - 4 + (x % 3), 5, tree)
        p.px(gx + x, gy + h, lit)
    p.rect(gx, gy + gh - 8, gw, 8, tree)
    p.rect(gx + gw // 2 - 1, gy, 3, gh, 'L'); p.vline(gx + gw // 2 - 1, gy, gh, 'T')
    p.rect(gx, gy + 24, gw, 3, 'L'); p.hline(gx, gy + 24, gw, 'T')
    p.rect(gx - 4, gy + gh, gw + 8, 4, 'T'); p.hline(gx - 4, gy + gh, gw + 8, 'f'); p.hline(gx - 4, gy + gh + 3, gw + 8, 'u')
    p.rect(gx + gw - 10, gy + gh - 6, 6, 6, 'r'); p.px(gx + gw - 8, gy + gh - 9, 'g'); p.px(gx + gw - 7, gy + gh - 8, 'g'); p.px(gx + gw - 9, gy + gh - 7, 'g')
    # curtain rod and curtains, gathered by a tie
    p.rect(ox + 1, oy + 2, 70, 3, 'u'); p.hline(ox + 1, oy + 2, 70, 'G')
    for (cx, flip) in ((ox + 2, False), (ox + 54, True)):
        for y in range(5, 72):
            pinch = 3 if 32 <= y <= 36 else 0
            x0 = cx + (pinch if not flip else 0); w = 16 - pinch
            p.hline(x0, oy + y, w, 'R')
            for f in (3, 8, 12):
                if f < w: p.px(x0 + f, oy + y, 'i')
            p.px(x0 + (1 if not flip else w - 2), oy + y, 'C')
            p.px(x0 + (w - 1 if not flip else 0), oy + y, 'i')
        p.rect(cx + (2 if not flip else 0), oy + 33, 15, 3, 'O'); p.hline(cx + (2 if not flip else 0), oy + 33, 15, 'l')
        p.hline(cx, oy + 71, 16, 'q')

def walls(img):
    from v3 import HPen
    p = HPen(img)
    side(p, 168, False); side(p, 192, True); front(p, 216); mat(p, 240)
    window(p, 0, 24, False); window(p, 72, 24, True)
