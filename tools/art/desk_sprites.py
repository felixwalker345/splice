"""Splice desk sprites, drawn by code (Felix, 2026-12-20: "back to the pixel art python generated").

Run:  python3 tools/art/desk_sprites.py      -> writes assets/art/*.png
Every sprite is drawn at 1 art pixel = 1 image pixel; CSS scales it up with
image-rendering: pixelated. Colours come only from PAL, the desk's own palette.
"""
import math
import os
from PIL import Image

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'art')

PAL = {
    'wood0': '#c98f4e', 'wood1': '#d9a560', 'wood2': '#e8b977', 'wood3': '#f2c98c',
    'metal0': '#5b6677', 'metal1': '#7d8899', 'metal2': '#a9b4c2', 'metal3': '#d6dde6',
    'glass': '#eef6fb', 'IPTG': '#e8d24a', 'aTc': '#e8954a', 'arabinose': '#7ac4e8',
    'IPTG2': '#f5e98f', 'aTc2': '#f5bb85', 'arabinose2': '#b5e0f5',
    'ink': '#23324a', 'ink2': '#3b4a66', 'white': '#ffffff', 'paper': '#fffaf0',
    'cell0': '#9fcf8f', 'cell1': '#c3e6b4', 'cell2': '#e2f4d6', 'cell3': '#f6fff0',
    'flag': '#6f9a62', 'cheek': '#ff9fb0',
    'grey0': '#a9b4c2', 'grey1': '#cfd6df', 'grey2': '#e9edf2', 'grey3': '#ffffff',
}


def rgba(name):
    h = PAL[name]
    return (int(h[1:3], 16), int(h[3:5], 16), int(h[5:7], 16), 255)


class Pen:
    def __init__(self, w, h):
        self.img = Image.new('RGBA', (w, h), (0, 0, 0, 0))
        self.w, self.h = w, h

    def px(self, x, y, k):
        if 0 <= x < self.w and 0 <= y < self.h:
            self.img.putpixel((int(x), int(y)), rgba(k))

    def get(self, x, y):
        return self.img.getpixel((x, y))[3] if 0 <= x < self.w and 0 <= y < self.h else 0

    def outline(self, k='ink'):
        """Ring every filled pixel's empty 4-neighbours with an outline."""
        ring = [(x + dx, y + dy) for y in range(self.h) for x in range(self.w) if self.get(x, y)
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)) if not self.get(x + dx, y + dy)]
        for x, y in ring:
            self.px(x, y, k)


def capsule_inside(x, y, cx, cy, half_len, r):
    """Is (x, y) inside a horizontal capsule centred on (cx, cy)?"""
    dx = max(abs(x - cx) - half_len, 0)
    return dx * dx + (y - cy) ** 2 <= r * r


# ------------------------------------------------------------------ the cell
CELL_W, CELL_H = 96, 56          # one frame
BODY = dict(cx=47.5, cy=27.5, half_len=22, r=13)
FRAMES = 4


