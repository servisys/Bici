#!/usr/bin/env python3
"""La rete ferroviaria di tutta la carta del Friuli, per il treno: genera
data/binari.json. Binari veri (Overture/OSM) con gallerie e ponti; i vertici
dove due linee si toccano coincidono, così il gioco non deve cercare gli scambi.

Uso:  python tools/build_binari.py [copia.pkl]
"""
import json, math, os, pickle, sys
from shapely import wkb
from shapely.ops import substring
from shapely.geometry import Point
import build_udine as U
from build_friuli import BB

# dove nei dati il binario si interrompe e nella realtà continua: si uniscono le
# due punte (lon, lat di ciascuna). Li trova controlla() qui sotto.
BUCHI = []


def scarica(copia):
    if copia and os.path.exists(copia):
        return pickle.load(open(copia, 'rb'))
    import pyarrow.compute as pc
    righe = U.opener()('theme=transportation/type=segment/', ['class', 'subtype', 'rail_flags', 'connectors', 'geometry'],
                       BB, pc.field('subtype') == 'rail')
    if copia:
        pickle.dump(righe, open(copia, 'wb'))
    return righe


def pezzi(righe):
    """[segnali, punti in metri]: 1 ponte, 2 linea aerea, 8 galleria."""
    for r in righe:
        if r['class'] != 'standard_gauge':
            continue
        segni = [(v, *(f.get('between') or (0, 1))) for f in (r.get('rail_flags') or []) for v in f.get('values') or []]
        g = U.project(wkb.loads(r['geometry']))
        nodi = [c['at'] for c in r.get('connectors') or []]
        tagli = sorted({0.0, 1.0, *nodi, *(x for _, a, b in segni for x in (a, b))})
        for a, b in zip(tagli, tagli[1:]):
            qui = {v for v, x, y in segni if x <= (a + b) / 2 <= y}
            if qui & {'is_abandoned', 'is_under_construction', 'is_disused'} or (b - a) * g.length < 0.2:
                continue
            ln = substring(g, a, b, normalized=True).simplify(0.6)
            if ln.geom_type == 'LineString':
                yield [(1 if 'is_bridge' in qui else 0) | 2 | (8 if 'is_tunnel' in qui else 0), list(ln.coords)]


def main():
    linee = list(pezzi(scarica(sys.argv[1] if len(sys.argv) > 1 else None)))
    for a, b in BUCHI:
        linee.append([2, [U.project(Point(*p)).coords[0] for p in (a, b)]])
    out = os.path.join(os.path.dirname(__file__), '..', 'data', 'binari.json')
    with open(out, 'w', encoding='utf-8') as f:
        json.dump({'rails': [[s, U.pack(p)] for s, p in linee]}, f, separators=(',', ':'))
    print(f'tratti {len(linee)}  km {sum(math.dist(a, b) for _, p in linee for a, b in zip(p, p[1:])) / 1000:.0f}  '
          f'json {os.path.getsize(out) / 1e6:.2f} MB')


if __name__ == '__main__':
    main()
