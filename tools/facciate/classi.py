#!/usr/bin/env python3
"""Destinazione d'uso degli edifici di Udine da Overture Maps -> data/classi-udine.json.

Il file del gioco (udine.json) non la conserva: qui la si riaggancia a ogni edificio
dal punto che sta dentro la sua pianta, senza toccare le piante. Serve a js/facciate.js.

Uso:  pip install pyarrow shapely
      python -I tools/facciate/classi.py
"""
import json, math, os
import pyarrow.compute as pc, pyarrow.dataset as ds, pyarrow.fs as fs
from shapely import wkb
from shapely.geometry import Point, Polygon
from shapely.strtree import STRtree

RELEASE = '2026-12-16.0'                 # come tools/build_udine.py
LON0, LAT0 = 13.23545, 46.06310
KX, KZ = 111320 * math.cos(math.radians(LAT0)), 111132
RADICE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'data')


def scarica(bb):
    opts = {'anonymous': True, 'region': 'us-west-2'}
    if os.environ.get('HTTPS_PROXY'):
        opts['proxy_options'] = os.environ['HTTPS_PROXY']
    if os.environ.get('SSL_CERT_FILE'):
        opts['tls_ca_file_path'] = os.environ['SSL_CERT_FILE']
    d = ds.dataset(f'overturemaps-us-west-2/release/{RELEASE}/theme=buildings/type=building/',
                   filesystem=fs.S3FileSystem(**opts), format='parquet')
    f = ((pc.field('bbox', 'xmin') < bb[2]) & (pc.field('bbox', 'xmax') > bb[0]) &
         (pc.field('bbox', 'ymin') < bb[3]) & (pc.field('bbox', 'ymax') > bb[1]))
    return d.to_table(columns=['class', 'subtype', 'geometry'], filter=f).to_pylist()


def anello(a):
    x = z = 0
    out = []
    for i in range(0, len(a), 2):
        x += a[i]
        z += a[i + 1]
        out.append((x / 10, z / 10))
    return out


def main():
    with open(os.path.join(RADICE, 'udine.json'), encoding='utf-8') as f:
        edifici = json.load(f)['buildings']
    piante = [Polygon(anello(b[2]), [anello(h) for h in b[3:]]).buffer(0) for b in edifici]
    albero = STRtree(piante)
    xs, zs = [], []
    for p in piante:
        x0, z0, x1, z1 = p.bounds
        xs += [x0, x1]
        zs += [z0, z1]
    bb = (LON0 + min(xs) / KX, LAT0 - max(zs) / KZ, LON0 + max(xs) / KX, LAT0 - min(zs) / KZ)
    nomi, classi = [], {}
    for r in scarica(bb):
        nome = r['class'] or r['subtype']
        if not nome:
            continue
        g = wkb.loads(r['geometry'])
        c = g.representative_point()
        p = Point((c.x - LON0) * KX, (LAT0 - c.y) * KZ)
        for i in albero.query(p):
            if piante[i].contains(p):
                if nome not in nomi:
                    nomi.append(nome)
                classi[int(i)] = nomi.index(nome)
                break
    with open(os.path.join(RADICE, 'classi-udine.json'), 'w', encoding='utf-8') as f:
        json.dump({'fonte': f'Overture Maps {RELEASE} (ODbL)', 'nomi': nomi, 'edifici': classi}, f, separators=(',', ':'))
    print(f'{len(classi)} edifici su {len(edifici)} con una destinazione d\'uso')
    from collections import Counter
    print(Counter(nomi[v] for v in classi.values()).most_common())


if __name__ == '__main__':
    main()
