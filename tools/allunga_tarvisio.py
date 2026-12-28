#!/usr/bin/env python3
"""Allarga Tarvisio da Camporosso ai laghi di Fusine senza rifare data/tarvisio.json: quello che
c'era resta identico (indici di case e strade compresi), si aggiunge solo ciò che manca, in coda.
Il terreno nuovo viene dal modello di quota, con i laghi in piano; le quote vere arrivano poi dal
LiDAR (tools/lidar_luogo.py, tools/misure_strade.py).

Uso (una volta):  python3 tools/allunga_tarvisio.py
poi:              python3 tools/build_piani.py tarvisio && python3 tools/build_aree.py
"""
# Dopo: tools/build_piani.py tarvisio, tools/build_aree.py, tools/laghi.mjs (laghi in piano alla quota giusta).
import json, math, os, subprocess, sys
from shapely import wkb
from shapely.geometry import Point, Polygon, box
import build_udine as U
import build_luogo as B

QUI = os.path.dirname(os.path.abspath(__file__))
DATI = os.path.join(QUI, '..', 'data')
LON0, LAT0 = B.LUOGHI['tarvisio'][0]
VECCHIO = (13.5620, 46.4950, 13.6590, 46.5420)
NUOVO = (13.5200, 46.4700, 13.6850, 46.5420)
RACCORDO = 400            # metri in cui il terreno nuovo si accorda a quello vecchio
KX = 111320 * math.cos(math.radians(LAT0))


def apri(a):
    out, x, z = [], 0, 0
    for i in range(0, len(a), 2):
        x += a[i]; z += a[i + 1]
        out.append((x / 10, z / 10))
    return out


def coda_grezza():
    """Le raccolte di Overture, ridotte a quello che Tarvisio non ha ancora."""
    U.LON0, U.LAT0, U.KX = LON0, LAT0, KX
    raw = B.download(NUOVO, os.path.join(os.environ.get('CACHE', '/tmp'), 'tarvisio-largo.pkl'))
    gia = box(*VECCHIO)
    out = {'boundary': box(*NUOVO).wkb}
    for chiave in ('buildings', 'segments', 'water', 'land_use', 'land'):
        tenuti = []
        for r in raw[chiave]:
            g = wkb.loads(r['geometry'])
            if chiave == 'buildings':
                if gia.contains(g.representative_point()):
                    continue
            elif g.intersects(gia):
                if 'Polygon' in g.geom_type:
                    g = g.buffer(0)
                g = g.difference(gia)
                if g.is_empty:
                    continue
                r = {**r, 'geometry': g.wkb}
            tenuti.append(r)
        out[chiave] = tenuti
    return out


