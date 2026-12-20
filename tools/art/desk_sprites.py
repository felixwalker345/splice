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
TILE_W, TILE_H = 30, 38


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
    'promoter': rounded(TILE_W, TILE_H, (2, 11, 2, 2)),
    'rbs': rounded(TILE_W, TILE_H, (13, 13, 2, 2)),
    'terminator': rounded(TILE_W, TILE_H, (0, 0, 0, 0)),
    'tag': rounded(TILE_W - 6, TILE_H, (10, 10, 10, 10)),
}


def tile(shape):
    """A blank grey toy block in a role's shape; CSS tints it per part."""
    w = TILE_W + 8 if shape == 'cds' else TILE_W - 6 if shape == 'tag' else TILE_W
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


def main():
    os.makedirs(OUT, exist_ok=True)
    cell_sheet().save(os.path.join(OUT, 'cell.png'))
    for shape in ('promoter', 'rbs', 'cds', 'terminator', 'tag'):
        tile(shape).save(os.path.join(OUT, 'tile-' + shape + '.png'))
    print('wrote', sorted(os.listdir(OUT)))


if __name__ == '__main__':
    main()
