#!/usr/bin/env python3
"""Facciata del Duomo da due foto: il corpo centrale dalla vista frontale, la navata
laterale da quella più lontana (specchiata a destra, dove ci sono albero e cartellone).

Uso: python3 -I tools/facciate/duomo.py VICINA LONTANA specifica.json
Coordinate delle foto riferite a un lato lungo di 2000 px.
"""
import json, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageOps

spec = json.load(open(sys.argv[3]))

def apri(f):
    im = ImageOps.exif_transpose(Image.open(f)).convert('RGB')
    s = 2000 / max(im.size)
    return im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)

def omografia(src, dst):                    # minimi quadrati, src -> dst
    A, b = [], []
    for (x, y), (u, v) in zip(src, dst):
        A += [[x, y, 1, 0, 0, 0, -u * x, -u * y], [0, 0, 0, x, y, 1, -v * x, -v * y]]
        b += [u, v]
    return np.append(np.linalg.lstsq(np.array(A, float), np.array(b, float), rcond=None)[0], 1).reshape(3, 3)

def applica(G, p):
    q = G @ [p[0], p[1], 1]
    return (q[0] / q[2], q[1] / q[2])

vicina, lontana = apri(sys.argv[1]), apri(sys.argv[2])
G1 = omografia(spec['riferimento'], [(0, 0), (0, 1), (1, 1), (1, 0)])
G2 = omografia([a for a, _ in spec['comuni']], [applica(G1, b) for _, b in spec['comuni']])
u0, v0, u1, v1 = spec['finestra']
W, H = spec['px']
px = np.array([[W / (u1 - u0), 0, -u0 * W / (u1 - u0)], [0, H / (v1 - v0), -v0 * H / (v1 - v0)], [0, 0, 1]])

def raddrizza(im, G):
    c = np.linalg.inv(px @ G)
    return im.transform((W, H), Image.PERSPECTIVE, list((c / c[2, 2]).ravel()[:8]), Image.BICUBIC)

def sagoma(punti, G):
    m = Image.new('L', (W, H), 0)
    ImageDraw.Draw(m).polygon([applica(px @ G, p) for p in punti], fill=255)
    return m

# ombra in basso a destra: si schiarisce prima di raddrizzare
m = Image.new('L', vicina.size, 0)
ImageDraw.Draw(m).polygon([tuple(p) for p in spec['ombra']['poligono']], fill=255)
m = np.asarray(m.filter(ImageFilter.GaussianBlur(5)), np.float32)[..., None] / 255
a = np.asarray(vicina, np.float32) * (1 + m * (np.array(spec['ombra']['guadagno'], np.float32) - 1))
vicina = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))

out = raddrizza(vicina, G1)
alfa = sagoma(spec['centro'], G1)
ala, ala_m = raddrizza(lontana, G2), sagoma(spec['ala'], G2)
asse = round((spec['asse'] - u0) * W / (u1 - u0))
for img, maschera in ((ala, ala_m), ):
    out.paste(img, (0, 0), maschera.filter(ImageFilter.GaussianBlur(1.5)))
    alfa.paste(255, (0, 0), maschera)
    # a destra la stessa navata, specchiata sull'asse della facciata
    dx = 2 * asse - W
    spec_img = img.transpose(Image.FLIP_LEFT_RIGHT)
    spec_m = maschera.transpose(Image.FLIP_LEFT_RIGHT)
    out.paste(spec_img, (dx, 0), spec_m.filter(ImageFilter.GaussianBlur(1.5)))
    alfa.paste(255, (dx, 0), spec_m)

for x0, y0, x1, y1, dx, dy in spec.get('dopo', []):
    patch = out.crop((x0 + dx, y0 + dy, x1 + dx, y1 + dy))
    mask = Image.new('L', patch.size, 0)
    ImageDraw.Draw(mask).rectangle((4, 4, patch.width - 5, patch.height - 5), fill=255)
    out.paste(patch, (x0, y0), mask.filter(ImageFilter.GaussianBlur(2.5)))

# fessure in basso tra i due pezzi: si riempiono riflettendo il muro accanto
a, t = np.array(out), np.array(alfa) > 127
for y in range(int(H * 0.6), H):
    xs = np.flatnonzero(t[y])
    for x in (range(xs[0] + 1, xs[-1]) if len(xs) else []):
        if not t[y, x]:
            fine = x + int(np.argmax(t[y, x:]))
            sx = 2 * x - fine - 1 if x - (fine - x) - 1 >= xs[0] else x - 1
            a[y, x] = a[y, sx]
            t[y, x] = True
    if len(xs):
        alfa.paste(255, (int(xs[0]), y, int(xs[-1]) + 1, y + 1))
out = Image.fromarray(a)
out.putalpha(alfa)
out.save(spec['out'], quality=85, exact=True)
