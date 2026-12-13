"""Lay the campus grass and paths with SpriteCook's grass-and-gravel textures.

Run after the painter: python3 tools/art/ground_tiles.py && node tools/build-world-art.mjs

The textures come from SpriteCook's grass-and-path tileset (assets/world/spritecook/
ground-grass-path.png, credited in CREDITS.md): its all-grass piece, and the clearest patch
of its gravel. Its own edge pieces join on a square grid, which made the paths blocky
(Felix, 2026-12-13), so instead each art pixel shows grass or gravel by the same soft path
outline the painter uses: blended between tile centres, with a ragged edge. Code chooses
which SpriteCook pixel shows where; it draws no new ones. Hedges, the river and the bridge
stay as tools/art/v4.py painted them.

Felix (2026-12-13) asked for the ground's colours to match the buildings, so both textures are
recoloured by brightness onto ramps taken from the approved buildings themselves: their ivy and
potted plants for the grass, their honey stone for the gravel.

The quad's lawn (mown stripes) and the gravel come from their own seamless SpriteCook textures
(ground-lawn.png, ground-gravel.png), drawn at the lodge's pixel size, so they tile 1:1.

The boundary hedge (the T tiles: see ringed() in js/world.js) is laid last from SpriteCook's
hedge pieces (hedge-*.png), also 1:1, mirrored where a piece faces the other way, and recoloured
together onto the same ivy ramp as the grass.
"""
import colorsys
import json
import os
import subprocess

import numpy as np

from PIL import Image, ImageOps

import v4

HERE = os.path.dirname(__file__)
WORLD = os.path.join(HERE, '..', '..', 'assets', 'world')
S = 32                    # tileset px a tile
T = 24                    # game art px a tile
GRASS = 6                 # the tileset's all-grass piece (mask 15 in SpriteCook's dual grid)


def sand_patch(atlas):
    """The largest clear patch of gravel in the set, mirrored out to a whole tile."""
    px = atlas.load()
    sandy = lambda x, y: px[x, y][0] > 170 and px[x, y][1] > 150
    for n in (16, 12, 8):
        for y in range(0, atlas.height - n):
            for x in range(0, atlas.width - n):
                if all(sandy(x + i, y + j) for i in range(n) for j in range(n)):
                    patch = atlas.crop((x, y, x + n, y + n))
                    row = Image.new('RGBA', (n * 2, n))
                    row.paste(patch, (0, 0)); row.paste(ImageOps.mirror(patch), (n, 0))
                    block = Image.new('RGBA', (n * 2, n * 2))
                    block.paste(row, (0, 0)); block.paste(ImageOps.flip(row), (0, n))
                    tile = Image.new('RGBA', (S, S))
                    for oy in range(0, S, n * 2):
                        for ox in range(0, S, n * 2):
                            tile.paste(block, (ox, oy))
                    return tile
    raise SystemExit('no clear gravel in the tileset')


BUILDINGS = ('lodge', 'chapel', 'dininghall', 'buttery')


def ramps():
    """Building colours sorted dark to light: (greens, stones)."""
    greens, stones = [], []
    for name in BUILDINGS:
        a = np.array(Image.open(os.path.join(WORLD, 'spritecook', name + '.png')).convert('RGBA')).reshape(-1, 4)
        for r, g, b, al in a[a[:, 3] > 200]:
            h, l, sat = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
            if 0.18 < h < 0.42 and sat > 0.2 and 0.12 < l < 0.75:
                greens.append((l, (r, g, b)))
            elif 0.07 < h < 0.15 and sat > 0.25 and 0.35 < l < 0.85:
                stones.append((l, (r, g, b)))
    return [np.array([c for _, c in sorted(x)], dtype=float) for x in (greens, stones)]


def recolour(img, ramp, lo, hi):
    """Map each pixel's brightness rank in the texture onto the ramp between quantiles lo and hi."""
    a = np.array(img).astype(float)
    lum = a[..., :3] @ [0.3, 0.59, 0.11]
    rank = np.argsort(np.argsort(lum.ravel())).reshape(lum.shape) / (lum.size - 1)
    idx = ((lo + rank * (hi - lo)) * (len(ramp) - 1)).round().astype(int)
    a[..., :3] = ramp[idx]
    return Image.fromarray(a.astype(np.uint8))


def recolour_set(imgs, ramp, lo, hi):
    """recolour() for pieces that must match each other: one brightness scale across all of them."""
    arrs = [np.array(i).astype(float) for i in imgs]
    lums = [a[..., :3] @ [0.3, 0.59, 0.11] for a in arrs]
    pool = np.sort(np.concatenate([l[a[..., 3] > 0] for l, a in zip(lums, arrs)]))
    out = []
    for a, l in zip(arrs, lums):
        rank = np.searchsorted(pool, l) / (len(pool) - 1)
        idx = ((lo + np.clip(rank, 0, 1) * (hi - lo)) * (len(ramp) - 1)).round().astype(int)
        a[..., :3] = ramp[idx]
        out.append(Image.fromarray(a.astype(np.uint8)))
    return out


