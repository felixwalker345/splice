"""
Lab props in the top-down view: you see each one's top and its front. Drawn by hand.
Run: python3 tools/art/props.py   (writes assets/world/props.png and props.json)

The glowing bits (screens, jars, the incubator window) are drawn at full brightness;
js/world-view.js adds the light around them, so keep glow colours to the reporter
ramps: cyan, green, lemon, orchid.
"""
import json
from draw import Pen

def wood_top(p, x, y, w, h):
    p.rect(x, y, w, h, 'T')
    for j in range(y + 2, y + h, 4):
        for i in range(x + (j % 7), x + w - 2, 9): p.hline(i, j, 3, 'L')
    p.hline(x, y, w, 'S')

def bench(p, ox, oy):
    W, H = 96, 44
    top = 12                       # tabletop starts here; above it things stand up
    p.rect(ox, oy + top - 1, W, 1, 'k')
    p.rect(ox + 1, oy + top, W - 2, 18, 's')
    p.hline(ox + 1, oy + top, W - 2, 't')
    for i in range(0, W - 2, 5):
        p.px(ox + 1 + i, oy + top + 3 + (i * 7) % 13, 'p'); p.px(ox + 3 + i, oy + top + 2 + (i * 5) % 14, 't')
    p.vline(ox, oy + top, 18, 'k'); p.vline(ox + W - 1, oy + top, 18, 'k')
    # front edge and cupboard face
    p.rect(ox, oy + top + 18, W, 3, 'u'); p.hline(ox, oy + top + 18, W, 'L'); p.hline(ox, oy + top + 20, W, 'q')
    p.rect(ox + 1, oy + top + 21, W - 2, 10, 'L')
    p.vline(ox, oy + top + 18, 14, 'k'); p.vline(ox + W - 1, oy + top + 18, 14, 'k'); p.hline(ox, oy + H - 1, W, 'k')
    for dx in (2, 34, 66):
        p.box(ox + dx, oy + top + 22, 28, 8, 'L', 'u')
        p.hline(ox + dx + 1, oy + top + 23, 26, 'T')
        p.rect(ox + dx + 12, oy + top + 25, 4, 2, 'S'); p.hline(ox + dx + 12, oy + top + 26, 4, 'f')
    # the computer: a monitor with a circuit glowing on it
    mx, my = ox + 36, oy
    p.box(mx, my, 26, 18, 'b')
    p.rect(mx + 2, my + 2, 22, 13, 'n')
    p.hline(mx + 3, my + 8, 20, 'c')
    for (bx, k) in ((4, 'g'), (9, 'G'), (14, 'c'), (19, 'z')):
        p.rect(mx + bx, my + 6, 3, 5, k); p.px(mx + bx + 1, my + 7, 'W')
    p.dots([(mx + 4, my + 3), (mx + 5, my + 3), (mx + 6, my + 3)], 'y')
    p.hline(mx + 1, my + 16, 24, 's'); p.rect(mx + 11, my + 18, 4, 3, 't'); p.rect(mx + 8, my + 20, 10, 2, 's')
    p.hline(mx + 8, my + 22, 10, 'k')
    # keyboard
    p.box(mx + 4, oy + top + 9, 18, 5, 'm'); p.hline(mx + 5, oy + top + 10, 16, 'a')
    for i in range(6, 21, 3): p.px(mx + i, oy + top + 11, 't')
    # test tube rack, left
    rx, ry = ox + 8, oy + top - 4
    for i, k in enumerate(('g', 'c', 'G', 'z', 'R')):
        p.vline(rx + 2 + i * 4, ry, 9, 'k'); p.vline(rx + 3 + i * 4, ry, 9, 'a')
        p.rect(rx + 2 + i * 4, ry + 4, 2, 5, k); p.px(rx + 3 + i * 4, ry + 4, 'W')
    p.box(rx, ry + 8, 22, 5, 't'); p.hline(rx + 1, ry + 9, 20, 'm')
    # a flask, a notebook and a pen, right
    fx, fy = ox + 72, oy + top - 8
    p.rect(fx + 4, fy, 4, 5, 'k'); p.rect(fx + 5, fy, 2, 5, 'a')
    p.grid(fx, fy + 5, [
        "...kaak...",
        "..kaggak..",
        ".kgggglk..",
        "kgggggglk.",
        "kgggggggk.",
        ".kkkkkkk..",
    ])
    p.box(ox + 80, oy + top + 6, 13, 10, 'W'); p.vline(ox + 86, oy + top + 7, 8, 'a')
    for j in (9, 11, 13): p.hline(ox + 82, oy + top + j, 3, 'm'); p.hline(ox + 88, oy + top + j, 3, 'm')
    p.hline(ox + 74, oy + top + 14, 5, 'R'); p.px(ox + 79, oy + top + 14, 'k')
    return W, H

