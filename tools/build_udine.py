#!/usr/bin/env python3
"""Scarica da Overture Maps (basato su OpenStreetMap) il Comune di Udine e
genera data/udine.json, il file che il gioco carica.

Uso:  pip install pyarrow shapely numpy pillow
      python tools/build_udine.py
"""
import io, json, math, os, urllib.request
import numpy as np
from PIL import Image
from shapely import wkb
from shapely.ops import transform
from shapely.prepared import prep

RELEASE = '2026-12-16.0'            # le release Overture restano online circa 60 giorni
LON0, LAT0 = 13.23545, 46.06310     # origine: Piazza Libertà
KX = 111320 * math.cos(math.radians(LAT0))
KZ = 111132
CELL = 25                           # passo griglia altimetrica, metri


def opener():
    """Restituisce query(percorso, colonne, riquadro, filtro) sulla release Overture."""
    import pyarrow.fs as fs, pyarrow.dataset as ds, pyarrow.compute as pc
    opts = {'anonymous': True, 'region': 'us-west-2'}
    if os.environ.get('HTTPS_PROXY'):
        opts['proxy_options'] = os.environ['HTTPS_PROXY']
    if os.environ.get('SSL_CERT_FILE'):
        opts['tls_ca_file_path'] = os.environ['SSL_CERT_FILE']
    s3 = fs.S3FileSystem(**opts)
    root = f'overturemaps-us-west-2/release/{RELEASE}/'

    def query(path, cols, bb, extra=None):
        d = ds.dataset(root + path, filesystem=s3, format='parquet')
        x0, y0, x1, y1 = bb
        f = ((pc.field('bbox', 'xmin') < x1) & (pc.field('bbox', 'xmax') > x0) &
             (pc.field('bbox', 'ymin') < y1) & (pc.field('bbox', 'ymax') > y0))
        if extra is not None:
            f = f & extra
        rows = d.to_table(columns=[c for c in cols if c in d.schema.names], filter=f).to_pylist()
        print(path, len(rows), flush=True)
        return rows

    return query


def download():
    import pyarrow.compute as pc
    query = opener()

    areas = query('theme=divisions/type=division_area/', ['names', 'geometry'],
                  (13.234, 46.062, 13.236, 46.064), pc.field('subtype') == 'locality')
    area = next(r for r in areas if r['names']['primary'] == 'Udine')['geometry']
    bb = wkb.loads(area).bounds
    out = {'boundary': area}
    out['buildings'] = query('theme=buildings/type=building/',
                             ['names', 'height', 'num_floors', 'class', 'geometry'], bb)
    out['segments'] = query('theme=transportation/type=segment/',
                            ['names', 'subtype', 'class', 'road_flags', 'geometry'], bb)
    for key, path in [('water', 'theme=base/type=water/'), ('land_use', 'theme=base/type=land_use/'),
                      ('land', 'theme=base/type=land/')]:
        out[key] = query(path, ['subtype', 'class', 'geometry'], bb)
    return out


def project(geom):
    return transform(lambda x, y, z=None: ((np.asarray(x) - LON0) * KX, (LAT0 - np.asarray(y)) * KZ), geom)


def pack(coords):
    """Coordinate in decimetri, ognuna come differenza dalla precedente."""
    out, px, pz = [], 0, 0
    for x, z in coords:
        ix, iz = round(x * 10), round(z * 10)
        out += [ix - px, iz - pz]
        px, pz = ix, iz
    return out


def polygons(g):
    if g.geom_type == 'Polygon':
        yield g
    elif hasattr(g, 'geoms'):
        for p in g.geoms:
            yield from polygons(p)


def lines(g):
    if g.geom_type == 'LineString':
        yield g
    elif hasattr(g, 'geoms'):
        for p in g.geoms:
            yield from lines(p)


def rings(p):
    return [pack(r.coords[:-1]) for r in [p.exterior, *p.interiors]]


