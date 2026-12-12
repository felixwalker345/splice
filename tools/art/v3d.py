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


# ---- campus upgrades paid for by grants (js/grants.js), and the common-room kettle

def kettle(p, ox, oy):
    clear(p, ox, oy, 24, 30)
    side_table(p, ox, oy, 14)
    p.rect(ox + 7, oy + 6, 10, 8, 't'); p.rect(ox + 8, oy + 6, 8, 7, 'a'); p.vline(ox + 8, oy + 7, 5, 'W')
    p.hline(ox + 9, oy + 4, 6, 's'); p.rect(ox + 10, oy + 3, 4, 1, 'k')
    p.rect(ox + 17, oy + 7, 2, 5, 's'); p.px(ox + 5, oy + 7, 't'); p.px(ox + 6, oy + 8, 't')
    p.px(ox + 13, oy + 9, 'R'); p.px(ox + 5, oy + 3, 'a'); p.px(ox + 4, oy + 1, 'a')

def fountain(p, ox, oy):
    clear(p, ox, oy, 72, 60)
    for (x, y) in ellipse(35.5, 44, 34, 14): p.px(ox + x, oy + y, 't')
    for (x, y) in ellipse(35.5, 43, 32, 12.5): p.px(ox + x, oy + y, 'a')
    for (x, y) in ellipse(35.5, 44, 28, 9.5): p.px(ox + x, oy + y, 'n')
    for (x, y) in ellipse(35.5, 45, 26, 8): p.px(ox + x, oy + y, 'y')
    for x in range(14, 58, 7): p.hline(ox + x, oy + 44 + (x % 3), 3, 'c')
    p.hline(ox + 4, oy + 55, 64, 'm'); p.hline(ox + 6, oy + 57, 60, 's')
    p.rect(ox + 32, oy + 14, 8, 30, 'm'); p.rect(ox + 33, oy + 14, 3, 30, 'a'); p.vline(ox + 39, oy + 14, 30, 't')
    for (x, y) in ellipse(35.5, 15, 12, 4): p.px(ox + x, oy + y, 't')
    for (x, y) in ellipse(35.5, 14, 11, 3): p.px(ox + x, oy + y, 'a')
    for (x, y) in ellipse(35.5, 14, 8, 2): p.px(ox + x, oy + y, 'y')
    # the spray, catching the light
    for i, (x, y) in enumerate([(35, 2), (36, 4), (31, 5), (40, 5), (28, 8), (43, 8), (26, 12), (45, 12), (24, 18), (47, 18), (23, 26), (48, 26)]):
        p.px(ox + x, oy + y, 'c' if i % 3 else 'W'); p.px(ox + x, oy + y + 1, 'y')
    p.vline(ox + 35, oy + 4, 9, 'c'); p.vline(ox + 36, oy + 6, 7, 'W')

