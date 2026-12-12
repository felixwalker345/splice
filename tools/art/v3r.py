"""
Step two: the corridor, the five rank rooms and the campus, drawn natively at 24px
tiles (docs/art-style.md).

Tile themes: each room's look is one row of 11 tiles in tiles.png, below the windows,
in the order the main lab's row uses (three floors, top, cornice, plaster, wainscot,
left side, right side, front, mat). js/world-view.js picks the row by the room's look.
The campus row is different: three grasses, path, hedge, flowers, water.
"""
import math
from v3 import HPen, ellipse, clear

THEME_ROWS = ('hall', 'mint', 'cold', 'school', 'culture', 'office', 'outdoor')
ROW0 = 96        # art y of the first theme row (below the windows)

class At(HPen):
    """A pen moved down to one theme row."""
    def __init__(self, img, oy):
        super().__init__(img); self.oy = oy
    def px(self, x, y, k): super().px(x, y + self.oy, k)

# each theme: floor kind and ramp, wall plaster, wainscot ramp, wall top, mat
THEMES = {
    'hall':    dict(floor=('checker', 'S', 'T', 'f'), plaster=('a', 'm'), wains=('o', 'P', 'g', 'b'), top='P', mat=('i', 'R')),
    'mint':    dict(floor=('boards', 'T', 'L', 'f'), plaster=('S', 'T'), wains=('o', 'P', 'g', 'b'), top='P', mat=('n', 'y')),
    'cold':    dict(floor=('tiles', 'W', 'a', 'm'), plaster=('a', 'm'), wains=('y', 'n', 'c', 'b'), top='n', mat=('t', 'm')),
    'school':  dict(floor=('parquet', 'T', 'L', 'u'), plaster=('S', 'T'), wains=('G', 'r', 'l', 'u'), top='u', mat=('r', 'O')),
    'culture': dict(floor=('boards', 's', 'p', 't'), plaster=('x', 'q'), wains=('b', 'k', 'P', 'k'), top='k', mat=('x', 'z')),
    'office':  dict(floor=('carpet', 'P', 'b', 'o'), plaster=('i', 'q'), wains=('u', 'q', 'L', 'k'), top='q', mat=('G', 'l')),
}

def floor_tile(p, ox, kind, a, b, c, v):
    p.rect(ox, 0, 24, 24, a)
    if kind == 'boards':
        for r in range(4):
            y = r * 6
            p.hline(ox, y, 24, b)
            gx = (r * 7 + v * 5) % 16
            p.hline(ox + gx, y + 3, 5, c)
        for (r, jx) in [(), ((1, 7),), ((3, 17),)][v]: p.vline(ox + jx, r * 6 + 1, 5, b)
    elif kind == 'checker':
        for (x, y) in ((0, 0), (12, 12)): p.rect(ox + x, y, 12, 12, b)
        p.hline(ox, 0, 24, c); p.vline(ox, 0, 24, c)
        if v == 1: p.px(ox + 5, 17, c)
        if v == 2: p.px(ox + 17, 6, a)
    elif kind == 'tiles':
        for x in (0, 12): p.vline(ox + x, 0, 24, b)
        for y in (0, 12): p.hline(ox, y, 24, b)
        p.px(ox + 11, 11, c); p.px(ox + 23, 23, c)
        if v == 1: p.hline(ox + 3, 4, 3, b)
        if v == 2: p.hline(ox + 15, 17, 2, b)
    elif kind == 'parquet':
        for j in range(4):
            for i in range(2):
                x, y = ox + i * 12, j * 6
                if (i + j) % 2: p.rect(x, y, 12, 6, a); p.vline(x + 6, y, 6, b)
                else: p.rect(x, y, 12, 6, a); p.hline(x, y + 3, 12, b)
                p.hline(x, y, 12, c if (i + j + v) % 3 == 0 else b)
    elif kind == 'carpet':
        for (x, y) in ((3, 4), (15, 4), (9, 16), (21, 16)): p.px(ox + x, y, b); p.px(ox + x + 1, y + 1, c)
        if v: p.px(ox + 7 + v * 5, 10, c)

def plaster_tile(p, ox, base, speck, top):
    p.rect(ox, 0, 24, 24, base)
    for (x, y) in ((3, 5), (14, 2), (19, 11), (7, 16), (16, 20)): p.px(ox + x, y, speck); p.px(ox + x + 1, y, speck)
    if top:
        p.hline(ox, 0, 24, 'u'); p.hline(ox, 1, 24, speck)