def draw_cell(frame, mood):
    p = Pen(CELL_W, CELL_H)
    cx, cy, hl, r = BODY['cx'], BODY['cy'], BODY['half_len'], BODY['r']
    # Flagella all round the body (E. coli is peritrichous): wavy tails whose wave
    # travels outwards, one phase step per frame.
    roots = [(-0.9, -1), (-0.3, -1), (0.3, -1), (0.9, -1), (-0.6, 1), (0.0, 1), (0.6, 1), (-1.15, 0), (1.15, 0)]
    tails = []
    for n, (u, side) in enumerate(roots):
        if side == 0:
            x0, y0, ang = cx + u * (hl + r), cy, (math.pi if u < 0 else 0)
        else:
            x0, y0 = cx + u * hl, cy + side * r
            ang = math.atan2(side, u * 0.8)
        for s in [i / 3 for i in range(48)]:
            wob = 2.2 * math.sin(s * 0.75 - frame * math.pi / 2 + n)
            x = x0 + math.cos(ang) * s - math.sin(ang) * wob
            y = y0 + math.sin(ang) * s + math.cos(ang) * wob
            tails.append((round(x), round(y)))
    # The body: lit from the top left, a rim of darker green, a shine.
    for y in range(CELL_H):
        for x in range(CELL_W):
            if capsule_inside(x, y, cx, cy, hl, r):
                edge = not capsule_inside(x, y, cx, cy, hl, r - 2.2)
                shade = 'cell0' if edge and y > cy - 4 else 'cell1' if edge or y > cy + 5 else 'cell2'
                p.px(x, y, shade)
    for x in range(int(cx - hl - 4), int(cx - 4)):
        p.px(x, cy - r + 4, 'cell3')
    p.px(cx - hl - 6, cy - r + 6, 'cell3'); p.px(cx - hl - 6, cy - r + 7, 'cell3')
    p.outline()
    for x, y in tails:
        if not p.get(x, y): p.px(x, y, 'ink2')
    # The face, drawn in pixels: dozy line eyes, or round eyes and a smile.
    ex = (round(cx - 9), round(cx + 7)); ey = round(cy - 2)
    if mood == 'dozy':
        for e in ex:
            for i in range(4): p.px(e - 1 + i, ey + 1, 'ink')
        for i in range(4): p.px(round(cx) - 2 + i, ey + 8, 'ink')
    else:
        blink = frame == 3 and mood == 'happy-blink'
        for e in ex:
            if blink:
                for i in range(4): p.px(e - 1 + i, ey + 1, 'ink')
            else:
                for j in range(4):
                    for i in range(3): p.px(e + i - 1, ey - 1 + j, 'ink')
                p.px(e, ey - 1, 'white')
        for i, dy in enumerate((0, 1, 1, 1, 1, 0)):
            p.px(round(cx) - 3 + i, ey + 7 + dy, 'ink')
        p.px(ex[0] - 3, ey + 4, 'cheek'); p.px(ex[0] - 2, ey + 4, 'cheek')
        p.px(ex[1] + 3, ey + 4, 'cheek'); p.px(ex[1] + 4, ey + 4, 'cheek')
    return p.img


def cell_sheet():
    """Rows: dozy, happy. Columns: four swim frames (the happy row blinks on frame 4)."""
    sheet = Image.new('RGBA', (CELL_W * FRAMES, CELL_H * 2), (0, 0, 0, 0))
    for f in range(FRAMES):
        sheet.paste(draw_cell(f, 'dozy'), (f * CELL_W, 0))
        sheet.paste(draw_cell(f, 'happy-blink'), (f * CELL_W, CELL_H))
    return sheet


# ------------------------------------------------------------------ the pieces
TILE_W, TILE_H = 26, 36


def rounded(w, h, radii):
    """Inside-test for a rectangle with its own radius at each corner (tl, tr, br, bl)."""
    tl, tr, br, bl = radii
    def inside(x, y):
        for r, cx, cy, ok in ((tl, tl, tl, x < tl and y < tl), (tr, w - 1 - tr, tr, x > w - 1 - tr and y < tr),
                              (br, w - 1 - br, h - 1 - br, x > w - 1 - br and y > h - 1 - br),
                              (bl, bl, h - 1 - bl, x < bl and y > h - 1 - bl)):
            if r and ok and (x - cx) ** 2 + (y - cy) ** 2 > (r + 0.3) ** 2:
                return False
        return True
    return inside


SHAPES = {
    'promoter': rounded(TILE_W, TILE_H, (2, 10, 2, 2)),
    'rbs': rounded(TILE_W, TILE_H, (12, 12, 2, 2)),
    'terminator': rounded(TILE_W, TILE_H, (0, 0, 0, 0)),
    'tag': rounded(TILE_W - 6, TILE_H, (9, 9, 9, 9)),
}


