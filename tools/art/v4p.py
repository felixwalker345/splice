"""
People, v4: drawn to Felix's reference (2026-12-12): a big rounded head (about two fifths of the
height) with large coloured eyes, chunky hair with lit strands, square shoulders as wide as the
head, arms at the sides with hands at the hip, short sturdy legs and chunky shoes, one warm dark
outline round everything, and three or four tones per material lit from the top left.

Same sheet layout and colour keys as v3p, so js/look.js still recolours every look:
  0 under   trousers and shoes                       fixed colours
  1 coat    a lab coat over a shirt                   W light, a mid, m dark (swapped)
  2 skin    head, neck, hands                         h base, f shade, C cheeks, u dark (swapped)
  3+ hair   one block per style in HAIRS              S, T, L, u light to dark (swapped)
  then the cast's extras: glasses, beard, freckles
Outlines use 'q' (plum), which no look swaps, so every figure shares one warm outline.
Each block: four rows (down, left, right, up) of five 24x48 frames (four walk frames and a blink).
"""
import math
from PIL import Image
from v3 import HPen

HAIRS = ('short', 'long', 'curly', 'buzz', 'tails')
EXTRAS = ('glasses', 'beard', 'freckles')
DIRS = ('down', 'left', 'right', 'up')
N4 = ((1, 0), (-1, 0), (0, 1), (0, -1))
LINE = 'q'

def ell(cx, cy, rx, ry):
    return {(x, y) for x in range(int(cx - rx) - 1, int(cx + rx) + 2) for y in range(int(cy - ry) - 1, int(cy + ry) + 2)
            if ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1}

def rect(x, y, w, h): return {(i, j) for i in range(x, x + w) for j in range(y, y + h)}

def edge(pts, x, y, ctx=None):
    return any((x + a, y + b) not in (ctx or pts) for a, b in N4)

def shade(p, pts, light, mid, dark, dy=0, ctx=None, split=None):
    """Outline, then a lit rim top-left and a shaded rim bottom-right; split: x from which it's all shade."""
    for (x, y) in pts:
        if edge(pts, x, y, ctx): k = LINE
        elif (x + 1, y) not in pts or (x, y + 1) not in pts: k = dark
        elif split is not None and x >= split: k = dark
        elif (x - 1, y) not in pts or (x, y - 1) not in pts: k = light
        else: k = mid
        p.px(x, y + dy, k)

# ------------------------------------------------------------------ shapes (facing down / right / up)

def head(d):
    if d == 'right':
        return ell(12.2, 10, 6.9, 8.4) | {(19, 12), (19, 13)}
    return ell(11.5, 10, 7.3, 8.5)

def torso(d):
    if d in ('down', 'up'):
        return rect(6, 20, 12, 12) | rect(7, 19, 10, 1) | rect(7, 32, 10, 1)
    return rect(8, 20, 8, 12) | rect(9, 19, 6, 1) | rect(9, 32, 7, 1)

