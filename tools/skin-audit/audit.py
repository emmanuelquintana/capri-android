#!/usr/bin/env python3
"""Revisa todas las skins de la tienda comunitaria (API pública): descarga cada outfit.png y su vista previa,
comprueba lo que suele salir mal (tamaño, cara, brazos de más, el brazo que se mueve fuera de su franja) y
deja una hoja con todas (out/sheet.png) y un informe (out/report.md). Sale con error si algo falla."""
import io, json, os, sys, urllib.request
import numpy as np
from PIL import Image, ImageDraw

API = os.environ.get('SKINS_API', 'https://capri-web-sdkn.vercel.app/api/skins')
OUT = sys.argv[1] if len(sys.argv) > 1 else 'out'
os.makedirs(OUT, exist_ok=True)
get = lambda u: urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'capri-skin-audit'}), timeout=60).read()
skins = json.loads(get(API))['skins']
# la franja de su brazo (sprite.js armL), en píxeles de su dibujo de 240x420
def band(x, y):
    if x > 101 or y > 264: return False
    top = 159 + (98 - x) * .5 - 10 * min(1, max(0, (x - 80) / 18))
    bot = 264 if x < 50 else 178 + (98 - x) * .62 + 8 * min(1, max(0, (98 - x) / 48)) + 8 * min(1, max(0, (x - 70) / 20))
    return top <= y <= bot
yy, xx = np.mgrid[0:420, 0:240]
BAND = np.vectorize(band)(xx, yy)
# la franja de la skin puesta (raise 28, hombro hasta 101) debe ser la de sprite.js: si alguien la cambia, esto avisa
SPRITE = open(os.path.join(os.path.dirname(__file__), '../../app/src/main/assets/capri/src/renderer/js/sprite.js')).read()
for needle in ['159 + (98 - x) * 0.5 - 10 * Math.min(1, Math.max(0, (x - 80) / 18))', 'uRaise > 0.0 ? 101.0 : 94.0', 'rigid = this.own === true']:
    if needle not in SPRITE:
        print('sprite.js cambió, y la web (skins-admin.ts armBand) y este revisor copian su franja:', needle); sys.exit(2)
BAND_RAISED = np.vectorize(lambda x, y: band(x + .5, y + .5) if False else (x + .5 <= 101 and y + .5 <= 264 and (159 - 28 + (98 - x - .5) * .5 - 10 * min(1, max(0, (x + .5 - 80) / 18))) <= y + .5 <= (264 if x + .5 < 50 else 178 + (98 - x - .5) * .62 + 8 * min(1, max(0, (98 - x - .5) / 48)) + 8 * min(1, max(0, (x + .5 - 70) / 20)))))(xx, yy)
rows, report, fails = [], [], 0
for s in skins:
    problems = []
    try:
        im = Image.open(io.BytesIO(get(s['image']))).convert('RGBA')
    except Exception as e:
        report.append(f"- **{s['id']}**: no se pudo bajar ({e})"); fails += 1; continue
    a = np.array(im)[:, :, 3] > 24
    if im.size != (240, 420): problems.append(f'tamaño {im.size}')
    face = a[100:150, 95:150].sum()
    if face < 150: problems.append('casi no tiene dibujo en la cara')
    # brazo izquierdo: lo dibujado por encima de la franja que se mueve (se duplicaría al animarlo)
    arm_zone = a[120:270, 0:101] & ~BAND[120:270, 0:101]
    left_out = int(arm_zone[:, :60].sum())  # lejos del cuerpo, fuera de la franja = un brazo de más
    right_arm = int(a[150:230, 150:240].sum())
    own2 = bool(s.get('own2'))
    if own2 and right_arm < 150: problems.append('marcada «2 manos» pero no tiene segundo brazo')
    if not own2 and right_arm > 900: problems.append('marcada «1 mano» pero ya trae un brazo derecho (saldrían 3)')
    # la vista previa debe ser lo que se verá puesta: la skin tal cual (2 manos) o con el otro brazo copiado (1 mano)
    try:
        pv = np.array(Image.open(io.BytesIO(get(s['preview']))).convert('RGBA'))[:, :, 3].astype(int)
        mine = np.array(im)[:, :, 3].astype(int)
        want = mine.copy()
        if not own2:
            arm = np.where(BAND_RAISED, mine, 0)
            mir = np.zeros_like(arm)
            mir[:, 1:235] = arm[:, 0:234][:, ::-1][:, :234] if False else arm[:, ::-1][:, 5:240]
            want = np.maximum(mine, mir)
        diff = float((np.abs(pv - want) > 100).mean())
        if diff > 0.02: problems.append(f'la vista previa no coincide con la skin puesta ({diff:.1%} de la imagen)')
    except Exception as e:
        problems.append(f'no se pudo comparar la vista previa ({e})')
    fails += bool(problems)
    report.append(f"- **{s['id']}** ({'2' if own2 else '1'} mano{'s' if own2 else ''}): " + ('; '.join(problems) or 'ok') + f' · brazo der. {right_arm}px · brazo izq. fuera {left_out}px')
    bg = Image.new('RGBA', (240, 420), (40, 40, 52, 255)); bg.alpha_composite(im)
    d = ImageDraw.Draw(bg)
    for y in range(0, 420, 2):
        for x in range(0, 101, 2):
            if BAND[y, x]: d.point((x, y), fill=(255, 255, 0, 255)) if (x + y) % 8 == 0 else None
    d.text((4, 4), s['id'][:28], fill=(255, 255, 255, 255))
    rows.append(bg)
cols = 5
n = len(rows)
sheet = Image.new('RGBA', (cols * 240, ((n + cols - 1) // cols) * 420), (0, 0, 0, 255))
for i, r in enumerate(rows): sheet.paste(r, ((i % cols) * 240, (i // cols) * 420))
sheet.convert('RGB').save(f'{OUT}/sheet.png')
open(f'{OUT}/report.md', 'w').write('\n'.join(report) + '\n')
print('\n'.join(report))
sys.exit(1 if fails else 0)
