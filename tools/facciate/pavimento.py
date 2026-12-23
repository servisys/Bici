#!/usr/bin/env python3
"""Ricava una texture ripetibile di pavimentazione da una foto presa ad altezza d'uomo.

Uso: python tools/facciate/pavimento.py FOTO
Raddrizza in pianta un quadrato di 2x2 m davanti alla camera, pareggia la luce
e sfuma i bordi perché si ripeta senza stacchi.
"""
import sys
import numpy as np
from PIL import Image, ImageFilter, ImageOps

im = ImageOps.exif_transpose(Image.open(sys.argv[1])).convert('RGB')
k = im.width / 2000                      # le misure sotto sono su una foto larga 2000
vx, hy, f, h = 1100, 770, 1503, 1.6      # punto di fuga, orizzonte, focale, altezza camera
pt = lambda X, Z: ((vx + X * f / Z) * k, (hy + h * f / Z) * k)
corners = [pt(-1, 6.2), pt(-1, 4.2), pt(1, 4.2), pt(1, 6.2)]
N = 640
A, b = [], []
for (x, y), (u, v) in zip([(0, 0), (0, N), (N, N), (N, 0)], corners):
    A += [[x, y, 1, 0, 0, 0, -u * x, -u * y], [0, 0, 0, x, y, 1, -v * x, -v * y]]
    b += [u, v]
coef = np.linalg.solve(np.array(A, float), np.array(b, float))
tile = im.transform((N, N), Image.PERSPECTIVE, list(coef), Image.BICUBIC)

a = np.asarray(tile, np.float32)
light = np.asarray(tile.filter(ImageFilter.GaussianBlur(60)), np.float32)
a = np.clip(a - light + light.mean((0, 1)), 0, 255)
# la fascia in eccesso si sfuma sul lato opposto
S, E = 512, N - 512
w = np.linspace(0, 1, E, dtype=np.float32)
for axis in (0, 1):
    a = np.moveaxis(a, axis, 0).copy()
    a[:E] = a[:E] * w[:, None, None] + a[S:S + E] * (1 - w[:, None, None])
    a = np.moveaxis(a[:S], 0, axis)
g = a.mean(2, keepdims=True)   # la foto è in ombra: si toglie la dominante azzurra
a = np.clip((g + (a - g) * 0.35) * np.array([1.08, 1.05, 1.0], np.float32), 0, 255)
Image.fromarray(a.astype(np.uint8)).save('assets/materiali/porfido.jpg', quality=82)
