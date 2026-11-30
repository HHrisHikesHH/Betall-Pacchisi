#!/usr/bin/env python3
"""Puts a ChatGPT painting on the aged-paper page the reader shows (1860 x 845).

The painting (painted edge to edge, about 1.4 : 1) fills the left 63% of the page; the right side is the paper
from content/art/paper.webp, where the text stands. The join is a soft, torn (deckle) edge, so no prompt has to
ask for empty paper.

Usage:  python3 scripts/place-painting.py <painting file> <story slug or shared>/<scene id>
        e.g. python3 scripts/place-painting.py ~/Downloads/x.png katha-ka-aarambh/daily-fruit
Then:   python3 scripts/og-images.py   (link previews)
Needs Pillow and numpy.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
PAGE = (1860, 845)
PAINTED = 0.63  # keep in step with scripts/og-images.py
PAPER = ROOT / 'content' / 'art' / 'paper.webp'


def cover(image, size):
    """Scale to cover size, cropping the overflow evenly (the prompt keeps the action in the central 90%)."""
    w, h = image.size
    scale = max(size[0] / w, size[1] / h)
    image = image.resize((round(w * scale), round(h * scale)), Image.LANCZOS)
    left = (image.width - size[0]) // 2
    top = (image.height - size[1]) // 2
    return image.crop((left, top, left + size[0], top + size[1]))


def deckle_mask(width, height, edge, seed=7):
    """White left of a wandering edge near x = edge, black right of it, with a soft fibrous join."""
    rng = np.random.default_rng(seed)
    y = np.arange(height)
    wander = np.zeros(height)
    for period, amp in ((260, 6.0), (90, 3.0), (23, 1.5)):
        wander += amp * np.sin(2 * np.pi * y / period + rng.uniform(0, 2 * np.pi))
    wander += rng.normal(0, 0.8, height)
    xs = np.arange(width)[None, :]
    mask = (xs < (edge + wander)[:, None]).astype(np.uint8) * 255
    return Image.fromarray(mask, 'L').filter(ImageFilter.GaussianBlur(1.2))


def main():
    if len(sys.argv) != 3 or '/' not in sys.argv[2]:
        sys.exit(__doc__)
    source, key = Path(sys.argv[1]).expanduser(), sys.argv[2].strip('/')
    edge = round(PAGE[0] * PAINTED)
    painting = cover(Image.open(source).convert('RGB'), (edge + 12, PAGE[1]))

    page = Image.new('RGB', PAGE)
    paper = Image.open(PAPER).convert('RGB')
    page.paste(paper.resize((paper.width, PAGE[1])), (PAGE[0] - paper.width, 0))
    canvas = Image.new('RGB', PAGE)
    canvas.paste(painting, (0, 0))
    page = Image.composite(canvas, page, deckle_mask(*PAGE, edge))

    target = ROOT / 'content' / 'images' / f'{key}.webp'
    target.parent.mkdir(parents=True, exist_ok=True)
    page.save(target, 'WEBP', quality=86)
    print(f'{target.relative_to(ROOT)}  ({target.stat().st_size // 1024} KB, painting {source.name} {Image.open(source).size})')


if __name__ == '__main__':
    main()
