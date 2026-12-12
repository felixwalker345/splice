"""
People, v4: adult proportions (a head about a quarter of the height), layered clothes, warm
coloured outlines, lit from the top left. Same sheet layout and colour keys as v3p, so the
game's recolouring (js/look.js) still works:

  0 under   trousers and shoes                       fixed colours
  1 coat    a lab coat over a shirt and tie           W light, a mid, m dark (swapped)
  2 skin    head, neck, hands                         h base, f shade, C cheeks, u dark (swapped)
  3+ hair   one block per style in HAIRS              S, T, L, u light to dark (swapped)
  then the cast's extras: glasses, beard, freckles

Each block: four rows (down, left, right, up) of five 24x48 frames (four walk frames and a blink).
"""
import math
from PIL import Image
from v3 import HPen

HAIRS = ('short', 'long', 'curly', 'buzz', 'tails')
EXTRAS = ('glasses', 'beard', 'freckles')
DIRS = ('down', 'left', 'right', 'up')
N4 = ((1, 0), (-1, 0), (0, 1), (0, -1))

def ell(cx, cy, rx, ry):
    return {(x, y) for x in range(int(cx - rx) - 1, int(cx + rx) + 2) for y in range(int(cy - ry) - 1, int(cy + ry) + 2)
            if ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1}

def rect(x, y, w, h): return {(i, j) for i in range(x, x + w) for j in range(y, y + h)}

def shade(p, pts, light, mid, dark, line, dy=0, dark_from=None, ctx=None):
    """Fill a shape lit from the top left: an outline, a lit inner rim on the top and left,
    a shaded inner rim on the bottom and right (and everything right of dark_from)."""
    for (x, y) in pts:
        if any((x + a, y + b) not in (ctx or pts) for a, b in N4): k = line
        elif (x + 1, y) not in pts or (x, y + 1) not in pts or (x + 2, y) not in pts: k = dark
        elif dark_from is not None and x >= dark_from: k = dark
        elif (x - 1, y) not in pts or (x, y - 1) not in pts or (x - 2, y) not in pts: k = light
        else: k = mid
        p.px(x, y + dy, k)

# ------------------------------------------------------------------ shapes

def head(d):
    if d == 'right':
        h = ell(12, 9, 5.3, 6.4) | {(18, 10), (18, 11)}
    else:
        h = ell(11.5, 9, 5.6, 6.4)
        if d == 'down': h |= {(5, 9), (5, 10), (18, 9), (18, 10)}
    return h

def legs(d, f):
    """Two legs and two shoes: [(leg pts, shoe pts, near)]. Legs taper from thigh to ankle."""
    out = []
    def leg_at(lx, top, bottom, lean=0):
        pts = set()
        for y in range(top, bottom):
            k = (y - top) / max(1, bottom - top)
            w = 3 if k < 0.62 else 2
            x0 = lx + (1 if (w == 2 and lean >= 0) else 0) + (lean if k > 0.5 else 0)
            pts |= {(x0 + i, y) for i in range(w)}
        return pts
    if d in ('down', 'up'):
        for i, lx in enumerate((8, 13)):
            lift = 2 if (f == 1 and i == 0) or (f == 3 and i == 1) else 0
            leg = leg_at(lx, 29, 43 - lift, 0 if i == 0 else -1)
            sx = lx - (1 if i == 0 else 0)
            shoe = rect(sx, 43 - lift, 4, 4) - {(sx, 43 - lift), (sx + 3, 43 - lift)}
            out.append((leg, shoe, True))
    else:
        st = {1: 3, 3: -3}.get(f, 0)
        for off, near in ((-st, False), (st, True)):
            lx = 10 + off
            leg = leg_at(lx + 1, 29, 43)
            shoe = rect(lx + 1, 43, 5, 4) - {(lx + 5, 43), (lx + 1, 43)}
            out.append((leg, shoe, near))
    return out

# the coat's outline row by row (left, right), shaped: round shoulders, a waist, a curved hem
COAT_DOWN = {16: (8, 15), 17: (7, 16), 18: (7, 16), 19: (7, 16), 20: (7, 16), 21: (7, 16), 22: (8, 15), 23: (8, 15),
             24: (8, 15), 25: (8, 15), 26: (7, 16), 27: (7, 16), 28: (7, 16), 29: (7, 16), 30: (7, 16), 31: (8, 15), 32: (10, 13)}