def scope(p, ox, oy):
    W, H = 32, 44
    # a small metal side table
    p.box(ox, oy + 22, W, 12, 'm'); p.hline(ox + 1, oy + 23, W - 2, 'a')
    p.box(ox, oy + 33, W, 11, 't'); p.hline(ox + 1, oy + 34, W - 2, 'm')
    p.box(ox + 3, oy + 36, 26, 6, 's'); p.rect(ox + 14, oy + 38, 4, 2, 'm')
    # the microscope: a curved arm on a heavy foot, an angled eyepiece, a lit slide
    p.grid(ox + 6, oy + 1, [
        "......kkk.........",
        ".....kaWak........",
        ".....kammk........",
        "......kmtk........",
        ".......ktmk.......",
        "........ktmk......",
        ".....kkkkttk......",
        "....kmmaaWtk......",
        "....ktttttmk......",
        "...kk.kkttmk..kk..",
        "..kmmk.ktmk..kOOk.",
        "..ktmk..kmtk.kOrk.",
        "...kk...kmtk..kk..",
        "......kkkktk......",
        "..kkkkkcccckkkk...",
        "..kttmWcyccmttk...",
        "..kssssssssssk....",
        "........kmmk......",
        ".....kkkkmmkkkk...",
        "....kmmmmmmmmmmk..",
        "....kttttttttttk..",
        ".....kkkkkkkkkk...",
    ])
    # a box of slides
    p.box(ox + 22, oy + 25, 8, 6, 'z'); p.hline(ox + 23, oy + 26, 6, 'C')
    return W, H

def incubator(p, ox, oy):
    W, H = 32, 44
    p.box(ox, oy, W, H, 'a')
    p.hline(ox + 1, oy + 1, W - 2, 'W'); p.vline(ox + W - 2, oy + 1, H - 2, 'm')
    p.rect(ox + 1, oy + 1, W - 2, 6, 'm'); p.hline(ox + 1, oy + 1, W - 2, 'a')     # top seen from above
    p.hline(ox, oy + 7, W, 'k')
    # glass door with a lit petri dish inside
    p.box(ox + 4, oy + 10, 22, 22, 'b')
    p.rect(ox + 5, oy + 11, 20, 20, 'P')
    p.hline(ox + 5, oy + 20, 20, 's'); p.hline(ox + 5, oy + 26, 20, 's')
    p.grid(ox + 8, oy + 13, [
        "..kkkkkkkk....",
        ".kgggggggggk..",
        "kgglggggggggk.",
        ".kkkkkkkkkkk..",
    ])
    p.grid(ox + 10, oy + 21, [".kkkkkk.", "kcccyyck", ".kkkkkk."])
    p.dots([(ox + 6, oy + 12), (ox + 7, oy + 13), (ox + 6, oy + 14)], 'W')
    p.vline(ox + 27, oy + 16, 8, 'k'); p.vline(ox + 28, oy + 16, 8, 't')                # handle
    # control panel
    p.box(ox + 4, oy + 34, 14, 6, 'k'); p.rect(ox + 5, oy + 35, 12, 4, 'b')
    p.dots([(ox + 6, oy + 36), (ox + 8, oy + 36), (ox + 9, oy + 36)], 'g'); p.px(ox + 12, oy + 36, 'R')
    p.px(ox + 22, oy + 36, 'g'); p.px(ox + 24, oy + 36, 'O')
    return W, H

