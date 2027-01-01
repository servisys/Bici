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
from shapely.geometry import Polygon, Point, LineString
from shapely.ops import unary_union
from shapely.strtree import STRtree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_udine as b
import strade_osm
import build_strade
from shapely.prepared import prep
import numpy as np

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
R = 1300                       # raggio della zona attorno a Piazza Libertà, metri
LATO = 400                     # celle per lato della griglia del terreno


def quota_lidar(T, C, x, z):
    def bilineare(h, nx, ny, gx, gz):
        gx, gz = max(0, min(nx - 1.001, gx)), max(0, min(ny - 1.001, gz))
        i, j = int(gx), int(gz)
        fx, fz, k = gx - i, gz - j, j * nx + i
        return (h(k) * (1 - fx) + h(k + 1) * fx) * (1 - fz) + (h(k + nx) * (1 - fx) + h(k + nx + 1) * fx) * fz
    base = bilineare(lambda k: T['h'][k] / 10, T['nx'], T['nz'], (x - T['x0']) / T['cell'], (z - T['z0']) / T['cell'])
    x1, z1 = C['x0'] + (C['nx'] - 1) * C['passo'], C['z0'] + (C['nz'] - 1) * C['passo']
    if not (C['x0'] < x < x1 and C['z0'] < z < z1):
        return base
    fine = bilineare(lambda k: -3.9 if C['q'][k] < -5 else C['q'][k], C['nx'], C['nz'], (x - C['x0']) / C['passo'], (z - C['z0']) / C['passo'])
    peso = max(0, min(x - C['x0'], x1 - x, z - C['z0'], z1 - z, 20)) / 20
    return base * (1 - peso) + fine * peso


def download():
    query = b.opener()
    x, y = R / b.KX, R / b.KZ
    bb = (b.LON0 - x, b.LAT0 - y, b.LON0 + x, b.LAT0 + y)
    out = {'buildings': query('theme=buildings/type=building/', ['names', 'height', 'num_floors', 'class', 'sources', 'geometry'], bb),
           'segments': query('theme=transportation/type=segment/', ['names', 'subtype', 'class', 'subclass', 'road_flags', 'geometry'], bb)}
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


def riassunto(conti):
    """Quanta parte delle vie ha la larghezza misurata, e di quanto sbagliava la regola per tipo."""
    tutta = sum(c[0] for c in conti)
    veri = [c for c in conti if c[4]]
    metri = sum(c[0] for c in veri)
    scarti = np.repeat([abs(c[2] - c[1]) for c in veri], [max(1, round(c[0])) for c in veri])
    assi = np.repeat([c[3] for c in veri], [max(1, round(c[0])) for c in veri])
    print(f'larghezze: misurate {metri / 1000:.1f} km su {tutta / 1000:.1f} ({100 * metri / tutta:.0f}%); '
          f'la regola per tipo sbagliava di {np.median(scarti):.1f} m in mediana, oltre 1 m sul {100 * (scarti > 1).mean():.0f}%, '
          f'oltre 2 m sul {100 * (scarti > 2).mean():.0f}%; asse dalla mezzeria vera {np.median(assi):.2f} m in mediana, '
          f'oltre 1 m sul {100 * (assi > 1).mean():.0f}%')


