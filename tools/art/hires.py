"""
The detail pass: takes a sheet drawn at 16px-tile size and redraws it at double
resolution, then adds what the extra pixels are for. Run by tools/art/build.py.

1. Scale2x (Andrea Mazzoleni's EPX rule): each pixel becomes four, and a corner takes
   its neighbours' colour where two of them agree, so diagonals and curves come out
   as smooth stair-steps instead of chunky blocks.
2. Thin outlines: an ink outline doubles to two pixels; the inner one takes the
   colour inside, so edges stay one crisp pixel like hand-drawn hi-res sprites.
3. Light from the top left: a one-pixel bevel, the edge facing the light one step
   lighter, the edge facing away one step darker, along every outline and colour
   boundary. Every colour stays in the Endesga 32 palette.
4. Texture: big flat areas get a sparse ordered speckle a step either side, so wood,
   plaster and metal read as materials rather than flat fills.

Hand-drawn detail that only makes sense at the higher resolution (faces, hair) is
painted on afterwards by the sheet's own script.
"""
from PIL import Image
from palette import E32

NAME = {}
for n, h in E32.items():
    NAME[(int(h[1:3], 16), int(h[3:5], 16), int(h[5:7], 16))] = n
RGB = {n: (int(h[1:3], 16), int(h[3:5], 16), int(h[5:7], 16)) for n, h in E32.items()}

LIGHTER = {
    'ink': 'panel', 'panel': 'slate', 'slate': 'steel', 'steel': 'mist', 'mist': 'paper', 'paper': 'white',
    'white': 'white', 'plum': 'umber', 'umber': 'leather', 'leather': 'tan', 'tan': 'sand', 'sand': 'white',
    'fawn': 'tan', 'blush': 'sand', 'rust': 'clay', 'clay': 'orange', 'orange': 'gold', 'gold': 'lemon',
    'lemon': 'white', 'wine': 'red', 'red': 'coral', 'coral': 'blush', 'magenta': 'coral', 'abyss': 'pine',
    'pine': 'moss', 'moss': 'green', 'green': 'lemon', 'navy': 'sky', 'sky': 'cyan', 'cyan': 'white',
    'grape': 'orchid', 'orchid': 'coral',
}
DARKER = {
    'white': 'paper', 'paper': 'mist', 'mist': 'steel', 'steel': 'slate', 'slate': 'panel', 'panel': 'ink',
    'ink': 'ink', 'sand': 'tan', 'tan': 'leather', 'leather': 'umber', 'umber': 'plum', 'plum': 'ink',
    'fawn': 'leather', 'blush': 'fawn', 'lemon': 'gold', 'gold': 'orange', 'orange': 'rust', 'rust': 'umber',
    'clay': 'rust', 'coral': 'red', 'red': 'wine', 'wine': 'plum', 'magenta': 'wine', 'green': 'moss',
    'moss': 'pine', 'pine': 'abyss', 'abyss': 'ink', 'cyan': 'sky', 'sky': 'navy', 'navy': 'abyss',
    'orchid': 'grape', 'grape': 'plum',
}
INK = RGB['ink']
BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]

def scale2x(img):
    w, h = img.size
    src = img.load()
    out = Image.new('RGBA', (w * 2, h * 2), (0, 0, 0, 0))
    dst = out.load()
    def at(x, y):
        x = min(max(x, 0), w - 1); y = min(max(y, 0), h - 1)
        return src[x, y]
    for y in range(h):
        for x in range(w):
            P = src[x, y]
            A, B, C, D = at(x, y - 1), at(x + 1, y), at(x - 1, y), at(x, y + 1)
            e0 = e1 = e2 = e3 = P
            if C == A and C != D and A != B: e0 = A
            if A == B and A != C and B != D: e1 = B
            if D == C and D != B and C != A: e2 = C
            if B == D and B != A and D != C: e3 = D
            dst[2 * x, 2 * y] = e0; dst[2 * x + 1, 2 * y] = e1
            dst[2 * x, 2 * y + 1] = e2; dst[2 * x + 1, 2 * y + 1] = e3
    return out

def _rgb(p): return (p[0], p[1], p[2])

def thin_outlines(img):
    w, h = img.size
    px = img.load()
    snap = img.copy().load()
    def clear(x, y): return x < 0 or y < 0 or x >= w or y >= h or snap[x, y][3] == 0
    def ink(x, y): return not clear(x, y) and _rgb(snap[x, y]) == INK
    for y in range(h):
        for x in range(w):
            if not ink(x, y): continue
            if any(clear(x + dx, y + dy) for dx in (-1, 0, 1) for dy in (-1, 0, 1)): continue
            # an inner outline pixel: it must sit against the outer outline
            if not any(ink(x + dx, y + dy) and any(clear(x + dx + ex, y + dy + ey) for ex in (-1, 0, 1) for ey in (-1, 0, 1))
                       for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                continue
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = x + dx, y + dy
                if not clear(nx, ny) and not ink(nx, ny):
                    px[x, y] = snap[nx, ny]
                    break

def bevel(img, texture=True):
    w, h = img.size
    px = img.load()
    snap = img.copy().load()
    def get(x, y):
        if x < 0 or y < 0 or x >= w or y >= h: return None
        p = snap[x, y]
        return None if p[3] == 0 else _rgb(p)
    for y in range(h):
        for x in range(w):
            c = get(x, y)
            if c is None or c == INK: continue
            n = NAME.get(c)
            if not n: continue
            up, left, down, right = get(x, y - 1), get(x - 1, y), get(x, y + 1), get(x + 1, y)
            if (up is not None and up != c and up != INK and (left == c or left is None)) or up == INK or up is None:
                if up == INK or up is None:
                    px[x, y] = RGB[LIGHTER[n]] + (255,)
                    continue
            if down == INK or down is None or right == INK:
                px[x, y] = RGB[DARKER[n]] + (255,)
                continue
            if left == INK or left is None:
                px[x, y] = RGB[LIGHTER[n]] + (255,)
                continue
            if texture:
                # sparse speckle inside flat areas only (all four neighbours the same colour)
                if up == c and down == c and left == c and right == c:
                    t = BAYER[(y % 4) * 4 + (x % 4)]
                    hsh = (x * 73856093 ^ y * 19349663) & 31
                    if t == 0 and hsh < 9: px[x, y] = RGB[DARKER[n]] + (255,)
                    elif t == 15 and hsh < 5: px[x, y] = RGB[LIGHTER[n]] + (255,)

def detail(img, texture=True):
    big = scale2x(img)
    thin_outlines(big)
    bevel(big, texture)
    return big
