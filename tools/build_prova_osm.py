#!/usr/bin/env python3
"""Zona di prova «solo OpenStreetMap e Overture» (prova-osm.html): centro storico di Udine.

Edifici, strade, acqua, verde e alberi vengono solo da Overture Maps (OpenStreetMap);
l'unica cosa presa dal gioco è il terreno LiDAR. Le altezze LiDAR degli stessi edifici si
salvano a parte, solo per il pulsante di confronto.

Uso:  pip install pyarrow shapely numpy pillow
      python tools/build_prova_osm.py
"""
import json, math, os, re, sys
from shapely import wkb, constrained_delaunay_triangles
from shapely.geometry import Polygon, Point, box
from shapely.strtree import STRtree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_udine as b

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
R = 1300                       # raggio della zona attorno a Piazza Libertà, metri
AREA = 'theme=divisions/type=division_area/'


def download():
    query = b.opener()
    x, y = R / b.KX, R / b.KZ
    bb = (b.LON0 - x, b.LAT0 - y, b.LON0 + x, b.LAT0 + y)
    out = {'buildings': query('theme=buildings/type=building/', ['names', 'height', 'num_floors', 'class', 'geometry'], bb),
           'segments': query('theme=transportation/type=segment/', ['names', 'subtype', 'class', 'road_flags', 'geometry'], bb)}
    for key in ('water', 'land_use', 'land'):
        out[key] = query(f'theme=base/type={key}/', ['subtype', 'class', 'geometry'], bb)
    return out


def ring(r):
    """Anello in decimetri, coordinate assolute."""
    return [v for x, z in r.coords[:-1] for v in (round(x * 10), round(z * 10))]


def roof(p, area, kind):
    """Tetto a padiglione: falde dal bordo a un anello rientrato, cima piana."""
    if area < 12 or (kind == 2 and area > 600):
        return 0.0, None, p
    d = 4.0
    while d > 0.6:
        inner = p.buffer(-d, join_style='mitre', mitre_limit=2)
        if not inner.is_empty and inner.area > area * 0.02:
            break
        d *= 0.75
    else:
        return 0.0, None, p
    return d, inner, p.difference(inner)


def triangles(geom, inner, rise):
    """Triangoli [x, y, z]*3 in decimetri; y = salita del tetto sopra la gronda."""
    out = []
    top = None if inner is None else inner.boundary
    for part, flat in [(geom, False)] + ([] if inner is None else [(inner, True)]):
        for poly in b.polygons(part):
            for t in constrained_delaunay_triangles(poly).geoms:
                for x, z in list(t.exterior.coords)[:3]:
                    high = flat or (top is not None and top.distance(Point(x, z)) < 0.05)
                    out += [round(x * 10), round(rise * 10) if high else 0, round(z * 10)]
    return out


def lidar_heights():
    """Altezze LiDAR del gioco, per riconoscere lo stesso edificio."""
    with open(os.path.join(ROOT, 'data', 'udine.json'), encoding='utf-8') as f:
        data = json.load(f)
    def points(p):
        x = z = 0
        out = []
        for i in range(0, len(p), 2):
            x += p[i]; z += p[i + 1]
            out.append((x / 10, z / 10))
        return out
    polys = [Polygon(points(q[2])) for q in data['buildings']]
    return data, polys, STRtree(polys), [q[0] / 10 for q in data['buildings']]


