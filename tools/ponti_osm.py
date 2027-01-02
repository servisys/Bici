#!/usr/bin/env python3
"""Le campate dei ponti per la base nuova, da OpenStreetMap (bridge=*): i dati del gioco segnano il
ponte su tutto il tratto, anche lungo chilometri, OSM solo dove c'è. Si interroga solo dove il gioco
ha un ponte. Poi tools/prova_ponti.mjs mette le quote. © OpenStreetMap contributors, ODbL.

Uso: python3 tools/ponti_osm.py <citta> [...]
"""
import json, math, os, sys, time, urllib.request
import xml.etree.ElementTree as ET

VIE = {'motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street',
       'service', 'cycleway', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link'}
LARGA = {'motorway': 11, 'trunk': 9, 'primary': 8, 'secondary': 8, 'tertiary': 7, 'cycleway': 3, 'service': 4}
DLON, DLAT = 0.012, 0.009
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

for citta in sys.argv[1:]:
    d = json.load(open(f'{ROOT}/data/{citta}.json'))
    lon0, lat0 = d['origin']
    kx = 111320 * math.cos(math.radians(lat0))
    quadri = set()
    for tipo, _, _, ponte, a in d['roads']:
        if not ponte or tipo > 4:
            continue
        x = z = 0
        prima = None
        for i in range(0, len(a), 2):
            x += a[i]; z += a[i + 1]
            p = (lon0 + x / 10 / kx, lat0 - z / 10 / 111132)
            if prima:
                n = int(max(abs(p[0] - prima[0]) / DLON, abs(p[1] - prima[1]) / DLAT) * 2) + 1
                for k in range(n + 1):
                    quadri.add((math.floor((prima[0] + (p[0] - prima[0]) * k / n) / DLON), math.floor((prima[1] + (p[1] - prima[1]) * k / n) / DLAT)))
            prima = p
    vie, giri = {}, {}
    for i, j in sorted(quadri):
        url = f'https://api.openstreetmap.org/api/0.6/map?bbox={i * DLON:.4f},{j * DLAT:.4f},{(i + 1) * DLON:.4f},{(j + 1) * DLAT:.4f}'
        for prova in range(4):
            try:
                xml = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'map-build/1.0'}), timeout=90).read()
                break
            except Exception:
                if prova == 3:
                    raise
                time.sleep(3 * 2 ** prova)
        radice = ET.fromstring(xml)
        nodi = {n.get('id'): (float(n.get('lon')), float(n.get('lat'))) for n in radice.iter('node')}
        for w in radice.iter('way'):
            t = {x.get('k'): x.get('v') for x in w.iter('tag')}
            rotonda = t.get('junction') in ('roundabout', 'circular')
            su = t.get('bridge', 'no') != 'no'
            if t.get('highway') not in VIE or not (su or rotonda):
                continue
            capi = [n.get('ref') for n in w.iter('nd') if n.get('ref') in nodi]
            p = [nodi[n] for n in capi]
            if len(p) > 1:
                try:
                    larga = float(t.get('width', '').replace(',', '.'))
                except ValueError:
                    larga = LARGA.get(t['highway'].replace('_link', ''), 5.5)
                xy = [((lon - lon0) * kx, -(lat - lat0) * 111132) for lon, lat in p]
                if su:
                    vie[w.get('id')] = (larga, t.get('name', ''), xy)
                if rotonda:
                    giri[w.get('id')] = (capi, larga, t.get('name', ''), xy, su)
        time.sleep(0.5)
    # una rotonda con un pezzo in ponte va guardata intera: le spalle stanno spesso fuori dal tratto
    # segnato come ponte, e la quota è quella di tutto l'anello
    da = {capi[0]: i for i, (capi, *_) in giri.items()}
    visti, anelli = set(), []
    for i in giri:
        catena = []
        while i is not None and i not in visti:
            visti.add(i)
            catena.append(i)
            i = da.get(giri[i][0][-1])
        if catena and giri[catena[0]][0][0] == giri[catena[-1]][0][-1] and any(giri[k][4] for k in catena):
            p = giri[catena[0]][3][:1] + [q for k in catena for q in giri[k][3][1:]]
            anelli.append((max(giri[k][1] for k in catena), giri[catena[0]][2], p))
            for k in catena:
                vie.pop(k, None)
    campate = [{'w': round(w, 1), 'n': n, 'p': [[round(x, 1), round(z, 1)] for x, z in p]} for w, n, p in vie.values()]
    campate += [{'w': round(w, 1), 'n': n, 'anello': 1, 'p': [[round(x, 1), round(z, 1)] for x, z in p]} for w, n, p in anelli]
    json.dump(campate, open(f'{ROOT}/data/campate-{citta}.json', 'w'))
    print(citta, 'quadri', len(quadri), 'ponti OSM', len(campate), 'rotonde in ponte', len(anelli))
