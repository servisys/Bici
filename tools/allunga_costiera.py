#!/usr/bin/env python3
"""Allunga la Costiera verso sud, fin dentro Trieste, senza rifare data/costiera.json:
fra le due mappe restava 1,1 km senza strade, case né terreno (viale Miramare tagliato).

Quello che c'era resta identico (indici compresi): si aggiunge solo ciò che manca, in coda.
Il terreno nuovo viene dal rilievo di Trieste (LiDAR) dove arriva, altrove dal modello di quota;
le case prendono l'altezza di quelle di Trieste nello stesso punto.

Uso (una volta):  python3 tools/allunga_costiera.py
poi:              python3 tools/build_strade.py costiera && python3 tools/build_aree.py
"""
import json, math, os, subprocess, sys
from shapely import wkb
from shapely.affinity import scale
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union
import build_udine as U
import build_luogo as B

DATI = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data')
LON0, LAT0 = B.LUOGHI['costiera'][0]
VECCHIO = (13.5920, 45.6720, 13.7660, 45.7830)
NUOVO = (13.5920, 45.6570, 13.7760, 45.7830)
CODA = [(13.7712, 45.6590), (13.7650, 45.6655), (13.7590, 45.6720), (13.7600, 45.6750)]   # viale Miramare
RACCORDO = 150            # metri in cui il terreno nuovo si accorda a quello vecchio


def apri(a):
    out, x, z = [], 0, 0
    for i in range(0, len(a), 2):
        x += a[i]; z += a[i + 1]
        out.append((x / 10, z / 10))
    return out


def fascia(linea):
    k = math.cos(math.radians(LAT0))
    f = LineString([(x * k, y) for x, y in linea]).buffer(B.FASCIA / 111132)
    return scale(f, xfact=1 / k, yfact=1, origin=(0, 0))


def nuovo_grezzo():
    """Le raccolte di Overture, ridotte a quello che la Costiera non ha ancora."""
    U.LON0, U.LAT0, U.KX = LON0, LAT0, 111320 * math.cos(math.radians(LAT0))
    bb = (13.7440, NUOVO[1], NUOVO[2], 45.6830)
    raw = B.download(bb, os.path.join(os.environ.get('CACHE', '/tmp'), 'costiera-coda.pkl'))
    gia = box(*VECCHIO).buffer(30 / 111132)
    prima = fascia(B.FASCIE_VECCHIE)
    dopo = fascia(CODA)
    out = {'boundary': box(*NUOVO).wkb}
    for chiave in ('buildings', 'segments'):
        tenuti = []
        for r in raw[chiave]:
            g = wkb.loads(r['geometry'])
            era = g.intersects(prima)
            if chiave == 'buildings':
                if (era and gia.contains(g.representative_point())) or not (era or g.intersects(dopo)):
                    continue
            else:
                if era:
                    g = g.difference(gia)
                elif not g.intersects(dopo):
                    continue
                if g.is_empty:
                    continue
                r = {**r, 'geometry': g.wkb}
            tenuti.append(r)
        out[chiave] = tenuti
    for chiave in ('water', 'land_use', 'land'):
        tenuti = []
        for r in raw[chiave]:
            g = wkb.loads(r['geometry']).buffer(0) if 'Polygon' in wkb.loads(r['geometry']).geom_type else wkb.loads(r['geometry'])
            g = g.difference(gia)
            if not g.is_empty:
                tenuti.append({**r, 'geometry': g.wkb})
        out[chiave] = tenuti
    return out