def shelf(p, ox, oy):
    W, H = 48, 52
    p.box(ox, oy, W, H, 'u')
    p.rect(ox + 2, oy + 2, W - 4, H - 6, 'q')
    jars = [
        ['g', 'c', 'S', 'G', 'z', 'g'],
        ['c', 'S', 'R', 'g', 'G', 'S'],
        ['z', 'G', 'S', 'c', 'g', 'O'],
    ]
    for row, ks in enumerate(jars):
        sy = oy + 3 + row * 14
        p.rect(ox + 1, sy + 11, W - 2, 3, 'L'); p.hline(ox + 1, sy + 11, W - 2, 'T'); p.hline(ox + 1, sy + 13, W - 2, 'u')
        for i, k in enumerate(ks):
            jx = ox + 3 + i * 7
            if k == 'S':        # a stack of boxes instead of a jar
                p.box(jx, sy + 4, 6, 7, 'f'); p.hline(jx + 1, sy + 5, 4, 'h'); continue
            tall = 8 if (i + row) % 2 else 6
            p.rect(jx + 1, sy + 11 - tall - 1, 4, 1, 'k'); p.rect(jx + 2, sy + 11 - tall - 2, 2, 1, 'm')
            p.box(jx, sy + 11 - tall, 6, tall, k)
            p.vline(jx + 1, sy + 12 - tall, tall - 3, 'W' if k in 'cgl' else 'a')
    p.rect(ox + 1, oy + H - 5, W - 2, 4, 'u'); p.hline(ox, oy + H - 1, W, 'k')
    return W, H

