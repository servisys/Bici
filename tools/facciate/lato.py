#!/usr/bin/env python3
"""Un lato intero di piazza da una panoramica: raddrizza, ritaglia il profilo
dei tetti e rifà i portici coperti da ombrelloni.

Uso: python tools/facciate/lato.py FOTO specifica.json
La specifica (coordinate sulla foto, moltiplicate per "scala"):
  "terra": linea di terra, "riga": una linea alla stessa quota su tutte le case
  (i davanzali del primo piano), "tetti": profilo dei tetti da sinistra a destra,
  "metri": lunghezza del lato, "ppm": pixel per metro in uscita,
  "pezzi": [{"out", "da", "a"}] tratti (in metri) in cui dividere il risultato,
  "portico": {"modello": [m0, m1] tratto con arcata pulita, "altezza": metri,
              "zone": [[m0, m1], ...] tratti da rifare}
"""
import json, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageOps

spec = json.load(open(sys.argv[2]))
k = spec.get('scala', 1.0)
im = ImageOps.exif_transpose(Image.open(sys.argv[1])).convert('RGB')
pts = lambda name: np.array(spec[name], float) * k
g, r, roof = pts('terra'), pts('riga'), pts('tetti')

rgba = np.asarray(im.convert('RGBA'), np.float32)
x0, x1 = roof[0, 0], roof[-1, 0]
xs = np.linspace(x0, x1, 4000)
yg = np.interp(xs, *g.T)
s = yg - np.interp(xs, *r.T)            # altezza in pixel della riga: cala con la distanza
dX = (s.max() / s) ** 2                 # metri per pixel, a meno di una costante
X = np.concatenate([[0], np.cumsum((dX[1:] + dX[:-1]) / 2)])
L = spec['metri']
hr = s.max() / (X[-1] * (xs[1] - xs[0]) / L)   # quota vera della riga
X *= L / X[-1]
top = (yg - np.interp(xs, *roof.T)) / s * hr   # quota del tetto
H = float(np.ceil(top.max()))

ppm = spec.get('ppm', 28)
W, Hp = int(round(L * ppm)), int(round(H * ppm))
m = (np.arange(W) + .5) / ppm
sx = np.interp(m, X, xs)
q = (Hp - np.arange(Hp) - .5) / ppm            # quota di ogni riga in uscita
sy = np.interp(sx, xs, yg)[None, :] - q[:, None] / hr * np.interp(sx, xs, s)[None, :]
sy = np.clip(sy, 0, rgba.shape[0] - 1.001)
sxx = np.broadcast_to(np.clip(sx, 0, rgba.shape[1] - 1.001), sy.shape)
xi, yi = sxx.astype(int), sy.astype(int)
fx, fy = (sxx - xi)[..., None], (sy - yi)[..., None]
out = ((rgba[yi, xi] * (1 - fx) + rgba[yi, xi + 1] * fx) * (1 - fy) +
       (rgba[yi + 1, xi] * (1 - fx) + rgba[yi + 1, xi + 1] * fx) * fy)
alpha = np.where(q[:, None] <= np.interp(sx, xs, top)[None, :], 255, 0)
out[..., 3] = alpha
out = Image.fromarray(out.astype(np.uint8), 'RGBA')

# ritocchi [x0, y0, x1, y1, dx, dy] in pixel del risultato (per togliere scritte)
for x0, y0, x1, y1, dx, dy in spec.get('ritocchi', []):
    patch = out.crop((x0 + dx, y0 + dy, x1 + dx, y1 + dy))
    mask = Image.new('L', patch.size, 0)
    ImageDraw.Draw(mask).rectangle((3, 3, patch.width - 4, patch.height - 4), fill=255)
    out.paste(patch, (x0, y0), mask.filter(ImageFilter.GaussianBlur(2)))

if 'portico' in spec:
    p = spec['portico']
    h = int(p['altezza'] * ppm)
    a, b = (int(v * ppm) for v in p['modello'])
    tile = np.asarray(out.crop((a, Hp - h, b, Hp)).convert('RGB'), np.float32)
    band = lambda u, v: np.median(np.asarray(out.crop((u, Hp - h - 40, v, Hp - h - 5)).convert('RGB'), float)
                                  .reshape(-1, 3), axis=0)
    ref = band(a, b)
    for m0, m1 in p['zone']:
        u, v = int(m0 * ppm), min(int(m1 * ppm), W)
        n = max(1, round((v - u) / (b - a)))
        one = Image.fromarray(tile.astype(np.uint8)).resize(((v - u) // n + 1, h))
        row = np.tile(np.asarray(one, np.float32), (1, n, 1))[:, :v - u]
        # l'intonaco delle arcate prende il colore della casa che sta sopra
        gain = np.clip(band(u, v) / np.maximum(ref, 1), .7, 1.35)
        weight = np.clip((row.mean(2, keepdims=True) - 60) / 120, 0, 1)
        row = np.clip(row * (1 + weight * (gain - 1)), 0, 255)
        out.paste(Image.fromarray(row.astype(np.uint8)), (u, Hp - h))

for piece in spec['pezzi']:
    part = out.crop((int(piece['da'] * ppm), 0, min(W, int(round(piece['a'] * ppm))), Hp))
    part.save(piece['out'], quality=82)
    print(piece['out'], part.size, 'h =', H)
