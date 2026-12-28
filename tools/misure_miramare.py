#!/usr/bin/env python3
"""Misure LiDAR per viale Miramare (Trieste - Barcola - Grignano), in data/misure/miramare/.
Solo misure: data/costiera.json non viene toccato. Legge dallo zip le tavolette che servono.

Uso: python -I tools/misure_miramare.py <zip>   (serve numpy, pyproj, shapely)
"""
import json, math, os, sys
import numpy as np
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union
from shapely.strtree import STRtree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lidar_luogo as L
import lidar_udine as U
from misure_ponti import Tavolette

FASCIA = (13.750, 45.655, 13.780, 45.685)              # ovest, sud, est, nord
OUT = os.path.join(L.ROOT, 'data', 'misure', 'miramare')
S = U.STEP

data = L.carica('costiera')                            # imposta anche l'origine per U.utm
T, base = data['terrain'], data['terrain']['base']
lon0, lat0 = data['origin']
X = lambda lo: (lo - lon0) * U.KX
Z = lambda la: (lat0 - la) * U.KZ
tiles = {k: Tavolette(sys.argv[1], k) for k in ('DTM', 'DBM')}
os.makedirs(OUT, exist_ok=True)


def salva(nome, obj):
    with open(os.path.join(OUT, nome), 'w', encoding='utf-8', newline='\n') as f:
        json.dump(obj, f, separators=(',', ':'), ensure_ascii=False)


def quota(x, z):
    """Quota del DTM in y del gioco: mediana di 3x3 punti entro mezzo metro."""
    v = [tiles['DTM'].sample(*U.utm(x + dx, z + dz)) for dx in (-.5, 0, .5) for dz in (-.5, 0, .5)]
    return np.median(v, axis=0) - base


def terreno_gioco(x, z):
    h = np.array(T['h']).reshape(T['nz'], T['nx']) / 10
    gx, gz = (x - T['x0']) / T['cell'], (z - T['z0']) / T['cell']
    i, j = gx.astype(int), gz.astype(int)
    fx, fz = gx - i, gz - j
    a, b, c, d = h[j, i], h[j, i + 1], h[j + 1, i], h[j + 1, i + 1]
    return np.where(fx + fz <= 1, a + (b - a) * fx + (c - a) * fz, d + (c - d) * (1 - fx) + (b - d) * (1 - fz))


# ---- mosaico della fascia in memoria, allineato ai pixel del rilievo
gx, gz = np.meshgrid([X(FASCIA[0]), X(FASCIA[2])], [Z(FASCIA[1]), Z(FASCIA[3])])
e, n = U.utm(gx, gz)
h0 = next(iter(tiles['DTM'].heads.values()))
x0 = h0['xllcenter'] + math.floor((e.min() - h0['xllcenter']) / S) * S
y0 = h0['yllcenter'] + math.floor((n.min() - h0['yllcenter']) / S) * S
nx, ny = int((e.max() - x0) / S) + 2, int((n.max() - y0) / S) + 2
E, N = np.meshgrid(x0 + np.arange(nx) * S, y0 + np.arange(ny) * S)


class Mosaico(U.Lidar):
    def __init__(self):
        self.m = {'x0': x0, 'y0': y0, 'nx': nx, 'ny': ny}
        self.dtm, self.dbm = tiles['DTM'].sample(E, N), tiles['DBM'].sample(E, N)


lidar = Mosaico()
del E, N

# ---- copertura
cx, cz = np.meshgrid(np.arange(X(FASCIA[0]), X(FASCIA[2]), 25.0), np.arange(Z(FASCIA[3]), Z(FASCIA[1]), 25.0))
ha = np.isfinite(lidar.sample(lidar.dtm, *U.utm(cx, cz)))
acqua = L.in_acqua(data, cx, cz)
manca = ~ha & ~acqua
copertura = {'terra_coperta': round(float(ha[~acqua].mean()), 4), 'celle_25m_terra_senza_rilievo': int(manca.sum())}
if manca.any():
    lo, la = lon0 + cx[manca] / U.KX, lat0 - cz[manca] / U.KZ
    copertura['riquadro_dei_buchi'] = [round(float(v), 4) for v in (lo.min(), la.min(), lo.max(), la.max())]
print('copertura', copertura)