def lay_hedge(ground, tiles, greens):
    """The ring: top corners and run, both sides down to the river, the foot below the towpath."""
    H, W = len(tiles), len(tiles[0])
    Wp, Hp = W * T, H * T
    names = ('hedge', 'hedge-end', 'hedge-corner', 'hedge-ns', 'hedge-corner-top')
    raw = [Image.open(os.path.join(WORLD, 'spritecook', n + '.png')).convert('RGBA') for n in names]
    # half its own leafy colour, half the ivy ramp: it sits with the buildings but still reads as hedge
    run, end, corner, ns, top = [Image.blend(r, c, 0.5) for r, c in zip(raw, recolour_set(raw, greens, 0.05, 1.0))]
    m = ImageOps.mirror

    def span(img, x0, x1, y):          # repeat a piece from x0 to x1, the last one cut short
        for x in range(x0, x1, img.width):
            piece = img.crop((0, 0, min(img.width, x1 - x), img.height))
            ground.alpha_composite(piece, (x, y))

    river = next(y for y in range(H) if tiles[y][0] in 'rb') * T
    # the top run, then the sides (the north-south piece is shaded on its right, the inner side
    # of the west hedge), then the corners over the joins
    span(run, top.width - 4, Wp - top.width + 4, 4)
    for x, piece in ((0, ns), (Wp - ns.width, m(ns))):
        for y in range(top.height - 4, river, ns.height - 4):
            ground.alpha_composite(piece.crop((0, 0, ns.width, min(ns.height, river - y))), (x, y))
    ground.alpha_composite(top, (0, 0))
    ground.alpha_composite(m(top), (Wp - top.width, 0))
    # the foot, open where the path runs south
    gap = [x for x in range(W) if tiles[H - 1][x] == '=']
    g0, g1 = gap[0] * T, (gap[-1] + 1) * T
    y = Hp - run.height
    span(run, corner.width - 4, g0 - end.width, y)
    ground.alpha_composite(end, (g0 - end.width, y))
    ground.alpha_composite(m(end), (g1, y))
    span(run, g1 + end.width, Wp - corner.width + 4, y)
    ground.alpha_composite(m(corner), (0, Hp - corner.height))
    ground.alpha_composite(corner, (Wp - corner.width, Hp - corner.height))


def turned(img, k):
    """One of the tile's eight mirrorings, so the repeat does not show."""
    if k & 1: img = ImageOps.mirror(img)
    if k & 2: img = ImageOps.flip(img)
    if k & 4: img = img.transpose(Image.Transpose.TRANSPOSE)
    return img


def main():
    tiles = json.load(open(os.path.join(HERE, 'campus.json')))
    H, W = len(tiles), len(tiles[0])
    atlas = Image.open(os.path.join(WORLD, 'spritecook', 'ground-grass-path.png')).convert('RGBA')
    grass = atlas.crop((GRASS % 4 * S, GRASS // 4 * S, GRASS % 4 * S + S, GRASS // 4 * S + S)).resize((T, T), Image.NEAREST)
    sand = sand_patch(atlas).resize((T, T), Image.NEAREST)
    greens, stones = ramps()
    grass = recolour(grass, greens, 0.4, 0.92)
    lawn_tex = recolour(Image.open(os.path.join(WORLD, 'spritecook', 'ground-lawn.png')).convert('RGBA'), greens, 0.35, 0.95).load()
    gravel_tex = recolour(Image.open(os.path.join(WORLD, 'spritecook', 'ground-gravel.png')).convert('RGBA'), stones, 0.5, 0.95)
    gw, gh = gravel_tex.size
    gravel_tex = gravel_tex.load()
    lx, ly, lw, lh = json.loads(subprocess.check_output(
        ['node', '-e', 'process.stdout.write(JSON.stringify(require("./js/world.js").ROOMS.campus.lawn))'],
        cwd=os.path.join(HERE, '..', '..')))
    lay = {'g': Image.new('RGBA', (W * T, H * T)), 's': Image.new('RGBA', (W * T, H * T))}
    for ty in range(H):
        for tx in range(W):
            k = v4.h32(tx, ty, 91) % 8
            lay['g'].paste(turned(grass, k), (tx * T, ty * T))
            lay['s'].paste(turned(sand, v4.h32(tx, ty, 92) % 8), (tx * T, ty * T))
    g, s = lay['g'].load(), lay['s'].load()

    def is_path(tx, ty):
        return 1.0 if 0 <= ty < H and 0 <= tx < W and tiles[ty][tx] == '=' else 0.0

    def path_here(x, y):     # the same soft outline as tools/art/v4.py
        fx, fy = (x - T / 2) / T, (y - T / 2) / T
        tx, ty = int(fx // 1), int(fy // 1)
        u, v = fx - tx, fy - ty
        u, v = u * u * (3 - 2 * u), v * v * (3 - 2 * v)
        a = is_path(tx, ty) * (1 - u) + is_path(tx + 1, ty) * u
        b = is_path(tx, ty + 1) * (1 - u) + is_path(tx + 1, ty + 1) * u
        return a * (1 - v) + b * v > 0.5 + (v4.noise(x, y, 11, 57) - 0.5) * 0.35

    water = Image.open(os.path.join(WORLD, 'spritecook', 'ground-water.png')).convert('RGBA')
    ww, wh = water.size
    water = water.load()
    ground = Image.open(os.path.join(WORLD, 'ground-campus.png')).convert('RGBA')
    out = ground.load()
    for y in range(H * T):
        for x in range(W * T):
            if tiles[y // T][x // T] in 'rb':           # the river (the bridge sprite lies over it)
                out[x, y] = water[x % ww, y % wh]
                continue
            if tiles[y // T][x // T] not in '.,=T':     # T: grass under the hedge, laid after
                continue
            if path_here(x, y):
                out[x, y] = gravel_tex[x % gw, y % gh]
            elif lx <= x // T < lx + lw and ly <= y // T < ly + lh:
                out[x, y] = lawn_tex[x % 214, y % 214]
            else:
                out[x, y] = g[x, y]
    lay_hedge(ground, tiles, greens)
    ground.save(os.path.join(WORLD, 'ground-campus.png'))


if __name__ == '__main__':
    main()
