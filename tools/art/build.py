"""
Builds every sheet in assets/world/. Run: python3 tools/art/build.py
then: node tools/build-world-art.mjs

Sheets are drawn at 1.5 art pixels per room pixel (24px tiles) (docs/art-style.md). tiles.py and
props.py lay out the sheets and still hold the older 16px drawings; anything not yet
redrawn natively in v3.py is a plain nearest-neighbour copy of those until its turn comes.
"""
import json, os
from PIL import Image
import tiles, props, v3

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'world')

def up(img):
    """Stand-in for sprites not yet redrawn natively: a plain nearest-neighbour copy."""
    return img.resize((int(img.width * v3.S), int(img.height * v3.S)), Image.NEAREST)

def main():
    t = up(tiles.build())
    v3.tiles(t)
    t.save(os.path.join(OUT, 'tiles.png'))

    img, atlas = props.build()
    pr = up(img)
    v3.props(pr, atlas)
    pr.save(os.path.join(OUT, 'props.png'))
    with open(os.path.join(OUT, 'props.json'), 'w') as f:
        json.dump(atlas, f, indent=1)

    v3.player().save(os.path.join(OUT, 'player.png'))
    print('built tiles, props, player')

if __name__ == '__main__':
    main()
