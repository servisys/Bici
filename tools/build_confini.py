#!/usr/bin/env python3
"""Confini di Stato (Italia-Slovenia, Italia-Austria) e regionale col Veneto da
OpenStreetMap (ODbL): scrive data/confini.json. Uso: python3 tools/build_confini.py"""
import json, math, os, time, urllib.request, urllib.error, hashlib

UA = {'User-Agent': 'XploreGame/1.0'}
API = 'https://api.openstreetmap.org/api/0.6/'
CACHE = os.environ.get('CACHE', '/tmp/osm-confini')
REL = {'it': 365331, 'si': 218657, 'at': 16239, 'fvg': 179296, 'ven': 43648}


def get(u):
    os.makedirs(CACHE, exist_ok=True)
    f = os.path.join(CACHE, hashlib.md5(u.encode()).hexdigest())
    if os.path.exists(f):
        return json.load(open(f))
    for t in range(12):
        try:
            d = json.load(urllib.request.urlopen(urllib.request.Request(API + u, headers=UA), timeout=60))
            json.dump(d, open(f, 'w'))
            time.sleep(2)
            return d
        except urllib.error.HTTPError as e:
            if e.code not in (429, 503, 509, 629):
                raise
            time.sleep(30 + t * 15)
    raise SystemExit('troppe richieste, riprovare più tardi')


def unisci(ways):
    """Mette in fila i tratti che si toccano."""
    resto, linee = [list(w) for w in ways], []
    while resto:
        l = resto.pop()
        cresce = True
        while cresce:
            cresce = False
            for k, w in enumerate(resto):
                if w[0] == l[-1]:
                    l += w[1:]
                elif w[-1] == l[-1]:
                    l += w[::-1][1:]
                elif w[-1] == l[0]:
                    l[:0] = w[:-1]
                elif w[0] == l[0]:
                    l[:0] = w[::-1][:-1]
                else:
                    continue
                resto.pop(k)
                cresce = True
                break
        linee.append(l)
    return linee


def semplifica(p, tol):
    """Douglas-Peucker, tolleranza in metri."""
    k = math.cos(math.radians(46))
    tieni, pila = {0, len(p) - 1}, [(0, len(p) - 1)]
    while pila:
        a, b = pila.pop()
        ax, ay = p[a][0] * k * 111320, p[a][1] * 111132
        dx, dy = p[b][0] * k * 111320 - ax, p[b][1] * 111132 - ay
        L = dx * dx + dy * dy
        peggio, i = 0, None
        for j in range(a + 1, b):
            x, y = p[j][0] * k * 111320 - ax, p[j][1] * 111132 - ay
            t = max(0, min(1, (x * dx + y * dy) / L)) if L else 0
            d = math.hypot(x - t * dx, y - t * dy)
            if d > peggio:
                peggio, i = d, j
        if peggio > tol:
            tieni.add(i)
            pila += [(a, i), (i, b)]
    return [p[j] for j in sorted(tieni)]


rel = {n: {m['ref'] for m in get(f'relation/{i}.json')['elements'][0]['members'] if m['type'] == 'way'} for n, i in REL.items()}
coppie = {'si': rel['it'] & rel['si'], 'at': rel['it'] & rel['at'], 'veneto': rel['fvg'] & rel['ven']}
tutti = sorted(set().union(*coppie.values()))
ways = {}
for k in range(0, len(tutti), 200):
    for w in get('ways.json?ways=' + ','.join(map(str, tutti[k:k + 200])))['elements']:
        ways[w['id']] = w['nodes']
nodi = sorted({n for w in ways.values() for n in w})
dove = {}
for k in range(0, len(nodi), 600):
    for n in get('nodes.json?nodes=' + ','.join(map(str, nodi[k:k + 600])))['elements']:
        dove[n['id']] = (round(n['lon'], 6), round(n['lat'], 6))
out = {nome: [[c for p in semplifica([dove[n] for n in l], 1.5) for c in p] for l in unisci([ways[w] for w in sorted(v)])]
       for nome, v in coppie.items()}
json.dump(out, open(os.path.join(os.path.dirname(__file__), '..', 'data', 'confini.json'), 'w'), separators=(',', ':'))
for n, l in out.items():
    print(n, len(l), 'linee', sum(len(x) // 2 for x in l), 'punti')
