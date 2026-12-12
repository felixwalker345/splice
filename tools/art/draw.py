"""Small helpers for laying out pixels by hand: a pen that knows the palette keys."""
from PIL import Image
from palette import rgba, blit

class Pen:
    def __init__(self, w, h):
        self.img = Image.new('RGBA', (w, h), (0, 0, 0, 0))
        self.w, self.h = w, h
    def px(self, x, y, k):
        if 0 <= x < self.w and 0 <= y < self.h:
            self.img.putpixel((x, y), rgba(k))
    def rect(self, x, y, w, h, k):
        for j in range(y, y + h):
            for i in range(x, x + w):
                self.px(i, j, k)
    def hline(self, x, y, w, k): self.rect(x, y, w, 1, k)
    def vline(self, x, y, h, k): self.rect(x, y, 1, h, k)
    def box(self, x, y, w, h, fill, edge='k'):
        """Filled rectangle with a one pixel outline."""
        self.rect(x, y, w, h, edge)
        self.rect(x + 1, y + 1, w - 2, h - 2, fill)
    def grid(self, x, y, rows, flip=False):
        blit(self.img, rows, x, y, flip=flip)
    def dots(self, pts, k):
        for (x, y) in pts: self.px(x, y, k)