def main():
    percorso = os.path.join(DATI, 'tarvisio.json')
    citta = json.load(open(percorso, encoding='utf-8'))
    if citta['bbox'][0] <= NUOVO[0] + 1e-6:
        sys.exit('Tarvisio è già allargata')
    coda = U.build(coda_grezza())

    indice = {n: i for i, n in enumerate(citta['names'])}
    def nome(n):
        if n not in indice:
            indice[n] = len(citta['names'])
            citta['names'].append(n)
        return indice[n]

    base = len(citta['buildings'])
    for i, b in enumerate(coda['buildings']):
        # nei centri piccoli le altezze stimate risultano gonfiate (come in build_luogo)
        if b[1] == 0 and i not in coda['landmarks'] and b[0] > 90:
            b[0] = round(90 + (b[0] - 90) * 0.3)
        if i in coda['landmarks']:
            citta['landmarks'][str(base + i)] = coda['landmarks'][i]
        citta['buildings'].append(b)
    for tipo, w, n, ponte, pts in coda['roads']:
        citta['roads'].append([tipo, w, nome(coda['names'][n]), ponte, pts])
    for k, v in coda['areas'].items():
        citta['areas'].setdefault(k, []).extend(v)
    citta['waterways'] += coda['waterways']
    citta['trees'] = U.pack(apri(citta['trees']) + apri(coda['trees']))
    w, s, e, n = NUOVO
    X = lambda lo: (lo - LON0) * KX
    Z = lambda la: (LAT0 - la) * U.KZ
    citta['boundary'] = [U.pack([(X(w), Z(s)), (X(e), Z(s)), (X(e), Z(n)), (X(w), Z(n))])]
    citta['bbox'] = list(NUOVO)

    # ---- terreno: la griglia vecchia resta (stessi nodi), attorno si aggiungono righe e colonne
    T, D = citta['terrain'], coda['terrain']
    c = T['cell']
    piu_ovest = int(math.ceil((T['x0'] - (X(w) - 200)) / c))
    piu_nord = max(0, int(math.ceil((T['z0'] - (Z(n) - 200)) / c)))
    x0, z0 = T['x0'] - piu_ovest * c, T['z0'] - piu_nord * c
    nx = int(math.ceil((X(e) + 200 - x0) / c)) + 1
    nz = int(math.ceil((Z(s) + 200 - z0) / c)) + 1
    def modello(x, z):
        gx = max(0, min(D['nx'] - 1.001, (x - D['x0']) / D['cell']))
        gz = max(0, min(D['nz'] - 1.001, (z - D['z0']) / D['cell']))
        i, j = int(gx), int(gz)
        fx, fz, k = gx - i, gz - j, j * D['nx'] + i
        q = D['h']
        return D['base'] + ((q[k] * (1 - fx) + q[k + 1] * fx) * (1 - fz) + (q[k + D['nx']] * (1 - fx) + q[k + D['nx'] + 1] * fx) * fz) / 10
    Q = []
    for j in range(nz):
        for i in range(nx):
            vi, vj = i - piu_ovest, j - piu_nord
            if 0 <= vi < T['nx'] and 0 <= vj < T['nz']:
                Q.append(T['h'][vj * T['nx'] + vi])
                continue
            x, z = x0 + i * c, z0 + j * c
            y = modello(x, z)
            a, b = min(max(vi, 0), T['nx'] - 1), min(max(vj, 0), T['nz'] - 1)   # il nodo vecchio più vicino
            qx, qz = T['x0'] + a * c, T['z0'] + b * c
            d = math.hypot(x - qx, z - qz)
            if d < RACCORDO:
                y += (T['base'] + T['h'][b * T['nx'] + a] / 10 - modello(qx, qz)) * (1 - d / RACCORDO)
            Q.append(round((y - T['base']) * 10))
    # i laghi in piano, alla quota più bassa della riva
    laghi = 0
    for anelli in coda['areas']['water']:
        lago = Polygon(apri(anelli[0])).buffer(0)
        riva = lago.exterior
        # solo i laghi (forme raccolte), non i tratti larghi dei torrenti, che scendono
        if lago.area < 20000 or 4 * math.pi * lago.area / riva.length ** 2 < 0.15:
            continue
        quota = min(modello(*riva.interpolate(t / 80, normalized=True).coords[0]) for t in range(80))
        # l'acqua non sta mai sopra le strade che le corrono accanto
        vicine = lago.buffer(80)
        quota = min([quota] + [modello(x, z) - 0.5 for r in coda['roads'] for x, z in apri(r[4]) if vicine.contains(Point(x, z))])
        x1, z1, x2, z2 = lago.bounds
        # dentro: in piano; attorno, la riva non scende mai sotto l'acqua (sennò la superficie pende verso le vie)
        for j in range(int((z1 - z0) / c) - 2, int((z2 - z0) / c) + 4):
            for i in range(int((x1 - x0) / c) - 2, int((x2 - x0) / c) + 4):
                if not (0 <= i < nx and 0 <= j < nz):
                    continue
                d = lago.distance(Point(x0 + i * c, z0 + j * c))
                if d <= 8:
                    Q[j * nx + i] = round((quota - T['base']) * 10)
                elif d <= 45:
                    Q[j * nx + i] = max(Q[j * nx + i], round((quota + 0.6 - T['base']) * 10))
        laghi += 1
    citta['terrain'] = {**T, 'x0': x0, 'z0': z0, 'nx': nx, 'nz': nz, 'h': Q}
    with open(percorso, 'w', encoding='utf-8') as f:
        json.dump(citta, f, separators=(',', ':'), ensure_ascii=False)
    print(f"case +{len(coda['buildings'])}  strade +{len(coda['roads'])}  laghi {laghi}  terreno {nx}x{nz}")

    # ---- binari e corsi d'acqua della parte nuova (data/linee-tarvisio.json)
    zona = box(X(w), Z(n), X(e), Z(s)).difference(box(X(VECCHIO[0]), Z(VECCHIO[3]), X(VECCHIO[2]), Z(VECCHIO[1])))
    tmp, out = '/tmp/coda-bordo.json', '/tmp/coda-linee.json'
    with open(tmp, 'w') as f:
        json.dump({'boundary': [U.pack(p.exterior.coords) for p in getattr(zona, 'geoms', [zona])]}, f)
    subprocess.run([sys.executable, '-c',
                    'import sys,build_linee as L; L.LON0,L.LAT0,L.KX=%r,%r,%r; '
                    'import build_udine as U; U.LON0,U.LAT0,U.KX=L.LON0,L.LAT0,L.KX; sys.argv=["x",%r,%r]; L.main()' % (LON0, LAT0, KX, tmp, out)],
                   check=True, cwd=QUI)
    linee = os.path.join(DATI, 'linee-tarvisio.json')
    vecchie, nuove = json.load(open(linee)), json.load(open(out))
    for k in ('water', 'rails'):
        vecchie[k] += nuove[k]
    with open(linee, 'w') as f:
        json.dump(vecchie, f, separators=(',', ':'))


if __name__ == '__main__':
    main()
