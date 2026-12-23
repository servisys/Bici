#!/usr/bin/env python3
"""Raddrizza una facciata ripresa in panoramica (linee curve).

Uso: python tools/facciate/panoramica.py FOTO specifica.json
La specifica: {"out", "scala", "px": [larghezza, altezza],
"righe": [punti dall'alto in basso: {"v": quota 0..1, "punti": [[x, y], ...]}],
il primo e l'ultimo punto di ogni riga sono gli spigoli della facciata;
"copia": [[x0, y0, x1, y1, dx, dy]] ritocchi sul risultato}
"""
import json, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageOps

spec = json.load(open(sys.argv[2]))
k = spec.get('scala', 1.0)
a = np.asarray(ImageOps.exif_transpose(Image.open(sys.argv[1])).convert('RGB'), np.float32)
W, H = spec['px']
rows = spec['righe']
u = np.linspace(0, 1, W)
X, Y = [], []
for r in rows:
    p = np.array(r['punti'], float) * k
    xs = p[0, 0] + u * (p[-1, 0] - p[0, 0])
    X.append(xs)
    Y.append(np.interp(xs, p[:, 0], p[:, 1]))
v = np.linspace(0, 1, H)
marks = [r['v'] for r in rows]
X = np.array([np.interp(v, marks, c) for c in np.array(X).T]).T
Y = np.array([np.interp(v, marks, c) for c in np.array(Y).T]).T
X, Y = np.clip(X, 0, a.shape[1] - 1.001), np.clip(Y, 0, a.shape[0] - 1.001)
xi, yi = X.astype(int), Y.astype(int)
fx, fy = (X - xi)[..., None], (Y - yi)[..., None]
out = ((a[yi, xi] * (1 - fx) + a[yi, xi + 1] * fx) * (1 - fy) +
       (a[yi + 1, xi] * (1 - fx) + a[yi + 1, xi + 1] * fx) * fy)
out = Image.fromarray(out.astype(np.uint8))
for x0, y0, x1, y1, dx, dy in spec.get('copia', []):
    patch = out.crop((x0 + dx, y0 + dy, x1 + dx, y1 + dy))
    mask = Image.new('L', patch.size, 0)
    ImageDraw.Draw(mask).rectangle((3, 3, patch.width - 4, patch.height - 4), fill=255)
    out.paste(patch, (x0, y0), mask.filter(ImageFilter.GaussianBlur(2)))
out.save(spec['out'], quality=85)