def tile(shape):
    """A blank grey toy block in a role's shape; CSS tints it per part."""
    w = TILE_W + 4 if shape == 'cds' else TILE_W - 6 if shape == 'tag' else TILE_W
    p = Pen(w + 2, TILE_H + 2)
    mid = (TILE_H - 1) / 2
    for y in range(TILE_H):
        for x in range(w):
            if shape == 'cds':
                inside = x <= w - 11 or (w - 1 - x) >= abs(y - mid) * 10 / mid - 0.5
                inside = inside and rounded(w, TILE_H, (2, 0, 0, 2))(x, y)
            else:
                inside = SHAPES[shape](x, y)
            if inside:
                p.px(x + 1, y + 1, 'grey2')
    # light from the top left: a white top rim, a grey lower rim
    for x in range(p.w):
        for y in range(p.h):
            if p.get(x, y):
                if not p.get(x, y - 1) or not p.get(x - 1, y): p.px(x, y, 'grey3')
                elif not p.get(x, y + 1) or not p.get(x, y + 2) or not p.get(x + 1, y): p.px(x, y, 'grey1')
    p.outline()
    return p.img.crop(p.img.getbbox())



# ------------------------------------------------------------------ the drawer front
def drawer_front():
    """A grey drawer front with a handle; CSS tints it to the role's colour."""
    w, h = 26, 44
    p = Pen(w + 2, h + 2)
    inside = rounded(w, h, (3, 3, 3, 3))
    for y in range(h):
        for x in range(w):
            if inside(x, y):
                p.px(x + 1, y + 1, 'grey2')
    for x in range(1, w + 1):
        p.px(x, 2, 'grey3'); p.px(x, h - 1, 'grey1'); p.px(x, h, 'grey1')
    # an inset panel, and the handle near the bottom
    for x in range(5, w - 3):
        p.px(x, 6, 'grey1'); p.px(x, h - 12, 'grey3')
    for y in range(6, h - 11):
        p.px(5, y, 'grey1'); p.px(w - 4, y, 'grey3')
    for x in range(9, w - 7):
        p.px(x, h - 7, 'ink'); p.px(x, h - 4, 'ink')
        p.px(x, h - 6, 'metal3'); p.px(x, h - 5, 'metal2')
    p.px(8, h - 6, 'ink'); p.px(8, h - 5, 'ink'); p.px(w - 7, h - 6, 'ink'); p.px(w - 7, h - 5, 'ink')
    p.outline()
    return p.img.crop(p.img.getbbox())


# ------------------------------------------------------------------ the test tubes
def tube(chem, level):
    """A glass tube with its liquid baked in: 'full' in the rack, 'low' once poured."""
    w, h = 9, 26
    p = Pen(w + 2, h + 3)
    inside = rounded(w, h, (0, 0, 4, 4))
    top = round(h * (0.38 if level == 'full' else 0.84))
    for y in range(h):
        for x in range(w):
            if inside(x, y):
                k = chem if y >= top else 'glass'
                if y == top and level == 'full': k = chem + '2'
                p.px(x + 1, y + 2, k)
    for y in range(3, h - 2):
        p.px(2, y, 'white')
    p.outline()
    for x in range(0, w + 2):                      # the lip
        p.px(x, 1, 'ink')
    return p.img.crop(p.img.getbbox())


