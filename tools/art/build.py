"""
Builds every sheet in assets/world/. Run: python3 tools/art/build.py
then: node tools/build-world-art.mjs

Each sheet is laid out at 16px-tile size by tiles.py, props.py and player.py, then
redrawn at double resolution: hires.detail() does the general pass, and the *_hd
functions below paint the hand detail that needs the extra pixels.
"""
import json, os
from PIL import Image
import tiles, props, player, hd
from hires import detail

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'world')

def main():
    t = detail(tiles.build(), texture=False)
    hd.tiles(t)
    t.save(os.path.join(OUT, 'tiles.png'))

    img, atlas = props.build()
    p = detail(img)
    hd.props(p, atlas)
    p.save(os.path.join(OUT, 'props.png'))
    with open(os.path.join(OUT, 'props.json'), 'w') as f:
        json.dump(atlas, f, indent=1)

    pl = detail(player.build(), texture=False)
    hd.player(pl)
    pl.save(os.path.join(OUT, 'player.png'))
    print('built tiles, props, player at 2x')

if __name__ == '__main__':
    main()
