"""
Floor and wall tiles for the lab, 16x16 each, drawn by hand. Run: python3 tools/art/tiles.py

Sheet (assets/world/tiles.png), one row of 16px cells:
  0 floor   1 floor, scuffed   2 wall top with pipes   3 wall face   4 wall face with skirting
  5 side wall, left   6 side wall, right   7 front wall   8 doormat   9 front wall corner
Then windows, 32x32 each, from x=0 on the second row: day, night.
"""
from draw import Pen

def floor(p, ox, scuffed=False):
    p.rect(ox, 0, 16, 16, 's')
    p.hline(ox, 0, 15, 't')
    p.vline(ox, 0, 15, 't')
    p.hline(ox, 15, 16, 'p')
    p.vline(ox + 15, 0, 16, 'p')
    p.dots([(ox + 5, 4), (ox + 11, 9), (ox + 3, 12)], 'p')
    p.dots([(ox + 6, 4), (ox + 12, 9)], 't')
    if scuffed:
        p.dots([(ox + 8, 6), (ox + 9, 7), (ox + 10, 7), (ox + 11, 8)], 'p')
        p.dots([(ox + 2, 3), (ox + 13, 13)], 'm')

def bricks(p, ox, rows=16):
    p.rect(ox, 0, 16, rows, 'k')
    for r in range(0, rows, 4):
        off = 0 if (r // 4) % 2 == 0 else 4
        for bx in range(-8 + off, 16, 8):
            x0, x1 = max(bx, 0), min(bx + 7, 16)
            if x1 <= x0: continue
            p.rect(ox + x0, r, x1 - x0, 3, 'p')
            p.hline(ox + x0, r, x1 - x0, 's')

def wall_top(p, ox):
    p.rect(ox, 0, 16, 16, 'k')
    p.hline(ox, 15, 16, 'p')
    # a run of pipe along the top of the wall
    p.hline(ox, 6, 16, 'm'); p.hline(ox, 7, 16, 't'); p.hline(ox, 8, 16, 't'); p.hline(ox, 9, 16, 's')
    p.rect(ox + 6, 5, 3, 6, 's'); p.hline(ox + 6, 5, 3, 't')   # a bracket
    p.hline(ox, 12, 16, 'x'); p.hline(ox, 13, 16, 'q')          # a thin red cable
    bricks_pen = None

def wall_face(p, ox, skirting=False):
    bricks(p, ox)
    if skirting:
        p.rect(ox, 12, 16, 4, 's')
        p.hline(ox, 12, 16, 't')
        p.hline(ox, 15, 16, 'k')

def side(p, ox, left=True):
    p.rect(ox, 0, 16, 16, 'k')
    if left:
        p.vline(ox + 13, 0, 16, 'p'); p.vline(ox + 14, 0, 16, 's'); p.vline(ox + 15, 0, 16, 'p')
    else:
        p.vline(ox, 0, 16, 'p'); p.vline(ox + 1, 0, 16, 's'); p.vline(ox + 2, 0, 16, 'p')

def front(p, ox):
    p.rect(ox, 0, 16, 16, 'k')
    p.hline(ox, 0, 16, 'p'); p.hline(ox, 1, 16, 's'); p.hline(ox, 2, 16, 'p')

def doormat(p, ox):
    """Half of a doormat; two side by side make one long mat across the doorway."""
    floor(p, ox)
    p.rect(ox, 3, 16, 10, 'r')
    p.hline(ox, 3, 16, 'k'); p.hline(ox, 12, 16, 'k')
    p.hline(ox, 4, 16, 'e')
    for x in range(ox + 1, ox + 16, 3): p.vline(x, 6, 5, 'e')

def window(p, ox, oy, night=False):
    # sky, then hills, inside a metal frame
    sky = ['n', 'n', 'n', 'n', 'b', 'b'] if night else ['y', 'y', 'y', 'c', 'c', 'a']
    for j in range(3, 27):
        p.hline(ox + 3, oy + j, 26, sky[min(5, (j - 3) // 4)])
    hills = [8, 7, 6, 6, 5, 5, 6, 7, 7, 6, 5, 4, 4, 5, 6, 7, 8, 8, 7, 6, 6, 5, 5, 6, 7, 8]
    for i, hgt in enumerate(hills):
        top = 27 - hgt
        p.vline(ox + 3 + i, oy + top, hgt, 'b' if night else 'o')
        p.px(ox + 3 + i, oy + top, 'P' if night else 'g')
        if hgt > 5: p.vline(ox + 3 + i, oy + 24, 3, 'k' if night else 'P')
    if night:
        p.dots([(ox + 6, oy + 6), (ox + 12, oy + 9), (ox + 21, oy + 5), (ox + 25, oy + 11), (ox + 9, oy + 14)], 'W')
        p.dots([(ox + 17, oy + 12), (ox + 5, oy + 11)], 'm')
        p.rect(ox + 20, oy + 7, 4, 4, 'S'); p.dots([(ox + 20, oy + 7), (ox + 23, oy + 10)], 'n'); p.px(ox + 21, oy + 8, 'W')
    else:
        p.rect(ox + 6, oy + 7, 7, 2, 'W'); p.rect(ox + 8, oy + 6, 3, 1, 'W'); p.hline(ox + 6, oy + 9, 7, 'a')
        p.rect(ox + 19, oy + 12, 5, 2, 'W'); p.hline(ox + 19, oy + 14, 5, 'a')
    # frame and mullions
    p.rect(ox, oy, 32, 3, 'k'); p.rect(ox, oy + 27, 32, 5, 'k')
    p.rect(ox, oy, 3, 32, 'k'); p.rect(ox + 29, oy, 3, 32, 'k')
    p.hline(ox + 1, oy + 1, 30, 't'); p.vline(ox + 1, oy + 1, 27, 't'); p.vline(ox + 30, oy + 1, 27, 's')
    p.vline(ox + 15, oy + 2, 26, 'k'); p.vline(ox + 16, oy + 2, 26, 't')
    p.hline(ox + 2, oy + 14, 28, 'k'); p.hline(ox + 2, oy + 15, 28, 't')
    p.dots([(ox + 4, oy + 4), (ox + 5, oy + 5), (ox + 18, oy + 4), (ox + 19, oy + 5)], 'W' if not night else 's')
    # sill
    p.hline(ox, oy + 27, 32, 'a'); p.hline(ox, oy + 28, 32, 'm'); p.hline(ox, oy + 29, 32, 't')

def build():
    p = Pen(160, 48)
    floor(p, 0); floor(p, 16, scuffed=True); wall_top(p, 32); wall_face(p, 48); wall_face(p, 64, skirting=True)
    side(p, 80, True); side(p, 96, False); front(p, 112); doormat(p, 128); p.rect(144, 0, 16, 16, 'k')
    window(p, 0, 16, night=False); window(p, 32, 16, night=True)
    return p.img

if __name__ == '__main__':
    import os
    out = os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'world', 'tiles.png')
    build().save(out); print('wrote', os.path.normpath(out))
