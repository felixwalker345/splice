"""Shared palette keys for the hand-drawn sprite grids. One character = one Endesga 32 colour."""
from PIL import Image

E32 = {
    'rust': '#be4a2f', 'clay': '#d77643', 'sand': '#ead4aa', 'tan': '#e4a672',
    'leather': '#b86f50', 'umber': '#733e39', 'plum': '#3e2731', 'wine': '#a22633',
    'red': '#e43b44', 'orange': '#f77622', 'gold': '#feae34', 'lemon': '#fee761',
    'green': '#63c74d', 'moss': '#3e8948', 'pine': '#265c42', 'abyss': '#193c3e',
    'navy': '#124e89', 'sky': '#0099db', 'cyan': '#2ce8f5', 'white': '#ffffff',
    'paper': '#c0cbdc', 'mist': '#8b9bb4', 'steel': '#5a6988', 'slate': '#3a4466',
    'panel': '#262b44', 'ink': '#181425', 'magenta': '#ff0044', 'grape': '#68386c',
    'orchid': '#b55088', 'coral': '#f6757a', 'blush': '#e8b796', 'fawn': '#c28569',
}
KEYS = {
    'k': 'ink', 'p': 'panel', 's': 'slate', 't': 'steel', 'm': 'mist', 'a': 'paper', 'W': 'white',
    'b': 'abyss', 'n': 'navy', 'y': 'sky', 'c': 'cyan',
    'P': 'pine', 'o': 'moss', 'g': 'green', 'l': 'lemon', 'G': 'gold', 'O': 'orange',
    'q': 'plum', 'u': 'umber', 'r': 'rust', 'e': 'clay', 'L': 'leather', 'T': 'tan', 'S': 'sand',
    'f': 'fawn', 'h': 'blush', 'C': 'coral', 'i': 'wine', 'R': 'red', 'M': 'magenta',
    'x': 'grape', 'z': 'orchid',
}

def rgba(ch):
    if ch in '. ':
        return (0, 0, 0, 0)
    h = E32[KEYS[ch]]
    return (int(h[1:3], 16), int(h[3:5], 16), int(h[5:7], 16), 255)

def blit(img, grid, ox, oy, flip=False, name='?'):
    """Paint a list of strings onto img at (ox, oy). '.' is see-through."""
    for y, row in enumerate(grid):
        if flip:
            row = row[::-1]
        for x, ch in enumerate(row):
            if ch in '. ':
                continue
            if ch not in KEYS:
                raise ValueError(f'{name}: unknown key {ch!r} at {x},{y}')
            img.putpixel((ox + x, oy + y), rgba(ch))

def check(grid, w, name):
    for i, row in enumerate(grid):
        if len(row) != w:
            raise ValueError(f'{name} row {i} is {len(row)} wide, want {w}: {row!r}')