# ---- terreno: nodi della maglia di data/costiera.json dentro la fascia
I = np.arange(T['nx'])[(T['x0'] + np.arange(T['nx']) * T['cell'] >= X(FASCIA[0]))
                       & (T['x0'] + np.arange(T['nx']) * T['cell'] <= X(FASCIA[2]))]
J = np.arange(T['nz'])[(T['z0'] + np.arange(T['nz']) * T['cell'] >= Z(FASCIA[3]))
                       & (T['z0'] + np.arange(T['nz']) * T['cell'] <= Z(FASCIA[1]))]
GI, GJ = np.meshgrid(I, J)
NX, NZ = T['x0'] + GI * T['cell'], T['z0'] + GJ * T['cell']
total, weight, full = np.zeros(NX.shape), np.zeros(NX.shape), 0
for dx in np.arange(-12.5, 12.6, 2.5):
    for dz in np.arange(-12.5, 12.6, 2.5):
        w = (1 - abs(dx) / 18.75) * (1 - abs(dz) / 18.75)
        v = lidar.sample(lidar.dtm, *U.utm(NX + dx, NZ + dz))
        ok = np.isfinite(v)
        total[ok] += w * v[ok]
        weight[ok] += w
        full += w
have = (weight > .5 * full) & ~L.in_acqua(data, NX, NZ)
new = total / np.where(have, weight, 1) - base
old = np.array(T['h']).reshape(T['nz'], T['nx'])[GJ, GI] / 10
diff = (new - old)[have]
salva('terreno.json', {'note': 'Nodi della maglia terrain di data/costiera.json: [indice in terrain.h, y in decimetri]. '
                               'Solo dove il rilievo copre ed e\' terra; altrove resta il valore di ora.',
                       'base': base,
                       'nodi': [[int(j * T['nx'] + i), int(round(float(v) * 10))]
                                for i, j, v in zip(GI[have], GJ[have], new[have])]})
print('terreno: nodi', int(have.sum()), 'scarto mediano', round(float(np.median(np.abs(diff))), 2),
      'massimo', round(float(np.abs(diff).max()), 1))

# ---- altezze degli edifici con il centro nella fascia
altezze, incerti = [], []
for k, b in enumerate(data['buildings']):
    c = U.unpack(b[2]).mean(0)
    if not (X(FASCIA[0]) <= c[0] <= X(FASCIA[2]) and Z(FASCIA[3]) <= c[1] <= Z(FASCIA[1])):
        continue
    d = U.footprint(lidar, b[2:])
    if len(d) >= 12 and (d > 2).mean() > .5 and np.percentile(d, 75) >= 2:
        altezze.append([k, int(round(min(float(np.percentile(d, 75)), 80) * 10)), b[0]])
    else:
        incerti.append(k)
salva('edifici.json', {'note': 'Indici di buildings in data/costiera.json. altezze: [indice, h LiDAR in decimetri '
                               '(75o percentile di DBM-DTM), h di ora]. incerti: lasciare com\'e\'. I monumenti e '
                               'gli edifici ridisegnati a mano vanno esclusi da chi integra.',
                       'altezze': altezze, 'incerti': incerti})
dh = [abs(a - o) / 10 for _, a, o in altezze]
print('edifici: misurati', len(altezze), 'incerti', len(incerti), 'scarto mediano', np.median(dh) if dh else 0)

# ---- carreggiata di viale Miramare: asse e due bordi
with open(os.path.join(L.ROOT, 'data', 'strade-costiera.json'), encoding='utf-8') as f:
    aree = json.load(f)['aree']
poligoni = []
for kind, *rings in aree:
    pts = [U.unpack(r) for r in rings]
    p = Polygon(pts[0], [q for q in pts[1:] if len(q) > 2]) if len(pts[0]) > 2 else None
    if p is not None:
        poligoni.append(p.buffer(0))
albero = STRtree(poligoni)


def bordi(p, t, mezza):
    """Estremi della carreggiata vera (DBTfvg) lungo la perpendicolare; altrimenti la larghezza della mappa."""
    nrm = np.array([-t[1], t[0]])
    taglio = LineString([p - nrm * 14, p + nrm * 14])
    vicini = [poligoni[i] for i in albero.query(taglio)]
    if vicini:
        inter = unary_union(vicini).intersection(taglio)
        for seg in getattr(inter, 'geoms', [inter]):
            if seg.geom_type == 'LineString' and seg.distance(Point(p)) < .3:
                s = sorted(float(np.dot(np.array(c) - p, nrm)) for c in seg.coords)
                if s[0] > -13.5 and s[-1] < 13.5 and s[-1] - s[0] > 2.5:
                    return p + nrm * (s[0] + .3), p + nrm * (s[-1] - .3), True
    return p - nrm * mezza, p + nrm * mezza, False


