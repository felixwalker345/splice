"""
Tiles for the main lab, 16x16 each, drawn by hand. Run: python3 tools/art/tiles.py

The main lab is warm: honey floorboards, cream plaster walls over a wooden wainscot,
and a copper pipe along the top. Other rooms will get their own sheets and colours.

Sheet (assets/world/tiles.png), first row of 16px cells:
  0-2 floorboards (plain, knot, nail and scuff)   3 wall top with the copper pipe
  4 plaster under the cornice   5 plaster   6 wainscot with skirting
  7 side wall, left   8 side wall, right   9 front wall   10 doormat half   11 dark
Second row, from x=0: window with curtains by day, then by night, 48x48 each.
"""
from draw import Pen

def planks(p, ox, variant=0):
    """Long boards running across the room: 4px each, a dark seam, a soft lit edge.
    Board ends only show on the variants, which the room scatters, so the joints
    never line up into a brick pattern."""
    joints = [(), ((1, 6), (3, 13)), ((0, 2), (2, 10))][variant]
    for b in range(4):
        y = b * 4
        p.hline(ox, y, 16, 'u')
        p.rect(ox, y + 1, 16, 3, 'L')
        for x in range(16):
            if (x + b * 5) % 7 < 4: p.px(ox + x, y + 1, 'f')
        # grain: a long faint stroke, offset per board
        g = (b * 6 + variant * 3) % 12
        p.hline(ox + g, y + 2 + b % 2, 4, 'f')
    for (b, jx) in joints:
        y = b * 4
        p.vline(ox + jx, y + 1, 3, 'u')
        p.px(ox + jx + 1, y + 1, 'T')
    if variant == 1:
        p.dots([(ox + 9, 9), (ox + 10, 9)], 'u'); p.px(ox + 10, 10, 'r')
    if variant == 2:
        p.dots([(ox + 4, 6), (ox + 13, 14)], 'q')

def wall_top(p, ox):
    p.rect(ox, 0, 16, 16, 'q')
    p.hline(ox, 0, 16, 'k')
    for x in range(0, 16, 4): p.px(ox + x + 1, 2, 'u')
    # copper pipe with a bracket
    p.hline(ox, 6, 16, 'G'); p.hline(ox, 7, 16, 'O'); p.hline(ox, 8, 16, 'r'); p.hline(ox, 9, 16, 'u')
    p.rect(ox + 10, 5, 2, 6, 'k'); p.px(ox + 10, 5, 't')
    # crown moulding where the wall turns down
    p.hline(ox, 12, 16, 'u'); p.hline(ox, 13, 16, 'L'); p.hline(ox, 14, 16, 'T'); p.hline(ox, 15, 16, 'L')

def plaster(p, ox, top=False):
    p.rect(ox, 0, 16, 16, 'S')
    # a soft speckle so the plaster isn't flat
    for (x, y) in ((2, 3), (9, 1), (13, 6), (5, 9), (11, 12), (1, 14), (7, 5), (14, 10)):
        p.px(ox + x, y, 'T')
    p.dots([(ox + 6, 13), (ox + 12, 3)], 'h')
    if top:
        # the cornice throws a shadow onto the plaster
        p.hline(ox, 0, 16, 'f'); p.hline(ox, 1, 16, 'T')
        for x in range(0, 16, 2): p.px(ox + x, 2, 'T')

def wainscot(p, ox):
    p.rect(ox, 0, 16, 16, 'u')
    p.hline(ox, 0, 16, 'T'); p.hline(ox, 1, 16, 'L'); p.hline(ox, 2, 16, 'q')   # dado rail
    # a raised panel
    p.rect(ox + 2, 4, 12, 7, 'L'); p.hline(ox + 2, 4, 12, 'T'); p.vline(ox + 2, 4, 7, 'f')
    p.hline(ox + 2, 10, 12, 'q'); p.vline(ox + 13, 4, 7, 'q')
    p.rect(ox + 4, 6, 8, 3, 'f'); p.hline(ox + 4, 6, 8, 'L')
    # skirting board
    p.hline(ox, 12, 16, 'q'); p.rect(ox, 13, 16, 3, 'i'); p.hline(ox, 13, 16, 'R'); p.hline(ox, 15, 16, 'k')

def side(p, ox, left=True):
    p.rect(ox, 0, 16, 16, 'q')
    edge = [13, 14, 15] if left else [2, 1, 0]
    for x, k in zip(edge, ('u', 'L', 'k')): p.vline(ox + x, 0, 16, k)
    for y in range(3, 16, 6): p.px(ox + (6 if left else 9), y, 'u')

def front(p, ox):
    p.rect(ox, 0, 16, 16, 'q')
    p.hline(ox, 0, 16, 'k'); p.hline(ox, 1, 16, 'L'); p.hline(ox, 2, 16, 'u')
    for x in range(2, 16, 6): p.px(ox + x, 8, 'u')

def doormat(p, ox):
    planks(p, ox)
    p.rect(ox, 3, 16, 10, 'P'); p.hline(ox, 3, 16, 'k'); p.hline(ox, 12, 16, 'k')
    p.hline(ox, 4, 16, 'o')
    for x in range(ox + 1, ox + 16, 3): p.vline(x, 6, 5, 'o')
    p.dots([(ox + 2, 13), (ox + 6, 13), (ox + 10, 13), (ox + 14, 13)], 'T')   # fringe