def wains_tile(p, ox, base, dark, light, trim):
    p.rect(ox, 0, 24, 24, base)
    p.hline(ox, 0, 24, light); p.hline(ox, 1, 24, dark)
    x0, y0, w, h = ox + 2, 5, 20, 11
    p.hline(x0, y0, w, dark); p.vline(x0, y0, h, dark); p.hline(x0 + 1, y0 + h - 1, w - 1, light); p.vline(x0 + w - 1, y0 + 1, h - 1, light)
    p.hline(ox, 18, 24, dark); p.rect(ox, 19, 24, 4, trim); p.hline(ox, 19, 24, light); p.hline(ox, 23, 24, 'k')

def top_tile(p, ox, k):
    p.rect(ox, 0, 24, 24, k); p.hline(ox, 0, 24, 'k')
    for i, c in enumerate(('u', 'L', 'T', 'S', 'L', 'u')): p.hline(ox, 17 + i, 24, c)
    p.hline(ox, 23, 24, k)

def side_tile(p, ox, k, right):
    p.rect(ox, 0, 24, 24, k)
    for i, c in enumerate(('u', 'L', 'T', 'L', 'u')): p.vline(ox + (i if right else 23 - i), 0, 24, c)

def front_tile(p, ox, k):
    p.rect(ox, 0, 24, 24, k)
    for i, c in enumerate(('k', 'u', 'T', 'L', 'L', 'u')): p.hline(ox, i, 24, c)

def mat_tile(p, ox, fl, edge, fill):
    floor_tile(p, ox, *fl, 0)
    p.rect(ox, 3, 24, 18, edge); p.rect(ox, 5, 24, 14, fill)
    for x in range(1, 24, 3): p.vline(ox + x, 7, 10, edge)

def theme_row(img, row, t):
    p = At(img, ROW0 + row * 24)
    fl = t['floor']
    for v in range(3): floor_tile(p, v * 24, *fl, v)
    top_tile(p, 72, t['top'])
    plaster_tile(p, 96, *t['plaster'], True); plaster_tile(p, 120, *t['plaster'], False)
    wains_tile(p, 144, *t['wains'])
    side_tile(p, 168, t['top'], False); side_tile(p, 192, t['top'], True)
    front_tile(p, 216, t['top']); mat_tile(p, 240, fl, *t['mat'])

def grass(p, ox, v):
    p.rect(ox, 0, 24, 24, 'o')
    tufts = [((3, 6), (15, 15), (9, 19)), ((6, 3), (18, 8), (4, 17), (13, 21)), ((11, 5), (20, 18))][v]
    for (x, y) in tufts:
        p.px(ox + x, y, 'g'); p.px(ox + x + 2, y, 'g'); p.px(ox + x + 1, y - 1, 'g'); p.px(ox + x + 1, y + 1, 'P')
    if v == 2: p.px(ox + 4, 12, 'P'); p.px(ox + 5, 12, 'P')

def path(p, ox):
    p.rect(ox, 0, 24, 24, 'T')
    for (x, y, w) in ((0, 0, 8), (9, 0, 7), (17, 0, 7), (3, 6, 8), (12, 6, 9), (0, 12, 6), (7, 12, 8), (16, 12, 8), (2, 18, 9), (12, 18, 8)):
        p.hline(ox + x, y + 5, w, 'L'); p.hline(ox + x, y, w, 'S')
    p.px(ox + 21, 8, 'f'); p.px(ox + 5, 20, 'f')

def hedge(p, ox):
    p.rect(ox, 0, 24, 24, 'P')
    for (cx, cy, r) in ((6, 6, 6), (18, 6, 6), (12, 13, 6.5), (5, 18, 5.5), (19, 18, 5.5)):
        for (x, y) in ellipse(cx, cy, r, r * 0.9):
            if 0 <= x < 24 and 0 <= y < 24: p.px(ox + x, y, 'o')
        for (x, y) in ellipse(cx - 1.5, cy - 1.5, r * 0.5, r * 0.4):
            if 0 <= x < 24 and 0 <= y < 24: p.px(ox + x, y, 'g')
    p.hline(ox, 23, 24, 'b')