strade = []
for k, (tipo, w, nome, ponte, pts) in enumerate(data['roads']):
    if data['names'][nome] != 'Viale Miramare':
        continue
    p = U.unpack(pts)
    lung = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    s = np.unique(np.r_[np.arange(0, lung[-1], 5.0), lung[-1]])
    q = np.c_[np.interp(s, lung, p[:, 0]), np.interp(s, lung, p[:, 1])]
    d = np.gradient(q, axis=0)
    d /= np.maximum(np.linalg.norm(d, axis=1), 1e-9)[:, None]
    tre = [bordi(q[i], d[i], w / 20) for i in range(len(q))]
    sx, dx = np.array([t[0] for t in tre]), np.array([t[1] for t in tre])
    ya, ys, yd = (quota(a[:, 0], a[:, 1]) for a in (q, sx, dx))
    game = terreno_gioco(q[:, 0], q[:, 1])
    num = lambda v: round(float(v), 2) if np.isfinite(v) else None
    strade.append({'strada': k, 'ponte': ponte, 'larghezza_mappa': w / 10,
                   'punti': [[num(s[i]), num(q[i, 0]), num(q[i, 1]), num(ya[i]), num(sx[i, 0]), num(sx[i, 1]),
                              num(ys[i]), num(dx[i, 0]), num(dx[i, 1]), num(yd[i]), int(tre[i][2]), num(game[i])]
                             for i in range(len(q))]})
strade.sort(key=lambda r: -max(pt[2] for pt in r['punti']))          # da sud (Trieste) a nord (Grignano)
salva('viale-miramare.json', {
    'note': 'Profili di Viale Miramare ogni 5 m. strada = indice in roads di data/costiera.json (ordinate da Trieste '
            'verso Grignano). Ogni punto: [distanza, x, z, y_asse, x_sx, z_sx, y_sx, x_dx, z_dx, y_dx, '
            'bordi_dal_DBTfvg(1) o dalla larghezza in mappa(0), y del terreno ora nel gioco]. y = m s.l.m. meno '
            f'{base}, dal DTM; null = fuori rilievo. Dove ponte=1 il DTM mostra il terreno sotto, non l\'impalcato. '
            'sx/dx rispetto al verso dei punti.',
    'base': base, 'strade': strade})
pts = [p for r in strade if not r['ponte'] for p in r['punti'] if p[3] is not None]
tutti = [p for r in strade for p in r['punti']]
scarto = np.abs([p[11] - p[3] for p in pts])
lati = np.abs([p[6] - p[9] for p in pts if p[6] is not None and p[9] is not None])


def pendenze(col):
    out = []
    for r in strade:
        if r['ponte']:
            continue
        v = [(p[0], p[col]) for p in r['punti'] if p[col] is not None]
        for i, (s, y) in enumerate(v):
            for s2, y2 in v[i + 1:]:
                if s2 - s >= 20:
                    out.append(abs(y2 - y) / (s2 - s))
                    break
    return np.array(out)


za = [p[2] for p in tutti]
print('strada: tratti', len(strade), 'punti', len(tutti), 'senza rilievo', sum(p[3] is None for p in tutti),
      'bordi DBT', sum(p[10] for p in tutti), 'lat %.4f..%.4f' % (lat0 - max(za) / U.KZ, lat0 - min(za) / U.KZ))
print('quota asse', min(p[3] for p in pts), max(p[3] for p in pts))
print('gioco-LiDAR: mediana', np.median(scarto).round(2), 'p95', np.percentile(scarto, 95).round(2), 'max', scarto.max().round(1))
for nome, col in (('LiDAR', 3), ('gioco', 11)):
    p = pendenze(col)
    print('pendenza su 20 m', nome, 'p50 %.1f%% p95 %.1f%% max %.1f%%' % tuple(100 * np.percentile(p, [50, 95, 100])))
print('dislivello fra i bordi: p50', np.median(lati).round(2), 'p95', np.percentile(lati, 95).round(2))
salva('copertura.json', copertura)
