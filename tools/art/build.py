"""
Builds every sheet in assets/world/. Run: python3 tools/art/build.py
then: node tools/build-world-art.mjs

Sheets are drawn at 1.5 art pixels per room pixel (24px tiles) (docs/art-style.md). tiles.py and
props.py lay out the sheets and still hold the older 16px drawings; anything not yet
redrawn natively in v3.py is a plain nearest-neighbour copy of those until its turn comes.
"""
import json, os
from PIL import Image
import tiles, props, v3, v3p, v3r

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'world')

def up(img):
    """Stand-in for sprites not yet redrawn natively: a plain nearest-neighbour copy."""
    return img.resize((int(img.width * v3.S), int(img.height * v3.S)), Image.NEAREST)

def main():
    t = Image.new('RGBA', (288, v3r.ROW0 + 24 * len(v3r.THEME_ROWS)), (0, 0, 0, 0))
    t.paste(up(tiles.build()), (0, 0))
    v3.tiles(t)
    v3r.tiles(t)
    import v4; v4.floor_tiles(t); v4.indoor_tiles(t, v3r.ROW0, len(v3r.THEME_ROWS) - 1)
    t.save(os.path.join(OUT, 'tiles.png'))

    img, atlas = props.build()
    pr = Image.new('RGBA', (384, 1260), (0, 0, 0, 0))   # room below the old 16px layout
    pr.paste(up(img), (0, 0))
    v3.props(pr, atlas)
    from v3 import HPen
    v3p.sign(HPen(pr), 0, 384)
    atlas['sign'] = [0, 256, 112, 34]
    end = v3r.props(pr, atlas, 438)
    import subprocess, v4
    root = os.path.join(os.path.dirname(__file__), '..', '..')
    campus = subprocess.check_output(['node', '-e', "process.stdout.write(JSON.stringify(require('./js/world.js').ROOMS.campus.tiles))"], cwd=root)
    open(os.path.join(os.path.dirname(__file__), 'campus.json'), 'wb').write(campus)
    end = v4.build(OUT, pr, atlas, end)
    assert end <= pr.height, end
    pr = pr.crop((0, 0, 384, end))
    pr.save(os.path.join(OUT, 'props.png'))
    with open(os.path.join(OUT, 'props.json'), 'w') as f:
        json.dump(atlas, f, indent=1)

    import v4p; v4p.player().save(os.path.join(OUT, 'player.png'))
    v3p.pets().save(os.path.join(OUT, 'pets.png'))
    print('built tiles, props, player, pets')

if __name__ == '__main__':
    main()