COAT_SIDE = {16: (10, 14), 17: (9, 15), 18: (9, 15), 19: (9, 15), 20: (9, 15), 21: (9, 15), 22: (10, 14), 23: (10, 14),
             24: (10, 14), 25: (10, 14), 26: (9, 15), 27: (9, 15), 28: (9, 15), 29: (9, 15), 30: (9, 15), 31: (10, 14)}

def torso(d):
    rows = COAT_DOWN if d in ('down', 'up') else COAT_SIDE
    return {(x, y) for y, (a, b) in rows.items() for x in range(a, b + 1)}

def arms(d, f):
    sw = {1: 1, 3: -1}.get(f, 0)
    if d in ('down', 'up'):
        left = {(x, y + sw) for y in range(18, 27) for x in ((5, 6) if y < 19 else (4, 5, 6) if y < 23 else (5, 6, 7) if y > 24 else (4, 5, 6))}
        right = {(x, y - sw) for y in range(18, 27) for x in ((17, 18) if y < 19 else (17, 18, 19) if y < 23 else (16, 17, 18) if y > 24 else (17, 18, 19))}
        return [left, right]
    s = {1: 2, 3: -2}.get(f, 0)
    return [{(x + (s * (y - 18)) // 9, y) for x in range(10, 13) for y in range(18, 27)} | {(11, 17)}]

def hands(d, f):
    sw = {1: 1, 3: -1}.get(f, 0)
    if d in ('down', 'up'):
        return [rect(5, 27 + sw, 3, 2) - {(7, 28 + sw)}, rect(16, 27 - sw, 3, 2) - {(16, 28 - sw)}]
    s = {1: 2, 3: -2}.get(f, 0)
    return [rect(10 + s, 27, 3, 2)]

def hair_pts(style, d):
    if d == 'right':
        base = {(x, y) for (x, y) in ell(11.4, 8.0, 6.4, 7.2) if y <= 5 or (x <= 10 and y <= 12) or (y <= 6 and x <= 16)}
    elif d == 'up':
        base = {(x, y) for (x, y) in ell(11.5, 8.6, 6.2, 7.0) if y <= 14}
    else:
        base = {(x, y) for (x, y) in ell(11.5, 8.0, 6.7, 7.2) if y <= 5 or (y == 6 and x not in range(11, 13)) or ((x <= 6 or x >= 17) and y <= 10)}
    if style == 'buzz':
        if d == 'up': return {(x, y) for (x, y) in ell(11.5, 9, 5.8, 6.6) if y <= 13}
        return {(x, y) for (x, y) in ell(11.5 if d != 'right' else 11.8, 8.8, 6.0, 6.8) if y <= 5 or (y == 6 and (x <= 7 or x >= 16)) or (d == 'right' and x <= 9 and y <= 10)}
    if style == 'curly':
        big = set()
        for x in range(0, 24):
            for y in range(0, 20):
                a = math.atan2(y - 8, x - 11.5)
                if math.hypot(x - 11.5, (y - 8) * 1.05) <= 7.4 + 0.8 * math.sin(a * 8): big.add((x, y))
        face = head(d) - base
        cut = {(x, y) for (x, y) in face if (d == 'down' and y >= 7 and 7 <= x <= 16) or (d == 'right' and y >= 7 and x >= 12)}
        keep = {(x, y) for (x, y) in big if y <= 12 or d == 'up'}
        return keep - cut if d != 'up' else keep
    if style == 'long':
        if d == 'down': base |= rect(5, 6, 2, 16) | rect(17, 6, 2, 16) | {(4, 10), (4, 11), (19, 10), (19, 11)}
        elif d == 'up': base |= rect(6, 12, 12, 10)
        else: base |= rect(6, 6, 5, 16)
    if style == 'tails':
        if d in ('down', 'up'): base |= ell(3.5, 12, 2.1, 3.6) | ell(19.5, 12, 2.1, 3.6)
        else: base |= ell(6, 12, 2.1, 3.6)
    return base

# ------------------------------------------------------------------ layers

def draw_under(p, d, f):
    for (leg, shoe, near) in legs(d, f):
        shade(p, leg, 't' if near else 's', 's' if near else 'p', 'p', 'q')
        shade(p, shoe, 'T', 'L', 'u', 'q')
        top = min(y for _, y in shoe)
        sx = min(x for x, _ in shoe)
        p.px(sx + 1, top + 1, 'S')  # shine on the toe
        for x in range(sx, sx + 6):
            if (x, top + 3) in shoe: p.px(x, top + 3, 'q')  # the sole

def draw_coat(p, d, f, bob):
    t = torso(d)
    shade(p, t, 'W', 'W', 'a', 's', bob, dark_from=15 if d != 'right' else 14)
    for arm in arms(d, f):  # sleeves: outlined only against the background, a soft crease against the body
        shade(p, arm, 'W', 'W', 'a', 's', bob, ctx=arm | t)
    if d == 'down':
        # open front: shirt and tie in the V, lapels either side
        for y in range(16, 23):
            half = max(0, 3 - (y - 16) // 2)
            for x in range(12 - half, 12 + half):
                p.px(x, y + bob, 'y' if (y + x) % 5 else 'c')
            p.px(11 - half, y + bob, 'a'); p.px(12 + half, y + bob, 'm')
        for y in range(17, 22): p.px(11, y + bob, 'R'); p.px(12, y + bob, 'i')
        p.px(11, 16 + bob, 'n'); p.px(12, 16 + bob, 'n')
        for y in range(23, 32): p.px(12, y + bob, 'a')  # the coat's front edge
        for y in (24, 28): p.px(11, y + bob, 'm')
        for x in range(8, 10): p.px(x, 27 + bob, 'a')  # hip pocket
        for x in range(14, 16): p.px(x, 27 + bob, 'm')
        for x in range(14, 16): p.px(x, 19 + bob, 'a')  # breast pocket and a pen
        p.px(14, 18 + bob, 'O'); p.px(14, 17 + bob, 'G')
        for (x, y) in ((9, 17), (9, 18), (10, 19)): p.px(x, y + bob, 'y')  # lanyard
        for (x, y, k) in ((9, 20, 'S'), (10, 20, 'S'), (9, 21, 'S'), (10, 21, 'k'), (9, 22, 'T'), (10, 22, 'T')): p.px(x, y + bob, k)
        for arm, cy in ((0, 26), (1, 26)):  # cuffs
            for x in ((5, 6, 7) if arm == 0 else (16, 17, 18)): p.px(x, cy + ({1: 1, 3: -1}.get(f, 0) * (1 if arm == 0 else -1)) + bob, 'a')
    elif d == 'right':
        for y in range(16, 20): p.px(14, y + bob, 'y'); p.px(15, y + bob, 'R' if y > 16 else 'y')
        for y in range(20, 31): p.px(14, y + bob, 'a')
        for x in range(10, 12): p.px(x, 27 + bob, 'a')
    else:
        for y in range(22, 31): p.px(12, y + bob, 'a')  # back seam
        for x in range(9, 15): p.px(x, 24 + bob, 'a')  # belt tab
        p.px(9, 24 + bob, 'm'); p.px(14, 24 + bob, 'm')
        for x in range(9, 15): p.px(x, 16 + bob, 'a')  # collar

def draw_skin(p, d, f, bob, blink):
    shade(p, rect(10, 14, 4, 2), 'f', 'f', 'f', 'u', bob)
    hd = head(d)
    shade(p, hd, 'h', 'h', 'f', 'u', bob, dark_from=16 if d == 'down' else None)
    for hand in hands(d, f):
        shade(p, hand, 'h', 'h', 'f', 'u', bob)
    if d == 'down':
        for ex in (8, 14):
            if blink: p.px(ex, 10 + bob, 'u'); p.px(ex + 1, 10 + bob, 'u')
            else:
                p.px(ex, 9 + bob, 'k'); p.px(ex + 1, 9 + bob, 'W'); p.px(ex, 10 + bob, 'n'); p.px(ex + 1, 10 + bob, 'k')
        p.px(12, 11 + bob, 'f'); p.px(11, 12 + bob, 'f')
        p.px(11, 13 + bob, 'u'); p.px(12, 13 + bob, 'u'); p.px(10, 12 + bob, 'C') if False else None
        p.px(7, 12 + bob, 'C'); p.px(16, 12 + bob, 'C')
        p.px(5, 10 + bob, 'f'); p.px(18, 10 + bob, 'f')
    elif d == 'right':
        if blink: p.px(15, 10 + bob, 'u'); p.px(16, 10 + bob, 'u')
        else: p.px(15, 9 + bob, 'k'); p.px(16, 9 + bob, 'W'); p.px(15, 10 + bob, 'n'); p.px(16, 10 + bob, 'k')
        p.px(17, 12 + bob, 'f'); p.px(16, 13 + bob, 'u'); p.px(17, 13 + bob, 'u'); p.px(15, 12 + bob, 'C')
        p.px(10, 9 + bob, 'f'); p.px(10, 10 + bob, 'f'); p.px(11, 10 + bob, 'u')  # ear

def draw_hair(p, style, d, bob):
    pts = hair_pts(style, d)
    for (x, y) in pts:
        if any((x + a, y + b) not in pts and (x + a, y + b) not in head(d) for a, b in N4): k = 'u'
        elif any((x + a, y + b) not in pts for a, b in N4): k = 'u'   # where it meets the face
        elif x >= 15 or y >= 9: k = 'L'
        elif y <= 3 and x <= 12: k = 'T'
        else: k = 'L' if (x + 2 * y) % 4 == 0 else 'T'
        p.px(x, y + bob, k)
    # strands of highlight following the shape
    for (x, y) in pts:
        if p.img.getpixel((x, y + bob))[3] and 7 <= x <= 12 and 2 <= y <= 4 and (x - y) % 3 == 0: p.px(x, y + bob, 'S')
    if d == 'down':
        for x in (8, 9, 14, 15): p.px(x, 7 + bob, 'u')  # brows
    elif d == 'right':
        for x in (15, 16): p.px(x, 7 + bob, 'u')

def draw_extra(p, kind, d, bob):
    if kind == 'glasses':
        if d == 'down':
            for lx in (7, 13):
                for (x, y) in rect(lx, 8, 4, 4) - rect(lx + 1, 9, 2, 2): p.px(x, y + bob, 't' if y == 8 else 's')
                p.px(lx + 2, 9 + bob, 'W')
            p.px(11, 9 + bob, 's'); p.px(12, 9 + bob, 's'); p.px(6, 9 + bob, 's'); p.px(17, 9 + bob, 's')
        elif d == 'right':
            for (x, y) in rect(14, 8, 4, 4) - rect(15, 9, 2, 2): p.px(x, y + bob, 's')
            p.px(16, 9 + bob, 'W')
            for x in range(10, 14): p.px(x, 9 + bob, 's')
        else:
            p.px(5, 9 + bob, 's'); p.px(18, 9 + bob, 's')
    elif kind == 'beard':
        hd = head(d)
        for (x, y) in hd:
            if d == 'down' and y >= 11 and not (10 <= x <= 13 and y == 13):
                edge = any((x + a, y + b) not in hd for a, b in N4)
                p.px(x, y + bob, 'u' if edge or y == 15 else 'T' if (x + y) % 4 == 0 else 'L')
            if d == 'right' and y >= 11 and x >= 11 and not (x >= 16 and y == 13):
                edge = any((x + a, y + b) not in hd for a, b in N4)
                p.px(x, y + bob, 'u' if edge else 'T' if (x + y) % 4 == 0 else 'L')
        if d == 'down':
            for x in range(9, 15): p.px(x, 12 + bob, 'L')
            p.px(9, 12 + bob, 'u'); p.px(14, 12 + bob, 'u')
    elif kind == 'freckles':
        for (x, y) in {'down': ((7, 11), (8, 12), (15, 11), (16, 11), (15, 12)), 'right': ((15, 11), (16, 12), (14, 12))}.get(d, ()):
            p.px(x, y + bob, 'f')

# ------------------------------------------------------------------ the sheet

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
