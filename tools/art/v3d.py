"""
Decorations from the shop, drawn for the walk-around rooms at 24px tiles
(docs/art-style.md). Each is 'deco-' + the shop item's id in js/coins.js;
js/decor.js says how big each one is and whether it hangs, stands or lies flat.
"""
from v3 import ellipse, clear

def frame(p, x, y, w, h, edge, mat):
    p.rect(x, y, w, h, edge); p.rect(x + 1, y + 1, w - 2, h - 2, mat); p.hline(x + 1, y + h - 1, w - 1, 'k')

def poster_palette(p, ox, oy):
    clear(p, ox, oy, 24, 42)
    frame(p, ox + 1, oy + 1, 22, 39, 'u', 'S')
    for i, k in enumerate('lGOrRi'):
        p.rect(ox + 4, oy + 5 + i * 5, 16, 4, k); p.hline(ox + 4, oy + 5 + i * 5, 16, 'W' if i < 2 else 'l')
    p.hline(ox + 5, oy + 35, 12, 'u')

def poster_cell(p, ox, oy):
    clear(p, ox, oy, 24, 42)
    frame(p, ox + 1, oy + 1, 22, 39, 'p', 'b')
    for (x, y) in ellipse(11.5, 19, 8, 13): p.px(ox + x, oy + y, 'o')
    for (x, y) in ellipse(11.5, 19, 6.5, 11.5): p.px(ox + x, oy + y, 'P')
    for (x, y) in ellipse(11, 16, 3, 3): p.px(ox + x, oy + y, 'g')
    p.dots([(ox + 9, oy + 24), (ox + 14, oy + 26), (ox + 13, oy + 11), (ox + 8, oy + 20)], 'l')
    p.hline(ox + 5, oy + 35, 14, 'c')

def poster_creature(p, ox, oy):
    clear(p, ox, oy, 24, 42)
    frame(p, ox + 1, oy + 1, 22, 39, 'u', 'n')
    for (x, y) in ellipse(11.5, 20, 7, 6): p.px(ox + x, oy + y, 'g')
    for (x, y) in ellipse(10, 18, 3, 2): p.px(ox + x, oy + y, 'l')
    p.px(ox + 14, oy + 18, 'k'); p.px(ox + 9, oy + 26, 'g'); p.px(ox + 15, oy + 26, 'g')
    p.hline(ox + 5, oy + 6, 14, 'l'); p.hline(ox + 6, oy + 34, 12, 'W')

def plant_spider(p, ox, oy):
    clear(p, ox, oy, 24, 30)
    for i in range(9):
        x = 2 + i * 2.5
        for j in range(8 - abs(i - 4)):
            p.px(ox + int(x + (i - 4) * j * 0.3), oy + 14 - j, 'g' if j % 2 else 'o')
    p.hline(ox + 4, oy + 15, 16, 'P')
    for j in range(13):
        w = 12 - j // 4; x0 = ox + 12 - w // 2
        p.hline(x0, oy + 16 + j, w, 'S'); p.px(x0, oy + 16 + j, 'T'); p.px(x0 + w - 1, oy + 16 + j, 'f')
    p.hline(ox + 6, oy + 29, 12, 'k')

def plant_cactus(p, ox, oy):
    clear(p, ox, oy, 24, 30)
    p.rect(ox + 9, oy + 2, 6, 16, 'P'); p.rect(ox + 10, oy + 2, 3, 15, 'o'); p.vline(ox + 10, oy + 3, 13, 'g')
    p.rect(ox + 4, oy + 8, 4, 6, 'P'); p.rect(ox + 5, oy + 8, 2, 5, 'o'); p.rect(ox + 6, oy + 12, 3, 2, 'P')
    p.rect(ox + 16, oy + 5, 4, 6, 'P'); p.rect(ox + 17, oy + 5, 2, 5, 'o'); p.rect(ox + 15, oy + 9, 2, 2, 'P')
    p.px(ox + 12, oy + 1, 'C'); p.px(ox + 11, oy + 1, 'z')
    for j in range(11):
        w = 14 - j // 4; x0 = ox + 12 - w // 2
        p.hline(x0, oy + 18 + j, w, 'e'); p.px(x0, oy + 18 + j, 'r'); p.px(x0 + w - 1, oy + 18 + j, 'r')
    p.hline(ox + 5, oy + 18, 14, 'r'); p.hline(ox + 6, oy + 29, 12, 'k')

def side_table(p, ox, oy, top):
    p.rect(ox + 2, oy + top, 20, 5, 'u'); p.hline(ox + 3, oy + top, 18, 'T')
    for x in (4, 18): p.rect(ox + x, oy + top + 5, 2, 30 - top - 6, 'u')
    p.hline(ox + 3, oy + 29, 18, 'k')

def mug(p, ox, oy):
    clear(p, ox, oy, 24, 30)
    side_table(p, ox, oy, 14)
    p.rect(ox + 8, oy + 6, 8, 8, 'i'); p.rect(ox + 9, oy + 6, 6, 7, 'R'); p.hline(ox + 9, oy + 6, 6, 'u')
    p.rect(ox + 16, oy + 8, 2, 4, 'i'); p.px(ox + 13, oy + 7, 'W'); p.px(ox + 11, oy + 3, 'a'); p.px(ox + 12, oy + 1, 'a')

def lamp_desk(p, ox, oy):
    clear(p, ox, oy, 24, 36)
    side_table(p, ox, oy + 6, 14)
    for j in range(6):
        w = 8 + j; x0 = ox + 12 - w // 2
        p.hline(x0, oy + 4 + j, w, 'l'); p.px(x0, oy + 4 + j, 'G'); p.px(x0 + w - 1, oy + 4 + j, 'O')
    p.rect(ox + 11, oy + 10, 2, 8, 'u'); p.rect(ox + 8, oy + 18, 8, 2, 'u')

