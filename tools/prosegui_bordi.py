#!/usr/bin/env python3
"""Le vie principali che si fermavano al bordo dei dati di una città proseguono fino a una strada della
carta del Friuli: il tratto (da Overture) si aggiunge a data/friuli.json, in coda, così si vede sia dalla
carta sia uscendo dalla città. I dati delle città non cambiano.

Uso:  node tools/controlla_strade.mjs --dettagli=/tmp/strade.json
      python3 tools/prosegui_bordi.py /tmp/strade.json
"""
import heapq, json, math, os, sys
from shapely import wkb
import build_udine as U
import build_luogo as B

FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'friuli.json')
VIE = {'primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'living_street'}
LIMITE = 4000          # metri di strada al massimo per raggiungerne una della carta


def metri(a, b):
    return math.hypot((a[0] - b[0]) * 111320 * math.cos(math.radians(a[1])), (a[1] - b[1]) * 111132)


def main(dettagli):
    esiti = json.load(open(dettagli))
    carta = json.load(open(FILE, encoding='utf-8'))
    lon0, lat0 = carta['origin']
    kx = 111320 * math.cos(math.radians(lat0))
    in_carta = lambda p: ((p[0] - lon0) * kx, (lat0 - p[1]) * 111132)
    celle = {}
    for _, _, a in carta['roads']:
        x, z = a[0] / 10, a[1] / 10
        for i in range(2, len(a), 2):
            ax, az = x, z
            x += a[i] / 10; z += a[i + 1] / 10
            for k in range(int(math.hypot(x - ax, z - az) // 20) + 2):
                t = min(1, k * 20 / (math.hypot(x - ax, z - az) or 1))
                p = (ax + (x - ax) * t, az + (z - az) * t)
                celle.setdefault((int(p[0] // 100), int(p[1] // 100)), []).append(p)

    def sulla_carta(p):
        X, Z = in_carta(p)
        meglio = None
        for i in (-1, 0, 1):
            for j in (-1, 0, 1):
                for q in celle.get((int(X // 100) + i, int(Z // 100) + j), []):
                    d = math.hypot(q[0] - X, q[1] - Z)
                    if d < 30 and (meglio is None or d < meglio[0]):
                        meglio = (d, q)
        return meglio

    fatte = set()
    nuove = mancate = 0
    for luogo, esito in esiti.items():
        capi = esito['difetti'].get('bordo') or []
        if not capi or luogo not in B.LUOGHI:
            continue
        dentro = B.LUOGHI[luogo][1]
        bb = (dentro[0] - .04, dentro[1] - .03, dentro[2] + .04, dentro[3] + .03)
        U.LON0, U.LAT0 = B.LUOGHI[luogo][0]
        query = U.opener()
        grafo, nomi = {}, {}
        for s in query('theme=transportation/type=segment/', ['names', 'subtype', 'class', 'geometry'], bb):
            if s['subtype'] != 'road' or s['class'] not in VIE:
                continue
            pts = [(round(x, 6), round(y, 6)) for x, y in wkb.loads(s['geometry']).coords]
            nome = ((s['names'] or {}).get('primary')) or ''
            for a, b in zip(pts, pts[1:]):
                grafo.setdefault(a, []).append((b, metri(a, b)))
                grafo.setdefault(b, []).append((a, metri(a, b)))
                nomi[a, b] = nomi[b, a] = nome
        # quanto un punto sta dentro il riquadro della città (metri): la strada deve andare in fuori
        addentro = lambda p: min((p[0] - dentro[0]) * 77300, (dentro[2] - p[0]) * 77300,
                                 (p[1] - dentro[1]) * 111132, (dentro[3] - p[1]) * 111132)
        for c in capi:
            qui = (c['lon'], c['lat'])
            partenza = min(grafo, key=lambda p: metri(p, qui))
            if metri(partenza, qui) > 40:
                mancate += 1
                continue
            limite_dentro = max(60, addentro(partenza) + 20)
            coda, visti, da = [(0, partenza, None)], {}, {}
            arrivo = None
            while coda:
                d, p, prima = heapq.heappop(coda)
                if p in visti or d > LIMITE:
                    continue
                visti[p] = d
                da[p] = prima
                m = sulla_carta(p)
                if m:
                    arrivo = (p, m[1])
                    break
                for q, lungo in grafo[p]:
                    if q not in visti and addentro(q) <= limite_dentro:
                        heapq.heappush(coda, (d + lungo, q, p))
            if not arrivo:
                mancate += 1
                print('  senza uscita:', luogo, c['via'], c['lat'], c['lon'])
                continue
            via, p = [], arrivo[0]
            while p is not None:
                via.append(p)
                p = da[p]
            via.reverse()
            punti = [in_carta(p) for p in via] + [arrivo[1]]
            # i pezzi in comune fra due uscite vicine si disegnano una volta sola
            pezzo, tratti = [punti[0]], []
            for a, b, pa, pb in zip(via + [None], via[1:] + [None, None], punti, punti[1:]):
                chiave = frozenset((a, b))
                if chiave in fatte:
                    if len(pezzo) > 1:
                        tratti.append(pezzo)
                    pezzo = [pb]
                else:
                    fatte.add(chiave)
                    pezzo.append(pb)
            if len(pezzo) > 1:
                tratti.append(pezzo)
            for t in tratti:
                nome = c['via']
                if nome not in carta['names']:
                    carta['names'].append(nome)
                dm = [(round(x * 10), round(z * 10)) for x, z in t]
                a = list(dm[0])
                for (x, z), (u, v) in zip(dm, dm[1:]):
                    a += [u - x, v - z]
                carta['roads'].append([3, carta['names'].index(nome), a])
                nuove += 1
    with open(FILE, 'w', encoding='utf-8') as f:
        json.dump(carta, f, ensure_ascii=False, separators=(',', ':'))
    print(f'tratti aggiunti {nuove}, capi senza uscita {mancate}')


if __name__ == '__main__':
    main(sys.argv[1])
