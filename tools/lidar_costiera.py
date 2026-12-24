#!/usr/bin/env python3
"""Come lidar_luogo.py, per la Costiera, che il rilievo copre solo in parte:
dove non c'è il LiDAR restano altezze e terreno di prima, la quota base non
cambia (il mare resta dov'è) e la correzione sfuma a zero senza gradini.

Uso: python -I tools/lidar_costiera.py <cartella-cache>
     (prima: lidar_luogo.py mosaico costiera <cartella-cache> <zip>)
"""
import os, sys
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lidar_luogo as L
import lidar_udine as U
from build_luogo import spiana

PROPRI = ('Castello di Miramare', 'Castello di Duino', 'Faro della Vittoria')   # js/costiera.js
SFUMA = 300                                  # metri oltre il rilievo in cui si spegne la correzione

cache = sys.argv[1]
data = L.carica('costiera')
lidar = U.Lidar(cache)

# ---- altezze
keep = {int(i) for i, n in data['landmarks'].items() if n.startswith(PROPRI) or 'Topolino' in n}
done, unsure, outside, diffs = 0, 0, 0, []
for k, b in enumerate(data['buildings']):
    d = U.footprint(lidar, b[2:])
    if k in keep:
        continue
    if not len(d):
        outside += 1
    elif len(d) >= 12 and (d > 2).mean() > 0.5 and np.percentile(d, 75) >= 2:
        new = round(min(float(np.percentile(d, 75)), 80) * 10)
        diffs.append((new - b[0]) / 10)
        b[0] = new
        done += 1
    else:
        unsure += 1
print(f'altezze: aggiornati {done} di {len(data["buildings"])}, fuori rilievo {outside}, dati incerti {unsure}, '
      f'a mano {len(keep)}, scarto mediano {np.median(np.abs(diffs)):.1f} m')
for k in sorted(keep):
    d = U.footprint(lidar, data['buildings'][k][2:])
    print(' ', k, data['landmarks'][str(k)], 'ora', data['buildings'][k][0] / 10,
          'LiDAR', round(float(np.percentile(d, 75)), 1) if len(d) >= 12 else '-')

# ---- terreno
T = data['terrain']
nx, nz, cell, base = T['nx'], T['nz'], T['cell'], T['base']
old = np.array(T['h'], float).reshape(nz, nx) / 10
X, Z = L.maglia(T)
total, weight, full = np.zeros(X.shape), np.zeros(X.shape), 0
for dx in np.arange(-cell / 2, cell / 2 + 1, 2.5):
    for dz in np.arange(-cell / 2, cell / 2 + 1, 2.5):
        w = (1 - abs(dx) / (cell * 0.75)) * (1 - abs(dz) / (cell * 0.75))
        v = lidar.sample(lidar.dtm, *U.utm(X + dx, Z + dz))
        ok = np.isfinite(v)
        total[ok] += w * v[ok]
        weight[ok] += w
        full += w
wet = L.in_acqua(data, X, Z)
have = (weight > 0.5 * full) & ~wet
new = np.where(have, total / np.where(have, weight, 1) - base, old)
diff = new - old

# distanza (in maglie) dal terreno misurato, per spegnere la correzione
steps = int(SFUMA / cell)
dist, grown = np.where(have, 0, steps), have.copy()
for k in range(1, steps):
    p = np.pad(grown, 1)
    grown = grown | p[:-2, 1:-1] | p[2:, 1:-1] | p[1:-1, :-2] | p[1:-1, 2:]
    dist[grown & (dist == steps)] = k
fill = diff.copy()
for _ in range(2000):
    p = np.pad(fill, 1, mode='edge')
    fill = np.where(have, diff, (p[:-2, 1:-1] + p[2:, 1:-1] + p[1:-1, :-2] + p[1:-1, 2:]) / 4)
fill = np.where(have, diff, fill * np.clip(1 - dist / steps, 0, 1))
fill[wet] = 0                                # il fondo del mare resta com'era
result = old + fill
T['h'] = [int(v) for v in np.round(result * 10).ravel()]

# le strade principali si spianano di nuovo, ma solo dove il terreno è cambiato
prima = list(T['h'])
spiana(data)
touched = (np.abs(fill) > 0.05).ravel()
T['h'] = [s if t else p for s, p, t in zip(T['h'], prima, touched)]
final = np.array(T['h'], float).reshape(nz, nx) / 10
change = final - old
print(f'terreno: base {base} invariata, nodi misurati {have.mean():.1%}, cambiati {(np.abs(change) > 0.05).mean():.1%}, '
      f'scarto mediano sui misurati {np.median(np.abs(change[have])):.2f} m, da {change.min():+.1f} a {change.max():+.1f} m')
edge = np.abs(np.diff(change, axis=1))[have[:, 1:] != have[:, :-1]]
print(f'salto massimo al bordo del rilievo: {edge.max() if edge.size else 0:.1f} m')
U.save(data)