def corkboard(p, ox, oy):
    W, H = 48, 32
    p.box(ox, oy, W, H, 'L')
    p.rect(ox + 2, oy + 2, W - 4, H - 4, 'T')
    for (x, y) in ((5, 4), (17, 9), (31, 5), (40, 12), (9, 18), (26, 21), (37, 24)):
        p.px(ox + x, oy + y, 'L')
    # the level path, pinned
    pts = [(6, 22), (14, 15), (22, 19), (30, 10), (40, 15)]
    for (a, b) in zip(pts, pts[1:]):
        n = max(abs(b[0] - a[0]), abs(b[1] - a[1]))
        for t in range(n + 1):
            p.px(ox + a[0] + (b[0] - a[0]) * t // n, oy + a[1] + (b[1] - a[1]) * t // n, 'R')
    for i, (x, y) in enumerate(pts):
        p.rect(ox + x - 2, oy + y - 2, 5, 5, 'W' if i < 3 else 'a'); p.px(ox + x, oy + y - 2, 'R' if i < 3 else 'k')
    p.box(ox + 3, oy + 3, 9, 7, 'l'); p.hline(ox + 5, oy + 5, 5, 'G'); p.hline(ox + 5, oy + 7, 4, 'G')
    p.hline(ox, oy + H - 1, W, 'k'); p.hline(ox + 1, oy + H - 2, W - 2, 'u')
    return W, H

def clock(p, ox, oy):
    p.grid(ox, oy, [
        "....kkkkkkk.....",
        "..kkaWWWWWakk...",
        ".kaWWWkWWWWWak..",
        ".kWWWWkWWWWWWk..",
        "kaWWWWkWWWWWWak.",
        "kWWWWWkWWWWWWWk.",
        "kWkWWWkkkkWWkWk.",
        "kWWWWWWWWWWWWWk.",
        "kaWWWWWWWWWWWak.",
        ".kWWWWWWWWWWWk..",
        ".kaWWWWkWWWWak..",
        "..kkaWWWWWakk...",
        "....kkkkkkk.....",
        "......kRk.......",
        "................",
        "................",
    ])
    return 16, 16

def frames(p, ox, oy):
    for i, (k, s) in enumerate((('G', 'l'), ('m', 'a'))):
        y = oy + i * 15
        p.box(ox + 1, y + 1, 14, 13, k)
        p.rect(ox + 3, y + 3, 10, 9, 'W')
        p.hline(ox + 4, y + 5, 8, 'm'); p.hline(ox + 4, y + 7, 6, 'm')
        p.rect(ox + 9, y + 9, 3, 2, 'R'); p.px(ox + 2, y + 2, s)
    return 16, 32

def till(p, ox, oy):
    W, H = 32, 44
    # counter
    p.box(ox, oy + 16, W, 28, 'L'); wood_top(p, ox + 1, oy + 17, W - 2, 12)
    p.rect(ox + 1, oy + 29, W - 2, 3, 'u'); p.hline(ox + 1, oy + 29, W - 2, 'L')
    p.rect(ox + 1, oy + 32, W - 2, 11, 'L'); p.box(ox + 4, oy + 34, 24, 7, 'L', 'u'); p.rect(ox + 14, oy + 37, 4, 1, 'S')
    # register
    p.grid(ox + 4, oy + 3, [
        "....kkkkkkkk........",
        "...kbbbbbbbbk.......",
        "...kbllGllGbk.......",
        "...kbbbbbbbbk.......",
        "....kkkkkkkk........",
        "..kkkkkkkkkkkk......",
        ".kOeOeOeOeOeOOk.....",
        ".keOeOeOeOeOeek.....",
        ".kOeOeOeOeOeOOk.....",
        "kkkkkkkkkkkkkkkk....",
        "krrrrrrrrrrrrrrk....",
        "kreeeeeSSeeeeerk....",
        "krrrrrrrrrrrrrrk....",
        "kkkkkkkkkkkkkkkk....",
    ])
    # a little stack of coins
    p.grid(ox + 22, oy + 15, [".kkkk.", "kGllGk", "kuGGuk", "kGllGk", ".kkkk."])
    return W, H

def tank(p, ox, oy):
    W, H = 32, 44
    p.box(ox, oy + 16, W, 28, 'm'); p.rect(ox + 1, oy + 17, W - 2, 12, 'a'); p.hline(ox + 1, oy + 17, W - 2, 'W')
    p.rect(ox + 1, oy + 29, W - 2, 3, 't'); p.rect(ox + 1, oy + 32, W - 2, 11, 'm')
    p.box(ox + 4, oy + 34, 24, 7, 'm', 't'); p.rect(ox + 14, oy + 37, 4, 1, 'a')
    # the gel tank: clear box, blue buffer, glowing bands
    p.box(ox + 3, oy + 6, 24, 18, 'n')
    p.rect(ox + 4, oy + 7, 22, 3, 'y'); p.hline(ox + 4, oy + 7, 22, 'c')
    for c, k in ((7, 'c'), (13, 'g'), (19, 'c')):
        p.rect(ox + c, oy + 12, 3, 1, k); p.rect(ox + c, oy + 16, 3, 1, k); p.rect(ox + c, oy + 19, 3, 1, 'y')
    p.rect(ox + 6, oy + 2, 3, 5, 'k'); p.rect(ox + 7, oy + 3, 1, 3, 'R')
    p.rect(ox + 21, oy + 2, 3, 5, 'k'); p.rect(ox + 22, oy + 3, 1, 3, 'k')
    p.hline(ox + 8, oy + 1, 14, 'R')
    return W, H

def radio(p, ox, oy):
    p.grid(ox, oy, [
        "..........k.....",
        "..........k.....",
        "...........k....",
        "..kkkkkkkkkkk...",
        ".kuLLLLLLLLLuk..",
        ".kLkkkkkLLGLLk..",
        ".kLkpkpkLLLLLk..",
        ".kLkkkkkLeLeLk..",
        ".kLkpkpkLLLLLk..",
        ".kuLLLLLLLLLuk..",
        "..kkkkkkkkkkk...",
        "..kmmmmmmmmmk...",
        "..kaaaaaaaaak...",
        "..ktttttttttk...",
        "..kt.......tk...",
        "..kt.......tk...",
        "..kt.......tk...",
        "..kt.......tk...",
        "..kk.......kk...",
        "................",
    ])
    return 16, 20

def plant(p, ox, oy):
    p.grid(ox, oy, [
        "......kk........",
        ".....kgok.kk....",
        "..kk.kgok.kgok..",
        ".kgok.kgokkgok..",
        ".kggokkgokgook..",
        "..kgookgookook..",
        "...kgookgoookk..",
        ".kk.kgooooookgk.",
        "kgok.kgoooook.gk",
        "kggooooPoook.kgk",
        ".kgoooPoook..kk.",
        "..kkoPPook......",
        "....kPPkk.......",
        "...kkkkkkkk.....",
        "...keeeeeek.....",
        "...krrrrrrk.....",
        "....kreerk......",
        "....krrrrk......",
        "....krrrrk......",
        ".....kkkk.......",
    ])
    return 16, 20


def rug(p, ox, oy):
    W, H = 112, 56
    p.rect(ox + 2, oy, W - 4, H, 'i')
    p.rect(ox + 4, oy + 2, W - 8, H - 4, 'G'); p.rect(ox + 6, oy + 4, W - 12, H - 8, 'i')
    p.rect(ox + 9, oy + 7, W - 18, H - 14, 'R'); p.rect(ox + 11, oy + 9, W - 22, H - 18, 'i')
    # a diamond medallion and corner motifs
    cx, cy = ox + W // 2, oy + H // 2
    for d in range(0, 14):
        w = 14 - d
        p.hline(cx - w * 2, cy - d, w * 4, 'G' if d % 4 == 0 else ('R' if d % 4 == 2 else 'q'))
        p.hline(cx - w * 2, cy + d, w * 4, 'G' if d % 4 == 0 else ('R' if d % 4 == 2 else 'q'))
    p.rect(cx - 3, cy - 2, 6, 4, 'l')
    for (x, y) in ((14, 12), (W - 18, 12), (14, H - 16), (W - 18, H - 16)):
        p.rect(ox + x, oy + y, 4, 4, 'G'); p.px(ox + x + 1, oy + y + 1, 'l'); p.px(ox + x + 2, oy + y + 2, 'R')
    for x in range(8, W - 8, 4):
        p.px(ox + x, oy + 5, 'l'); p.px(ox + x + 2, oy + H - 6, 'l')
    for x in range(4, W - 4, 2):            # fringe
        p.px(ox + x, oy - 1 if False else oy, 'S'); p.px(ox + x, oy + H - 1, 'S')
    return W, H

def sink(p, ox, oy):
    W, H = 32, 44
    p.box(ox, oy + 14, W, 30, 'a')
    p.rect(ox + 1, oy + 15, W - 2, 10, 'm'); p.hline(ox + 1, oy + 15, W - 2, 'a')
    p.box(ox + 4, oy + 17, 24, 7, 't'); p.rect(ox + 5, oy + 18, 22, 5, 's'); p.hline(ox + 6, oy + 22, 20, 'n')
    p.px(ox + 15, oy + 21, 'k')
    # tap and a drip
    p.grid(ox + 12, oy + 4, ["..kkkk..", ".kmaamk.", ".kk.kmk.", "....kmk.", "..kkkmk.", "..kmmmk.", "..kmkkk.", "..kmk...", "..kk...."])
    p.px(ox + 15, oy + 14, 'c')
    p.rect(ox + 1, oy + 25, W - 2, 2, 't')
    for dx in (2, 16):
        p.box(ox + dx, oy + 28, 14, 14, 'a', 'm'); p.vline(ox + dx + (11 if dx == 2 else 2), oy + 33, 3, 'k')
    p.hline(ox, oy + 43, W, 'k')
    # soap and a sponge
    p.grid(ox + 2, oy + 8, [".kk.", "kCCk", "kzCk", "kzzk", "kkkk"])
    p.grid(ox + 25, oy + 10, ["kkkkk", "klGlk", "kGGGk", "kkkkk"])
    return W, H

def stool(p, ox, oy):
    p.grid(ox, oy, [
        "..kkkkkkkk..",
        ".kTSSSSSSTk.",
        "kLTTTTTTTTLk",
        "kuLLLLLLLLuk",
        ".kkkkkkkkkk.",
        "..kt....tk..",
        "..kt....tk..",
        "..ktkkkktk..",
        "..ktmmmmtk..",
        "..kt....tk..",
        ".kt......tk.",
        ".kk......kk.",
    ])
    return 12, 12

def whiteboard(p, ox, oy):
    W, H = 48, 30
    p.box(ox, oy, W, H - 3, 'W', 't')
    p.hline(ox + 1, oy + 1, W - 2, 'm')
    # a little circuit in marker: promoter arrow, RBS, gene box, terminator T
    p.hline(ox + 4, oy + 16, 40, 'k')
    p.vline(ox + 7, oy + 10, 6, 'g'); p.hline(ox + 7, oy + 10, 5, 'g'); p.dots([(ox + 11, oy + 9), (ox + 11, oy + 11)], 'g')
    p.rect(ox + 15, oy + 13, 3, 3, 'n'); p.px(ox + 16, oy + 12, 'n')
    p.box(ox + 21, oy + 12, 12, 6, 'c', 'n')
    p.vline(ox + 38, oy + 11, 5, 'R'); p.hline(ox + 36, oy + 11, 5, 'R')
    p.hline(ox + 5, oy + 5, 14, 'y'); p.hline(ox + 5, oy + 7, 9, 'y')
    p.hline(ox + 26, oy + 5, 6, 'R'); p.px(ox + 33, oy + 4, 'R')
    p.dots([(ox + 6, oy + 21), (ox + 7, oy + 22), (ox + 8, oy + 21), (ox + 9, oy + 22)], 'x')
    # tray with markers
    p.rect(ox + 2, oy + H - 3, W - 4, 2, 't'); p.hline(ox + 2, oy + H - 1, W - 4, 'k')
    p.dots([(ox + 8, oy + H - 3), (ox + 9, oy + H - 3)], 'R'); p.dots([(ox + 12, oy + H - 3), (ox + 13, oy + H - 3)], 'n')
    p.rect(ox + 34, oy + H - 4, 6, 2, 'a')
    return W, H

def poster(p, ox, oy):
    W, H = 16, 28
    p.box(ox, oy, W, H, 'n')
    p.rect(ox + 1, oy + 1, W - 2, 3, 'b')
    import math
    for y in range(5, H - 4):
        a = math.sin((y - 5) / 3.0)
        x1, x2 = ox + 8 + round(a * 4), ox + 8 - round(a * 4)
        p.px(x1, oy + y, 'c'); p.px(x2, oy + y, 'z')
        if y % 3 == 0:
            for x in range(min(x1, x2) + 1, max(x1, x2)): p.px(x, oy + y, 'm')
    p.hline(ox + 3, oy + H - 3, 10, 'a'); p.hline(ox + 4, oy + 2, 8, 'W')
    p.dots([(ox, oy), (ox + W - 1, oy)], 'G')
    return W, H

def coathook(p, ox, oy):
    p.grid(ox, oy, [
        "................",
        "..kkkkkkkkkkkk..",
        "..kTLLLLLLLLuk..",
        "..kkkkkkkkkkkk..",
        "....kGk..kGk....",
        "...kkkkkkkkkk...",
        "..kaWWWkkWWWak..",
        "..kWWWaffaWWWk..",
        ".kaWWWWaaWWWWak.",
        ".kWWWWWaaWWWWWk.",
        ".kWWWyWaaWWWWWk.",
        ".kWWWWWaaWWWWWk.",
        ".kWWWWWaaWWWWWk.",
        ".kaWWWWaaWWWWak.",
        ".kmaWWWaaWWWamk.",
        ".kkaWWWaaWWWakk.",
        "..kaWWWaaWWWak..",
        "..kaWWWaaWWWak..",
        "..kmaWWaaWWamk..",
        "..kkmaaaaaamkk..",
        "...kkkkkkkkkk...",
    ])
    return 16, 21

def bin_(p, ox, oy):
    p.grid(ox, oy + 3, [
        ".kkkkkkkkkk.",
        "kmaaaaaaaamk",
        "kttttttttttk",
        ".kmtmtmtmtk.",
        ".ktmtmtmtmk.",
        ".kmtmtmtmtk.",
        ".ktmtmtmtmk.",
        ".kmtmtmtmtk.",
        ".ktmtmtmtmk.",
        "..kkkkkkkk..",
    ])
    p.grid(ox + 3, oy, ["..kk..", ".kWak.", "kWaWak"])
    return 12, 13

def boxes(p, ox, oy):
    W, H = 28, 30
    def box(x, y, w, h):
        p.box(ox + x, oy + y, w, h, 'T', 'k')
        p.rect(ox + x + 1, oy + y + 1, w - 2, 4, 'S')
        p.vline(ox + x + w // 2, oy + y + 1, 4, 'L')
        p.rect(ox + x + 1, oy + y + 5, w - 2, h - 6, 'L')
        p.hline(ox + x + 1, oy + y + 5, w - 2, 'f')
        p.rect(ox + x + 3, oy + y + 8, 5, 3, 'S'); p.hline(ox + x + 4, oy + y + 9, 3, 'u')
    box(0, 12, 16, 18); box(13, 14, 15, 16); box(4, 0, 14, 14)
    p.grid(ox + 7, oy + 7, ["kRk", "RWR", "kRk"])
    return W, H

def bigplant(p, ox, oy):
    p.grid(ox, oy, [
        "........kk..............",
        ".......kgok....kk.......",
        "..kk...kgook..kgok......",
        ".kgok..kggok.kgggok.....",
        ".kggok.kggokkgggook.kk..",
        "..kgookkgoookggoook.kgk.",
        "..kggookgoookgooookkggk.",
        "...kgoookgookgooookgggk.",
        "kk..kgookgookgoookggook.",
        "kgk..kgoookgokgookgooko.",
        "kggk..kgoookgoPoogooook.",
        ".kgok..kgooookPoooookk..",
        ".kggookkgooooPooookk....",
        "..kgooooooooPPoook......",
        "...kkgooooooPoook.......",
        ".....kkkgooPPokk........",
        "........kkPPkk..........",
        "......kkkkkkkkkk........",
        "......kSTTTTTTSk........",
        "......kreeeeeerk........",
        ".......krrrrrrk.........",
        ".......kreeeerk.........",
        ".......krrrrrrk.........",
        "........kkkkkk..........",
    ])
    return 24, 24

def tv(p, ox, oy):
    W, H = 32, 44
    p.box(ox, oy + 18, W, 26, 'u')
    p.rect(ox + 1, oy + 19, W - 2, 3, 'L'); p.hline(ox + 1, oy + 19, W - 2, 'T')
    p.box(ox + 3, oy + 25, 12, 16, 'L', 'q'); p.box(ox + 17, oy + 25, 12, 16, 'L', 'q')
    p.rect(ox + 12, oy + 32, 2, 3, 'G'); p.rect(ox + 18, oy + 32, 2, 3, 'G')
    # an old telly showing two creatures squaring up
    p.box(ox + 2, oy + 1, 28, 19, 's')
    p.rect(ox + 4, oy + 3, 20, 14, 'b')
    p.grid(ox + 5, oy + 6, ["..kk........kk..", ".kggk......kCCk.", "kglggk....kChCCk", ".kggk......kCCk.", "..kk...ll...kk.."])
    p.hline(ox + 5, oy + 14, 18, 'P')
    p.dots([(ox + 26, oy + 5), (ox + 26, oy + 8)], 'm'); p.rect(ox + 25, oy + 11, 3, 4, 'k')
    p.dots([(ox + 8, oy), (ox + 6, oy - 1)], 'k'); p.dots([(ox + 22, oy), (ox + 24, oy - 1)], 'k')
    p.dots([(ox + 5, oy + 4), (ox + 6, oy + 4)], 'W')
    return W, H

def noticeboard(p, ox, oy):
    W, H = 32, 30
    p.box(ox, oy, W, H, 'n')
    p.rect(ox + 2, oy + 2, W - 4, H - 4, 'P')
    for (x, y, w, h, k, pin) in ((4, 4, 10, 9, 'W', 'R'), (17, 3, 11, 8, 'l', 'y'), (5, 16, 9, 10, 'C', 'G'), (17, 14, 11, 12, 'a', 'R')):
        p.rect(ox + x, oy + y, w, h, k)
        p.hline(ox + x + 2, oy + y + 3, w - 4, 'm'); p.hline(ox + x + 2, oy + y + 5, w - 5, 'm')
        p.px(ox + x + w // 2, oy + y, pin)
    p.rect(ox + 22, oy + 21, 4, 3, 'G'); p.px(ox + 23, oy + 22, 'l')
    return W, H

def armchair(p, ox, oy):
    p.grid(ox, oy, [
        "....kkkkkkkkkkkkkk....",
        "...kogggggggggggggok..",
        "..kogooooooooooooogok.",
        "..kgooooooooooooooogk.",
        "..kgoooooooooooooooogk",
        ".kkgooooooooooooooogkk",
        "kgokgooooooooooooogkog",
        "kgookkkkkkkkkkkkkkkoog",
        "kgookgggggggggggggkoog",
        "kgooogoooooooooooogoog",
        "kgoookoooooooooookooog",
        "kgooooPPPPPPPPPPPPoooo",
        "kPoooPPPPPPPPPPPPPPooP",
        "kPPPPkkkkkkkkkkkkkkPPP",
        "kkkkkk............kkkk",
        ".kuk..............kuk.",
        ".kk................kk.",
    ])
    p.grid(ox + 6, oy + 8, ["kkkkkk", "kCzzCk", "kzCCzk", "kkkkkk"])   # a cushion
    return 22, 17

def floorlamp(p, ox, oy):
    p.grid(ox, oy, [
        "...kkkkkk...",
        "..kllllllk..",
        ".kGllllllGk.",
        "kGGGGGGGGGGk",
        "kkkkkkkkkkkk",
        ".....ku.....",
        ".....ku.....",
        ".....ku.....",
        ".....ku.....",
        ".....ku.....",
        ".....ku.....",
        ".....ku.....",
        ".....ku.....",
        ".....ku.....",
        ".....ku.....",
        ".....ku.....",
        ".....ku.....",
        "...kkkkkk...",
        "..kuLLLLuk..",
        "...kkkkkk...",
    ])
    return 12, 20

PROPS = [('bench', bench), ('scope', scope), ('incubator', incubator), ('shelf', shelf),
         ('map', corkboard), ('clock', clock), ('frames', frames), ('till', till),
         ('tank', tank), ('radio', radio), ('plant', plant), ('rug', rug), ('sink', sink), ('stool', stool),
         ('whiteboard', whiteboard), ('poster', poster), ('coathook', coathook), ('bin', bin_), ('boxes', boxes),
         ('bigplant', bigplant), ('tv', tv), ('noticeboard', noticeboard),
         ('armchair', armchair), ('floorlamp', floorlamp)]

def build():
    p = Pen(256, 256)
    atlas, x, y, rowh = {}, 0, 0, 0
    for name, fn in PROPS:
        probe = Pen(128, 64); w, h = fn(probe, 0, 0)
        if x + w > 256: x, y, rowh = 0, y + rowh, 0
        fn(p, x, y)
        atlas[name] = [x, y, w, h]
        x += w; rowh = max(rowh, h)
    return p.img, atlas

if __name__ == '__main__':
    import os
    here = os.path.dirname(__file__)
    img, atlas = build()
    img.save(os.path.join(here, '..', '..', 'assets', 'world', 'props.png'))
    with open(os.path.join(here, '..', '..', 'assets', 'world', 'props.json'), 'w') as f:
        json.dump(atlas, f, indent=1)
    print(atlas)
