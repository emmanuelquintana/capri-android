#!/usr/bin/env python3
"""Fits the room drawings made with GPT (capri-cuarto-1.18.zip, the sheets sent back) to the app.

    python3 tools/fit-room-assets.py <folder with the sheets: room-fondos.png, room-muebles.png, ...> [only-these-sheets...]

Writes into assets/capri/assets/capri/room/ (and room/index.json, the list the room page reads to know which drawings exist):
- room-fondos   3 cells -> room-day/dusk/night.png, 1080x1920 exactly: scaled to height 1920, the sides filled by repeating the edge
                (so the floor stays at 75% and the window at x .31-.69, y .17-.41 like room-core.js says).
- room-muebles, room-pared, room-objetos-1/2   one cell each -> room-<id>.png: cut, cyan #00FFFF background removed, cropped to what is
                drawn (no margins: the anchor is the bottom-centre or the centre of the file), longest side at most 512.
- room-ventanas   4 cells -> room-view-*.png, 1024x1024, opaque.
- pose-room       6 cells -> pose-room-*.png, cropped, longest side at most 640.
Sheets that are not in the folder are skipped. acc-clima (umbrella...) is not handled here: it needs a place in the wardrobe catalog."""
import json
import os
import sys

import numpy as np
from PIL import Image

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'app', 'src', 'main', 'assets', 'capri', 'assets', 'capri', 'room')
# sheet: (columns, rows, [file per cell], kind)
SHEETS = {
    'room-fondos': (3, 1, ['room-day', 'room-dusk', 'room-night'], 'bg'),
    'room-muebles': (3, 2, ['room-bed', 'room-desk', 'room-chair', 'room-bookcase', 'room-beanbag', 'room-wardrobe'], 'obj'),
    'room-pared': (3, 3, ['room-wall-shelf', 'room-curtains', 'room-lights', 'room-clock', 'room-sign', 'room-hangplant', 'room-mirror', 'room-banner', 'room-poster-heart'], 'obj'),
    'room-objetos-1': (3, 3, ['room-rug-grid', 'room-rug-pink', 'room-rug-gold', 'room-poster-neon', 'room-poster-city', 'room-poster-moon', 'room-plant', 'room-cactus', 'room-robot'], 'obj'),
    'room-objetos-2': (3, 3, ['room-plush', 'room-books', 'room-figures', 'room-trophies', 'room-vinyls', 'room-lamp-cyan', 'room-lamp-pink', 'room-lamp-lava', 'room-lamp-aurora'], 'obj'),
    'room-ventanas': (2, 2, ['room-view-city', 'room-view-ocean', 'room-view-mountains', 'room-view-space'], 'view'),
    'pose-room': (3, 2, ['pose-room-read', 'pose-room-tea', 'pose-room-console', 'pose-room-window', 'pose-room-stretch', 'pose-room-laptop'], 'pose'),
}
W, H = 1080, 1920


def clear_cyan(im):
    a = np.array(im.convert('RGBA'))
    if a[..., 3].min() == 255:  # no transparency: the flat cyan #00FFFF is the background
        cy = (a[..., 0] < 60) & (a[..., 1] > 200) & (a[..., 2] > 200)
        a[cy, 3] = 0
    return Image.fromarray(a)


def trim(im, pad=0):
    box = im.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()
    if not box:
        return None
    box = (max(0, box[0] - pad), max(0, box[1] - pad), min(im.width, box[2] + pad), min(im.height, box[3] + pad))
    return im.crop(box)


def limit(im, side):
    k = side / max(im.size)
    return im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS) if k < 1 else im


def background(cell):
    cell = cell.convert('RGBA')
    k = H / cell.height
    sc = cell.resize((max(1, round(cell.width * k)), H), Image.LANCZOS)
    out = Image.new('RGBA', (W, H))
    x = (W - sc.width) // 2
    out.paste(sc, (x, 0))
    if x > 0:  # the sides: the edge column repeated (the wall and the floor go on)
        left = sc.crop((0, 0, 1, H)).resize((x, H))
        right = sc.crop((sc.width - 1, 0, sc.width, H)).resize((W - x - sc.width, H))
        out.paste(left, (0, 0))
        out.paste(right, (x + sc.width, 0))
    return out


def main():
    src = sys.argv[1]
    only = set(sys.argv[2:])
    os.makedirs(OUT, exist_ok=True)
    for name, (cols, rows, files, kind) in SHEETS.items():
        path = os.path.join(src, f'{name}.png')
        if (only and name not in only) or not os.path.exists(path):
            continue
        sheet = Image.open(path).convert('RGBA')
        cw, ch = sheet.width // cols, sheet.height // rows
        for k, f in enumerate(files):
            cell = sheet.crop(((k % cols) * cw, (k // cols) * ch, (k % cols + 1) * cw, (k // cols + 1) * ch))
            if kind == 'bg':
                out = background(cell)
            elif kind == 'view':
                out = cell.convert('RGB').resize((1024, 1024), Image.LANCZOS)
            else:
                out = trim(clear_cyan(cell))
                if out is None:
                    print('vacío:', f)
                    continue
                out = limit(out, 640 if kind == 'pose' else 512)
            out.save(os.path.join(OUT, f'{f}.png'))
            print('ok', f, out.size)
    files = sorted(f[:-4] for f in os.listdir(OUT) if f.endswith('.png'))
    with open(os.path.join(OUT, 'index.json'), 'w') as fh:
        json.dump({'v': 1, 'files': files}, fh, indent=1)
    print('index.json:', len(files), 'dibujos')


main()
