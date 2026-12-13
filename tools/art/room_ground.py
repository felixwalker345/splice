"""The indoor rooms' floor and back wall, laid from SpriteCook textures (batch 8).

Writes assets/world/ground-<room>.png for each room in ROOMS at the art scale (24 px a tile). The floor texture tiles
under every floor row; the wall texture (four tiles tall, seamless left to right) runs along
the back. world-view.js draws the side walls, the front wall and the door mat over it.
Run from the repo root: python3 tools/art/room_ground.py

The campus buildings each have their own floor and wall (SpriteCook textures, 2026-12-13
evening: Felix asked for each building to feel like its place): room-<id>-floor.png and
room-<id>-wall.png in assets/world/spritecook/. A wall is scaled to the wall's height,
keeping its shape. Rooms without their own pair use the lab's.
"""
import json, os, subprocess
from PIL import Image

ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
WORLD = os.path.join(ROOT, 'assets', 'world')
T = 24
ROOMS = ['main', 'hall', 'own-bench', 'cold-room', 'teaching-room', 'culture-room', 'corner-office', 'lodge', 'library', 'chapel', 'dininghall', 'buttery', 'tower', 'college-room', 'common-room', 'greenhouse']


def lay(rid):
    room = json.loads(subprocess.check_output(['node', '-e',
        'const r=require("./js/world.js").ROOMS["' + rid + '"];process.stdout.write(JSON.stringify({t:r.tiles,w:r.wallRows}))'], cwd=ROOT))
    h, w, rows = len(room['t']), len(room['t'][0]), room['w']
    own = os.path.join(WORLD, 'spritecook', 'room-' + rid + '-floor.png')
    if os.path.exists(own):
        floor = Image.open(own).convert('RGBA')
        wall = Image.open(os.path.join(WORLD, 'spritecook', 'room-' + rid + '-wall.png')).convert('RGBA')
        wall = wall.resize((round(wall.width * rows * T / wall.height), rows * T), Image.NEAREST)
    else:
        floor = Image.open(os.path.join(WORLD, 'spritecook', 'lab-floor.png')).convert('RGBA')
        wall = Image.open(os.path.join(WORLD, 'spritecook', 'lab-wall.png')).convert('RGBA')
        wall = wall.resize((wall.width, rows * T), Image.NEAREST)
    out = Image.new('RGBA', (w * T, h * T))
    for y in range(rows * T, h * T, floor.height):
        for x in range(0, w * T, floor.width):
            out.paste(floor, (x, y))
    for x in range(0, w * T, wall.width):
        out.paste(wall, (x, 0))
    oak = wall.crop((0, wall.height - 40, wall.width, wall.height - 8)).point(lambda v: int(v * 0.55))
    oak = oak.convert('RGBA')
    side = oak.rotate(90, expand=True)
    for y in range(0, h * T, side.height):
        out.paste(side.crop((0, 0, T, side.height)), (0, y))
        out.paste(side.crop((0, 0, T, side.height)), ((w - 1) * T, y))
    for x in range(0, w * T, oak.width):
        out.paste(oak.crop((0, 0, oak.width, T)), (x, (h - 1) * T))
    out.save(os.path.join(WORLD, 'ground-' + rid + '.png'))


def main():
    for rid in ROOMS:
        lay(rid)


if __name__ == '__main__':
    main()