def flowers(p, ox):
    grass(p, ox, 0)
    for (x, y, k) in ((4, 4, 'l'), (14, 3, 'C'), (19, 12, 'W'), (8, 14, 'z'), (16, 20, 'l'), (3, 19, 'C')):
        p.px(ox + x, y - 1, k); p.px(ox + x - 1, y, k); p.px(ox + x + 1, y, k); p.px(ox + x, y + 1, k); p.px(ox + x, y, 'G')

def water(p, ox):
    p.rect(ox, 0, 24, 24, 'y')
    for (x, y, w) in ((3, 5, 6), (13, 11, 7), (5, 18, 5)): p.hline(ox + x, y, w, 'c'); p.hline(ox + x + 1, y + 1, w - 2, 'n')

def outdoor_row(img):
    p = At(img, ROW0 + THEME_ROWS.index('outdoor') * 24)
    for v in range(3): grass(p, v * 24, v)
    path(p, 72); hedge(p, 96); flowers(p, 120); water(p, 144)

def tiles(img):
    for i, name in enumerate(THEME_ROWS[:-1]): theme_row(img, i, THEMES[name])
    outdoor_row(img)

# ------------------------------------------------------------------ props

def door(p, ox, oy, shut):
    """48x72: a panelled door in its frame, a name plate above; shut ones are locked."""
    clear(p, ox, oy, 48, 72)
    p.rect(ox + 2, oy + 8, 44, 64, 'q'); p.rect(ox + 4, oy + 10, 40, 62, 'u')
    dk, md, lt = ('q', 'u', 'L') if shut else ('u', 'L', 'T')
    p.rect(ox + 6, oy + 12, 36, 60, md); p.vline(ox + 6, oy + 12, 60, lt); p.hline(ox + 6, oy + 12, 36, lt)
    for (y, h) in ((16, 22), (42, 26)):
        p.hline(ox + 10, oy + y, 28, dk); p.vline(ox + 10, oy + y, h, dk)
        p.hline(ox + 11, oy + y + h - 1, 27, lt); p.vline(ox + 37, oy + y + 1, h - 1, lt)
    if not shut:
        p.rect(ox + 14, oy + 19, 20, 14, 'n'); p.rect(ox + 15, oy + 20, 18, 12, 'l'); p.hline(ox + 15, oy + 20, 18, 'W'); p.vline(ox + 24, oy + 20, 12, 'n')
    p.rect(ox + 35, oy + 40, 4, 4, 'G'); p.px(ox + 35, oy + 40, 'l')
    if shut:
        p.rect(ox + 31, oy + 46, 10, 9, 'p'); p.rect(ox + 32, oy + 47, 8, 7, 'm'); p.hline(ox + 32, oy + 47, 8, 'a')
        p.rect(ox + 33, oy + 42, 6, 5, 'p'); p.rect(ox + 34, oy + 43, 4, 4, 'u'); p.px(ox + 36, oy + 50, 'p')
    # plate
    p.rect(ox + 12, oy + 0, 24, 9, 'u'); p.rect(ox + 13, oy + 1, 22, 7, 'G' if not shut else 'f'); p.hline(ox + 13, oy + 1, 22, 'l' if not shut else 'T')
    p.hline(ox + 16, oy + 4, 16, 'u')

def plaque(p, ox, oy):
    clear(p, ox, oy, 24, 24)
    p.rect(ox + 1, oy + 3, 22, 17, 'u'); p.rect(ox + 2, oy + 4, 20, 15, 'G'); p.hline(ox + 2, oy + 4, 20, 'l')
    p.rect(ox + 4, oy + 7, 16, 9, 'O'); p.hline(ox + 6, oy + 9, 12, 'l'); p.hline(ox + 6, oy + 12, 9, 'l')
    p.hline(ox + 1, oy + 20, 22, 'k')

