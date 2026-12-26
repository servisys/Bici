#!/usr/bin/env python3
"""Le strade che la carta del Friuli non disegna perché in tutto o in parte in galleria
(tools/build_friuli.py le toglie intere): servono al navigatore, che sennò in montagna
non trovava la strada. Genera data/gallerie.json.

Uso:  python tools/build_gallerie.py
"""
import json, os
from shapely import wkb
import pyarrow.compute as pc
import build_udine as U
from build_friuli import BB, ROADS


def main():
    query = U.opener()
    segmenti = query('theme=transportation/type=segment/', ['names', 'subtype', 'class', 'road_flags', 'geometry'], BB,
                     pc.field('class').isin(list(ROADS)))
    strade = []
    for s in segmenti:
        flags = [v for f in (s.get('road_flags') or []) for v in (f.get('values') or [])]
        if s['subtype'] != 'road' or 'is_tunnel' not in flags:
            continue
        for ln in U.lines(wkb.loads(s['geometry'])):
            strade.append([ROADS[s['class']], (s['names'] or {}).get('primary') or '',
                           U.pack(U.project(ln.simplify(0.00008)).coords)])
    path = os.path.join(os.path.dirname(__file__), '..', 'data', 'gallerie.json')
    with open(path + '.tmp', 'w', encoding='utf-8') as f:
        json.dump({'roads': strade}, f, separators=(',', ':'), ensure_ascii=False)
    os.replace(path + '.tmp', path)
    print(f"strade con gallerie {len(strade)}  json {os.path.getsize(path) / 1e3:.0f} KB")


if __name__ == '__main__':
    main()
