#!/usr/bin/env python3
"""Fits the pictures that are not story pages.

Usage:  python3 scripts/place-art.py <painting file> cover|front|back
  cover  content/images/shared/cover.webp, 1920 x 1080 (cropped evenly)
  front  content/images/pothi/front.webp: the flat margin around the board is trimmed off (cord ends too),
         the rounded corners made transparent, 1650 px wide
  back   content/images/pothi/back.webp, 1860 x 845 (cropped evenly)
Needs Pillow.
"""
import sys
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
TARGETS = {'cover': ('shared/cover', (1920, 1080)), 'front': ('pothi/front', None), 'back': ('pothi/back', (1860, 845))}


def cover(image, size):
    scale = max(size[0] / image.width, size[1] / image.height)
    image = image.resize((round(image.width * scale), round(image.height * scale)), Image.LANCZOS)
    left = (image.width - size[0]) // 2
    top = (image.height - size[1]) // 2
    return image.crop((left, top, left + size[0], top + size[1]))


def board(image, tolerance=24):
    """The board alone: the outer margin turned transparent, then cropped to the rows and columns it mostly fills."""
    flat = Image.new('RGB', image.size, image.getpixel((0, 0)))
    mask = ImageChops.difference(image, flat).convert('L').point(lambda v: 255 if v > tolerance else 0)
    # only margin reachable from the edge goes; pale paint inside the board stays
    framed = Image.new('L', (image.width + 2, image.height + 2), 0)
    framed.paste(mask, (1, 1))
    ImageDraw.floodfill(framed, (0, 0), 128)
    alpha = framed.crop((1, 1, image.width + 1, image.height + 1)).point(lambda v: 0 if v == 128 else 255)
    # cord ends that stick out fill only a few pixels of a row, so they fall outside the box
    rows = [y for y, v in enumerate(alpha.resize((1, image.height), Image.BOX).tobytes()) if v > 127]
    cols = [x for x, v in enumerate(alpha.resize((image.width, 1), Image.BOX).tobytes()) if v > 127]
    if not rows or not cols:
        sys.exit('No board found: is the background plain?')
    result = image.convert('RGBA')
    result.putalpha(alpha.filter(ImageFilter.MinFilter(3)))  # drops the pale fringe
    return result.crop((cols[0], rows[0], cols[-1] + 1, rows[-1] + 1))


def main():
    if len(sys.argv) != 3 or sys.argv[2] not in TARGETS:
        sys.exit(__doc__)
    source, kind = Path(sys.argv[1]).expanduser(), sys.argv[2]
    key, size = TARGETS[kind]
    image = Image.open(source).convert('RGB')
    if size:
        image = cover(image, size)
    else:
        image = board(image)
        image = image.resize((1650, round(image.height * 1650 / image.width)), Image.LANCZOS)
        ratio = image.width / image.height
        if not 1.8 <= ratio <= 2.6:
            print(f'Warning: the board is {ratio:.2f} : 1; the design expects about 2.2 : 1. Check the trim.')
    target = ROOT / 'content' / 'images' / f'{key}.webp'
    target.parent.mkdir(parents=True, exist_ok=True)
    image.save(target, 'WEBP', quality=86)
    print(f'{target.relative_to(ROOT)}  {image.size}  ({target.stat().st_size // 1024} KB)')


if __name__ == '__main__':
    main()
