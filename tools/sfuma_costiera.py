#!/usr/bin/env python3
"""Toglie gli scalini dove finisce il rilievo LiDAR della Costiera: la
correzione rispetto al terreno di prima (non il terreno vero, che qui è ripido)
si addolcisce dove salta di oltre 3 m fra nodi vicini, poi le strade tornano in
piano.
Uso (una volta, dopo tools/lidar_costiera.py):
    python3 tools/sfuma_costiera.py costiera-prima.json"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_luogo import spiana

path = os.path.join(os.path.dirname(__file__), '..', 'data', 'costiera.json')
data = json.load(open(path, encoding='utf-8'))
prima = json.load(open(sys.argv[1], encoding='utf-8'))['terrain']['h']
T = data['terrain']
nx, nz, h = T['nx'], T['nz'], T['h']
mare = -T['base'] * 10
corr = [a - b for a, b in zip(h, prima)]
# solo lungo i due bordi del rilievo: altrove i salti sono il terreno vero
c, x0, z0 = T['cell'], T['x0'], T['z0']
nodi = [j * nx + i for j in range(1, nz - 1) for i in range(1, nx - 1)
        if (-1860 <= z0 + j * c <= -1680 and -1060 <= x0 + i * c <= 1200)      # bordo nord (lat 45,719)
        or (-1080 <= x0 + i * c <= -900 and -1800 <= z0 + j * c <= -300)]      # bordo ovest (lon 13,6998)
banda = set(nodi)
vicini = lambda n: (n - 1, n + 1, n - nx, n + nx)
terra = lambda n: h[n] > mare + 20


def salti():
    return [n for n in nodi if terra(n) and any(terra(m) and abs(corr[n] - corr[m]) > 30 for m in vicini(n))]


primi = salti()
zona = set(primi)
for _ in range(2):
    zona |= {m for n in zona for m in vicini(n) if terra(m) and m in banda}
for _ in range(20):
    nuovo = {n: (corr[n] + sum(corr[m] for m in vicini(n)) / 4) / 2 for n in zona}
    for n, v in nuovo.items():
        corr[n] = v
for n in zona:
    h[n] = round(prima[n] + corr[n])
prova = json.loads(json.dumps(data))
spiana(prova)
for n in zona:
    h[n] = prova['terrain']['h'][n]
corr = [a - b for a, b in zip(h, prima)]
print('nodi con salti oltre 3 m: prima', len(primi), 'dopo', len(salti()), 'toccati', len(zona))
json.dump(data, open(path, 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
