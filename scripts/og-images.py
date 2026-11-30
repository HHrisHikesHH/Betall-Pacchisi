#!/usr/bin/env python3
"""Link-preview images (1200 x 630 JPG) for WhatsApp and the like, which do not read WebP reliably.

- public/og/<slug>.jpg: the painted part (left 63%, as scripts/place-painting.py lays it out) of the story's first own (not shared) picture.
- public/og-image.jpg: once the opening painting exists, a 1200 x 630 capture of the opening page (made in a
  browser, not here); until then the frame painting's painted part.
Run after adding or changing a painting: python3 scripts/og-images.py   (needs Pillow)
The build uses public/og/<slug>.jpg when it exists (vite.config.ts), else public/og-image.jpg.
"""
import json
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
IMAGES = ROOT / 'content' / 'images'
OUT = ROOT / 'public'
SIZE = (1200, 630)
PAINTED = 0.63


def find(key):
    for ext in ('webp', 'jpg', 'jpeg', 'png'):
        path = IMAGES / f'{key}.{ext}'
        if path.exists():
            return path
    return None


def save(image, painted, target):
    image = image.convert('RGB')
    w, h = image.size
    if painted:
        image = image.crop((0, 0, round(w * PAINTED), h))
        w = image.width
    # fill 1200 x 630, keeping the left (where the figures are) and the middle height
    ratio = SIZE[0] / SIZE[1]
    if w / h > ratio:
        image = image.crop((0, 0, round(h * ratio), h))
    else:
        nh = round(w / ratio)
        top = round((h - nh) * 0.45)
        image = image.crop((0, top, w, top + nh))
    target.parent.mkdir(parents=True, exist_ok=True)
    image.resize(SIZE, Image.LANCZOS).save(target, quality=80, optimize=True, progressive=True)
    print(f'{target.relative_to(ROOT)} ({target.stat().st_size // 1024} KB)')


first = {}
for scenes_file in sorted((ROOT / 'content' / 'stories' / 'hi').glob('*.scenes.json')):
    slug = scenes_file.name.removesuffix('.scenes.json')
    # the story's own first scene: shared ones (the night walk) would give every tale the same picture
    entry = next((s for s in json.loads(scenes_file.read_text())['scenes'] if 'use' not in s), None)
    if not entry:
        continue
    key = f"{slug}/{entry['id']}"
    first[slug] = key
    path = find(key)
    if path:
        save(Image.open(path), True, OUT / 'og' / f'{slug}.jpg')

cover = find('shared/cover')
fallback = find(first.get('katha-ka-aarambh', ''))
if cover:
    # public/og-image.jpg is then a 1200 x 630 capture of the opening page itself (the painting behind the pothi),
    # taken in a browser; this script leaves it alone
    print('public/og-image.jpg: kept (capture of the opening page)')
elif fallback:
    save(Image.open(fallback), True, OUT / 'og-image.jpg')
