"""Lay the campus grass and paths with SpriteCook's grass-and-gravel textures.

Run after the painter: python3 tools/art/ground_tiles.py && node tools/build-world-art.mjs

The textures come from SpriteCook's grass-and-path tileset (assets/world/spritecook/
ground-grass-path.png, credited in CREDITS.md): its all-grass piece, and the clearest patch
of its gravel. Its own edge pieces join on a square grid, which made the paths blocky
(Felix, 2026-12-13), so instead each art pixel shows grass or gravel by the same soft path
outline the painter uses: blended between tile centres, with a ragged edge. Code chooses
which SpriteCook pixel shows where; it draws no new ones. Hedges, the river and the bridge
stay as tools/art/v4.py painted them.
"""
import json
import os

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

    ground = Image.open(os.path.join(WORLD, 'ground-campus.png')).convert('RGBA')
    out = ground.load()
    for y in range(H * T):
        for x in range(W * T):
            if tiles[y // T][x // T] not in '.,=':
                continue
            out[x, y] = s[x, y] if path_here(x, y) else g[x, y]
    ground.save(os.path.join(WORLD, 'ground-campus.png'))


if __name__ == '__main__':
    main()
