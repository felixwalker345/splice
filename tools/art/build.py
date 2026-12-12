"""
Builds every sheet in assets/world/. Run: python3 tools/art/build.py
then: node tools/build-world-art.mjs

Sheets are drawn at two art pixels per room pixel (docs/art-style.md). tiles.py and
props.py lay out the sheets and still hold the older 16px drawings; anything not yet
redrawn natively in v2.py is a plain 2x copy of those until its turn comes.
"""
import json, os
from PIL import Image
import tiles, props, v2

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'world')

def x2(img):
    return img.resize((img.width * 2, img.height * 2), Image.NEAREST)

def main():
    t = x2(tiles.build())
    v2.tiles(t)
    t.save(os.path.join(OUT, 'tiles.png'))

    img, atlas = props.build()
    pr = x2(img)
    v2.props(pr, atlas)
    pr.save(os.path.join(OUT, 'props.png'))
    with open(os.path.join(OUT, 'props.json'), 'w') as f:
        json.dump(atlas, f, indent=1)

    v2.player().save(os.path.join(OUT, 'player.png'))
    print('built tiles, props, player')

if __name__ == '__main__':
    main()
