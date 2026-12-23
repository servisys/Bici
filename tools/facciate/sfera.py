#!/usr/bin/env python3
"""Vista prospettica da una foto a 360 gradi (proiezione equirettangolare).

Uso: python3 -I tools/facciate/sfera.py FOTO360 uscita.jpg DIREZIONE ALZO CAMPO [LARGHEZZA ALTEZZA]
DIREZIONE in gradi dal centro della foto (positiva a destra), ALZO positivo verso
l'alto, CAMPO orizzontale in gradi. Le rette restano rette: poi si usa raddrizza.py.
"""
import sys
import numpy as np
from PIL import Image

src = np.asarray(Image.open(sys.argv[1]).convert('RGB'))
yaw, pitch, fov = (np.radians(float(v)) for v in sys.argv[3:6])
W, H = (int(sys.argv[6]), int(sys.argv[7])) if len(sys.argv) > 7 else (2000, 1500)
f = W / 2 / np.tan(fov / 2)
x, y = np.meshgrid((np.arange(W, dtype=np.float32) - W / 2 + .5) / f, (H / 2 - np.arange(H, dtype=np.float32) - .5) / f)
z = np.ones_like(x)
y, z = y * np.cos(pitch) + z * np.sin(pitch), z * np.cos(pitch) - y * np.sin(pitch)
x, z = x * np.cos(yaw) + z * np.sin(yaw), z * np.cos(yaw) - x * np.sin(yaw)
h, w = src.shape[:2]
u = (np.arctan2(x, z) / (2 * np.pi) + .5) * w - .5
v = (.5 - np.arctan2(y, np.hypot(x, z)) / np.pi) * h - .5
u0, v0 = np.floor(u).astype(np.int32), np.clip(np.floor(v), 0, h - 2).astype(np.int32)
a, b = (u - u0)[..., None], np.clip(v - v0, 0, 1)[..., None]
out = ((src[v0, u0 % w] * (1 - a) + src[v0, (u0 + 1) % w] * a) * (1 - b)
       + (src[v0 + 1, u0 % w] * (1 - a) + src[v0 + 1, (u0 + 1) % w] * a) * b)
Image.fromarray((out + .5).astype(np.uint8)).save(sys.argv[2], quality=92)
