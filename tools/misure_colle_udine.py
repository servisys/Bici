#!/usr/bin/env python3
"""Misure fini del colle del Castello di Udine dal rilievo LiDAR, nello stesso
formato di data/misure/gorizia-castello.json (lo legge tools/colle.py).

Uso: python -I tools/misure_colle_udine.py <cartella-cache>   (vedi lidar_udine.py)
"""
import json, os, sys
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lidar_udine import JSON, Lidar, utm

X0, Z0, X1, Z1, PASSO = -70, -410, 210, 50, 2

lidar = Lidar(sys.argv[1])
with open(JSON, encoding='utf-8') as f:
    T = json.load(f)['terrain']
base = T['base']
X, Z = np.meshgrid(np.arange(X0, X1 + 1, PASSO), np.arange(Z0, Z1 + 1, PASSO))


def quote(a):
    """Mediana di 3x3 punti entro mezzo metro dal nodo, in quote del gioco."""
    v = [lidar.sample(a, *utm(X + dx, Z + dz)) for dx in (-0.5, 0, 0.5) for dz in (-0.5, 0, 0.5)]
    q = np.median(v, axis=0) - base
    assert np.isfinite(q).all(), 'nodi fuori dal rilievo'
    return q


def gioco():
    """Il terreno a 25 m del gioco negli stessi nodi (stessa triangolazione di js/data.js)."""
    h = np.array(T['h']).reshape(T['nz'], T['nx']) / 10
    gx, gz = (X - T['x0']) / T['cell'], (Z - T['z0']) / T['cell']
    i, j = gx.astype(int), gz.astype(int)
    fx, fz = gx - i, gz - j
    a, b, c, d = h[j, i], h[j, i + 1], h[j + 1, i], h[j + 1, i + 1]
    return np.where(fx + fz <= 1, a + (b - a) * fx + (c - a) * fz, d + (c - d) * (1 - fx) + (b - d) * (1 - fz))


def righe(a):
    return [[round(float(v), 1) for v in r] for r in a]


terra, sopra = quote(lidar.dtm), quote(lidar.dbm)
grid = dict(x0=X0, z0=Z0, passo=PASSO)
out = {
    'note': f'Coordinate del gioco in metri (x est, z sud). Quote = y del gioco (m s.l.m. meno {base}). '
            'righe_lungo_z[j][i] sta in x0+i*passo, z0+j*passo. DTM/DBM regionali 0,5 m, quote ortometriche (IODL 2.0).',
    'base_slm': base,
    'terreno_dtm': {**grid, 'righe_lungo_z': righe(terra), 'meno_terreno_del_gioco': righe(terra - gioco())},
    'superficie_dbm': {**grid, 'righe_lungo_z': righe(sopra)},
}
path = os.path.join(os.path.dirname(JSON), 'misure', 'udine-castello.json')
os.makedirs(os.path.dirname(path), exist_ok=True)
with open(path, 'w', encoding='utf-8') as f:
    json.dump(out, f, separators=(',', ':'), ensure_ascii=False)
print(path, terra.shape, os.path.getsize(path), 'quote', terra.min().round(1), terra.max().round(1))
for x, z in [(0, 0), (14, -68), (-4, -40), (0, -110), (20, -150), (40, -170), (60, -200), (145, -352)]:
    j, i = round((z - Z0) / PASSO), round((x - X0) / PASSO)
    print((x, z), 'lidar', round(float(terra[j, i]), 1), 'gioco25', round(float(gioco()[j, i]), 1))
