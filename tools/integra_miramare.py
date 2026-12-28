#!/usr/bin/env python3
"""Porta nel gioco le misure LiDAR di viale Miramare (data/misure/miramare/, tools/misure_miramare.py):
nodi del terreno e altezze delle case in data/costiera.json, e il profilo vero della carreggiata in
"profili" ([x, z, y] in decimetri) di costiera.json e trieste.json, che js/livella.js segue.

Uso:  python3 tools/integra_miramare.py
"""
import json, math, os

DATI = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data')
leggi = lambda n: json.load(open(os.path.join(DATI, n), encoding='utf-8'))


def salva(n, d):
    with open(os.path.join(DATI, n), 'w', encoding='utf-8') as f:
        json.dump(d, f, separators=(',', ':'), ensure_ascii=False)


costiera, trieste = leggi('costiera.json'), leggi('trieste.json')
via, terreno, case = (leggi(f'misure/miramare/{n}.json') for n in ('viale-miramare', 'terreno', 'edifici'))

# gli indici delle misure devono essere ancora quelli di costiera.json
for s in via['strade']:
    p = costiera['roads'][s['strada']][4]
    x, z, q = s['punti'][0][1], s['punti'][0][2], s['punti'][0]
    assert math.hypot(p[0] / 10 - x, p[1] / 10 - z) < 1, ('strada spostata', s['strada'])

for n, y in terreno['nodi']:
    costiera['terrain']['h'][n] = y
cambiate = 0
for i, h, _ in case['altezze']:
    b = costiera['buildings'][i]
    if str(i) not in costiera['landmarks'] and abs(h - b[0]) > 10 and h >= 25:
        b[0] = h
        cambiate += 1


def profilo(citta):
    lon0, lat0 = citta['origin']
    clon, clat = costiera['origin']
    kc, k = (111320 * math.cos(math.radians(a)) for a in (clat, lat0))
    T = citta['terrain']
    punti = []
    for s in via['strade']:
        if s['ponte']:
            continue
        for p in s['punti']:
            lon, lat = clon + p[1] / kc, clat - p[2] / 111132
            x, z = (lon - lon0) * k, (lat0 - lat) * 111132
            if T['x0'] <= x <= T['x0'] + (T['nx'] - 1) * T['cell'] and T['z0'] <= z <= T['z0'] + (T['nz'] - 1) * T['cell']:
                punti.append([round(x * 10), round(z * 10), round((p[3] + via['base'] - T['base']) * 10)])
    return punti


costiera['profili'], trieste['profili'] = profilo(costiera), profilo(trieste)
salva('costiera.json', costiera)
salva('trieste.json', trieste)
print(f"nodi {len(terreno['nodi'])}  case {cambiate}  punti di profilo: costiera {len(costiera['profili'])}, trieste {len(trieste['profili'])}")
