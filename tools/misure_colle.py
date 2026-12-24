#!/usr/bin/env python3
"""Come misure_colle_udine.py, per le altre città: quote fitte di un colle in
data/misure/<nome>.json, lette da tools/colle.py.

Uso: python -I tools/misure_colle.py <luogo> <nome> <cartella-cache> <x0> <z0> <x1> <z1>
"""
import json, os, sys
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lidar_luogo as L
import lidar_udine as U

PASSO = 2
luogo, nome, cache = sys.argv[1:4]
X0, Z0, X1, Z1 = map(int, sys.argv[4:8])
data = L.carica(luogo)
T, lidar = data['terrain'], U.Lidar(cache)
base = T['base']
X, Z = np.meshgrid(np.arange(X0, X1 + 1, PASSO), np.arange(Z0, Z1 + 1, PASSO))


def quote(a):
    """Mediana di 3x3 punti entro mezzo metro dal nodo, in quote del gioco."""
    v = [lidar.sample(a, *U.utm(X + dx, Z + dz)) for dx in (-0.5, 0, 0.5) for dz in (-0.5, 0, 0.5)]
    q = np.median(v, axis=0) - base
    assert np.isfinite(q).all(), 'nodi fuori dal rilievo'
    return q


def gioco():
    """La maglia del terreno del gioco negli stessi nodi (triangolazione di js/data.js)."""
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
path = os.path.join(L.ROOT, 'data', 'misure', nome + '.json')
with open(path, 'w', encoding='utf-8') as f:
    json.dump(out, f, separators=(',', ':'), ensure_ascii=False)
print(path, terra.shape, 'quote', terra.min().round(1), terra.max().round(1))