def terrain(bounds):
    """Altimetria dalle tile pubbliche Terrarium (dati SRTM/EU-DEM)."""
    Z = 14
    tiles = {}

    def height(x, z):
        lon, lat = LON0 + x / KX, LAT0 - z / KZ
        n = 2 ** Z * 256
        px = (lon + 180) / 360 * n
        py = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n
        def sample(ix, iy):
            key = (ix // 256, iy // 256)
            if key not in tiles:
                url = f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{key[0]}/{key[1]}.png'
                a = np.asarray(Image.open(io.BytesIO(urllib.request.urlopen(url, timeout=60).read())).convert('RGB'), float)
                tiles[key] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
            return tiles[key][iy % 256, ix % 256]
        ix, iy = int(px), int(py)
        fx, fy = px - ix, py - iy
        return ((sample(ix, iy) * (1 - fx) + sample(ix + 1, iy) * fx) * (1 - fy) +
                (sample(ix, iy + 1) * (1 - fx) + sample(ix + 1, iy + 1) * fx) * fy)

    x0, z0, x1, z1 = bounds
    x0, z0 = math.floor(x0 / CELL) * CELL - 200, math.floor(z0 / CELL) * CELL - 200
    nx, nz = int((x1 + 200 - x0) / CELL) + 2, int((z1 + 200 - z0) / CELL) + 2
    g = np.array([[height(x0 + i * CELL, z0 + j * CELL) for i in range(nx)] for j in range(nz)])
    # leggera sfumatura per togliere il rumore del modello (tetti, alberi)
    for _ in range(2):
        p = np.pad(g, 1, mode='edge')
        g = (p[1:-1, 1:-1] * 4 + p[:-2, 1:-1] + p[2:, 1:-1] + p[1:-1, :-2] + p[1:-1, 2:]) / 8
    base = round(float(height(0, 0)), 1)
    return {'x0': x0, 'z0': z0, 'cell': CELL, 'nx': nx, 'nz': nz, 'base': base,
            'h': [int(v) for v in np.round((g - base) * 10).ravel()]}


ROADS = {  # classe OSM -> (tipo nel gioco, larghezza in metri)
    'motorway': (0, 11), 'trunk': (0, 10), 'primary': (1, 9), 'secondary': (1, 8),
    'tertiary': (2, 7), 'residential': (2, 6), 'unclassified': (2, 5.5), 'living_street': (2, 5),
    'service': (3, 3.5), 'unknown': (3, 3.5), 'pedestrian': (4, 6), 'footway': (5, 2),
    'steps': (6, 2), 'cycleway': (7, 2.5), 'path': (8, 1.6), 'track': (8, 2.8),
}


def build(raw):
    boundary = project(wkb.loads(raw['boundary']))
    inside = prep(boundary.buffer(30))

    buildings, landmarks = [], {}
    for b in raw['buildings']:
        g = project(wkb.loads(b['geometry']))
        if not inside.contains(g.representative_point()):
            continue
        name = (b['names'] or {}).get('primary') or ''
        h = b['height'] or (b['num_floors'] or 0) * 3.1
        small = b['class'] in ('hut', 'shed', 'garage', 'roof', 'service')
        if not h:
            h = 3 if small else (6 if g.area < 250 else 8)
        kind = 0
        if b['class'] in ('church', 'cathedral', 'chapel'):
            kind, h = 1, max(h, 14)
        elif b['class'] in ('industrial', 'warehouse', 'retail', 'commercial'):
            kind = 2
        elif small:
            kind = 3
        if name == 'Loggia del Lionello':
            kind, h = 4, 14
        elif name == 'Castello di Udine':
            kind = 5
        # In centro le altezze stimate dei palazzi anonimi risultano gonfiate
        # (5-8 piani dove in realtà ce ne sono 3-4): si comprimono
        c = g.centroid
        if kind == 0 and not name and h > 9 and math.hypot(c.x, c.y) < 1500:
            h = 9 + (h - 9) * 0.4
        for p in polygons(g.simplify(0.4)):
            if p.area < 8:
                continue
            if name:
                landmarks[len(buildings)] = name
            buildings.append([round(h * 10), kind, *rings(p)])

    names, index = [''], {'': 0}
    roads, rails = [], []
    for s in raw['segments']:
        g = project(wkb.loads(s['geometry'])).intersection(boundary.buffer(30))
        flags = [v for f in (s.get('road_flags') or []) for v in (f.get('values') or [])]
        if 'is_tunnel' in flags:
            continue
        name = (s['names'] or {}).get('primary') or ''
        if name not in index:
            index[name] = len(names)
            names.append(name)
        for ln in lines(g.simplify(0.4)):
            if ln.length < 1:
                continue
            if s['subtype'] == 'rail':
                rails.append(pack(ln.coords))
            elif s['subtype'] == 'road' and s['class'] in ROADS:
                t, w = ROADS[s['class']]
                roads.append([t, round(w * 10), index[name], int('is_bridge' in flags), pack(ln.coords)])

    areas = {k: [] for k in ('water', 'green', 'wood', 'field', 'paved', 'pitch', 'sand')}
    waterways, trees = [], []
    groups = {
        'green': {'park', 'grass', 'garden', 'grassland', 'meadow', 'village_green', 'recreation_ground', 'flowerbed', 'playground', 'cemetery', 'fairway', 'green'},
        'sand': {'beach', 'sand', 'beach_resort', 'bunker'},
        'wood': {'wood', 'forest', 'scrub'},
        'field': {'farmland', 'vineyard', 'orchard', 'farmyard'},
        'paved': {'pedestrian', 'parking', 'plaza'},
        'pitch': {'pitch', 'track'},
    }
    for source in ('land_use', 'land', 'water'):
        for f in raw[source]:
            g = project(wkb.loads(f['geometry']))
            c = f['class']
            if source == 'land' and c == 'tree':
                if g.geom_type == 'Point' and inside.contains(g):
                    trees.append((g.x, g.y))
                continue
            if source == 'land' and c == 'tree_row':
                for ln in lines(g.intersection(boundary)):
                    trees += [ln.interpolate(d).coords[0] for d in np.arange(0, ln.length, 8)]
                continue
            key = 'water' if source == 'water' else next((k for k, v in groups.items() if c in v), None)
            if not key:
                continue
            g = g.intersection(boundary.buffer(30))
            if source == 'water' and g.geom_type.endswith('LineString'):
                width = {'river': 14, 'canal': 4, 'stream': 3}.get(c, 1.5)
                waterways += [[round(width * 10), pack(ln.coords)] for ln in lines(g.simplify(0.6))]
                continue
            for p in polygons(g.simplify(1.0)):
                if p.area > 15:
                    areas[key].append(rings(p))

    outline = [pack(p.exterior.coords) for p in polygons(boundary.simplify(3))]
    return {
        'origin': [LON0, LAT0], 'names': names, 'buildings': buildings, 'roads': roads,
        'rails': rails, 'areas': areas, 'waterways': waterways,
        'trees': pack(trees), 'boundary': outline, 'landmarks': landmarks, 'terrain': terrain(boundary.bounds),
    }


if __name__ == '__main__':
    raw = download()
    data = build(raw)
    path = os.path.join(os.path.dirname(__file__), '..', 'data', 'udine.json')
    # si scrive a parte e poi si rinomina: un errore non lascia il file a metà
    with open(path + '.tmp', 'w', encoding='utf-8') as f:
        json.dump(data, f, separators=(',', ':'), ensure_ascii=False)
    os.replace(path + '.tmp', path)
    t = data['terrain']
    print(f"edifici {len(data['buildings'])}  strade {len(data['roads'])}  alberi {len(data['trees'])//2}  "
          f"quota {min(t['h'])/10}..{max(t['h'])/10} m  file {os.path.getsize(path)/1e6:.1f} MB")
