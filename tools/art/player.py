"""
The player sprite sheet, drawn pixel by pixel. Run: python3 tools/art/player.py

16x32 frames. Rows: down, left, right, up. Columns: walk frames 0-3, then idle blink.
Each frame is put together from a head, a coat and legs drawn below, the way a
pixel artist keeps a walk cycle consistent: the head and coat bob a pixel on the
stride frames, the legs and the arm swing. Left is the right-facing art mirrored.

Default colours: leather hair, blush skin, white lab coat, slate trousers. Character
creation swaps those keys (see js/world-view.js), so keep each part to its own keys.
"""
from PIL import Image
from palette import blit, check

HEAD = {
'down': [
"................",
".....kkkkkk.....",
"...kkLLLLLLkk...",
"..kLLTTLLLLLLk..",
"..kLTLLLLLLLLk..",
".kLLLLLLLLLLLuk.",
".kuLLuLLLLuLLuk.",
".kuuhhhhhhhhuuk.",
".kuhhhhhhhhhhuk.",
".kuhkhhhhhhkhuk.",
".kuhkhhhhhhkhuk.",
"..khChhhhhhChk..",
"...kfhhhhhhfk...",
"....kkkkkkkk....",
],
'up': [
"................",
".....kkkkkk.....",
"...kkLLLLLLkk...",
"..kLLLLTTLLLLk..",
"..kLLLTLLLLLLk..",
".kuLLLLLLLLLLuk.",
".kuLLLLLLLLLLuk.",
".kuLLLLLLLLLLuk.",
".kuuLLLLLLLLuuk.",
".kuuLLLLLLLLuuk.",
".kuuuLLLLLLuuuk.",
"..kuuuuuuuuuuk..",
"...kfuuuuuufk...",
"....kkkkkkkk....",
],
'right': [
"................",
".....kkkkkk.....",
"...kkLLLLLLkk...",
"..kLLLLLTTLLLk..",
"..kLLLLLLLTLLk..",
".kuLLLLLLLLLLLk.",
".kuLLLLLLLLLuLk.",
".kuLLLLLLuhhhhk.",
".kuLLLLLuhhhhhk.",
".kuuLLLuhhhhkhk.",
".kuuLLuhhhhhkhk.",
"..kuuuhhhhhChk..",
"...kkfhhhhhfk...",
".....kkkkkkk....",
],
}

def blink(head, eyes):
    """Close the eyes: the upper eye pixel becomes skin, the lower one stays as a lash line."""
    out = [list(r) for r in head]
    for x in eyes:
        out[9][x] = 'h'
    return [''.join(r) for r in out]

BLINK = {'down': blink(HEAD['down'], [4, 11]), 'right': blink(HEAD['right'], [12]), 'up': HEAD['up']}

COAT = {
'down': [
"....kkaffakk....",
"..kkaWWaaWWakk..",
".kaWkWWaaWWkWak.",
"kaWWkWWaaWWkWWak",
"kaWWkWWaaWWkWWak",
"kaWWkWyaaWWkWWak",
"kaWWkWWaaWWkWWak",
"kmaakWWaaWWkaamk",
"khhkkWWaaWWkkhhk",
".kk.kWWaaWWk.kk.",
"....kaWaaWak....",
"....kaaaaaak....",
"....kkkkkkkk....",
],
'up': [
"....kkuuuukk....",
"..kkaWWWWWWakk..",
".kaWkWWWWWWkWak.",
"kaWWkWWWWWWkWWak",
"kaWWkWWWWWWkWWak",
"kaWWkWWWWWWkWWak",
"kaWWkWWWWWWkWWak",
"kmaakWWWWWWkaamk",
"khhkkWWWWWWkkhhk",
".kk.kWWWWWWk.kk.",
"....kaWaaWak....",
"....kaaaaaak....",
"....kkkkkkkk....",
],
'right': [
".....kkaffk.....",
"....kaWWWaak....",
"...kaWWWWWWak...",
"...kaWWWWWyak...",
"...kaWWWWWWak...",
"...kaWWWWWWak...",
"...kaWWWWWWak...",
"...kaWWWWWWak...",
"...kaWWWWWWak...",
"...kaWWWWWWak...",
"....kaWWWWak....",
"....kaaaaaak....",
"....kkkkkkkk....",
],
}

ARM = [  # the near arm on a side view, drawn over the coat; shifted to swing
"................",
".....aWm........",
".....aWm........",
".....aWm........",
".....aWm........",
".....amm........",
".....khhk.......",
"......kk........",
]

LEGS = {
'down': [
[".....ksskssk....", ".....ksskssk....", ".....ksskssk....", ".....kuukuuk....", ".....kkkkkkk...."],
[".....ksskssk....", ".....ksskssk....", ".....ksskuuk....", ".....kuukkkk....", ".....kkkk......."],
None,
[".....ksskssk....", ".....ksskssk....", ".....kuukssk....", ".....kkkkuuk....", "........kkkk...."],
],
'right': [
[".....ksssk......", ".....ksssk......", ".....ksssk......", ".....kuuuuk.....", ".....kkkkkk....."],
["....kppkssk.....", "....kppkssk.....", "...kppk.kssk....", "...kuuk.kuuuk...", "...kkk..kkkkk..."],
None,
["....ksskppk.....", "....ksskppk.....", "...kssk.kppk....", "...kuuk.kuuuk...", "...kkk..kkkkk..."],
],
}
LEGS['down'][2] = LEGS['down'][0]
LEGS['right'][2] = LEGS['right'][0]
LEGS['up'] = LEGS['down']

ARM_SHIFT = [0, 2, 0, -2]

def shift(grid, dx):
    w = len(grid[0])
    if dx > 0:
        return ['.' * dx + r[:w - dx] for r in grid]
    if dx < 0:
        return [r[-dx:] + '.' * (-dx) for r in grid]
    return grid

def frame(direction, f, blinking=False):
    img = Image.new('RGBA', (16, 32), (0, 0, 0, 0))
    base = 'right' if direction == 'left' else direction
    bob = 1 if f in (1, 3) else 0
    blit(img, LEGS[base][f], 0, 27, name='legs')
    blit(img, COAT[base], 0, 14 + bob, name='coat')
    if base == 'right':
        blit(img, shift(ARM, ARM_SHIFT[f]), 0, 16 + bob, name='arm')
    head = (BLINK if blinking else HEAD)[base]
    blit(img, head, 0, 0 + bob, name='head')
    if direction == 'left':
        img = img.transpose(Image.FLIP_LEFT_RIGHT)
    return img

def build():
    for d, g in HEAD.items(): check(g, 16, 'head ' + d)
    for d, g in COAT.items(): check(g, 16, 'coat ' + d)
    for d, fs in LEGS.items():
        for g in fs: check(g, 16, 'legs ' + d)
    check(ARM, 16, 'arm')
    sheet = Image.new('RGBA', (16 * 5, 32 * 4), (0, 0, 0, 0))
    for row, d in enumerate(['down', 'left', 'right', 'up']):
        for f in range(4):
            sheet.paste(frame(d, f), (f * 16, row * 32))
        sheet.paste(frame(d, 0, blinking=True), (4 * 16, row * 32))
    return sheet

if __name__ == '__main__':
    import os
    out = os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'world', 'player.png')
    build().save(out)
    print('wrote', os.path.normpath(out))