def build(raw):
    zone = Point(0, 0).buffer(R)
    game, polys, tree, high = lidar_heights()
    buildings, missing = [], 0
    for f in raw['buildings']:
        g = b.project(wkb.loads(f['geometry']))
        if not zone.contains(g.representative_point()):
            continue
        h = f['height'] or (f['num_floors'] or 0) * 3.1
        missing += not h
        cls = f['class'] or ''
        name = (f['names'] or {}).get('primary') or ''
        kind = 1 if cls in ('church', 'cathedral', 'chapel') else 2 if cls in ('industrial', 'warehouse', 'retail', 'commercial') \
            else 3 if cls in ('hut', 'shed', 'garage', 'roof', 'service') else 0
        h = h or (3 if kind == 3 else 7)
        for p in b.polygons(g.simplify(0.4)):
            if p.area < 8 or not p.is_valid:
                continue
            q = p.representative_point()
            lidar = next((high[i] for i in tree.query(q) if polys[i].contains(q) and abs(polys[i].area - p.area) < 0.35 * p.area), 0)
            d, inner, slopes = roof(p, p.area, kind)
            rise = 0 if inner is None else min(3.0, d * 0.48)
            buildings.append({'h': round(h * 10), 'l': round(lidar * 10), 'k': kind, 'n': name,
                              'r': [ring(r) for r in [p.exterior, *p.interiors]],
                              't': triangles(slopes, inner, rise), 's': round(rise * 10)})

    roads = []
    for s in raw['segments']:
        flags = [v for x in (s.get('road_flags') or []) for v in (x.get('values') or [])]
        if s['subtype'] != 'road' or s['class'] not in b.ROADS or 'is_tunnel' in flags:
            continue
        t, w = b.ROADS[s['class']]
        for ln in b.lines(b.project(wkb.loads(s['geometry'])).intersection(zone).simplify(0.3)):
            if ln.length >= 1:
                roads.append([t, round(w * 10), (s['names'] or {}).get('primary') or '', ring_line(ln)])

    areas, water, trees = {k: [] for k in ('water', 'green', 'paved', 'pitch')}, [], []
    groups = {'green': {'park', 'grass', 'garden', 'grassland', 'meadow', 'village_green', 'recreation_ground', 'flowerbed', 'playground', 'cemetery', 'green', 'wood', 'forest', 'scrub'},
              'paved': {'pedestrian', 'parking', 'plaza'}, 'pitch': {'pitch', 'track'}}
    for source in ('land_use', 'land', 'water'):
        for f in raw[source]:
            g = b.project(wkb.loads(f['geometry']))
            c = f['class']
            if source == 'land' and c == 'tree':
                if g.geom_type == 'Point' and zone.contains(g):
                    trees.append((g.x, g.y))
                continue
            if source == 'land' and c == 'tree_row':
                for ln in b.lines(g.intersection(zone)):
                    d = 0
                    while d < ln.length:
                        trees.append(ln.interpolate(d).coords[0]); d += 8
                continue
            key = 'water' if source == 'water' else next((k for k, v in groups.items() if c in v), None)
            if not key:
                continue
            g = g.intersection(zone)
            if source == 'water' and g.geom_type.endswith('LineString'):
                width = {'river': 12, 'canal': 3.5, 'stream': 2.5}.get(c, 1.2)
                water += [[round(width * 10), ring_line(ln)] for ln in b.lines(g)]
                continue
            for p in b.polygons(g.simplify(0.8)):
                if p.area > 15:
                    areas[key].append([ring(r) for r in [p.exterior, *p.interiors]])

    ground = {k: game['terrain'][k] for k in ('x0', 'z0', 'cell', 'nx', 'nz', 'h')}
    # del terreno basta il riquadro della zona
    c, x0, z0 = ground['cell'], ground['x0'], ground['z0']
    i0, j0 = int((-R - 200 - x0) // c), int((-R - 200 - z0) // c)
    n = int((2 * R + 400) // c) + 2
    ground = {'x0': x0 + i0 * c, 'z0': z0 + j0 * c, 'cell': c, 'nx': n, 'nz': n,
              'h': [game['terrain']['h'][(j0 + j) * game['terrain']['nx'] + i0 + i] for j in range(n) for i in range(n)]}
    print(f'edifici {len(buildings)} (senza altezza {missing}, con confronto LiDAR {sum(1 for q in buildings if q["l"])}) '
          f'strade {len(roads)} alberi {len(trees)}')
    return {'r': R, 'buildings': buildings, 'roads': roads, 'areas': areas, 'water': water,
            'trees': [round(v * 10) for p in trees for v in p], 'ground': ground}


def ring_line(ln):
    return [v for x, z in ln.coords for v in (round(x * 10), round(z * 10))]


if __name__ == '__main__':
    data = build(download())
    path = os.path.join(ROOT, 'data', 'prova-osm.json')
    with open(path + '.tmp', 'w', encoding='utf-8') as f:
        json.dump(data, f, separators=(',', ':'), ensure_ascii=False)
    os.replace(path + '.tmp', path)
    print(f'{os.path.getsize(path) / 1e6:.1f} MB')
