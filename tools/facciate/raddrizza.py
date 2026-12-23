#!/usr/bin/env python3
"""Raddrizza una facciata fotografata e la salva senza metadati.

Uso: python tools/facciate/raddrizza.py FOTO specifica.json
La specifica: {"out": "assets/facciate/x.webp", "scala": 1.0 (dalle coordinate
indicate ai pixel della foto), "quad": [alto-sx, basso-sx, basso-dx, alto-dx],
"px": [larghezza, altezza], "margine": pixel, "profilo": [punti della sagoma, facoltativo],
"togli": [[x0, y0, x1, y1, scostamento]] (strisce coperte copiando di lato)}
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
A, b = [], []
for (x, y), (u, v) in zip([(0, 0), (0, H), (W, H), (W, 0)], quad):
    A += [[x, y, 1, 0, 0, 0, -u * x, -u * y], [0, 0, 0, x, y, 1, -v * x, -v * y]]
    b += [u, v]
coef = np.linalg.solve(np.array(A, float), np.array(b, float))
out = rgba.transform((W, H), Image.PERSPECTIVE, list(coef), Image.BICUBIC)
if 'profilo' in spec:
    out.save(spec['out'], quality=85, exact=True)
else:
    out.convert('RGB').save(spec['out'], quality=85)