def market(p, ox, oy):
    clear(p, ox, oy, 72, 60)
    # striped awning
    for j in range(12):
        p.hline(ox + 3 - j // 4, oy + 4 + j, 66 + 2 * (j // 4), 'k')
        for x in range(4 - j // 4, 68 + j // 4, 12):
            p.hline(ox + x, oy + 4 + j, min(6, 68 + j // 4 - x), 'R' if j < 10 else 'i')
            p.hline(ox + x + 6, oy + 4 + j, min(6, max(0, 68 + j // 4 - x - 6)), 'S' if j < 10 else 'T')
    for x in range(1, 71, 6):
        for (a, b) in ellipse(2.5, 1.5, 3, 2): p.px(ox + x + a, oy + 16 + b, 'R' if (x // 6) % 2 == 0 else 'S')
    for x in (4, 66): p.rect(ox + x, oy + 16, 2, 40, 'u')
    # trestle with crates of produce
    p.rect(ox + 2, oy + 36, 68, 6, 'L'); p.hline(ox + 2, oy + 36, 68, 'T'); p.hline(ox + 2, oy + 41, 68, 'u')
    for x, k, d in ((6, 'g', 'o'), (20, 'R', 'i'), (34, 'O', 'r'), (48, 'l', 'G')):
        p.rect(ox + x, oy + 28, 13, 8, 'u'); p.rect(ox + x + 1, oy + 29, 11, 6, 'e')
        for i in range(5): p.rect(ox + x + 1 + i * 2, oy + 25 + (i % 2), 3, 3, k); p.px(ox + x + 2 + i * 2, oy + 25 + (i % 2), d)
    p.rect(ox + 62, oy + 22, 6, 14, 'S'); p.hline(ox + 63, oy + 26, 4, 'k'); p.hline(ox + 63, oy + 29, 3, 'k')
    for x in (8, 60): p.rect(ox + x, oy + 42, 2, 14, 'u')
    p.hline(ox + 6, oy + 56, 60, 'k')

def dome(p, ox, oy):
    clear(p, ox, oy, 48, 42)
    p.rect(ox + 6, oy + 26, 36, 14, 'S'); p.rect(ox + 6, oy + 26, 36, 2, 'T'); p.hline(ox + 6, oy + 39, 36, 'u')
    for x in range(9, 40, 6): p.rect(ox + x, oy + 30, 3, 6, 'n'); p.px(ox + x, oy + 30, 'y')
    for (x, y) in ellipse(23.5, 26, 17, 17):
        if y <= 26: p.px(ox + x, oy + y, 't')
    for (x, y) in ellipse(23.5, 26, 15.5, 15.5):
        if y <= 25: p.px(ox + x, oy + y, 'a' if x < 20 else 'm')
    for (x, y) in ellipse(23.5, 26, 15.5, 15.5):
        if y <= 25 and (x - 6) % 7 == 0: p.px(ox + x, oy + y, 't')
    p.rect(ox + 22, oy + 9, 5, 17, 'k'); p.rect(ox + 23, oy + 10, 3, 15, 'b'); p.px(ox + 24, oy + 13, 'W')
    # the telescope poking out
    for i in range(9): p.rect(ox + 27 + i, oy + 9 - i // 2, 2, 3, 's'); p.px(ox + 27 + i, oy + 9 - i // 2, 'm')
    p.rect(ox + 36, oy + 2, 3, 4, 'G')

def shed(p, ox, oy):
    clear(p, ox, oy, 72, 60)
    # pitched felt roof
    for j in range(16):
        w = 20 + j * 3; x0 = ox + 36 - w // 2
        p.hline(x0, oy + 2 + j, w, 's' if j % 3 else 'p')
    p.hline(ox + 9, oy + 18, 54, 'k')
    # plank walls
    p.rect(ox + 10, oy + 19, 52, 36, 'L')
    for x in range(12, 62, 5): p.vline(ox + x, oy + 19, 36, 'u')
    p.hline(ox + 10, oy + 19, 52, 'r')
    # door with a padlock hasp, and a little window
    p.rect(ox + 28, oy + 28, 16, 27, 'u'); p.rect(ox + 29, oy + 29, 14, 26, 'e')
    for x in (33, 38): p.vline(ox + x, oy + 29, 26, 'u')
    p.rect(ox + 40, oy + 40, 3, 4, 'G'); p.px(ox + 41, oy + 42, 'k')
    p.rect(ox + 14, oy + 26, 10, 8, 'k'); p.rect(ox + 15, oy + 27, 8, 6, 'b'); p.px(ox + 16, oy + 28, 'a')
    # a rake leaning on the wall, and a nail with a hook
    for j in range(30): p.px(ox + 52 + j // 6, oy + 24 + j, 'T')
    p.hline(ox + 54, oy + 54, 6, 'm')
    p.hline(ox + 8, oy + 55, 56, 'k')

def note(p, ox, oy):
    clear(p, ox, oy, 12, 9)
    p.rect(ox + 1, oy + 1, 10, 7, 'a'); p.rect(ox + 1, oy + 1, 10, 3, 'W')
    p.hline(ox + 1, oy + 4, 10, 'm'); p.hline(ox + 3, oy + 2, 5, 't'); p.hline(ox + 3, oy + 6, 6, 't')
    p.hline(ox + 1, oy + 8, 10, 'k')

def booth(p, ox, oy):
    clear(p, ox, oy, 72, 66)
    # bunting strung between two poles
    for x in (6, 64): p.rect(ox + x, oy + 4, 2, 58, 'u'); p.px(ox + x, oy + 4, 'T')
    for i in range(56):
        x = 8 + i; y = 6 + int(5 * (1 - ((i - 28) / 28) ** 2))
        p.px(ox + x, oy + y, 'k')
        if i % 7 == 2:
            k = 'RlyGgz'[(i // 7) % 6]
            for j in range(5): p.hline(ox + x - 2 + j // 2, oy + y + 1 + j, 5 - j, k)
    # the banner over the table
    p.rect(ox + 12, oy + 20, 48, 12, 'n'); p.rect(ox + 13, oy + 21, 46, 10, 'y'); p.hline(ox + 13, oy + 21, 46, 'c')
    for x in range(17, 56, 6): p.rect(ox + x, oy + 24, 3, 4, 'W')
    # the table, a cloth, and things on show
    p.rect(ox + 8, oy + 42, 56, 6, 'a'); p.hline(ox + 8, oy + 42, 56, 'W'); p.rect(ox + 8, oy + 48, 56, 10, 'R')
    for x in range(10, 62, 8): p.vline(ox + x, oy + 48, 10, 'i')
    p.rect(ox + 14, oy + 34, 8, 8, 'b'); p.rect(ox + 15, oy + 35, 6, 6, 'g'); p.px(ox + 16, oy + 36, 'l')
    p.rect(ox + 30, oy + 32, 12, 10, 'S'); p.hline(ox + 32, oy + 35, 8, 't'); p.hline(ox + 32, oy + 38, 6, 't')
    p.rect(ox + 48, oy + 36, 4, 6, 'c'); p.rect(ox + 53, oy + 34, 4, 8, 'z'); p.px(ox + 49, oy + 37, 'W')
    p.hline(ox + 6, oy + 59, 60, 'k')

ITEMS = [
    ('deco-poster-palette', 24, 42, poster_palette), ('deco-poster-cell', 24, 42, poster_cell),
    ('deco-poster-creature', 24, 42, poster_creature), ('deco-plant-spider', 24, 30, plant_spider),
    ('deco-plant-cactus', 24, 30, plant_cactus), ('deco-mug', 24, 30, mug), ('deco-lamp-desk', 24, 36, lamp_desk),
    ('deco-lamp-lava', 18, 36, lamp_lava), ('deco-meteorite', 24, 36, meteorite), ('deco-trophy-wall', 48, 48, trophy_wall),
    ('deco-lamp-neon', 48, 18, lamp_neon), ('deco-photo-ode', 24, 30, photo_ode), ('deco-rug', 72, 48, rug),
    ('kettle', 24, 30, kettle), ('fountain', 72, 60, fountain), ('market', 72, 60, market), ('dome', 48, 42, dome), ('shed', 72, 60, shed), ('note', 12, 9, note), ('booth', 72, 66, booth),
]
