"""
The player as layers, and the pets, drawn natively at 24px tiles (docs/art-style.md).

The player sheet is a stack of 120x192 blocks, each four rows (down, left, right, up)
of five 24x48 frames (four walk frames and a blink). The game recolours each block and
lays them on top of each other in this order, so one drawing covers every look:

  0 under   trousers and shoes          (fixed colours)
  1 coat    the coat: W fill, a shade, m buttons
  2 skin    face, neck and hands: h skin, f shade, C cheeks, u mouth
  3+ hair   one block per style in HAIRS: S, T, L, u from light to dark

js/look.js holds the colour swaps; keep the keys above in step with it.
"""
import math
from PIL import Image
from v3 import HPen, ellipse

HAIRS = ('short', 'long', 'curly', 'buzz', 'tails')
EXTRAS = ('glasses', 'beard', 'freckles')  # optional blocks after the hair, for the cast
DIRS = ('down', 'left', 'right', 'up')
OUT = lambda pts, x, y: (x, y) not in pts

def head_shape():
    cx, cy, r = 11.5, 10, 9.4
    return {(x, y) for x in range(24) for y in range(21) if (x - cx) ** 2 + ((y - cy) * 1.08) ** 2 <= r * r}

def face_of(d, inside, low=0):
    face = set()
    for (x, y) in inside:
        if d == 'down':
            if y >= 8 + low + (1 if ((x - 3) // 4) % 2 else 0) and 4 <= x <= 19: face.add((x, y))
        elif d == 'right':
            if y >= 8 + low + (1 if (x // 3) % 2 else 0) and x >= 11 + max(0, (13 - y) // 2): face.add((x, y))
    if d == 'right':
        for y in range(11, 14): face.add((21, y))
    return face

def hair_of(style, d):
    inside = head_shape()
    if style == 'curly':
        grown = set()
        for x in range(-2, 26):
            for y in range(-1, 23):
                a = math.atan2(y - 10, x - 11.5)
                if math.hypot(x - 11.5, (y - 10) * 1.08) <= 10.6 + 0.9 * math.sin(a * 9): grown.add((x, y))
        face = face_of(d, inside, 1)
        hair = {(x, y) for (x, y) in grown if 0 <= x < 24 and 0 <= y < 48} - face
        if d in ('down', 'right'): hair = {(x, y) for (x, y) in hair if y < 17 or (x, y) not in inside}
        return hair - (face if d != 'up' else set())
    face = face_of(d, inside)
    hair = inside - face
    if style == 'buzz':
        cut = {'down': 6, 'right': 7, 'up': 12}[d]
        hair = {(x, y) for (x, y) in hair if y <= cut or (d == 'right' and x <= 7 and y <= 11)}
    elif style == 'long':
        if d == 'down':
            for y in range(8, 27):
                for x in list(range(2, 6)) + list(range(18, 22)):
                    if (x, y) not in face: hair.add((x, y))
        elif d == 'up':
            hair |= {(x, y) for x in range(4, 20) for y in range(8, 28) if not (y > 24 and x in (4, 19))}
        else:
            hair |= {(x, y) for x in range(3, 12) for y in range(8, 28) if (x, y) not in face and not (y > 25 and x == 3)}
    elif style == 'tails':
        for (cx, cy) in {'down': ((1.5, 15), (21.5, 15)), 'up': ((1.5, 15), (21.5, 15)), 'right': ((3, 15),)}[d]:
            hair |= {(x, y) for (x, y) in ellipse(cx, cy, 2.4, 4.6) if 0 <= x < 24}
    return hair

def paint_hair(p, x0, y0, hair, d):
    inside = head_shape()
    whole = hair | inside
    for (x, y) in hair:
        k = 'L'
        if y <= 4 and x <= 13: k = 'T'
        if y <= 2 and 6 <= x <= 10: k = 'S'
        if x >= 18 or y >= 14 or (x >= 16 and y >= 8): k = 'u'
        if d == 'up' and y >= 16 and x < 18: k = 'L'
        if any(n not in hair and n in inside for n in ((x, y + 1), (x + 1, y))): k = 'u'
        p.px(x0 + x, y0 + y, k)
    for (x, y) in hair:
        if any((x + dx, y + dy) not in whole for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
            p.px(x0 + x, y0 + y, 'k')

def paint_head(p, x0, y0, d, blink):
    inside = head_shape()
    if d == 'right':
        for y in range(11, 14): inside.add((21, y))
        inside |= {(10, 12), (10, 13), (11, 14)} - inside
    for (x, y) in inside:
        k = 'h'
        if (x + 1, y) not in inside or (x, y + 1) not in inside or y <= 9: k = 'f' if y > 9 or d == 'up' else 'h'
        if (x + 1, y) not in inside or (x, y + 1) not in inside: k = 'f'
        p.px(x0 + x, y0 + y, k)
    for (x, y) in inside:
        if any((x + dx, y + dy) not in inside for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
            p.px(x0 + x, y0 + y, 'k')
    if d == 'down':
        for ex in (7, 14):
            if blink: p.hline(x0 + ex, y0 + 13, 3, 'u')
            else: p.rect(x0 + ex + 1, y0 + 11, 2, 3, 'k'); p.px(x0 + ex + 1, y0 + 11, 'W')
        p.hline(x0 + 5, y0 + 15, 2, 'C'); p.hline(x0 + 17, y0 + 15, 2, 'C')
        p.hline(x0 + 11, y0 + 17, 2, 'u'); p.px(x0 + 10, y0 + 16, 'u'); p.px(x0 + 13, y0 + 16, 'u')  # a smile
        p.px(x0 + 12, y0 + 14, 'f');
    elif d == 'right':
        if blink: p.hline(x0 + 16, y0 + 13, 2, 'u')
        else: p.rect(x0 + 17, y0 + 11, 2, 3, 'k'); p.px(x0 + 17, y0 + 11, 'W')
        p.hline(x0 + 18, y0 + 15, 2, 'C'); p.px(x0 + 19, y0 + 17, 'u'); p.px(x0 + 20, y0 + 16, 'u')
        p.rect(x0 + 12, y0 + 10, 2, 4, 'f')

def paint_hands(p, x0, y0, d, f):
    sw = {1: 2, 3: -2}.get(f, 0)
    if d in ('down', 'up'):
        for i, ax in enumerate((2, 18)):
            s = sw if i == 0 else -sw
            p.rect(x0 + ax, y0 + 34 + s, 4, 3, 'k'); p.rect(x0 + ax + 1, y0 + 34 + s, 2, 2, 'h')
    else:
        ax = 9 + {1: 3, 3: -3}.get(f, 0)
        p.rect(x0 + ax, y0 + 34, 5, 3, 'k'); p.rect(x0 + ax + 1, y0 + 34, 3, 2, 'h')

def paint_extra(p, x0, y0, kind, d):
    """Glasses (fixed colours), a beard (hair colours, so it matches the hair), freckles (skin shade)."""
    if kind == 'glasses':
        if d == 'down':
            for lx in (6, 13):
                for x in range(lx, lx + 6): p.px(x0 + x, y0 + 10, 's'); p.px(x0 + x, y0 + 14, 's')
                for y in range(10, 15): p.px(x0 + lx, y0 + y, 's'); p.px(x0 + lx + 5, y0 + y, 's')
                p.px(x0 + lx + 1, y0 + 11, 'W')
            p.px(x0 + 12, y0 + 11, 's'); p.hline(x0 + 3, y0 + 11, 3, 's'); p.hline(x0 + 19, y0 + 11, 3, 's')
        elif d == 'right':
            for x in range(15, 21): p.px(x0 + x, y0 + 10, 's'); p.px(x0 + x, y0 + 14, 's')
            for y in range(10, 15): p.px(x0 + 15, y0 + y, 's'); p.px(x0 + 20, y0 + y, 's')
            p.px(x0 + 16, y0 + 11, 'W'); p.hline(x0 + 9, y0 + 11, 6, 's')
        else:
            p.hline(x0 + 2, y0 + 11, 2, 's'); p.hline(x0 + 20, y0 + 11, 2, 's')
    elif kind == 'beard':
        inside = head_shape()
        for (x, y) in inside:
            if d == 'down' and y >= 15 and not (9 <= x <= 14 and 15 <= y <= 17):
                p.px(x0 + x, y0 + y, 'u' if y == 20 or x in (3, 20) else 'T' if (x + y) % 5 == 0 else 'L')
            if d == 'right' and y >= 15 and x >= 11 and not (x >= 18 and y <= 17):
                p.px(x0 + x, y0 + y, 'u' if y == 20 else 'T' if (x + y) % 5 == 0 else 'L')
        if d == 'down': p.hline(x0 + 9, y0 + 15, 6, 'L')  # moustache
    elif kind == 'freckles':
        pts = {'down': ((5, 14), (7, 15), (6, 16), (16, 14), (17, 16), (18, 15)), 'right': ((17, 15), (19, 14), (18, 16))}.get(d, ())
        for (x, y) in pts: p.px(x0 + x, y0 + y, 'f')

def player():
    import v3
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
                if layer == 'under': v3._legs(p, 0, 0, base, f)
                elif layer == 'coat': v3._coat(p, 0, bob, base, f)
                elif layer == 'skin':
                    p.rect(10 if base != 'right' else 11, 19 + bob, 4, 2, 'f')
                    paint_head(p, 0, bob, base, blink=(c == 4))
                    paint_hands(p, 0, bob, base, f)
                elif layer in EXTRAS:
                    paint_extra(p, 0, bob, layer, base)
                else:
                    paint_hair(p, 0, bob, hair_of(layer, base), base)
                if d == 'left': frame = frame.transpose(Image.FLIP_LEFT_RIGHT)
                img.paste(frame, (c * 24, b * 192 + r * 48))
    return img

# ------------------------------------------------------------------ pets (24x24 frames)

PETS = ('cat', 'dog', 'axolotl')

def _pet(p, kind, d, f):
    """One pet frame. f: 0 and 1 walk, 2 sits."""
    ramps = {'cat': ('u', 'r', 'O', 'G'), 'dog': ('q', 'u', 'L', 'T'), 'axolotl': ('x', 'z', 'C', 'h')}
    o, dk, md, lt = ramps[kind]
    step = (0, 1, 0)[f]
    sit = f == 2
    pts_body, pts_head, extra = set(), set(), []
    if d in ('down', 'up'):
        pts_body = ellipse(11.5, 16 - (1 if sit else 0), 6 if not sit else 6.5, 5 if not sit else 5.5)
        hy = 9 if d == 'down' else 10
        pts_head = ellipse(11.5, hy - (1 if sit else 0), 5.5, 4.6)
    else:
        if sit:
            pts_body = ellipse(10, 16, 5.5, 5.5); pts_head = ellipse(14.5, 9, 5, 4.4)
        else:
            pts_body = ellipse(10, 16, 7.5, 4.2); pts_head = ellipse(17, 11, 5, 4.4)
    whole = pts_body | pts_head
    legs = set()
    if not sit:
        if d in ('down', 'up'):
            for lx in (7, 14): legs |= {(lx + i, 20 + j - (step if lx == 7 else 0)) for i in range(2) for j in range(3)}
        else:
            for lx in (4, 14): legs |= {(lx + i + (step if lx == 4 else -step), 19 + j) for i in range(2) for j in range(3)}
    tail = set()
    if kind != 'axolotl':
        if d in ('right',): tail = {(2 - i // 2, 13 - i) for i in range(6)} | {(3 - i // 2, 13 - i) for i in range(6)}
        elif d == 'up': tail = {(11 + (i % 2), 18 + i) for i in range(4)} | {(12 + (i % 2), 18 + i) for i in range(4)}
    else:
        if d == 'right': tail = {(x, y) for x in range(0, 4) for y in range(14, 18)}
        elif d == 'up': tail = {(x, y) for x in range(10, 14) for y in range(19, 23)}
    all_ = whole | legs | tail
    p.mask(all_, 0, 0, md)
    for (x, y) in all_:
        if (x, y + 1) not in all_ or (x + 1, y) not in all_: p.px(x, y, dk)
        if (x, y - 1) not in all_ and (x, y) in whole: p.px(x, y, lt)
    # ears, face
    if kind == 'cat':
        sy0 = -1 if sit else 0
        if d in ('down', 'up'): spots = (((6, 2), False), ((15, 2), True))
        elif sit: spots = (((11, 2), False), ((16, 2), True))
        else: spots = (((14, 4), False), ((19, 4), True))
        for ((ex, ey), mirror) in spots:
            ear = [(0, 0), (0, 1), (1, 1), (0, 2), (1, 2), (2, 2)]
            for (a, b) in ear:
                x = ex + (2 - a if mirror else a); y = ey + b + sy0
                all_.add((x, y)); p.px(x, y, md if b < 2 else md)
            p.px(ex + (2 if mirror else 0), ey + 1 + sy0, 'C')
    if kind == 'dog':
        for ex in ((5, 7), (17, 7)) if d in ('down', 'up') else ((12, 8),):
            for j in range(5): p.hline(ex[0], ex[1] + j - (1 if sit else 0), 2, dk)
        if d == 'down': p.rect(9, 11 - (1 if sit else 0), 5, 3, 'S'); p.rect(10, 16, 4, 4, 'S')
        if d == 'right' and not sit: p.rect(19, 12, 3, 3, 'S')
    if kind == 'axolotl':
        gills = ((4, 6), (4, 9), (18, 6), (18, 9)) if d in ('down', 'up') else ((11, 6), (11, 9), (13, 4))
        for (gx, gy) in gills:
            for i in range(3): all_.add((gx + (i if gx > 11 else -i) // 2, gy - (1 if sit else 0))); p.px(gx + (i if gx > 11 else -i) // 2, gy - (1 if sit else 0) + (i % 2), 'M' if i == 2 else 'R')
    # outline
    for (x, y) in list(all_):
        for (dx, dy) in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            n = (x + dx, y + dy)
            if n not in all_ and 0 <= n[0] < 24 and 0 <= n[1] < 24:
                if p.img.getpixel(n)[3] == 0: p.px(n[0], n[1], 'k')
    sy = -1 if sit else 0
    if d == 'down':
        for ex in (9, 13): p.px(ex, 9 + sy, 'k'); p.px(ex, 8 + sy, 'k' if kind != 'axolotl' else 'k')
        p.px(11, 11 + sy, o if kind != 'axolotl' else 'x'); p.px(12, 11 + sy, o if kind != 'axolotl' else 'x')
    elif d == 'right':
        hx = 14 if sit else 17
        p.px(hx + 2, 9 + sy + (0 if sit else 2), 'k'); p.px(hx + 2, 8 + sy + (0 if sit else 2), 'k')
        p.px(hx + 4, 11 + sy + (0 if sit else 2), o)

def pets():
    img = Image.new('RGBA', (72, 24 * 4 * len(PETS)), (0, 0, 0, 0))
    for k, kind in enumerate(PETS):
        for r, d in enumerate(DIRS):
            for f in range(3):
                frame = Image.new('RGBA', (24, 24), (0, 0, 0, 0))
                _pet(HPen(frame), kind, 'right' if d == 'left' else d, f)
                if d == 'left': frame = frame.transpose(Image.FLIP_LEFT_RIGHT)
                img.paste(frame, (f * 24, (k * 4 + r) * 24))
    return img

# ------------------------------------------------------------------ the title sign

FONT = {
    'S': ['.#####.', '##...##', '##.....', '.#####.', '.....##', '##...##', '.#####.'],
    'P': ['######.', '##...##', '##...##', '######.', '##.....', '##.....', '##.....'],
    'L': ['##.....', '##.....', '##.....', '##.....', '##.....', '##.....', '#######'],
    'I': ['######', '..##..', '..##..', '..##..', '..##..', '..##..', '######'],
    'C': ['.#####.', '##...##', '##.....', '##.....', '##.....', '##...##', '.#####.'],
    'E': ['#######', '##.....', '##.....', '######.', '##.....', '##.....', '#######'],
}

def sign(p, ox, oy):
    """The title sign: SPLICE in gold on a hanging wooden board. 168x51."""
    W, H = 168, 51
    p.rect(ox, oy, W, H, '.')
    p.vline(ox + 24, oy, 6, 's'); p.vline(ox + W - 25, oy, 6, 's')
    p.rect(ox + 2, oy + 6, W - 4, H - 8, 'q'); p.rect(ox + 3, oy + 7, W - 6, H - 10, 'L')
    for y in range(oy + 7, oy + H - 3, 7): p.hline(ox + 3, y, W - 6, 'u'); p.hline(ox + 3, y + 1, W - 6, 'T')
    p.hline(ox + 3, oy + 7, W - 6, 'f')
    for (x, y) in ((6, 10), (W - 8, 10), (6, H - 7), (W - 8, H - 7)): p.rect(ox + x, oy + y, 2, 2, 'm'); p.px(ox + x, oy + y, 'W')
    p.hline(ox + 2, oy + H - 2, W - 4, 'k')
    word, cell = 'SPLICE', 3
    total = sum(len(FONT[c][0]) * cell + cell for c in word) - cell
    x = ox + (W - total) // 2; y0 = oy + 12
    mask = set()
    for ch in word:
        g = FONT[ch]
        for j, row in enumerate(g):
            for i, v in enumerate(row):
                if v == '#':
                    for a in range(cell):
                        for b in range(cell): mask.add((x + i * cell + a, y0 + j * cell + b))
        x += len(g[0]) * cell + cell
    for (a, b) in mask:                                       # drop shadow, then outline
        for (dx, dy) in ((1, 1), (2, 2), (2, 1)): p.px(a + dx, b + dy, 'q')
    for (a, b) in mask:
        for (dx, dy) in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            if (a + dx, b + dy) not in mask: p.px(a + dx, b + dy, 'u') if (a + dx + 0, b + dy) not in mask else None
    for (a, b) in mask:
        k = 'l' if b < y0 + 6 else 'G' if b < y0 + 14 else 'O'
        p.px(a, b, k)
    for (a, b) in mask:
        if (a, b - 1) not in mask and b < y0 + 6: p.px(a, b, 'W')
    # a little glowing cell for the dot over the I
    return W, H
