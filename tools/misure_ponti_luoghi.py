#!/usr/bin/env python3
"""Come misure_ponti.py (Udine), per i sottopassi e cavalcavia delle altre città:
scrive data/misure/ponti-<luogo>/NN.json.

Uso: python -I tools/misure_ponti_luoghi.py <luogo> <zip>
"""
import json, os, sys
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lidar_luogo as L
import lidar_udine as U
from misure_ponti import Tavolette, RAGGIO, PASSO

# n, x, z del gioco
PUNTI = {
    'gemona': [(0, -1303, -1146), (1, -1023, -224), (2, -943, -14), (3, -985, 1251), (4, -727, 1291)],
    'trieste': [(0, 572, 1071), (1, 520, 1073)],
    'gorizia': [(0, -135, -387), (1, 1318, 948), (2, 1315, 979), (3, 815, -581), (4, 1564, 185)],
    'costiera': [(21, 2904, 1897), (22, 3195, 2212), (23, 3464, 2720), (25, 2831, -194), (26, 2013, -1050),
                 (29, 3133, 7)],
    'lignano': [(0, -4127, 270)],
}


def main(luogo, path):
    base = L.carica(luogo)['terrain']['base']
    layers = {k: Tavolette(path, k) for k in ('DTM', 'DBM')}
    out_dir = os.path.join(L.ROOT, 'data', 'misure', 'ponti-' + luogo)
    for num, px, pz in PUNTI[luogo]:
        x0, z0 = px - RAGGIO, pz - RAGGIO
        X, Z = np.meshgrid(x0 + np.arange(2 * RAGGIO // PASSO + 1) * PASSO,
                           z0 + np.arange(2 * RAGGIO // PASSO + 1) * PASSO)
        out = {'note': f'Punto ({px},{pz}). Coordinate del gioco in metri (x est, z sud). Quote = y del gioco '
                       f'(m s.l.m. meno {base}) in DECIMETRI interi, null dove manca il rilievo. '
                       'righe_lungo_z[j][i] sta in x0+i*passo, z0+j*passo. DTM/DBM regionali 0,5 m, '
                       'quote ortometriche (IODL 2.0). Il DBM è terreno più edifici: non contiene impalcati.',
               'base_slm': base, 'punto': [px, pz], 'x0': x0, 'z0': z0, 'passo': PASSO}
        for kind, layer in layers.items():
            v = np.array([layer.sample(*U.utm(X + dx, Z + dz)) for dx in (-0.5, 0, 0.5) for dz in (-0.5, 0, 0.5)])
            have = np.isfinite(v).any(0)
            q = np.full(X.shape, np.nan)
            q[have] = np.nanmedian(v[:, have], axis=0) - base
            if kind == 'DTM':
                dtm = q
                if not have.any():
                    break
                out['terreno_dtm'] = [[int(round(float(a) * 10)) if np.isfinite(a) else None for a in r] for r in q]
            else:
                diff = np.isfinite(q) & (np.abs(q - dtm) > 0.3)
                out['dbm_dove_diverso'] = [[int(i), int(j), int(round(float(q[j, i]) * 10))]
                                           for j, i in zip(*np.nonzero(diff))]
        if 'terreno_dtm' not in out:
            print(luogo, num, 'FUORI RILIEVO')
            continue
        os.makedirs(out_dir, exist_ok=True)
        file = os.path.join(out_dir, f'{num:02d}.json')
        with open(file, 'w', encoding='utf-8') as f:
            json.dump(out, f, separators=(',', ':'), ensure_ascii=False)
        print(luogo, num, 'copertura', f'{np.isfinite(dtm).mean():.0%}', 'quote',
              np.nanmin(dtm).round(1), np.nanmax(dtm).round(1), os.path.getsize(file), flush=True)


if __name__ == '__main__':
    main(*sys.argv[1:3])