def freezer(p, ox, oy):
    clear(p, ox, oy, 48, 66)
    p.rect(ox + 3, oy + 2, 42, 63, 'p'); p.rect(ox + 4, oy + 3, 40, 60, 'W'); p.vline(ox + 43, oy + 4, 58, 'a')
    p.hline(ox + 4, oy + 3, 40, 'W'); p.hline(ox + 4, oy + 30, 40, 'm'); p.hline(ox + 4, oy + 31, 40, 'a')
    for y in (8, 36): p.rect(ox + 36, oy + y, 3, 14, 'm'); p.vline(ox + 36, oy + y, 14, 'a')
    p.rect(ox + 8, oy + 8, 16, 7, 'b'); p.hline(ox + 10, oy + 11, 4, 'c'); p.hline(ox + 16, oy + 11, 2, 'c'); p.px(ox + 21, oy + 11, 'g')
    for (x, y) in ((6, 20), (18, 24), (28, 18), (10, 48), (24, 54)): p.px(ox + x, oy + y, 'c'); p.px(ox + x + 1, oy + y + 1, 'a')
    p.hline(ox + 4, oy + 3, 40, 'c'); p.hline(ox + 3, oy + 64, 42, 'k')
    p.rect(ox + 8, oy + 40, 14, 9, 'y'); p.rect(ox + 9, oy + 41, 12, 7, 'W'); p.hline(ox + 10, oy + 43, 9, 'n'); p.hline(ox + 10, oy + 45, 6, 'n')

def chalkboard(p, ox, oy):
    clear(p, ox, oy, 96, 51)
    p.rect(ox, oy, 96, 45, 'u'); p.rect(ox + 2, oy + 2, 92, 41, 'L'); p.hline(ox + 2, oy + 2, 92, 'T')
    p.rect(ox + 4, oy + 4, 88, 37, 'P'); p.hline(ox + 4, oy + 4, 88, 'b')
    # a circuit, in chalk
    p.hline(ox + 10, oy + 26, 76, 'a')
    p.vline(ox + 16, oy + 17, 9, 'W'); p.hline(ox + 16, oy + 17, 7, 'W'); p.px(ox + 22, oy + 16, 'W'); p.px(ox + 22, oy + 18, 'W')
    for (x, y, w, h, k) in ((28, 20, 8, 6, 'l'), (40, 18, 18, 8, 'g'), (62, 18, 4, 8, 'C')):
        p.hline(ox + x, oy + y, w, k); p.hline(ox + x, oy + y + h - 1, w, k); p.vline(ox + x, oy + y, h, k); p.vline(ox + x + w - 1, oy + y, h, k)
    p.vline(ox + 76, oy + 16, 10, 'W'); p.hline(ox + 72, oy + 16, 9, 'W')
    p.hline(ox + 10, oy + 9, 22, 'W'); p.hline(ox + 10, oy + 12, 14, 'a'); p.hline(ox + 60, oy + 9, 24, 'a')
    p.dots([(ox + 12, oy + 34), (ox + 16, oy + 34), (ox + 20, oy + 34), (ox + 30, oy + 35), (ox + 33, oy + 34)], 'a')
    p.rect(ox + 6, oy + 43, 84, 4, 'u'); p.hline(ox + 7, oy + 43, 82, 'T')
    p.rect(ox + 14, oy + 41, 5, 2, 'W'); p.rect(ox + 22, oy + 41, 4, 2, 'l'); p.rect(ox + 70, oy + 40, 10, 3, 'u'); p.hline(ox + 70, oy + 40, 10, 'S')
    p.hline(ox + 6, oy + 48, 84, 'k')

def desk(p, ox, oy):
    """A school desk and chair, 36x42, seen from the back of the room."""
    clear(p, ox, oy, 36, 42)
    p.rect(ox + 1, oy + 2, 34, 15, 'u'); p.rect(ox + 2, oy + 3, 32, 12, 'T'); p.hline(ox + 2, oy + 3, 32, 'f')
    p.rect(ox + 6, oy + 6, 10, 7, 'W'); p.vline(ox + 11, oy + 6, 7, 'a'); p.hline(ox + 7, oy + 8, 3, 'a')
    p.rect(ox + 24, oy + 5, 2, 8, 'O')
    p.rect(ox + 1, oy + 17, 34, 4, 'L'); p.hline(ox + 1, oy + 20, 34, 'u')
    for x in (3, 31): p.rect(ox + x, oy + 21, 2, 9, 's')
    # chair in front
    p.rect(ox + 9, oy + 24, 18, 4, 'r'); p.hline(ox + 9, oy + 24, 18, 'O'); p.hline(ox + 9, oy + 27, 18, 'i')
    p.rect(ox + 9, oy + 28, 18, 6, 'O'); p.hline(ox + 9, oy + 28, 18, 'G'); p.hline(ox + 9, oy + 33, 18, 'r')
    for x in (10, 25): p.rect(ox + x, oy + 34, 2, 7, 's')
    p.hline(ox + 2, oy + 41, 32, 'k')

