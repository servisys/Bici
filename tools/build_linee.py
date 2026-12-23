#!/usr/bin/env python3
"""Rogge e ferrovie con i loro attributi (tratti coperti, ponti, linea aerea):
genera data/linee.json. Si lancia da solo, senza rifare data/udine.json, così
gli indici degli edifici non cambiano.

Uso:  python tools/build_linee.py [città.json [linee.json]]
"""
import json, os, sys
import pyarrow.fs as fs, pyarrow.dataset as ds, pyarrow.compute as pc
from shapely import wkb
from shapely.ops import substring, unary_union
from shapely.geometry import Polygon
from build_udine import RELEASE, project, pack, lines, KX, KZ, LON0, LAT0

DATA = os.path.join(os.path.dirname(__file__), '..', 'data')
WIDTH = {'river': 14, 'canal': 4, 'stream': 3}
# linee senza catenaria
DIESEL = ('Cividale',)


def query(s3, path, bb, extra=None):
    d = ds.dataset(f'overturemaps-us-west-2/release/{RELEASE}/{path}', filesystem=s3, format='parquet')
    f = ((pc.field('bbox', 'xmin') < bb[2]) & (pc.field('bbox', 'xmax') > bb[0]) &
         (pc.field('bbox', 'ymin') < bb[3]) & (pc.field('bbox', 'ymax') > bb[1]))
    return d.to_table(filter=f if extra is None else f & extra).to_pylist()


def main():
    opts = {'anonymous': True, 'region': 'us-west-2'}
    if os.environ.get('HTTPS_PROXY'):
        opts['proxy_options'] = os.environ['HTTPS_PROXY']
    if os.environ.get('SSL_CERT_FILE'):
        opts['tls_ca_file_path'] = os.environ['SSL_CERT_FILE']
    s3 = fs.S3FileSystem(**opts)
    source = sys.argv[1] if len(sys.argv) > 1 else os.path.join(DATA, 'udine.json')
    target = sys.argv[2] if len(sys.argv) > 2 else os.path.join(DATA, 'linee.json')
    with open(source, encoding='utf-8') as f:
        outline = json.load(f)['boundary']
    polys = []
    for ring in outline:                      # stesse differenze in decimetri di pack()
        x = z = 0
        pts = []
        for k in range(0, len(ring), 2):
            x, z = x + ring[k], z + ring[k + 1]
            pts.append((x / 10, z / 10))
        polys.append(Polygon(pts))
    boundary = unary_union(polys).buffer(30)
    x0, z0, x1, z1 = boundary.bounds
    bb = (LON0 + x0 / KX, LAT0 - z1 / KZ, LON0 + x1 / KX, LAT0 - z0 / KZ)

    water = []
    for r in query(s3, 'theme=base/type=water/', bb):
        g = wkb.loads(r['geometry'])
        if not g.geom_type.endswith('LineString'):
            continue
        tags = dict(r.get('source_tags') or [])
        if tags.get('tunnel', 'no') != 'no' or tags.get('covered') == 'yes':
            continue                          # sotto terra: non si vede
        for ln in lines(project(g).intersection(boundary).simplify(0.6)):
            if ln.length > 2:
                water.append([round(WIDTH.get(r['class'], 1.5) * 10), pack(ln.coords)])

    rails = []
    for r in query(s3, 'theme=transportation/type=segment/', bb, pc.field('subtype') == 'rail'):
        g = project(wkb.loads(r['geometry']))
        name = (r.get('names') or {}).get('primary') or ''
        marks = [(v, *(f.get('between') or (0, 1))) for f in (r.get('rail_flags') or []) for v in f.get('values') or []]
        cuts = sorted({0.0, 1.0, *(x for _, a, b in marks for x in (a, b))})
        for a, b in zip(cuts, cuts[1:]):
            here = {v for v, x, y in marks if x <= (a + b) / 2 <= y}
            if here & {'is_tunnel', 'is_abandoned', 'is_under_construction'} or name == 'In abbandono':
                continue
            disused = 'is_disused' in here
            electric = not disused and r['class'] == 'standard_gauge' and not any(d in name for d in DIESEL)
            flags = (1 if 'is_bridge' in here else 0) | (2 if electric else 0) | (4 if disused else 0)
            part = substring(g, a, b, normalized=True).intersection(boundary)
            for ln in lines(part.simplify(0.3)):
                if ln.length > 1:
                    rails.append([flags, pack(ln.coords)])

    with open(target, 'w', encoding='utf-8') as f:
        json.dump({'water': water, 'rails': rails}, f, separators=(',', ':'))
    print(f'corsi d’acqua {len(water)}  binari {len(rails)}')


if __name__ == '__main__':
    main()