def build(raw):
    zone = Point(0, 0).buffer(R)
    game, polys, tree, high = lidar_heights()
    buildings, missing, finti = [], 0, 0
    piazze = unary_union([p for s in ('land_use', 'land') for f in raw[s] if f['class'] in ('pedestrian', 'plaza')
                          for p in b.polygons(b.project(wkb.loads(f['geometry'])))])
    for f in raw['buildings']:
        g = b.project(wkb.loads(f['geometry']))
        if not zone.contains(g.representative_point()):
            continue
        # in mezzo a una piazza, una sagoma vista solo dal satellite (non in OpenStreetMap) è un ombrellone,
        # un banco o un'auto scambiati per casa
        if all(x['dataset'].startswith('Microsoft') for x in f['sources']) and g.intersection(piazze).area > 0.6 * g.area:
            finti += 1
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
            satellite = all(x['dataset'].startswith('Microsoft') for x in f['sources'])
            buildings.append({'g': p, 'sat': satellite, 'h': round(h * 10), 'l': round(lidar * 10), 'k': kind, 'n': name})

    linee = []
    for s in raw['segments']:
        # galleria vera solo se copre quasi tutto il tratto: un arco o una porta (via Manin) resta strada
        galleria = sum((x['between'][1] - x['between'][0]) if x.get('between') else 1
                       for x in (s.get('road_flags') or []) if 'is_tunnel' in (x.get('values') or []))
        if s['subtype'] != 'road' or s['class'] not in strade_osm.CLASSI or galleria > 0.6:
            continue
        for ln in b.lines(b.project(wkb.loads(s['geometry'])).intersection(zone)):
            if ln.length >= 1:
                linee.append((s['class'], s.get('subclass'), (s['names'] or {}).get('primary') or '', ln))
    linee = [l for l in linee if not (l[0] in ('pedestrian', 'footway') and l[3].length < 60 and l[3].intersection(piazze).length > 0.7 * l[3].length)]
    strade = strade_osm.raddrizza(strade_osm.vie(strade_osm.archi(strade_osm.ripulisci(linee))))
    for q in strade:
        strade_osm.raccorda(q)
    # larghezze vere dal database della Regione (le stesse da cui il gioco prende le sue)
    aree = []
    for area in build_strade.MISURE['udine']:
        aree += build_strade.leggi(area, *game['origin'], prep(zone))
    superfici = [unary_union([p.buffer(0.15, join_style=2) for t, p in aree if t == tipo]).buffer(-0.15, join_style=2)
                 for tipo in (0, 2)]
    strade = strade_osm.centra(strade, *superfici)
    pezzi, conti = strade_osm.misura(strade, *superfici)
    riassunto(conti)
    # le case non stanno sulla carreggiata: si ritagliano; se ne resterebbe meno di metà è un passaggio
    carreggiata = [LineString(q['p']).buffer(q['w'] / 2 + 0.3, cap_style='flat', join_style='round')
                   for q in pezzi if strade_osm.CLASSI[q['c']][0] <= 4 and len(q['p']) > 1]
    vicine = STRtree(carreggiata)
    ritagliate = passaggi = 0
    tolte, conflitti = [], []
    with open(os.path.join(ROOT, 'data', 'prova-cielo-aperto.json'), encoding='utf-8') as f:
        aperti = [p[:2] for p in json.load(f)['punti']]
    for q in buildings:
        g = q.pop('g')
        satellite = q.pop('sat')
        sopra = [carreggiata[i] for i in vicine.query(g, predicate='intersects')]
        if sopra:
            resto = g.difference(unary_union(sopra))
            # regola di Matteo: una casa sulla carreggiata che OpenStreetMap non ha (sagoma vista solo dal
            # satellite) non esiste. Se invece OpenStreetMap la conferma è un conflitto fra dati: si segnala
            if resto.area < 0.7 * g.area:
                c = g.representative_point()
                aperto = any(abs(c.x - x) < 3 and abs(c.y - z) < 3 for x, z in aperti)
                if satellite or aperto and g.area < 60:
                    tolte.append([round(c.x, 1), round(c.y, 1)])
                    q['pezzi'] = []
                    continue
                if aperto:                    # casa vera: si ferma al bordo della via
                    ritagliate += 1
                    q['pezzi'] = [p for p in b.polygons(resto.simplify(0.3)) if p.area >= 10 and p.is_valid]
                    continue
                conflitti.append([round(c.x), round(c.y), round(g.area), round(100 * (1 - resto.area / g.area))])
            if resto.area > 0.55 * g.area:
                ritagliate += resto.area < g.area - 1
                g = resto
            else:
                passaggi += 1
        q['pezzi'] = [p for p in b.polygons(g.simplify(0.3)) if p.area >= 10 and p.is_valid]
    case = []
    for q in buildings:
        for p in q.pop('pezzi'):
            d, inner, slopes = roof(p, p.area, q['k'])
            rise = 0 if inner is None else min(3.0, d * 0.48)
            case.append({**q, 'r': [ring(r) for r in [p.exterior, *p.interiors]], 't': triangles(slopes, inner, rise), 's': round(rise * 10)})

    # terreno LiDAR: la griglia di 25 m del gioco e quella di 5 m sul colle, poi spianato sotto le strade
    T = game['terrain']
    with open(os.path.join(ROOT, 'js', 'colle-udine.js'), encoding='utf-8') as f:
        testo = f.read()
    colle = json.loads(testo[testo.index('{'):testo.rindex('}') + 1])
    passo = 2 * R / LATO
    griglia = np.array([[quota_lidar(T, colle, -R + i * passo, -R + j * passo) for i in range(LATO + 1)] for j in range(LATO + 1)])
    def quota(x, z):
        gx, gz = min(max((x + R) / passo, 0), LATO - 0.001), min(max((z + R) / passo, 0), LATO - 0.001)
        i, j = int(gx), int(gz)
        fx, fz = gx - i, gz - j
        return float((griglia[j, i] * (1 - fx) + griglia[j, i + 1] * fx) * (1 - fz) + (griglia[j + 1, i] * (1 - fx) + griglia[j + 1, i + 1] * fx) * fz)
    strade_osm.profili(strade, quota)
    piana = strade_osm.spiana(griglia, -R, passo, strade)
    gradini = [l[3] for l in linee if l[0] == 'steps']
    pedane = [ring(p.exterior) for p in b.polygons(piazze) if p.area > 300 and strade_osm.rialzata(p, gradini)]
    print(f'sagome finte tolte dalle piazze {finti}, piazze rialzate {len(pedane)}')
    roads = [[strade_osm.CLASSI[q['c']][0], round(q['w'] * 10), q['n'],
              [v for x, z in q['p'] for v in (round(x * 10), round(z * 10))]] for q in pezzi if len(q['p']) > 1]
    print(f'case ritagliate {ritagliate}, attraversate da un passaggio {passaggi}')
    with open(os.path.join(ROOT, 'data', 'prova-tolte.json'), 'w', encoding='utf-8') as f:
        json.dump({'nota': 'case tolte perché stanno sulla carreggiata e OpenStreetMap non le ha (x, z di un punto interno): non devono tornare', 'punti': tolte}, f, separators=(',', ':'), ensure_ascii=False)
    print(f'case solo satellite tolte dalla carreggiata {len(tolte)}; in conflitto con OpenStreetMap {len(conflitti)}: {conflitti}')
    buildings = case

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

    print(f'edifici {len(buildings)} (senza altezza {missing}, con confronto LiDAR {sum(1 for q in buildings if q["l"])}) '
          f'strade {len(roads)} alberi {len(trees)}')
    return {'r': R, 'buildings': buildings, 'roads': roads, 'areas': areas, 'water': water,
            'trees': [round(v * 10) for p in trees for v in p], 'pedane': pedane, 'quote': [int(v) for v in np.round(piana * 10).ravel()]}


def ring_line(ln):
    return [v for x, z in ln.coords for v in (round(x * 10), round(z * 10))]


if __name__ == '__main__':
    import pickle
    cache = os.environ.get('CACHE_OSM')
    if cache and os.path.exists(cache):
        with open(cache, 'rb') as f:
            raw = pickle.load(f)
    else:
        raw = download()
        if cache:
            with open(cache, 'wb') as f:
                pickle.dump(raw, f)
    data = build(raw)
    path = os.path.join(ROOT, 'data', 'prova-osm.json')
    with open(path + '.tmp', 'w', encoding='utf-8') as f:
        json.dump(data, f, separators=(',', ':'), ensure_ascii=False)
    os.replace(path + '.tmp', path)
    print(f'{os.path.getsize(path) / 1e6:.1f} MB')