def lectern(p, ox, oy):
    clear(p, ox, oy, 30, 48)
    p.rect(ox + 1, oy + 2, 28, 10, 'u'); p.rect(ox + 2, oy + 3, 26, 7, 'T'); p.hline(ox + 2, oy + 3, 26, 'f')
    p.rect(ox + 6, oy + 4, 18, 5, 'W'); p.vline(ox + 15, oy + 4, 5, 'a')
    p.rect(ox + 5, oy + 12, 20, 33, 'q'); p.rect(ox + 6, oy + 12, 18, 32, 'L'); p.vline(ox + 6, oy + 12, 32, 'T'); p.hline(ox + 6, oy + 12, 18, 'u')
    p.rect(ox + 10, oy + 20, 10, 6, 'G'); p.hline(ox + 10, oy + 20, 10, 'l'); p.px(ox + 14, oy + 23, 'u'); p.px(ox + 15, oy + 23, 'u')
    p.rect(ox + 3, oy + 44, 24, 3, 'u'); p.hline(ox + 3, oy + 47, 24, 'k')

def culturetank(p, ox, oy, k='g', k2='o'):
    clear(p, ox, oy, 48, 66)
    p.rect(ox + 3, oy + 44, 42, 21, 'p'); p.rect(ox + 4, oy + 45, 40, 18, 's'); p.hline(ox + 4, oy + 45, 40, 't')
    p.rect(ox + 8, oy + 50, 6, 3, 'b'); p.px(ox + 9, oy + 51, k); p.px(ox + 11, oy + 51, 'l')
    p.hline(ox + 3, oy + 64, 42, 'k')
    p.rect(ox + 5, oy + 4, 38, 41, 'p'); p.rect(ox + 6, oy + 5, 36, 39, 'b')
    p.rect(ox + 6, oy + 12, 36, 32, k2); p.hline(ox + 6, oy + 12, 36, k)
    for (cx, cy, r) in ((15, 28, 4), (28, 21, 3), (31, 34, 5), (19, 38, 2.5)):
        for (x, y) in ellipse(cx, cy, r, r * 0.8): p.px(ox + x, oy + y, k)
        p.px(ox + int(cx) - 1, oy + int(cy) - 1, 'l')
    for (x, y) in ((10, 18), (24, 30), (36, 15), (13, 33)): p.px(ox + x, oy + y, 'W')
    p.vline(ox + 7, oy + 6, 37, 'c'); p.px(ox + 8, oy + 7, 'W')
    p.rect(ox + 3, oy + 1, 42, 5, 'p'); p.hline(ox + 4, oy + 2, 40, 'm')

def bigdesk(p, ox, oy):
    clear(p, ox, oy, 96, 60)
    p.rect(ox + 1, oy + 14, 94, 20, 'q'); p.rect(ox + 2, oy + 15, 92, 17, 'u'); p.hline(ox + 2, oy + 15, 92, 'L')
    p.rect(ox + 1, oy + 34, 94, 24, 'q'); p.rect(ox + 2, oy + 34, 92, 22, 'u'); p.hline(ox + 2, oy + 34, 92, 'q')
    for x in (6, 66):
        p.rect(ox + x, oy + 38, 24, 16, 'q'); p.rect(ox + x + 1, oy + 39, 22, 14, 'L'); p.hline(ox + x + 1, oy + 39, 22, 'T')
        p.rect(ox + x + 9, oy + 45, 6, 2, 'G')
    p.hline(ox + 1, oy + 58, 94, 'k')
    # green blotter, lamp, papers, a framed photo
    p.rect(ox + 30, oy + 17, 36, 13, 'P'); p.rect(ox + 31, oy + 18, 34, 11, 'o')
    p.rect(ox + 36, oy + 19, 14, 9, 'W'); p.hline(ox + 38, oy + 21, 10, 'a'); p.hline(ox + 38, oy + 24, 8, 'a')
    p.rect(ox + 8, oy + 2, 14, 6, 'o'); p.hline(ox + 8, oy + 2, 14, 'g'); p.rect(ox + 14, oy + 8, 2, 10, 'G'); p.rect(ox + 10, oy + 17, 10, 3, 'G')
    p.rect(ox + 74, oy + 8, 12, 12, 'G'); p.rect(ox + 76, oy + 10, 8, 8, 'y'); p.rect(ox + 78, oy + 13, 4, 5, 'o')
    p.rect(ox + 54, oy + 22, 3, 8, 'R'); p.rect(ox + 58, oy + 24, 3, 6, 'n')

