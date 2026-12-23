#!/usr/bin/env python3
"""Ricava dalla foto della piazza una texture ripetibile delle lastre.

Uso: python tools/facciate/lastre.py FOTO
"""
import sys
import numpy as np
from PIL import Image, ImageFilter, ImageOps

im = ImageOps.exif_transpose(Image.open(sys.argv[1])).convert('RGB')
k = im.width / 2000
# porzione di selciato in primo piano, vista di scorcio: si allunga in altezza
tile = im.crop((int(1350 * k), int(690 * k), int(1900 * k), int(845 * k))).resize((640, 640), Image.LANCZOS)
a = np.asarray(tile, np.float32)
light = np.asarray(tile.filter(ImageFilter.GaussianBlur(70)), np.float32)
g = (a - light + light.mean((0, 1))).mean(2, keepdims=True)
a = np.clip((g - g.mean()) * 1.1 + 128, 0, 255) * np.array([1.02, 1.0, .98], np.float32)
S, E = 512, 128
w = np.linspace(0, 1, E, dtype=np.float32)
for axis in (0, 1):
    a = np.moveaxis(a, axis, 0).copy()
    a[:E] = a[:E] * w[:, None, None] + a[S:S + E] * (1 - w[:, None, None])
    a = np.moveaxis(a[:S], 0, axis)
Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save('assets/materiali/lastre-piazza.jpg', quality=82)
