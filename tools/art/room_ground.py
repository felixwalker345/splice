"""The indoor rooms' floor and back wall, laid from SpriteCook textures (batch 8).

Writes assets/world/ground-<room>.png for each room in ROOMS at the art scale (24 px a tile). The floor texture tiles
under every floor row; the wall texture (four tiles tall, seamless left to right) runs along
the back. world-view.js draws the side walls, the front wall and the door mat over it.
Run from the repo root: python3 tools/art/room_ground.py
"""
import json, os, subprocess
from PIL import Image

ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
WORLD = os.path.join(ROOT, 'assets', 'world')
T = 24
ROOMS = ['main', 'hall']    # the lab, and the corridor (the same floor and panelling)


def lay(rid):
    room = json.loads(subprocess.check_output(['node', '-e',
        'const r=require("./js/world.js").ROOMS.' + rid + ';process.stdout.write(JSON.stringify({t:r.tiles,w:r.wallRows}))'], cwd=ROOT))
    h, w, rows = len(room['t']), len(room['t'][0]), room['w']
    floor = Image.open(os.path.join(WORLD, 'spritecook', 'lab-floor.png')).convert('RGBA')
    wall = Image.open(os.path.join(WORLD, 'spritecook', 'lab-wall.png')).convert('RGBA')
    wall = wall.resize((wall.width, rows * T), Image.NEAREST)
    out = Image.new('RGBA', (w * T, h * T))
    for y in range(rows * T, h * T, floor.height):
        for x in range(0, w * T, floor.width):
            out.paste(floor, (x, y))
    for x in range(0, w * T, wall.width):
        out.paste(wall, (x, 0))
    out.save(os.path.join(WORLD, 'ground-' + rid + '.png'))


def main():
    for rid in ROOMS:
        lay(rid)


if __name__ == '__main__':
    main()