def books(p, ox, oy):
    clear(p, ox, oy, 72, 78)
    p.rect(ox + 2, oy + 1, 68, 76, 'q'); p.rect(ox + 3, oy + 2, 66, 4, 'L'); p.hline(ox + 3, oy + 2, 66, 'T')
    p.rect(ox + 4, oy + 6, 64, 66, 'k')
    cols = 'RnoGxiyrPu'
    for s in range(3):
        base = oy + 6 + s * 22 + 19
        x = ox + 5; j = 0
        while x < ox + 66:
            w = 4 + (j * 7 + s * 3) % 3; h = 13 + (j * 5 + s) % 5
            if x + w > ox + 67: break
            k = cols[(j * 3 + s * 7) % len(cols)]
            if (j + s) % 7 == 5:
                p.rect(x, base - h + 2, h - 2, w, k)
                x += h - 1
            else:
                p.rect(x, base - h, w, h, k); p.vline(x, base - h, h, 'k'); p.hline(x + 1, base - h + 3, w - 1, 'G' if k != 'G' else 'l')
                x += w
            j += 1
        p.rect(ox + 3, base, 66, 3, 'L'); p.hline(ox + 3, base, 66, 'T'); p.hline(ox + 3, base + 2, 66, 'u')
    p.rect(ox + 4, oy + 72, 64, 4, 'L'); p.hline(ox + 2, oy + 77, 68, 'k')

def globe(p, ox, oy):
    clear(p, ox, oy, 24, 42)
    for (x, y) in ellipse(11.5, 11, 10, 10): p.px(ox + x, oy + y, 'y')
    for (x, y) in ellipse(9, 8, 4, 5): p.px(ox + x, oy + y, 'o')
    for (x, y) in ellipse(16, 15, 3.5, 3): p.px(ox + x, oy + y, 'o')
    for (x, y) in ellipse(7, 5, 2, 1.5): p.px(ox + x, oy + y, 'c')
    for y in range(0, 24):
        a = math.acos(max(-1, min(1, (y - 11) / 11)))
        p.px(ox + 11 + int(11.5 * math.sin(a)), oy + y, 'G')
    p.rect(ox + 10, oy + 22, 4, 12, 'u'); p.vline(ox + 11, oy + 22, 12, 'L')
    for (x, y) in ellipse(11.5, 37, 9, 3): p.px(ox + x, oy + y, 'u')
    p.hline(ox + 4, oy + 36, 16, 'L'); p.hline(ox + 3, oy + 41, 18, 'k')

# ------------------------------------------------------------------ campus