def arms(d, f):
    sw = {1: 1, 3: -1}.get(f, 0)
    if d in ('down', 'up'):
        return [rect(3, 20 + sw, 3, 10) | {(4, 19 + sw), (5, 19 + sw)}, rect(18, 20 - sw, 3, 10) | {(18, 19 - sw), (19, 19 - sw)}]
    s = {1: 2, 3: -2}.get(f, 0)
    return [{(x + (s * (y - 20)) // 9, y) for x in range(10, 14) for y in range(20, 30)} | {(11, 19), (12, 19)}]

def hands(d, f):
    sw = {1: 1, 3: -1}.get(f, 0)
    if d in ('down', 'up'):
        return [rect(3, 30 + sw, 3, 3), rect(18, 30 - sw, 3, 3)]
    s = {1: 2, 3: -2}.get(f, 0)
    return [rect(10 + s, 30, 4, 3)]

def legs(d, f):
    out = []
    if d in ('down', 'up'):
        for i, lx in enumerate((7, 13)):
            lift = 1 if (f == 1 and i == 0) or (f == 3 and i == 1) else 0
            leg = rect(lx, 33, 4, 10 - lift)
            sx = lx - 1 if i == 0 else lx
            shoe = rect(sx, 42 - lift, 5, 5) - {(sx, 42 - lift), (sx + 4, 42 - lift)}
            out.append((leg, shoe, True))
    else:
        st = {1: 2, 3: -2}.get(f, 0)
        for off, near in ((-st, False), (st, True)):
            lx = 10 + off
            leg = rect(lx, 33, 4, 10)
            shoe = rect(lx, 42, 6, 5) - {(lx + 5, 42)}
            out.append((leg, shoe, near))
    return out

def hair_pts(style, d):
    hd = head(d)
    if d == 'up':
        cap = {(x, y) for (x, y) in ell(11.5, 9.6, 8.0, 9.0) if y <= 17}
    elif d == 'right':
        cap = {(x, y) for (x, y) in ell(11.8, 9.4, 7.6, 8.9) if y <= 6 or (x <= 11 and y <= 15) or (y <= 8 and x <= 17)}
    else:
        # a fringe in chunky locks: deeper at the sides, parted a little off centre
        fringe = {4: 10, 5: 9, 6: 8, 7: 9, 8: 8, 9: 7, 10: 8, 11: 7, 12: 7, 13: 8, 14: 7, 15: 8, 16: 8, 17: 9, 18: 10, 19: 11}
        cap = {(x, y) for (x, y) in ell(11.5, 9.4, 8.1, 9.0) if y <= fringe.get(x, 12) or x <= 4 or x >= 19}
        cap = {(x, y) for (x, y) in cap if y <= 13}
    if style == 'buzz':
        return {(x, y) for (x, y) in ell(11.5 if d != 'right' else 12, 9.6, 7.5, 8.6) if (y <= 5 if d != 'up' else y <= 15)
                or (d == 'right' and x <= 9 and y <= 12)}
    if style == 'curly':
        big = set()
        for x in range(-1, 25):
            for y in range(-1, 22):
                a = math.atan2(y - 9, x - 11.5)
                if math.hypot(x - 11.5, (y - 9) * 1.04) <= 9.0 + 0.9 * math.sin(a * 7): big.add((x, y))
        if d == 'up': return {(x, y) for (x, y) in big if y <= 17}
        face = {(x, y) for (x, y) in hd if y >= 8 and ((d == 'down' and 6 <= x <= 17) or (d == 'right' and x >= 12))}
        return {(x, y) for (x, y) in big if y <= 14} - face
    if style == 'long':
        if d == 'down': cap |= rect(3, 9, 3, 15) | rect(18, 9, 3, 15)
        elif d == 'up': cap |= rect(5, 14, 14, 10)
        else: cap |= rect(5, 9, 6, 15)
    if style == 'tails':
        if d in ('down', 'up'): cap |= ell(2.5, 14, 2.4, 4.0) | ell(20.5, 14, 2.4, 4.0)
        else: cap |= ell(5, 14, 2.4, 4.0)
    return cap

# ------------------------------------------------------------------ layers

def draw_under(p, d, f):
    for (leg, shoe, near) in legs(d, f):
        shade(p, leg, 't' if near else 's', 's' if near else 'p', 'p')
        shade(p, shoe, 'L', 'L', 'u')
        top = min(y for _, y in shoe); sx = min(x for x, _ in shoe)
        p.px(sx + 1, top + 1, 'T'); p.px(sx + 2, top + 1, 'T')
        for x in range(sx, sx + 6):
            if (x, top + 3) in shoe and not edge(shoe, x, top + 3): p.px(x, top + 3, 'u')

def draw_coat(p, d, f, bob):
    t = torso(d)
    shade(p, t, 'W', 'W', 'a', bob, split=15 if d != 'right' else 14)
    for arm in arms(d, f):
        shade(p, arm, 'W', 'W', 'a', bob, ctx=arm if d in ('left', 'right') else arm | t)
        lo = max(y for _, y in arm)
        for (x, y) in arm:  # cuff
            if y == lo - 1 and not edge(arm, x, y, arm | t): p.px(x, y + bob, 'a')
    if d == 'down':
        # shirt and collar in the open neck, lapels, a front edge, buttons, pockets, a pen
        for y in range(19, 25):
            half = max(0, 3 - (y - 19) // 2)
            for x in range(12 - half, 12 + half): p.px(x, y + bob, 'y')
            p.px(11 - half, y + bob, 'a'); p.px(12 + half, y + bob, 'm')
        p.px(10, 19 + bob, 'c'); p.px(13, 19 + bob, 'n'); p.px(11, 20 + bob, 'c')
        for y in range(25, 32): p.px(12, y + bob, 'a')
        for y in (26, 29): p.px(11, y + bob, 'm')
        for x in range(7, 10): p.px(x, 28 + bob, 'a')
        for x in range(14, 17): p.px(x, 28 + bob, 'm')
        for x in range(14, 17): p.px(x, 22 + bob, 'a')
        p.px(15, 21 + bob, 'R'); p.px(15, 20 + bob, 'R'); p.px(16, 21 + bob, 'y')
    elif d == 'right':
        for y in range(19, 23): p.px(15, y + bob, 'y')
        p.px(14, 19 + bob, 'a')
        for y in range(23, 32): p.px(15, y + bob, 'a')
        for x in range(10, 13): p.px(x, 28 + bob, 'a')
    else:
        for y in range(24, 32): p.px(12, y + bob, 'a')
        for x in range(9, 15): p.px(x, 26 + bob, 'a')
        p.px(9, 26 + bob, 'm'); p.px(14, 26 + bob, 'm')
        for x in range(8, 16): p.px(x, 20 + bob, 'a')

def draw_skin(p, d, f, bob, blink):
    shade(p, rect(9, 17, 6, 3), 'f', 'f', 'f', bob)
    hd = head(d)
    shade(p, hd, 'h', 'h', 'f', bob, split=17 if d == 'down' else None)
    for hand in hands(d, f):
        shade(p, hand, 'h', 'h', 'f', bob)
    if d == 'down':
        for ex in (7, 15):
            if blink:
                p.px(ex, 13 + bob, LINE); p.px(ex + 1, 13 + bob, LINE)
            else:
                p.px(ex, 11 + bob, LINE); p.px(ex + 1, 11 + bob, LINE); p.px(ex - 1 if ex < 10 else ex + 2, 11 + bob, LINE)
                p.px(ex, 12 + bob, 'o'); p.px(ex + 1, 12 + bob, 'W')
                p.px(ex, 13 + bob, 'P'); p.px(ex + 1, 13 + bob, 'o')
        p.px(12, 14 + bob, 'f'); p.px(12, 15 + bob, 'f')
        p.px(11, 17 + bob, 'u'); p.px(12, 17 + bob, 'u')
        p.px(5, 15 + bob, 'C'); p.px(6, 15 + bob, 'C'); p.px(17, 15 + bob, 'C'); p.px(18, 15 + bob, 'C')
    elif d == 'right':
        if blink:
            p.px(15, 13 + bob, LINE); p.px(16, 13 + bob, LINE)
        else:
            p.px(15, 11 + bob, LINE); p.px(16, 11 + bob, LINE); p.px(17, 11 + bob, LINE)
            p.px(15, 12 + bob, 'o'); p.px(16, 12 + bob, 'W'); p.px(15, 13 + bob, 'P'); p.px(16, 13 + bob, 'o')
        p.px(18, 14 + bob, 'f'); p.px(17, 17 + bob, 'u'); p.px(18, 17 + bob, 'u'); p.px(15, 15 + bob, 'C'); p.px(16, 15 + bob, 'C')
        for (x, y) in ((9, 11), (9, 12), (10, 12), (9, 13)): p.px(x, y + bob, 'f')  # ear

def draw_hair(p, style, d, bob):
    pts = hair_pts(style, d)
    hd = head(d)
    for (x, y) in pts:
        out = [(x + a, y + b) for a, b in N4 if (x + a, y + b) not in pts]
        if out: k = LINE if any(o not in hd for o in out) or d == 'up' else 'u'
        else:
            light = math.hypot(x - 8, (y - 3) * 1.3)
            k = 'S' if light < 2.2 else 'T' if light < 5.5 else 'L' if light < 10 else 'u'
            if k in ('T', 'L') and (x * 2 + y) % 7 == 0: k = 'u' if k == 'L' else 'L'   # strands
            if (x, y + 1) not in pts and (x, y + 1) in hd: k = 'u'                       # shade over the face
        p.px(x, y + bob, k)
    if d == 'down':
        for x in (6, 7, 8, 15, 16, 17): p.px(x, 10 + bob, 'u')  # brows
    elif d == 'right':
        for x in (15, 16, 17): p.px(x, 10 + bob, 'u')

def draw_extra(p, kind, d, bob):
    if kind == 'glasses':
        if d == 'down':
            for lx in (5, 14):
                for (x, y) in rect(lx, 10, 5, 5) - rect(lx + 1, 11, 3, 3): p.px(x, y + bob, 's' if y > 10 else 't')
            for x in range(10, 14): p.px(x, 11 + bob, 's')
        elif d == 'right':
            for (x, y) in rect(14, 10, 5, 5) - rect(15, 11, 3, 3): p.px(x, y + bob, 's' if y > 10 else 't')
            for x in range(9, 14): p.px(x, 11 + bob, 's')
        else:
            p.px(4, 11 + bob, 's'); p.px(19, 11 + bob, 's')
    elif kind == 'beard':
        hd = head(d)
        for (x, y) in hd:
            if d == 'down' and y >= 14 and not (10 <= x <= 13 and y == 17):
                p.px(x, y + bob, LINE if edge(hd, x, y) else 'T' if (x + y) % 4 == 0 else 'L')
            if d == 'right' and y >= 14 and x >= 11 and not (x >= 16 and y == 17):
                p.px(x, y + bob, LINE if edge(hd, x, y) else 'T' if (x + y) % 4 == 0 else 'L')
        if d == 'down':
            for x in range(9, 15): p.px(x, 16 + bob, 'L')
            p.px(9, 16 + bob, 'u'); p.px(14, 16 + bob, 'u')
    elif kind == 'freckles':
        for (x, y) in {'down': ((6, 14), (7, 15), (16, 14), (17, 15), (16, 16)), 'right': ((15, 14), (16, 15), (14, 15))}.get(d, ()):
            p.px(x, y + bob, 'f')

def player():
    blocks = ['under', 'coat', 'skin'] + list(HAIRS) + list(EXTRAS)
    img = Image.new('RGBA', (120, 192 * len(blocks)), (0, 0, 0, 0))
    for b, layer in enumerate(blocks):
        for r, d in enumerate(DIRS):
            for c in range(5):
                f = c if c < 4 else 0
                frame = Image.new('RGBA', (24, 48), (0, 0, 0, 0))
                p = HPen(frame)
                base = 'right' if d == 'left' else d
                bob = 1 if f in (1, 3) else 0
                if layer == 'under': draw_under(p, base, f)
                elif layer == 'coat': draw_coat(p, base, f, bob)
                elif layer == 'skin': draw_skin(p, base, f, bob, blink=(c == 4))
                elif layer in EXTRAS: draw_extra(p, layer, base, bob)
                else: draw_hair(p, layer, base, bob)
                if d == 'left': frame = frame.transpose(Image.FLIP_LEFT_RIGHT)
                img.paste(frame, (c * 24, b * 192 + r * 48))
    return img