def window(p, ox, oy, night=False):
    """48x48: a 32x32 window in a wooden frame, curtains either side, a plant on the sill."""
    wx, wy = ox + 8, oy + 4
    sky = ['k', 'n', 'n', 'n', 'b', 'b'] if night else ['y', 'y', 'c', 'c', 'a', 'S']
    for j in range(2, 28):
        p.hline(wx + 2, wy + j, 28, sky[min(5, (j - 2) * 6 // 26)])
    # distant hills and a tree line
    hills = [9, 8, 7, 7, 6, 6, 7, 8, 9, 9, 8, 7, 6, 5, 5, 6, 7, 8, 9, 10, 9, 8, 7, 7, 8, 9, 10, 10]
    for i, h in enumerate(hills):
        top = wy + 28 - h
        p.vline(wx + 2 + i, top, h, 'b' if night else 'o')
        p.px(wx + 2 + i, top, 'P' if night else 'g')
        if i % 5 in (1, 2):
            p.vline(wx + 2 + i, top - 2, 2, 'P' if not night else 'b')
        p.vline(wx + 2 + i, wy + 25, 3, 'k' if night else 'P')
    if night:
        p.dots([(wx + 5, wy + 5), (wx + 11, wy + 8), (wx + 21, wy + 4), (wx + 26, wy + 10), (wx + 8, wy + 13), (wx + 17, wy + 12)], 'W')
        p.dots([(wx + 14, wy + 6), (wx + 4, wy + 10), (wx + 24, wy + 15)], 'm')
        p.rect(wx + 20, wy + 6, 5, 5, 'S'); p.rect(wx + 21, wy + 5, 3, 7, 'S'); p.rect(wx + 20, wy + 5, 2, 3, 'n')
        p.px(wx + 22, wy + 9, 'T')
    else:
        p.rect(wx + 5, wy + 6, 8, 2, 'W'); p.rect(wx + 7, wy + 5, 4, 1, 'W'); p.hline(wx + 5, wy + 8, 8, 'a')
        p.rect(wx + 19, wy + 11, 6, 2, 'W'); p.rect(wx + 20, wy + 10, 3, 1, 'W'); p.hline(wx + 19, wy + 13, 6, 'a')
        p.dots([(wx + 15, wy + 16), (wx + 16, wy + 15), (wx + 17, wy + 16)], 'k')                     # a bird
    # wooden frame, mullions, glints
    for (x, y, w, h) in ((0, 0, 32, 2), (0, 28, 32, 3), (0, 0, 2, 31), (30, 0, 2, 31)):
        p.rect(wx + x, wy + y, w, h, 'L')
    p.hline(wx, wy, 32, 'T'); p.vline(wx, wy, 31, 'T'); p.vline(wx + 31, wy, 31, 'u')
    p.vline(wx + 15, wy + 2, 26, 'u'); p.vline(wx + 16, wy + 2, 26, 'L')
    p.hline(wx + 2, wy + 14, 28, 'u'); p.hline(wx + 2, wy + 15, 28, 'L')
    glint = 'W' if not night else 's'
    p.dots([(wx + 4, wy + 3), (wx + 5, wy + 4), (wx + 6, wy + 5), (wx + 19, wy + 3), (wx + 20, wy + 4)], glint)
    # sill with a little pot plant
    p.rect(wx - 2, wy + 30, 36, 3, 'T'); p.hline(wx - 2, wy + 30, 36, 'S'); p.hline(wx - 2, wy + 33, 36, 'u')
    p.grid(wx + 22, wy + 22, [
        "..g.o...",
        ".gogo.g.",
        "..ogPo..",
        "...oP...",
        "..kkkk..",
        "..kreek.",
        "..krrrk.",
        "...kkk..",
    ])
    # curtains: a rod, then folds in wine and red, tied back
    p.hline(ox + 2, oy + 1, 44, 'u'); p.hline(ox + 2, oy + 2, 44, 'G'); p.px(ox + 1, oy + 1, 'G'); p.px(ox + 46, oy + 1, 'G')
    for side in (0, 1):
        cx = ox + 1 if side == 0 else ox + 37
        for j in range(3, 42):
            tie = 22 <= j <= 23
            narrow = 1 if 18 < j < 28 else 0
            for i in range(10):
                if narrow and (i > 6 if side == 0 else i < 3): continue
                col = 'i' if i % 3 == 0 else ('R' if i % 3 == 1 else 'i')
                if i % 3 == 2: col = 'C' if j % 7 == 0 else 'R'
                p.px(cx + i, oy + j, 'G' if tie else col)
            p.px(cx + (9 if side == 0 else 0), oy + j, 'q')
        p.hline(cx, oy + 42, 10, 'q')

def build():
    p = Pen(192, 64)
    planks(p, 0, 0); planks(p, 16, 1); planks(p, 32, 2); wall_top(p, 48)
    plaster(p, 64, top=True); plaster(p, 80); wainscot(p, 96)
    side(p, 112, True); side(p, 128, False); front(p, 144); doormat(p, 160); p.rect(176, 0, 16, 16, 'k')
    window(p, 0, 16, night=False); window(p, 48, 16, night=True)
    return p.img

if __name__ == '__main__':
    import os
    out = os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'world', 'tiles.png')
    build().save(out); print('wrote', os.path.normpath(out))