def building(p, ox, oy, W, H, wall, trim, roof, door_at, windows, sign, glass=False):
    """A building front seen from the farm angle: roof, then its face, door at the foot."""
    clear(p, ox, oy, W, H)
    rh = 36
    # roof: rows of tiles
    p.rect(ox, oy + 6, W, rh, roof[0])
    for y in range(oy + 6, oy + 6 + rh, 6):
        p.hline(ox, y, W, roof[1])
        for x in range(ox + ((y // 6) % 2) * 6, ox + W, 12): p.vline(x, y, 6, roof[1])
        p.hline(ox, y + 1, W, roof[2])
    p.hline(ox, oy + 6, W, 'k'); p.hline(ox, oy + 6 + rh - 1, W, roof[1])
    if glass:
        for y in range(oy + 8, oy + 6 + rh - 2, 6):
            p.hline(ox + 2, y + 2, W - 4, 'c')
    # chimney / vent
    p.rect(ox + W - 30, oy, 12, 12, trim[1]); p.rect(ox + W - 29, oy + 1, 10, 3, trim[0])
    fy = oy + 6 + rh
    fh = H - rh - 6
    p.rect(ox, fy, W, fh, wall[1]); p.rect(ox + 2, fy, W - 4, fh - 2, wall[0])
    p.hline(ox + 2, fy, W - 4, trim[1]); p.hline(ox + 2, fy + 1, W - 4, trim[0])
    for x in range(ox + 6, ox + W - 6, 8):
        p.vline(x, fy + 4, fh - 8, wall[1]) if not glass else None
    for wx in windows:
        x0, y0 = ox + wx, fy + 10
        p.rect(x0, y0, 22, 22, trim[1]); p.rect(x0 + 2, y0 + 2, 18, 18, 'c' if not glass else 'g')
        p.rect(x0 + 2, y0 + 11, 18, 9, 'y' if not glass else 'o'); p.vline(x0 + 10, y0 + 2, 18, trim[1]); p.hline(x0 + 2, y0 + 10, 18, trim[1])
        p.px(x0 + 3, y0 + 3, 'W'); p.px(x0 + 4, y0 + 3, 'W'); p.px(x0 + 3, y0 + 4, 'W')
        p.rect(x0 - 2, y0 + 22, 26, 3, trim[0]); p.hline(x0 - 2, y0 + 24, 26, trim[1])
    dx, dw = ox + door_at, 36
    p.rect(dx - 3, fy + 4, dw + 6, fh - 4, trim[1]); p.rect(dx, fy + 7, dw, fh - 7, 'u')
    p.rect(dx + 2, fy + 9, dw // 2 - 3, fh - 11, 'L'); p.rect(dx + dw // 2 + 1, fy + 9, dw // 2 - 3, fh - 11, 'L')
    p.rect(dx + 4, fy + 12, dw // 2 - 7, 10, 'l'); p.rect(dx + dw // 2 + 3, fy + 12, dw // 2 - 7, 10, 'l')
    p.rect(dx + dw // 2 - 4, fy + 28, 2, 4, 'G'); p.rect(dx + dw // 2 + 2, fy + 28, 2, 4, 'G')
    # sign over the door
    sx = dx + dw // 2 - len(sign) * 3 - 3
    p.rect(sx, fy - 4, len(sign) * 6 + 6, 9, 'u'); p.rect(sx + 1, fy - 3, len(sign) * 6 + 4, 7, sign_colour(sign))
    for i in range(len(sign)): p.rect(sx + 4 + i * 6, fy - 1, 3, 3, 'u')
    p.hline(ox, oy + H - 1, W, 'k')

def sign_colour(s): return 'G'

def labhouse(p, ox, oy):
    building(p, ox, oy, 240, 144, ('S', 'T'), ('a', 'm'), ('r', 'i', 'O'), 102, (12, 48, 168, 204), 'LAB')

def library(p, ox, oy):
    building(p, ox, oy, 192, 132, ('e', 'r'), ('S', 'T'), ('s', 'p', 't'), 78, (12, 42, 126, 156), 'BOOKS')

def greenhouse(p, ox, oy):
    building(p, ox, oy, 192, 120, ('W', 'a'), ('a', 'm'), ('c', 'y', 'W'), 78, (12, 42, 126, 156), 'PLANTS', glass=True)

def tree(p, ox, oy):
    clear(p, ox, oy, 48, 72)
    p.rect(ox + 20, oy + 46, 8, 24, 'q'); p.rect(ox + 21, oy + 46, 6, 23, 'u'); p.vline(ox + 22, oy + 48, 20, 'L')
    p.hline(ox + 16, oy + 70, 16, 'q')
    blobs = [(24, 14, 13), (12, 26, 11), (36, 26, 11), (24, 34, 13), (14, 40, 8), (34, 40, 8)]
    pts = set()
    for (cx, cy, r) in blobs: pts |= ellipse(cx, cy, r, r * 0.92)
    p.mask(pts, ox, oy, 'o', 'b')
    for (cx, cy, r) in blobs:
        for (x, y) in ellipse(cx - r * 0.3, cy - r * 0.35, r * 0.5, r * 0.4):
            if (x, y) in pts: p.px(ox + x, oy + y, 'g')
        for (x, y) in ellipse(cx + r * 0.35, cy + r * 0.45, r * 0.4, r * 0.3):
            if all(n in pts for n in ((x + 1, y), (x, y + 1), (x - 1, y))): p.px(ox + x, oy + y, 'P')
    for (x, y) in ((18, 10), (30, 20), (14, 30)): p.px(ox + x, oy + y, 'l')

def parkbench(p, ox, oy):
    clear(p, ox, oy, 48, 36)
    for y in (2, 8): p.rect(ox + 2, oy + y, 44, 5, 'u'); p.rect(ox + 3, oy + y + 1, 42, 3, 'L'); p.hline(ox + 3, oy + y + 1, 42, 'T')
    p.rect(ox + 1, oy + 16, 46, 6, 'u'); p.rect(ox + 2, oy + 17, 44, 3, 'T'); p.hline(ox + 2, oy + 17, 44, 'f')
    for x in (4, 40): p.rect(ox + x, oy + 2, 4, 32, 'p'); p.vline(ox + x + 1, oy + 3, 30, 't')
    p.hline(ox + 2, oy + 35, 44, 'k')

def lamppost(p, ox, oy):
    clear(p, ox, oy, 18, 60)
    p.rect(ox + 3, oy + 2, 12, 12, 'p'); p.rect(ox + 5, oy + 4, 8, 8, 'l'); p.rect(ox + 6, oy + 5, 3, 3, 'W')
    p.rect(ox + 2, oy + 0, 14, 3, 'p'); p.rect(ox + 7, oy + 14, 4, 42, 'p'); p.vline(ox + 8, oy + 14, 40, 't')
    p.rect(ox + 4, oy + 55, 10, 4, 'p'); p.hline(ox + 3, oy + 59, 12, 'k')

def signpost(p, ox, oy):
    clear(p, ox, oy, 36, 42)
    p.rect(ox + 16, oy + 10, 4, 31, 'u'); p.vline(ox + 17, oy + 10, 30, 'L')
    p.rect(ox + 2, oy + 2, 30, 10, 'u'); p.rect(ox + 3, oy + 3, 28, 8, 'T'); p.hline(ox + 3, oy + 3, 28, 'f')
    p.px(ox + 33, oy + 6, 'u'); p.px(ox + 34, oy + 7, 'u'); p.px(ox + 33, oy + 8, 'u')
    for x in range(6, 28, 5): p.hline(ox + x, oy + 7, 3, 'u')
    p.rect(ox + 6, oy + 16, 26, 9, 'u'); p.rect(ox + 7, oy + 17, 24, 7, 'S'); p.px(ox + 4, oy + 20, 'u'); p.px(ox + 5, oy + 19, 'u'); p.px(ox + 5, oy + 21, 'u')
    for x in range(10, 28, 5): p.hline(ox + x, oy + 20, 3, 'u')
    p.hline(ox + 12, oy + 41, 12, 'k')

NEW = [
    ('door', 48, 72, lambda p, x, y: door(p, x, y, False)),
    ('doorshut', 48, 72, lambda p, x, y: door(p, x, y, True)),
    ('plaque', 24, 24, plaque), ('freezer', 48, 66, freezer), ('chalkboard', 96, 51, chalkboard),
    ('desk', 36, 42, desk), ('lectern', 30, 48, lectern),
    ('culturetank', 48, 66, culturetank),
    ('culturetank2', 48, 66, lambda p, x, y: culturetank(p, x, y, 'c', 'n')),
    ('culturetank3', 48, 66, lambda p, x, y: culturetank(p, x, y, 'z', 'x')),
    ('bigdesk', 96, 60, bigdesk), ('books', 72, 78, books), ('globe', 24, 42, globe),
    ('tree', 48, 72, tree), ('parkbench', 48, 36, parkbench), ('lamppost', 18, 60, lamppost), ('signpost', 36, 42, signpost),
    ('labhouse', 240, 144, labhouse), ('library', 192, 132, library), ('greenhouse', 192, 120, greenhouse),
]

def props(img, atlas, y0):
    """Shelf-pack the new sprites from art row y0; atlas entries in 16px room units."""
    import v3d
    p = HPen(img)
    x, y, rowh = 0, y0, 0
    for name, w, h, fn in NEW + v3d.ITEMS:
        assert w % 3 == 0 and h % 3 == 0, name
        if x + w > img.width: x, y, rowh = 0, y + rowh, 0
        fn(p, x, y)
        atlas[name] = [x * 2 // 3, y * 2 // 3, w * 2 // 3, h * 2 // 3]
        x += w; rowh = max(rowh, h)
        x += (3 - x % 3) % 3
    return y + rowh
