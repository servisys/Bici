#!/usr/bin/env python3
"""Raddrizza una facciata fotografata e la salva senza metadati.

Uso: python tools/facciate/raddrizza.py FOTO specifica.json
La specifica: {"out": "assets/facciate/x.webp", "scala": 1.0 (dalle coordinate
indicate ai pixel della foto), "quad": [alto-sx, basso-sx, basso-dx, alto-dx],
"px": [larghezza, altezza], "margine": pixel, "profilo": [punti della sagoma, facoltativo],
"togli": [[x0, y0, x1, y1, scostamento]] (strisce coperte copiando di lato)}
Facoltativi: "finestra", "dopo", "buchi" (vedi i commenti nel codice).
"""
import json, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageOps

spec = json.load(open(sys.argv[2]))
k = spec.get('scala', 1.0)
im = ImageOps.exif_transpose(Image.open(sys.argv[1])).convert('RGB')
pt = lambda p: (p[0] * k, p[1] * k)

for x0, y0, x1, y1, dx in spec.get('togli', []):
    box = tuple(int(v * k) for v in (x0, y0, x1, y1))
    d = int(dx * k)
    patch = im.crop((box[0] + d, box[1], box[2] + d, box[3]))
    mask = Image.new('L', patch.size, 0)
    ImageDraw.Draw(mask).rectangle((2, 0, patch.width - 3, patch.height), fill=255)
    im.paste(patch, box[:2], mask.filter(ImageFilter.GaussianBlur(1.5)))

rgba = im.convert('RGBA')
if 'profilo' in spec:
    mask = Image.new('L', im.size, 0)
    ImageDraw.Draw(mask).polygon([pt(p) for p in spec['profilo']], fill=255)
    rgba.putalpha(mask)

W, H = spec['px']
quad = [pt(p) for p in spec['quad']]
m = spec.get('margine', 0)               # se la foto taglia la facciata, si allunga il bordo
if m:
    rgba = Image.fromarray(np.pad(np.asarray(rgba), ((m, m), (m, m), (0, 0)), mode='edge'))
    quad = [(u + m, v + m) for u, v in quad]
if 'finestra' in spec:                  # quad è un riferimento: si prende [u0, v0, u1, v1] in sue unità
    A, b = [], []
    for (x, y), (u, v) in zip([(0, 0), (0, 1), (1, 1), (1, 0)], quad):
        A += [[x, y, 1, 0, 0, 0, -u * x, -u * y], [0, 0, 0, x, y, 1, -v * x, -v * y]]
        b += [u, v]
    G = np.append(np.linalg.solve(np.array(A, float), np.array(b, float)), 1).reshape(3, 3)
    u0, v0, u1, v1 = spec['finestra']
    quad = [(p[0] / p[2], p[1] / p[2]) for p in (G @ np.array([x, y, 1]) for x, y in [(u0, v0), (u0, v1), (u1, v1), (u1, v0)])]

A, b = [], []
for (x, y), (u, v) in zip([(0, 0), (0, H), (W, H), (W, 0)], quad):
    A += [[x, y, 1, 0, 0, 0, -u * x, -u * y], [0, 0, 0, x, y, 1, -v * x, -v * y]]
    b += [u, v]
coef = np.linalg.solve(np.array(A, float), np.array(b, float))
out = rgba.transform((W, H), Image.PERSPECTIVE, list(coef), Image.BICUBIC)
# ritocchi sulla facciata raddrizzata: [x0, y0, x1, y1, "specchio"] copia il lato
# simmetrico, [x0, y0, x1, y1, dx, dy] copia un pezzo vicino
for x0, y0, x1, y1, *come in spec.get('dopo', []):
    if come[0] == 'specchio':            # asse facoltativo, altrimenti la mezzeria
        a2 = 2 * come[1] if len(come) > 1 else W
        patch = out.crop((a2 - x1, y0, a2 - x0, y1)).transpose(Image.FLIP_LEFT_RIGHT)
    else:
        patch = out.crop((x0 + come[0], y0 + come[1], x1 + come[0], y1 + come[1]))
    mask = Image.new('L', patch.size, 0)
    ImageDraw.Draw(mask).rectangle((3, 3, patch.width - 4, patch.height - 4), fill=255)
    out.paste(patch, (x0, y0), mask.filter(ImageFilter.GaussianBlur(2)))
if 'buchi' in spec:                     # vani aperti delle logge: trasparenti
    alpha = out.getchannel('A')
    for hole in spec['buchi']:
        ImageDraw.Draw(alpha).polygon([tuple(p) for p in hole], fill=0)
    out.putalpha(alpha)
if 'profilo' in spec or 'buchi' in spec:
    out.save(spec['out'], quality=85, exact=True)
else:
    out.convert('RGB').save(spec['out'], quality=85)