def lamp_lava(p, ox, oy):
    clear(p, ox, oy, 18, 36)
    side_table(p, ox - 3, oy + 6, 14)
    p.rect(ox + 6, oy + 2, 6, 2, 'p')
    for j in range(14):
        w = 4 + (j // 4); x0 = ox + 9 - w // 2
        p.hline(x0, oy + 4 + j, w, 'R'); p.px(x0, oy + 4 + j, 'i')
    p.rect(ox + 7, oy + 7, 3, 3, 'l'); p.rect(ox + 8, oy + 13, 3, 2, 'O')
    p.rect(ox + 5, oy + 18, 8, 2, 'p')

def meteorite(p, ox, oy):
    clear(p, ox, oy, 24, 36)
    p.rect(ox + 5, oy + 14, 14, 21, 'q'); p.rect(ox + 6, oy + 14, 12, 20, 'S'); p.vline(ox + 6, oy + 14, 20, 'W'); p.hline(ox + 4, oy + 13, 16, 'T')
    for (x, y) in ellipse(11.5, 9, 6, 4.5): p.px(ox + x, oy + y, 's')
    for (x, y) in ellipse(10, 7.5, 3, 2): p.px(ox + x, oy + y, 't')
    p.dots([(ox + 13, oy + 10), (ox + 9, oy + 11), (ox + 15, oy + 8)], 'c')
    p.hline(ox + 4, oy + 35, 16, 'k')

def trophy_wall(p, ox, oy):
    clear(p, ox, oy, 48, 48)
    frame(p, ox + 1, oy + 1, 46, 45, 'q', 'u')
    p.rect(ox + 4, oy + 4, 40, 38, 'b')
    for s in (22, 40): p.rect(ox + 4, oy + s, 40, 2, 'L')
    for (x, k) in ((8, 'G'), (20, 'a'), (32, 'r')):
        p.rect(ox + x, oy + 10, 8, 6, k); p.rect(ox + x + 3, oy + 16, 2, 4, k); p.rect(ox + x + 1, oy + 20, 6, 2, k); p.px(ox + x + 1, oy + 11, 'W')
    for (x, k) in ((9, 'y'), (22, 'g'), (34, 'z')):
        for (a, b) in ellipse(3, 3, 3.5, 3.5): p.px(ox + x + a, oy + 30 + b, k)
        p.vline(ox + x + 3, oy + 34, 6, 'R')
    p.vline(ox + 5, oy + 5, 36, 'n')

def lamp_neon(p, ox, oy):
    clear(p, ox, oy, 48, 18)
    p.rect(ox + 2, oy + 3, 44, 12, 'q')
    pts = [(6, 9), (10, 6), (14, 12), (18, 6), (22, 12), (26, 6), (30, 12), (34, 6), (38, 12), (42, 9)]
    for (a, b) in zip(pts, pts[1:]):
        n = max(abs(b[0] - a[0]), abs(b[1] - a[1]))
        for i in range(n + 1):
            p.px(ox + a[0] + (b[0] - a[0]) * i // n, oy + a[1] + (b[1] - a[1]) * i // n, 'z')
    for (x, y) in pts: p.px(ox + x, oy + y, 'C')
    p.hline(ox + 2, oy + 15, 44, 'k')

def photo_ode(p, ox, oy):
    clear(p, ox, oy, 24, 30)
    frame(p, ox + 1, oy + 1, 22, 27, 'G', 'W')
    p.rect(ox + 4, oy + 4, 16, 16, 'y')
    for (x, y) in ellipse(11.5, 10, 3.5, 3.5): p.px(ox + x, oy + y, 'h')
    p.rect(ox + 7, oy + 14, 10, 6, 'a'); p.hline(ox + 9, oy + 7, 6, 'm')
    p.hline(ox + 5, oy + 23, 12, 'n'); p.px(ox + 17, oy + 22, 'n')

def rug(p, ox, oy):
    clear(p, ox, oy, 72, 48)
    for x in range(1, 71, 3): p.vline(ox + x, oy, 2, 'S'); p.vline(ox + x, oy + 46, 2, 'S')
    p.rect(ox, oy + 2, 72, 44, 'x'); p.rect(ox + 2, oy + 4, 68, 40, 'z')
    for y in range(oy + 8, oy + 42, 6): p.hline(ox + 4, y, 64, 'x')
    for x in range(ox + 8, ox + 66, 10): p.vline(x, oy + 6, 36, 'C')
    p.rect(ox + 28, oy + 18, 16, 12, 'l'); p.rect(ox + 30, oy + 20, 12, 8, 'G')
    p.hline(ox, oy + 45, 72, 'q')

ITEMS = [
    ('deco-poster-palette', 24, 42, poster_palette), ('deco-poster-cell', 24, 42, poster_cell),
    ('deco-poster-creature', 24, 42, poster_creature), ('deco-plant-spider', 24, 30, plant_spider),
    ('deco-plant-cactus', 24, 30, plant_cactus), ('deco-mug', 24, 30, mug), ('deco-lamp-desk', 24, 36, lamp_desk),
    ('deco-lamp-lava', 18, 36, lamp_lava), ('deco-meteorite', 24, 36, meteorite), ('deco-trophy-wall', 48, 48, trophy_wall),
    ('deco-lamp-neon', 48, 18, lamp_neon), ('deco-photo-ode', 24, 30, photo_ode), ('deco-rug', 72, 48, rug),
]