def main():
    percorso = os.path.join(DATI, 'costiera.json')
    citta = json.load(open(percorso, encoding='utf-8'))
    T = citta['terrain']
    if T['z0'] + (T['nz'] - 1) * T['cell'] > 4500:
        sys.exit('la Costiera è già allungata')
    trieste = json.load(open(os.path.join(DATI, 'trieste.json'), encoding='utf-8'))
    coda = U.build(nuovo_grezzo())
    kx = 111320 * math.cos(math.radians(LAT0))

    # nomi
    indice = {n: i for i, n in enumerate(citta['names'])}
    def nome(n):
        if n not in indice:
            indice[n] = len(citta['names'])
            citta['names'].append(n)
        return indice[n]

    # case: altezza e tipo da Trieste dove è la stessa sagoma
    tx0, ty0 = trieste['origin']
    tkx = 111320 * math.cos(math.radians(ty0))
    case_ts = []
    for h, tipo, anello, *_ in trieste['buildings']:
        p = [(tx0 + x / tkx, ty0 - z / 111132) for x, z in apri(anello)]
        case_ts.append((Polygon([((lo - LON0) * kx, (LAT0 - la) * 111132) for lo, la in p]).buffer(0), h))
    from shapely.strtree import STRtree
    albero = STRtree([p for p, _ in case_ts])
    misurate = 0
    base = len(citta['buildings'])
    for i, b in enumerate(coda['buildings']):
        forma = Polygon(apri(b[2])).buffer(0)
        punto = forma.representative_point()
        for j in albero.query(punto):
            if case_ts[j][0].contains(punto):
                b[0] = case_ts[j][1]
                misurate += 1
                break
        if i in coda['landmarks']:
            citta['landmarks'][str(base + i)] = coda['landmarks'][i]
        citta['buildings'].append(b)
    for tipo, w, n, ponte, pts in coda['roads']:
        citta['roads'].append([tipo, w, nome(coda['names'][n]), ponte, pts])
    for k, v in coda['areas'].items():
        citta['areas'].setdefault(k, []).extend(v)
    alberi = apri(citta['trees']) + apri(coda['trees'])
    citta['trees'] = U.pack(alberi)
    w, s, e, n = NUOVO
    X = lambda lo: (lo - LON0) * kx
    Z = lambda la: (LAT0 - la) * 111132
    citta['boundary'] = [U.pack([(X(w), Z(s)), (X(e), Z(s)), (X(e), Z(n)), (X(w), Z(n))])]
    citta['bbox'] = list(NUOVO)

    # ---- terreno: la griglia vecchia resta, attorno si aggiungono righe e colonne
    c, x0, z0, nx, nz, h = T['cell'], T['x0'], T['z0'], T['nx'], T['nz'], T['h']
    ax1, az1 = x0 + (nx - 1) * c, z0 + (nz - 1) * c
    mx = int(math.ceil((X(e) + 200 - x0) / c)) + 1
    mz = int(math.ceil((Z(s) + 200 - z0) / c)) + 1
    dem = coda['terrain']
    def quota(t, x, z):
        gx = max(0, min(t['nx'] - 1.001, (x - t['x0']) / t['cell']))
        gz = max(0, min(t['nz'] - 1.001, (z - t['z0']) / t['cell']))
        i, j = int(gx), int(gz)
        fx, fz, k = gx - i, gz - j, j * t['nx'] + i
        q = t['h']
        return t['base'] + ((q[k] * (1 - fx) + q[k + 1] * fx) * (1 - fz) + (q[k + t['nx']] * (1 - fx) + q[k + t['nx'] + 1] * fx) * fz) / 10
    TS = trieste['terrain']
    def fuori(x, z):           # quota nuova: Trieste dove c'è il suo rilievo, sennò il modello
        lo, la = LON0 + x / kx, LAT0 - z / 111132
        u, v = (lo - tx0) * tkx, (ty0 - la) * 111132
        dentro = min(u - TS['x0'], TS['x0'] + (TS['nx'] - 1) * TS['cell'] - u, v - TS['z0'], TS['z0'] + (TS['nz'] - 1) * TS['cell'] - v)
        d = quota(dem, x, z)
        if dentro <= 0:
            return d
        p = min(1, dentro / 100)
        return d + (quota(TS, u, v) - d) * p
    Q = []
    for j in range(mz):
        for i in range(mx):
            if i < nx and j < nz:
                Q.append(h[j * nx + i])
                continue
            x, z = x0 + i * c, z0 + j * c
            y = fuori(x, z)
            qx, qz = min(x, ax1), min(z, az1)            # il punto più vicino della griglia vecchia
            d = math.hypot(x - qx, z - qz)
            if d < RACCORDO and x < ax1 + RACCORDO:
                y += (T['base'] + h[round((qz - z0) / c) * nx + round((qx - x0) / c)] / 10 - fuori(qx, qz)) * (1 - d / RACCORDO)
            Q.append(round((y - T['base']) * 10))
    nuova = {**T, 'nx': mx, 'nz': mz, 'h': Q}
    # le strade principali nuove in piano di traverso, come nel resto della Costiera
    piana = {**nuova, 'h': list(Q)}
    B.spiana({'terrain': piana, 'roads': coda['roads']})
    for j in range(mz):
        for i in range(mx):
            if not (i < nx and j < nz):
                nuova['h'][j * mx + i] = piana['h'][j * mx + i]
    citta['terrain'] = nuova
    with open(percorso, 'w', encoding='utf-8') as f:
        json.dump(citta, f, separators=(',', ':'), ensure_ascii=False)
    print(f"case {len(coda['buildings'])} (con altezza di Trieste {misurate})  strade {len(coda['roads'])}  terreno {mx}x{mz}")

    # ---- binari e corsi d'acqua della parte nuova (data/linee-costiera.json)
    zona = box(X(13.7440), Z(45.6830), X(e), Z(s)).difference(box(X(VECCHIO[0]), Z(VECCHIO[3]), X(VECCHIO[2]), Z(VECCHIO[1])))
    tmp, out = '/tmp/coda-bordo.json', '/tmp/coda-linee.json'
    with open(tmp, 'w') as f:
        json.dump({'boundary': [U.pack(p.exterior.coords) for p in getattr(zona, 'geoms', [zona])]}, f)
    subprocess.run([sys.executable, '-c',
                    'import sys,build_linee as L; L.LON0,L.LAT0,L.KX=%r,%r,%r; '
                    'import build_udine as U; U.LON0,U.LAT0,U.KX=L.LON0,L.LAT0,L.KX; sys.argv=["x",%r,%r]; L.main()' % (LON0, LAT0, kx, tmp, out)],
                   check=True, cwd=os.path.dirname(os.path.abspath(__file__)))
    linee = os.path.join(DATI, 'linee-costiera.json')
    vecchie, nuove = json.load(open(linee)), json.load(open(out))
    for k in ('water', 'rails'):
        vecchie[k] += nuove[k]
    with open(linee, 'w') as f:
        json.dump(vecchie, f, separators=(',', ':'))


if __name__ == '__main__':
    main()
