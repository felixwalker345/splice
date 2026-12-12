"""
Hand detail painted at double resolution, after the general pass in hires.py.
Coordinates here are in hi-res pixels (two to every pixel of the 16px layout).
"""
from draw import Pen

class HPen(Pen):
    """A Pen over an existing image."""
    def __init__(self, img):
        self.img = img; self.w, self.h = img.size

# ------------------------------------------------------------------ tiles

def planks32(p, ox, variant):
    """Four boards a tile, 8px each: a dark seam, a lit edge, then a body with long
    fine grain lines and the odd knot, so the floor reads as wood up close."""
    for b in range(4):
        y = b * 8
        p.hline(ox, y, 32, 'u')
        p.hline(ox, y + 1, 32, 'T')
        p.rect(ox, y + 2, 32, 6, 'L')
        p.hline(ox, y + 7, 32, 'f') if (b + variant) % 2 else None
        # grain: two long wavy strands per board
        for strand in range(2):
            gy = y + 3 + strand * 2
            x0 = (b * 9 + variant * 13 + strand * 17) % 32
            for i in range(14):
                x = (x0 + i) % 32
                yy = gy + (1 if (i // 5) % 2 else 0)
                p.px(ox + x, yy, 'f')
        for x in range(32):
            if (x * 7 + b * 13 + variant * 5) % 23 == 0: p.px(ox + x, y + 2, 'T')
    joints = [(), ((1, 11), (3, 25)), ((0, 20), (2, 6))][variant]
    for (b, jx) in joints:
        p.vline(ox + jx, b * 8 + 1, 7, 'u'); p.vline(ox + jx + 1, b * 8 + 1, 7, 'f'); p.px(ox + jx + 1, b * 8 + 1, 'S')
    if variant == 1:
        p.rect(ox + 18, 19, 4, 3, 'u'); p.rect(ox + 19, 20, 2, 1, 'r'); p.hline(ox + 16, 18, 8, 'f'); p.hline(ox + 16, 22, 8, 'f')
    if variant == 2:
        p.dots([(ox + 3, 12), (ox + 28, 28)], 'q'); p.dots([(ox + 3, 13), (ox + 28, 29)], 'T')

def plaster32(p, ox, top):
    p.rect(ox, 0, 32, 32, 'S')
    for y in range(32):
        for x in range(32):
            h = (x * 73856093 ^ y * 19349663 ^ ox * 83492791) & 63
            if h < 5: p.px(ox + x, y, 'T')
            elif h == 63: p.px(ox + x, y, 'W')
            elif h == 62 and y > 20: p.px(ox + x, y, 'h')
    if top:
        p.hline(ox, 0, 32, 'L'); p.hline(ox, 1, 32, 'f'); p.hline(ox, 2, 32, 'T'); p.hline(ox, 3, 32, 'T')
        for x in range(0, 32, 2): p.px(ox + x, 4, 'T')
        for x in range(1, 32, 4): p.px(ox + x, 5, 'T')

def wainscot32(p, ox):
    p.rect(ox, 0, 32, 32, 'u')
    p.hline(ox, 0, 32, 'S'); p.hline(ox, 1, 32, 'T'); p.hline(ox, 2, 32, 'L'); p.hline(ox, 3, 32, 'u'); p.hline(ox, 4, 32, 'q')
    # raised panel with bevelled frame
    x0, y0, w, h = ox + 3, 7, 26, 15
    p.rect(x0, y0, w, h, 'L')
    p.hline(x0, y0, w, 'T'); p.vline(x0, y0, h, 'T'); p.hline(x0 + 1, y0 + 1, w - 2, 'f'); p.vline(x0 + 1, y0 + 1, h - 2, 'f')
    p.hline(x0, y0 + h - 1, w, 'q'); p.vline(x0 + w - 1, y0, h, 'q'); p.hline(x0 + 1, y0 + h - 2, w - 2, 'u'); p.vline(x0 + w - 2, y0 + 1, h - 2, 'u')
    p.rect(x0 + 4, y0 + 4, w - 8, h - 8, 'f'); p.hline(x0 + 4, y0 + 4, w - 8, 'L')
    for i in range(x0 + 6, x0 + w - 6, 5): p.hline(i, y0 + 7, 3, 'L')
    # skirting
    p.hline(ox, 24, 32, 'q'); p.rect(ox, 25, 32, 6, 'i'); p.hline(ox, 25, 32, 'C'); p.hline(ox, 26, 32, 'R')
    p.hline(ox, 29, 32, 'q'); p.hline(ox, 31, 32, 'k')

def walltop32(p, ox):
    p.rect(ox, 0, 32, 32, 'q')
    p.hline(ox, 0, 32, 'k'); p.hline(ox, 1, 32, 'k')
    for x in range(0, 32, 8): p.px(ox + x + 3, 4, 'u')
    # copper pipe, rounded with five tones, and a bracket with a bolt
    for i, k in enumerate(('u', 'G', 'l', 'O', 'O', 'r', 'r', 'u')):
        p.hline(ox, 10 + i, 32, k)
    p.rect(ox + 20, 8, 4, 12, 'k'); p.rect(ox + 21, 9, 2, 10, 's'); p.px(ox + 21, 10, 'm'); p.px(ox + 22, 17, 'k')
    p.dots([(ox + 6, 13), (ox + 7, 13)], 'W')
    # a thin cable in clips
    p.hline(ox, 20, 32, 'x'); p.hline(ox, 21, 32, 'q'); p.rect(ox + 8, 19, 2, 4, 'a')
    # crown moulding
    for i, k in enumerate(('k', 'u', 'L', 'T', 'S', 'T', 'L', 'u')):
        p.hline(ox, 24 + i, 32, k)

def tiles(img):
    p = HPen(img)
    planks32(p, 0, 0); planks32(p, 32, 1); planks32(p, 64, 2)
    walltop32(p, 96); plaster32(p, 128, True); plaster32(p, 160, False); wainscot32(p, 192)
    # doormat sits on floorboards
    mat = img.crop((320, 0, 352, 32))
    planks32(p, 320, 0)
    p.rect(320, 6, 32, 20, 'P'); p.hline(320, 6, 32, 'k'); p.hline(320, 25, 32, 'k'); p.hline(320, 7, 32, 'o')
    for x in range(321, 352, 3): p.vline(x, 10, 12, 'o')
    for x in range(321, 352, 4): p.px(x, 26, 'T'); p.px(x + 2, 5, 'T')

# ------------------------------------------------------------------ props

def jar(p, x, base, w, h, liquid, lid='t', label=True, fill=0.6):
    """A glass jar standing on y=base: lid, glass with a highlight, liquid, a label."""
    top = base - h
    p.rect(x + 1, top, w - 2, 3, 'k'); p.rect(x + 2, top + 1, w - 4, 1, lid)
    p.rect(x, top + 3, w, h - 3, 'k')
    p.rect(x + 1, top + 4, w - 2, h - 5, 'a')
    lv = top + 4 + int((h - 5) * (1 - fill))
    p.rect(x + 1, lv, w - 2, base - 1 - lv, liquid)
    p.hline(x + 1, lv, w - 2, 'W' if liquid in ('c', 'g', 'l', 'y') else 'a')
    p.vline(x + 2, top + 5, h - 8, 'W')
    if label and w >= 7:
        ly = top + h // 2
        p.rect(x + 2, ly, w - 4, 3, 'S'); p.hline(x + 3, ly + 1, w - 6, 'f')

def book(p, x, base, w, h, col, band):
    p.rect(x, base - h, w, h, 'k')
    p.rect(x + 1, base - h + 1, w - 2, h - 2, col)
    p.hline(x + 1, base - h + 3, w - 2, band); p.hline(x + 1, base - 4, w - 2, band)
    p.vline(x + 1, base - h + 1, h - 2, 'W' if col in ('a', 'S') else 'C' if col == 'R' else band)

def shelf_hd(p, ox, oy):
    W, H = 96, 104
    p.rect(ox, oy, W, H, '.')
    p.rect(ox, oy, W, H, 'k')
    p.rect(ox + 1, oy + 1, W - 2, H - 2, 'u')
    for y in range(oy + 2, oy + H - 2, 5): p.hline(ox + 2, y, 3, 'L'); p.hline(ox + W - 5, y + 2, 3, 'L')
    p.hline(ox + 1, oy + 1, W - 2, 'T'); p.hline(ox + 1, oy + 2, W - 2, 'L')
    p.rect(ox + 6, oy + 5, W - 12, H - 14, 'q')
    for x in range(ox + 6, ox + W - 6, 10): p.vline(x, oy + 5, H - 14, 'k')
    p.hline(ox + 6, oy + 5, W - 12, 'k'); p.hline(ox + 6, oy + 6, W - 12, 'k')
    shelves = [oy + 34, oy + 64, oy + 92]
    for sy in shelves:
        p.rect(ox + 2, sy, W - 4, 5, 'L'); p.hline(ox + 2, sy, W - 4, 'S'); p.hline(ox + 2, sy + 1, W - 4, 'T')
        p.hline(ox + 2, sy + 4, W - 4, 'q'); p.hline(ox + 6, sy + 5, W - 12, 'k')
    b1, b2, b3 = shelves
    # top shelf: books, glowing jars, a flask and a cactus
    book(p, ox + 8, b1, 5, 22, 'i', 'G'); book(p, ox + 13, b1, 6, 25, 'n', 'G'); book(p, ox + 19, b1, 4, 20, 'P', 'l')
    jar(p, ox + 25, b1, 10, 18, 'c'); jar(p, ox + 37, b1, 9, 22, 'g')
    p.grid(ox + 48, b1 - 20, [
        "...kkk....", "...kak....", "...kak....", "..kaaak...", ".kaWaaak..",
        "kaWaccak..", "kaacccak..", "kacccccak.", "kccccccck.", ".kkkkkkk..",
        "..........", "..........", "..........", "..........", "..........",
        "..........", "..........", "..........", "..........", "..........",
    ][:10])
    jar(p, ox + 60, b1, 8, 14, 'z', lid='R')
    p.grid(ox + 72, b1 - 18, [
        "....kk....", "...kgok...", "..kkgok.k.", ".kgkgokgk.", ".kgogookgk",
        "..kgooook.", "...kgook..", "...kgook..", "..kkkkkk..", "..kreeek..",
        "..krrrrk..", "..kreeek..", "..krrrrk..", "...kkkk...",
    ] + ["." * 10] * 4)
    # middle shelf: a row of reagent bottles
    cols = ['G', 'R', 'g', 'c', 'O', 'z', 'l', 'y']
    x = ox + 8
    for i, c in enumerate(cols):
        w = 8 + (i % 3)
        jar(p, x, b2, w, 16 + (i * 5) % 9, c, lid=('k' if i % 2 else 't'), fill=0.4 + (i % 4) * 0.15)
        x += w + 2
    # bottom shelf: lying books, a DNA model and a box
    for i, (c, band) in enumerate((('R', 'G'), ('x', 'l'), ('o', 'S'), ('n', 'c'))):
        p.rect(ox + 8, b3 - 5 - i * 5, 30 - i * 3, 5, 'k'); p.rect(ox + 9, b3 - 4 - i * 5, 28 - i * 3, 3, c)
        p.hline(ox + 9, b3 - 4 - i * 5, 28 - i * 3, band)
    import math
    for y in range(b3 - 24, b3 - 3):
        a = math.sin((y - b3) / 2.6)
        x1, x2 = ox + 52 + round(a * 5), ox + 52 - round(a * 5)
        p.px(x1, y, 'c'); p.px(x2, y, 'z')
        if y % 3 == 0:
            for xx in range(min(x1, x2) + 1, max(x1, x2)): p.px(xx, y, 'a')
    p.rect(ox + 46, b3 - 3, 13, 3, 'k'); p.hline(ox + 47, b3 - 3, 11, 't')
    p.rect(ox + 64, b3 - 16, 24, 16, 'k'); p.rect(ox + 65, b3 - 15, 22, 14, 'T'); p.rect(ox + 65, b3 - 15, 22, 4, 'S')
    p.vline(ox + 76, b3 - 15, 4, 'L'); p.rect(ox + 68, b3 - 8, 8, 4, 'W'); p.hline(ox + 69, b3 - 6, 6, 'm')
    # base
    p.rect(ox + 1, oy + H - 8, W - 2, 7, 'u'); p.hline(ox + 1, oy + H - 8, W - 2, 'L'); p.hline(ox, oy + H - 1, W, 'k')

def bench_hd(p, ox, oy):
    W, H = 192, 88
    p.rect(ox, oy, W, H, '.')
    top = 24
    # epoxy worktop
    p.rect(ox, oy + top - 1, W, 39, 'k')
    p.rect(ox + 1, oy + top, W - 2, 35, 's')
    for i in range(0, (W - 2) * 35, 1):
        x, y = i % (W - 2), i // (W - 2)
        h = (x * 2654435761 ^ y * 40503) & 63
        if h < 4: p.px(ox + 1 + x, oy + top + y, 'p')
        elif h == 63: p.px(ox + 1 + x, oy + top + y, 't')
    p.hline(ox + 1, oy + top, W - 2, 't'); p.hline(ox + 1, oy + top + 1, W - 2, 's')
    p.hline(ox + 1, oy + top + 33, W - 2, 't'); p.hline(ox + 1, oy + top + 34, W - 2, 'm')
    # cabinet front with drawers
    p.rect(ox, oy + 59, W, 29, 'k')
    p.rect(ox + 1, oy + 60, W - 2, 26, 'L')
    for y in range(oy + 61, oy + 86, 3): p.hline(ox + 2 + (y * 7) % 40, y, 30, 'f')
    p.hline(ox + 1, oy + 60, W - 2, 'u'); p.hline(ox + 1, oy + 61, W - 2, 'q')
    for dx in (5, 68, 131):
        x0, y0 = ox + dx, oy + 64
        p.rect(x0, y0, 56, 18, 'u'); p.rect(x0 + 1, y0 + 1, 54, 16, 'L')
        p.hline(x0 + 1, y0 + 1, 54, 'T'); p.vline(x0 + 1, y0 + 1, 16, 'T')
        p.hline(x0 + 1, y0 + 16, 54, 'q'); p.vline(x0 + 54, y0 + 1, 16, 'q')
        for y in range(y0 + 4, y0 + 15, 3): p.hline(x0 + 4 + (y * 5) % 20, y, 18, 'f')
        p.rect(x0 + 22, y0 + 7, 12, 4, 'k'); p.rect(x0 + 23, y0 + 8, 10, 2, 'G'); p.hline(x0 + 23, y0 + 8, 10, 'l')
    p.rect(ox + 1, oy + 85, W - 2, 2, 'q'); p.hline(ox, oy + 87, W, 'k')
    # monitor showing a circuit
    mx, my = ox + 68, oy
    p.rect(mx, my, 56, 40, 'k'); p.rect(mx + 1, my + 1, 54, 38, 'p'); p.hline(mx + 1, my + 1, 54, 's')
    p.rect(mx + 4, my + 4, 48, 30, 'b')
    for y in range(my + 4, my + 34, 2): p.hline(mx + 4, y, 48, 'n')
    p.hline(mx + 7, my + 7, 12, 'y'); p.hline(mx + 7, my + 9, 8, 'y'); p.hline(mx + 40, my + 7, 9, 'g')
    p.hline(mx + 6, my + 22, 44, 'c')
    p.vline(mx + 10, my + 15, 7, 'g'); p.hline(mx + 10, my + 15, 6, 'g'); p.px(mx + 15, my + 14, 'g'); p.px(mx + 15, my + 16, 'g')
    p.rect(mx + 19, my + 19, 4, 3, 'l'); p.hline(mx + 20, my + 18, 2, 'l')
    p.rect(mx + 26, my + 18, 11, 8, 'c'); p.px(mx + 37, my + 21, 'c'); p.px(mx + 37, my + 22, 'c'); p.px(mx + 38, my + 22, 'c')
    p.hline(mx + 27, my + 19, 9, 'W')
    p.vline(mx + 44, my + 16, 6, 'R'); p.hline(mx + 41, my + 16, 7, 'R')
    p.hline(mx + 7, my + 29, 20, 'P'); p.rect(mx + 7, my + 29, 14, 1, 'g')
    p.dots([(mx + 5, my + 5), (mx + 6, my + 5), (mx + 5, my + 6)], 'W')
    p.rect(mx + 46, my + 2, 7, 7, 'l'); p.hline(mx + 47, my + 4, 5, 'G'); p.hline(mx + 47, my + 6, 4, 'G')   # sticky note
    p.rect(mx + 25, my + 40, 6, 6, 'k'); p.rect(mx + 26, my + 40, 4, 6, 't')
    p.rect(mx + 17, my + 45, 22, 4, 'k'); p.rect(mx + 18, my + 45, 20, 2, 'm'); p.hline(mx + 18, my + 47, 20, 't')
    # keyboard and mouse
    kx, ky = ox + 74, oy + 50
    p.rect(kx, ky, 44, 10, 'k'); p.rect(kx + 1, ky + 1, 42, 8, 't')
    for r in range(3):
        for c in range(13):
            p.rect(kx + 2 + c * 3 + (r % 2), ky + 2 + r * 2, 2, 1, 'a')
    p.rect(kx + 12, ky + 8, 18, 1, 'a')
    p.grid(ox + 122, oy + 50, [".kkk.", "kWWWk", "kWkWk", "kaaak", "kmmmk", ".kkk."])
    # test tube rack
    rx, ry = ox + 12, oy + 4
    caps = ['g', 'c', 'G', 'z', 'R', 'y']
    for i, c in enumerate(caps):
        tx = rx + 3 + i * 7
        p.rect(tx, ry, 5, 3, 'k'); p.rect(tx + 1, ry + 1, 3, 1, c)
        p.rect(tx, ry + 3, 5, 24, 'k'); p.rect(tx + 1, ry + 3, 3, 23, 'a')
        p.rect(tx + 1, ry + 13 + (i % 3) * 2, 3, 13 - (i % 3) * 2, c)
        p.vline(tx + 1, ry + 4, 8, 'W')
    p.rect(rx, ry + 22, 46, 10, 'k'); p.rect(rx + 1, ry + 23, 44, 8, 't'); p.hline(rx + 1, ry + 23, 44, 'a'); p.hline(rx + 1, ry + 30, 44, 's')
    for i in range(6): p.rect(rx + 4 + i * 7, ry + 26, 3, 2, 's')
    # a petri dish with colonies
    p.grid(ox + 18, oy + 44, [
        "...kkkkkkkk...", ".kkaaaaaaaakk.", "kaaggaaagaWaak", "kagglaaaaagaak",
        "kaaaaagaaaaaak", ".kkaaaaaagakk.", "...kkkkkkkk...",
    ])
    # erlenmeyer flask, bubbling
    p.grid(ox + 140, oy + 8, [
        ".....kkkk.....", ".....kaak.....", ".....kaWk.....", ".....kaak.....", ".....kaak.....",
        "....kaaWak....", "....kaaaak....", "...kaWaaaak...", "...kaWllaak...", "..kaWgglgaak..",
        "..kaggggggak..", ".kaWggglgggak.", ".kagggggglgak.", "kaggglgggggggk", "kgggggggggggok",
        "kooooooooooook", ".kkkkkkkkkkkk.",
    ])
    p.dots([(ox + 146, oy + 5), (ox + 148, oy + 3), (ox + 147, oy + 1)], 'l')
    # a mug of tea with steam
    p.grid(ox + 124, oy + 26, [
        "..a...a.....", ".a...a......", "..a...a.....", ".kkkkkkk....", "kCuuuuuuk...",
        "kCRRRRRRkkk.", "kCRRRRRRk.k.", "kCRRWRRRk.k.", "kCRRRRRRkkk.", "kiRRRRRik...", ".kkkkkkk....",
    ])
    # notebook and pencil
    nx, ny = ox + 158, oy + 32
    p.rect(nx, ny, 30, 20, 'k'); p.rect(nx + 1, ny + 1, 13, 18, 'W'); p.rect(nx + 15, ny + 1, 14, 18, 'W')
    p.vline(nx + 14, ny + 1, 18, 'm')
    for j in range(4, 18, 3):
        p.hline(nx + 3, ny + j, 9, 'm'); p.hline(nx + 17, ny + j, 10 if j < 14 else 5, 'm')
    p.rect(nx + 3, ny + 3, 4, 3, 'g')
    for i in range(12): p.px(nx + 4 + i, ny + 23 - i // 3, 'G' if i < 10 else 'k')
    p.px(nx + 15, ny + 20, 'C')


def scope_hd(p, ox, oy):
    """A proper microscope on a steel trolley, redrawn at full resolution."""
    W, H = 64, 88
    p.rect(ox, oy, W, H, '.')
    # trolley
    p.rect(ox, oy + 44, W, 44, 'k'); p.rect(ox + 1, oy + 45, W - 2, 22, 'a')
    p.hline(ox + 1, oy + 45, W - 2, 'W'); p.hline(ox + 1, oy + 66, W - 2, 'm')
    p.rect(ox + 1, oy + 67, W - 2, 20, 'm'); p.hline(ox + 1, oy + 67, W - 2, 't')
    p.rect(ox + 6, oy + 71, W - 12, 12, 'k'); p.rect(ox + 7, oy + 72, W - 14, 10, 's'); p.hline(ox + 7, oy + 72, W - 14, 't')
    p.rect(ox + 26, oy + 75, 12, 3, 'a'); p.hline(ox + 26, oy + 77, 12, 'm')
    p.dots([(ox + 3, oy + 85), (ox + W - 4, oy + 85)], 'k')
    # slide box and a sample card
    p.rect(ox + 44, oy + 48, 16, 10, 'k'); p.rect(ox + 45, oy + 49, 14, 8, 'z'); p.hline(ox + 45, oy + 49, 14, 'C')
    for i in range(4): p.vline(ox + 47 + i * 3, oy + 51, 5, 'x')
    p.rect(ox + 4, oy + 52, 12, 8, 'W'); p.hline(ox + 6, oy + 54, 8, 'm'); p.hline(ox + 6, oy + 56, 5, 'm')
    # microscope
    p.grid(ox + 14, oy + 11, [
        "...........kkkk.............",
        "..........kaWWak............",
        "..........kammak............",
        "...........kmtk.............",
        "...........kmtk.............",
        "............kmtk............",
        "............kmttk...........",
        ".............kmttk..........",
        "...........kkkkmtk..........",
        "..........kaWWamtk..........",
        "..........ktttttttk.........",
        "...........kkkkmttk.........",
        "...............kmttk...kk...",
        "...............kmttk..kOOk..",
        "..kkkk.........kmttk..kOrk..",
        ".kmaamk........kmttk...kk...",
        ".ktmmtk.......kmttk.........",
        "..kkkk......kkmttk..........",
        "............kmttk...........",
        "...........kkkkkk...........",
        "......kkkkkkkcccckkkkk......",
        "......ktttmWccyccmmttk......",
        "......kssssssssssssssk......",
        ".........kkkkk..............",
        ".........kmttk..kk..........",
        ".........kmttk.kOOk.........",
        ".........kmttk.kOrk.........",
        ".........kmttk..kk..........",
        ".....kkkkkmttkkkkkkk........",
        "....kmaaaaaaaaaaaaamk.......",
        "....kttttttttttttttk........",
        "....kssssssssssssssk........",
        ".....kkkkkkkkkkkkkk.........",
        "............................",
        "............................",
        "............................",
        "............................",
        "............................",
        "............................",
        "............................",
        "............................",
        "............................",
    ][:34])
    p.dots([(ox + 28, oy + 31), (ox + 29, oy + 31)], 'W')

def incubator_hd(p, ox, oy):
    # shelves of plates behind the glass, a digital readout, a temperature sticker
    p.rect(ox + 10, oy + 22, 44, 42, 'P')
    for row, y in enumerate((26, 40, 54)):
        p.hline(ox + 10, oy + y + 8, 44, 't'); p.hline(ox + 10, oy + y + 9, 44, 's')
        for i in range(4):
            x = ox + 12 + i * 10
            p.rect(x, oy + y + 4, 9, 4, 'k'); p.rect(x + 1, oy + y + 4, 7, 3, 'a')
            col = ['g', 'l', 'c', 'g', 'z', 'g'][(i + row) % 6]
            p.dots([(x + 2, oy + y + 5), (x + 4, oy + y + 6), (x + 6, oy + y + 5)], col)
            p.px(x + 1, oy + y + 4, 'W')
    for j in range(22, 64, 2): p.px(ox + 11, oy + j, 'W')
    p.rect(ox + 10, oy + 70, 26, 10, 'k'); p.rect(ox + 11, oy + 71, 24, 8, 'b')
    for i, ch in enumerate((0, 1, 0)):
        x = ox + 13 + i * 6
        p.rect(x, oy + 72, 4, 6, 'g'); p.rect(x + 1, oy + 73, 2, 4, 'b') if ch == 0 else p.rect(x, oy + 72, 3, 6, 'b')
    p.px(ox + 31, oy + 72, 'g'); p.hline(ox + 30, oy + 74, 3, 'g')
    p.rect(ox + 42, oy + 70, 10, 8, 'l'); p.hline(ox + 43, oy + 72, 8, 'G'); p.hline(ox + 43, oy + 74, 6, 'G')

def till_hd(p, ox, oy):
    # brass trim, a receipt curling out, keys with labels, a coin tray
    p.dots([(ox + 13 + i * 4, oy + 19) for i in range(7)], 'G')
    p.rect(ox + 30, oy + 2, 8, 8, 'W'); p.hline(ox + 31, oy + 4, 6, 'm'); p.hline(ox + 31, oy + 6, 5, 'm'); p.hline(ox + 30, oy + 9, 8, 'a')
    for i in range(6):
        for j in range(2):
            p.px(ox + 13 + i * 4, oy + 21 + j * 3, 'l')
    p.rect(ox + 8, oy + 58, 12, 3, 'G'); p.hline(ox + 8, oy + 58, 12, 'l')

def tank_hd(p, ox, oy):
    # bubbles rising in the buffer, wells along the top, a power pack with a dial
    for (x, y) in ((12, 30), (20, 26), (30, 34), (40, 28), (46, 36), (16, 40), (36, 42)):
        p.px(ox + x, oy + y, 'W'); p.px(ox + x + 1, oy + y + 1, 'c')
    for i in range(7): p.rect(ox + 10 + i * 6, oy + 20, 3, 2, 'k')
    p.rect(ox + 4, oy + 64, 22, 12, 'k'); p.rect(ox + 5, oy + 65, 20, 10, 's')
    p.rect(ox + 7, oy + 67, 8, 5, 'b'); p.hline(ox + 8, oy + 69, 6, 'R')
    p.rect(ox + 18, oy + 67, 5, 5, 'k'); p.px(ox + 20, oy + 68, 'W'); p.px(ox + 20, oy + 70, 'm')

def tv_hd(p, ox, oy):
    # scanlines, a health bar for each creature, a channel knob
    img = p.img
    for y in range(oy + 6, oy + 34, 2):
        for x in range(ox + 8, ox + 48):
            if img.getpixel((x, y))[:3] == (25, 60, 62): p.px(x, y, 'k')
    p.rect(ox + 10, oy + 8, 12, 2, 'g'); p.rect(ox + 34, oy + 8, 10, 2, 'C')
    p.dots([(ox + 26, oy + 18), (ox + 28, oy + 16), (ox + 30, oy + 18)], 'l')
    p.rect(ox + 52, oy + 26, 4, 4, 'k'); p.px(ox + 53, oy + 27, 'm')
    p.rect(ox + 20, oy + 54, 24, 2, 'q')

def rug_hd(p, ox, oy, w, h):
    # woven texture: a fine checker of the rug's own colours inside every band
    img = p.img
    for y in range(oy + 4, oy + h - 4):
        for x in range(ox + 4, ox + w - 4):
            c = img.getpixel((x, y))
            if c[3] == 0: continue
            if (x + y) % 4 == 0 and (x * 3 + y) % 7 < 2:
                p.px(x, y, 'q' if c[0] < 200 else 'i')
    for x in range(ox + 6, ox + w - 6, 3):
        p.px(x, oy + 1, 'S'); p.px(x + 1, oy + h - 2, 'S')

def armchair_hd(p, ox, oy, w, h):
    # button tufting and piping
    for (x, y) in ((10, 6), (18, 6), (26, 6), (34, 6), (14, 10), (22, 10), (30, 10)):
        p.px(ox + x, oy + y, 'P'); p.px(ox + x + 1, oy + y + 1, 'g')
    p.hline(ox + 6, oy + 14, w - 12, 'g')

def map_hd(p, ox, oy):
    # string between pins, tiny level numbers, a coffee ring and a photo
    for (x, y) in ((8, 8), (40, 40), (70, 12)):
        p.rect(ox + x, oy + y, 14, 10, 'W'); p.hline(ox + x + 2, oy + y + 3, 9, 'm'); p.hline(ox + x + 2, oy + y + 6, 7, 'm')
    p.rect(ox + 74, oy + 40, 14, 12, 'W'); p.rect(ox + 75, oy + 41, 12, 8, 'y'); p.rect(ox + 75, oy + 46, 12, 3, 'o')
    p.px(ox + 81, oy + 40, 'R')
    for a in range(24):
        import math
        x = ox + 22 + round(math.cos(a / 24 * 6.28) * 5); y = oy + 50 + round(math.sin(a / 24 * 6.28) * 4)
        p.px(x, y, 'L')

def sink_hd(p, ox, oy):
    # water in the basin catching the light, tiles of splashback, a drying rack
    p.dots([(ox + 14, oy + 40), (ox + 22, oy + 42), (ox + 36, oy + 41)], 'c')
    p.hline(ox + 12, oy + 44, 30, 'y')
    p.rect(ox + 46, oy + 24, 14, 6, 'k'); p.rect(ox + 47, oy + 25, 12, 4, 't')
    for i in range(4): p.vline(ox + 48 + i * 3, oy + 18, 7, 'a')

def props(img, atlas):
    p = HPen(img)
    a = atlas['shelf']; shelf_hd(p, a[0] * 2, a[1] * 2)
    a = atlas['bench']; bench_hd(p, a[0] * 2, a[1] * 2)
    a = atlas['scope']; scope_hd(p, a[0] * 2, a[1] * 2)
    a = atlas['incubator']; incubator_hd(p, a[0] * 2, a[1] * 2)
    a = atlas['till']; till_hd(p, a[0] * 2, a[1] * 2)
    a = atlas['tank']; tank_hd(p, a[0] * 2, a[1] * 2)
    a = atlas['tv']; tv_hd(p, a[0] * 2, a[1] * 2)
    a = atlas['rug']; rug_hd(p, a[0] * 2, a[1] * 2, a[2] * 2, a[3] * 2)
    a = atlas['armchair']; armchair_hd(p, a[0] * 2, a[1] * 2, a[2] * 2, a[3] * 2)
    a = atlas['map']; map_hd(p, a[0] * 2, a[1] * 2)
    a = atlas['sink']; sink_hd(p, a[0] * 2, a[1] * 2)

# ------------------------------------------------------------------ player

def _outline(p, mask, x0, y0, w, h):
    for (x, y) in list(mask):
        if any((x + dx, y + dy) not in mask for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
            p.px(x0 + x, y0 + y, 'k')

def head(p, x0, y0, d, blink):
    """A 32x30 head painted by hand rules: hair with strands and a sheen, a face with
    eyes that catch the light, brows, cheeks and a small mouth."""
    p.rect(x0, y0, 32, 30, '.')
    cx, cy, r = 15.5, 14.5, 13.2
    inside = {(x, y) for x in range(32) for y in range(30) if (x - cx) ** 2 + ((y - cy) * 1.05) ** 2 <= r * r}
    face = set()
    if d == 'down':
        for (x, y) in inside:
            fringe = 12 + (1 if (x // 3) % 2 else 0) + (2 if 11 <= x <= 14 else 0)
            side = 7 if y < 21 else 5
            if y >= fringe and side <= x <= 31 - side: face.add((x, y))
    elif d == 'right':
        for (x, y) in inside:
            fringe = 11 + (1 if (x // 3) % 2 else 0)
            if y >= fringe and x >= 14 + max(0, (20 - y) // 3): face.add((x, y))
        for y in range(17, 21): face.add((29, y)); inside.add((29, y))     # nose
    else:
        for (x, y) in inside:
            if y >= 26 and 11 <= x <= 20: face.add((x, y))
    hair = inside - face
    for (x, y) in face:
        k = 'h'
        if (x + 1, y) not in inside or (x, y + 1) not in inside: k = 'f'
        p.px(x0 + x, y0 + y, k)
    for (x, y) in hair:
        dist = ((x - cx) ** 2 + ((y - cy) * 1.05) ** 2) ** 0.5
        k = 'L'
        if abs((y - 5) - ((x - 13) ** 2) / 22.0) < 0.9 and 4 <= x <= 24: k = 'T'
        elif abs((y - 6) - ((x - 13) ** 2) / 22.0) < 0.6 and 6 <= x <= 22: k = 'S'
        elif dist > r - 2.2 and y > 8: k = 'u'
        elif (x * 2 + y) % 9 == 0 and y > 8: k = 'u'
        elif (x, y + 1) in face: k = 'u'
        p.px(x0 + x, y0 + y, k)
    _outline(p, inside, x0, y0, 32, 30)
    # neck, so the head sits on the collar
    nx = 13 if d != 'right' else 15
    p.rect(x0 + nx, y0 + 27, 6, 3, 'f'); p.vline(x0 + nx - 1, y0 + 27, 3, 'k'); p.vline(x0 + nx + 6, y0 + 27, 3, 'k')
    if d == 'up': p.rect(x0 + nx, y0 + 27, 6, 3, 'u')
    if d == 'down':
        for ex in (10, 19):
            p.hline(x0 + ex, y0 + 15, 3, 'u')                        # brows
            if blink:
                p.hline(x0 + ex, y0 + 19, 3, 'k')
            else:
                p.rect(x0 + ex, y0 + 17, 3, 4, 'k'); p.px(x0 + ex, y0 + 17, 'W'); p.px(x0 + ex + 1, y0 + 20, 'n')
        p.hline(x0 + 7, y0 + 22, 3, 'C'); p.hline(x0 + 22, y0 + 22, 3, 'C')
        p.px(x0 + 15, y0 + 21, 'f')
        p.hline(x0 + 14, y0 + 24, 4, 'q'); p.px(x0 + 15, y0 + 25, 'C'); p.px(x0 + 16, y0 + 25, 'C')
    elif d == 'right':
        p.hline(x0 + 22, y0 + 15, 3, 'u')
        if blink: p.hline(x0 + 22, y0 + 19, 3, 'k')
        else: p.rect(x0 + 23, y0 + 17, 2, 4, 'k'); p.px(x0 + 23, y0 + 17, 'W')
        p.hline(x0 + 25, y0 + 22, 2, 'C')
        p.hline(x0 + 25, y0 + 24, 3, 'q')
        p.rect(x0 + 15, y0 + 16, 3, 5, 'f'); p.px(x0 + 16, y0 + 17, 'h')   # ear
    else:
        p.dots([(x0 + 15, y0 + 4), (x0 + 16, y0 + 5)], 'T')

def coat_detail(p, x0, y0, d):
    """Buttons, a pocket and a pen on the coat; the body was drawn by the general pass."""
    if d == 'down':
        for y in (36, 41, 46): p.px(x0 + 16, y0 + y, 'm')
        p.rect(x0 + 20, y0 + 37, 5, 4, 'a'); p.hline(x0 + 20, y0 + 37, 5, 'm')
        p.vline(x0 + 21, y0 + 35, 3, 'R'); p.px(x0 + 21, y0 + 35, 'k')
    elif d == 'right':
        pass

def side_body(p, x0, y0, f):
    """The coat seen side on, with the near arm swinging, painted at full resolution."""
    p.rect(x0 + 4, y0 + 28, 24, 26, '.')
    p.rect(x0 + 8, y0 + 29, 16, 25, 'k')
    p.rect(x0 + 9, y0 + 30, 14, 23, 'W')
    p.vline(x0 + 9, y0 + 30, 23, 'a'); p.vline(x0 + 10, y0 + 30, 23, 'a')
    p.hline(x0 + 9, y0 + 51, 14, 'a'); p.hline(x0 + 9, y0 + 52, 14, 'm')
    p.rect(x0 + 18, y0 + 30, 5, 3, 'a')                          # collar
    p.rect(x0 + 19, y0 + 36, 3, 2, 'y')                           # badge
    p.vline(x0 + 22, y0 + 44, 7, 'a')                             # coat edge
    for i in range(9, 23): p.px(x0 + i, y0 + 29, 'k')
    p.px(x0 + 8, y0 + 29, '.'); p.px(x0 + 23, y0 + 29, '.')
    sw = [0, 4, 0, -4, 0][f]
    ax = x0 + 13 + sw
    p.rect(ax - 1, y0 + 31, 7, 16, 'k')
    p.rect(ax, y0 + 32, 5, 14, 'W'); p.vline(ax + 4, y0 + 32, 14, 'a'); p.vline(ax, y0 + 32, 2, 'a')
    p.hline(ax, y0 + 44, 5, 'm')
    p.rect(ax, y0 + 46, 5, 4, 'h'); p.hline(ax, y0 + 49, 5, 'f'); p.vline(ax - 1, y0 + 46, 4, 'k'); p.vline(ax + 5, y0 + 46, 4, 'k')
    p.hline(ax, y0 + 50, 5, 'k')
    p.px(ax - 1, y0 + 31, '.'); p.px(ax + 5, y0 + 31, '.')

def player(img):
    from PIL import Image
    p = HPen(img)
    dirs = ['down', 'left', 'right', 'up']
    for r, d in enumerate(dirs):
        for c in range(5):
            bob = 2 if c in (1, 3) else 0
            x0, y0 = c * 32, r * 64
            if d in ('left', 'right'):
                # paint the right-facing frame on a scratch image, mirror it for left
                scratch = img.crop((x0, y0, x0 + 32, y0 + 64))
                if d == 'left': scratch = scratch.transpose(Image.FLIP_LEFT_RIGHT)
                sp = HPen(scratch)
                side_body(sp, 0, bob, c)
                head(sp, 0, bob, 'right', blink=(c == 4))
                coat_detail(sp, 0, bob, 'right')
                if d == 'left': scratch = scratch.transpose(Image.FLIP_LEFT_RIGHT)
                img.paste(scratch, (x0, y0))
            else:
                head(p, x0, y0 + bob, d, blink=(c == 4))
                coat_detail(p, x0, y0 + bob, d)