# ------------------------------------------------------------------ the bin
def bin_frame(open_lid):
    w, h = 20, 24
    p = Pen(w + 8, h + 12)
    body = rounded(w, h, (0, 0, 4, 4))
    for y in range(h):
        for x in range(w):
            if body(x, y):
                k = 'metal2' if x > 3 else 'metal3'
                if x in (6, 10, 14) and 3 < y < h - 3: k = 'metal1'
                p.px(x + 4, y + 10, k)
    # the lid: flat on the bin, or flipped up on its hinge
    if open_lid:
        for i in range(12):
            for t in range(2):
                p.px(3 + t, 9 - i, 'metal1')
        for i in range(3): p.px(6, 1 + i, 'metal1')
    else:
        for x in range(w + 4):
            p.px(x + 2, 8, 'metal1'); p.px(x + 2, 9, 'metal2')
        for x in range(w // 2 - 2, w // 2 + 3): p.px(x + 4, 6, 'metal1'); p.px(x + 4, 7, 'metal1')
    p.outline()
    return p.img


# ------------------------------------------------------------------ the eyepiece
def eyepiece():
    """A ring of dark metal with a lit rim, open in the middle for the slide."""
    n = 140
    p = Pen(n, n)
    c = (n - 1) / 2
    for y in range(n):
        for x in range(n):
            d = math.hypot(x - c, y - c)
            if 56 <= d <= 68:
                ang = math.atan2(y - c, x - c)
                lit = math.cos(ang + 3 * math.pi / 4)  # top left is lit
                k = 'metal0' if lit < -0.3 else 'metal1' if lit < 0.4 else 'metal2'
                if 66 <= d: k = 'metal0'
                if 56 <= d < 57.5: k = 'ink2'
                p.px(x, y, k)
    for i in range(8):                                  # little screws round the rim
        a = i * math.pi / 4
        x, y = round(c + math.cos(a) * 62), round(c + math.sin(a) * 62)
        p.px(x, y, 'metal3'); p.px(x + 1, y, 'metal2'); p.px(x, y + 1, 'metal2')
    p.outline()
    return p.img


# ------------------------------------------------------------------ the desk
def desk_tile():
    """Long planks (128x40) that tile both ways: a faint grain, one seam per plank."""
    W, H, PL = 128, 40, 10
    p = Pen(W, H)
    for y in range(H):
        for x in range(W):
            plank, row = y // PL, y % PL
            k = 'wood3'
            if (x * 7 + plank * 31 + row * 53) % 41 == 0: k = 'wood2'
            if row == PL - 1: k = 'wood1'
            if (x + plank * 47) % W == 0 and row != PL - 1: k = 'wood2'
            p.px(x, y, k)
    return p.img


# ------------------------------------------------------------------ tints
# Grey sprites are tinted here, not in CSS, so the game also works opened straight
# from a file (browsers block CSS masks on file:// pages).
ROLE = {'promoter': '#ffbf80', 'rbs': '#8fe0d8', 'cds': '#cfc2fd', 'terminator': '#ffaab6', 'tag': '#fbe594'}
GLOW = {'green': '#9be59f', 'red': '#f3a0a2', 'blue': '#a8c0ff', 'yellow': '#f3df8a', 'cyan': '#93e2e2'}
DRAWER = {'promoter': '#ff9f43', 'rbs': '#2ec4b6', 'cds': '#a78bfa', 'terminator': '#ff6b81', 'tag': '#f7d046'}


def tint(img, hexcol):
    """Multiply every light pixel by a colour; the navy outline stays navy."""
    r, g, b = int(hexcol[1:3], 16), int(hexcol[3:5], 16), int(hexcol[5:7], 16)
    out = img.copy()
    px = out.load()
    for y in range(out.height):
        for x in range(out.width):
            pr, pg, pb, a = px[x, y]
            if a and pr + pg + pb > 300:
                px[x, y] = (pr * r // 255, pg * g // 255, pb * b // 255, a)
    return out


def main():
    os.makedirs(OUT, exist_ok=True)
    for f in os.listdir(OUT):
        if f.endswith('.png'): os.remove(os.path.join(OUT, f))
    cell_sheet().save(os.path.join(OUT, 'cell.png'))
    for shape, colour in ROLE.items():
        tint(tile(shape), colour).save(os.path.join(OUT, 'tile-' + shape + '.png'))
    for name, colour in GLOW.items():
        tint(tile('cds'), colour).save(os.path.join(OUT, 'tile-cds-' + name + '.png'))
    for role, colour in DRAWER.items():
        tint(drawer_front(), colour).save(os.path.join(OUT, 'drawer-' + role + '.png'))
    for chem in ('IPTG', 'aTc', 'arabinose'):
        for level in ('full', 'low'):
            tube(chem, level).save(os.path.join(OUT, 'tube-' + chem + '-' + level + '.png'))
    sheet = Image.new('RGBA', (56, 36), (0, 0, 0, 0))
    sheet.paste(bin_frame(False), (0, 0)); sheet.paste(bin_frame(True), (28, 0))
    sheet.save(os.path.join(OUT, 'bin.png'))
    eyepiece().save(os.path.join(OUT, 'eyepiece.png'))
    desk_tile().save(os.path.join(OUT, 'desk.png'))
    print('wrote', sorted(os.listdir(OUT)))


if __name__ == '__main__':
    main()
