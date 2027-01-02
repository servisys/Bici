#!/usr/bin/env python3
"""Gli scavi dei sottopassi che OpenStreetMap non giustifica: nessuna galleria lungo l'opera e nessun
ponte che la scavalca. La base nuova non li fa (data/prova-scavi.json, letto da js/prova-piani.js).
© OpenStreetMap contributors, ODbL.

Uso: python3 tools/scavi_osm.py <citta> [...]
"""
import json, math, os, sys, time, urllib.request
import xml.etree.ElementTree as ET

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DLON, DLAT = 0.006, 0.0045
FUORI = f'{ROOT}/data/prova-scavi.json'


def scarica(i, j):
    url = f'https://api.openstreetmap.org/api/0.6/map?bbox={i * DLON:.4f},{j * DLAT:.4f},{(i + 1) * DLON:.4f},{(j + 1) * DLAT:.4f}'
    for prova in range(4):
        try:
            return ET.fromstring(urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'map-build/1.0'}), timeout=90).read())
        except Exception:
            if prova == 3:
                raise
            time.sleep(3 * 2 ** prova)


def campioni(p, passo=2):
    for a, b in zip(p, p[1:]):
        n = max(1, int(math.dist(a, b) / passo))
        for k in range(n):
            yield (a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n), (b[0] - a[0], b[1] - a[1])
    yield p[-1], (p[-1][0] - p[-2][0], p[-1][1] - p[-2][1])


def taglia(a, b, c, d):
    wx, wz, rx, rz = b[0] - a[0], b[1] - a[1], d[0] - c[0], d[1] - c[1]
    den = wx * rz - wz * rx
    if abs(den) < 0.4 * math.hypot(wx, wz) * math.hypot(rx, rz):
        return False
    t = ((c[0] - a[0]) * rz - (c[1] - a[1]) * rx) / den
    u = ((c[0] - a[0]) * wz - (c[1] - a[1]) * wx) / den
    return 0 <= t <= 1 and 0 <= u <= 1


fuori = json.load(open(FUORI)) if os.path.exists(FUORI) else {}
for citta in sys.argv[1:]:
    d = json.load(open(f'{ROOT}/data/{citta}.json'))
    lon0, lat0 = d['origin']
    kx = 111320 * math.cos(math.radians(lat0))
    opere = []
    for o in json.load(open(f'{ROOT}/data/piani-{citta}.json'))['opere']:
        x = z = 0
        p = []
        for i in range(0, len(o['p']), 2):
            x += o['p'][i]; z += o['p'][i + 1]
            p.append((x / 10, z / 10))
        if o['t'] == 'sotto' and not o.get('b'):
            opere.append((o, p))
    quadri = {(math.floor((lon0 + (x + u) / kx) / DLON), math.floor((lat0 - (z + v) / 111132) / DLAT))
              for _, p in opere for (x, z), _ in campioni(p, 20) for u in (-25, 25) for v in (-25, 25)}
    gallerie, ponti = {}, {}
    for i, j in sorted(quadri):
        radice = scarica(i, j)
        nodi = {n.get('id'): (float(n.get('lon')), float(n.get('lat'))) for n in radice.iter('node')}
        for w in radice.iter('way'):
            t = {x.get('k'): x.get('v') for x in w.iter('tag')}
            if 'highway' not in t and 'railway' not in t:
                continue
            p = [((nodi[n.get('ref')][0] - lon0) * kx, -(nodi[n.get('ref')][1] - lat0) * 111132) for n in w.iter('nd') if n.get('ref') in nodi]
            if len(p) < 2:
                continue
            if t.get('tunnel', 'no') != 'no' or t.get('covered', 'no') != 'no' or t.get('layer', '0').startswith('-'):
                gallerie[w.get('id')] = p
            if t.get('bridge', 'no') != 'no':
                ponti[w.get('id')] = p
        time.sleep(0.5)
    lungo = [(q, v) for p in gallerie.values() for q, v in campioni(p)]
    via = []
    for o, p in opere:
        punti = list(campioni(p))
        dentro = sum(any(math.dist(q, a) < 6 and abs(v[0] * u[0] + v[1] * u[1]) > 0.8 * math.hypot(*v) * math.hypot(*u) for a, u in lungo) for q, v in punti)
        sopra = any(taglia(a, b, c, e) for a, b in zip(p, p[1:]) for g in ponti.values() for c, e in zip(g, g[1:]))
        if not sopra and dentro < 0.2 * len(punti):
            via.append(o['p'][:2])
    fuori[citta] = via
    print(citta, 'scavi', len(opere), 'senza riscontro', len(via))
json.dump(fuori, open(FUORI, 'w'), separators=(',', ':'))
