#!/usr/bin/env python3
"""Aggiunge l'isola di Barbana a data/grado.json senza rigenerarlo: il riquadro
si allarga a nord e a est sulla laguna e le cose nuove vanno in coda, così gli
indici degli edifici usati da js/ non cambiano. Dopo un build_luogo.py grado va
rieseguito (e poi build_aree.py).

Uso:  python tools/add_barbana.py [cache.pkl]
"""
import json, math, os, pickle, random, sys
from shapely import wkb
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union
from shapely.prepared import prep
import build_udine as U

ORIGINE = (13.39500, 45.67850)
BBOX = (13.3640, 45.6680, 13.4345, 45.7110)
ISOLA = 'Isola di Barbana'
MARE = -6                      # quota del mare nel terreno (dm sulla base 0,6 m)


def scarica(cache):
    if cache and os.path.exists(cache):
        return pickle.load(open(cache, 'rb'))
    q, bb = U.opener(), (13.40, 45.688, 13.44, 45.715)
    out = {'buildings': q('theme=buildings/type=building/', ['names', 'height', 'num_floors', 'class', 'geometry'], bb),
           'segments': q('theme=transportation/type=segment/', ['names', 'subtype', 'class', 'geometry'], bb),
           'land': q('theme=base/type=land/', ['names', 'subtype', 'class', 'geometry'], bb)}
    if cache:
        pickle.dump(out, open(cache, 'wb'))
    return out


def main(cache):
    U.LON0, U.LAT0 = ORIGINE
    U.KX = 111320 * math.cos(math.radians(U.LAT0))
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'grado.json')
    data = json.load(open(path, encoding='utf-8'))
    if data['bbox'][3] >= BBOX[3]:
        sys.exit('Barbana c’è già')
    raw = scarica(cache)
    geo = lambda r: U.project(wkb.loads(r['geometry']))
    vecchio, nuovo = U.project(box(*data['bbox'])), U.project(box(*BBOX))

    terre = [(r, geo(r)) for r in raw['land']]
    isola = next(g for r, g in terre if ((r.get('names') or {}).get('primary')) == ISOLA)
    isolotti = [g for r, g in terre if r.get('class') == 'islet' and g is not isola and g.area < 4e5]
    barene = [g for r, g in terre if r.get('class') == 'wetland' and g.geom_type == 'Polygon' and g.area < 3e5]
    emerse = unary_union([isola, *isolotti, *barene]).buffer(0)

    # ----- il terreno: la griglia si allarga, il resto è mare
    T = data['terrain']
    c = T['cell']
    x0, z0 = T['x0'], math.floor((nuovo.bounds[1] - 200) / c) * c
    nx = int((nuovo.bounds[2] + 200 - x0) / c) + 2
    nz = T['nz'] + round((T['z0'] - z0) / c)
    su = nz - T['nz']
    cuore = prep(isola.buffer(-8))
    h = []
    for j in range(nz):
        for i in range(nx):
            x, z = x0 + i * c, z0 + j * c
            if i < T['nx'] and j >= su:
                v = T['h'][(j - su) * T['nx'] + i]
            else:
                v = MARE
            if cuore.contains(Point(x, z)):
                v = 4                       # l'isola: un metro sul mare
            h.append(v)
    T.update(z0=z0, nx=nx, nz=nz, h=h)

    # ----- acqua, isolotti, barene, verde e piazzale
    aree = data['areas']
    for p in U.polygons(nuovo.difference(vecchio).difference(emerse).simplify(1.0)):
        aree['water'].append(U.rings(p))
    for p in U.polygons(unary_union(barene).difference(isola).difference(vecchio).simplify(1.0)):
        if p.area > 15:
            aree['field'].append(U.rings(p))
    for g in [isola, *isolotti]:
        for p in U.polygons(g.difference(vecchio).simplify(0.8)):
            if p.area > 15:
                aree['green'].append(U.rings(p))

    # ----- edifici dell'isola
    dentro = prep(isola.buffer(12))
    nomi = data['landmarks']
    forme, chiesa = [], None
    for b in raw['buildings']:
        g = geo(b)
        if not dentro.contains(g.representative_point()) or g.area < 12 or b['class'] == 'roof':
            continue
        forme.append(g)
        h_ = b['height'] or (3 if b['class'] == 'hut' else 8)
        kind = 1 if b['class'] in ('church', 'chapel') else 0
        name = (b['names'] or {}).get('primary') or ''
        if h_ >= 30:
            name, kind = 'Campanile di Barbana', 1
        if b['class'] == 'church':
            chiesa = g
        for p in U.polygons(g.simplify(0.4)):
            if name:
                nomi[str(len(data['buildings']))] = name
            data['buildings'].append([round(h_ * 10), kind, *U.rings(p)])
    davanti = LineString([(2151, -2732), (2127, -2714)]).buffer(9)       # il sagrato davanti alla facciata
    piazzale = unary_union([chiesa.buffer(14), davanti]).intersection(isola.buffer(-6)).difference(unary_union(forme))
    for p in U.polygons(piazzale.simplify(1.0)):
        aree['paved'].append(U.rings(p))

    # ----- vialetti e pontili
    data['names'].append(ISOLA)
    nome = len(data['names']) - 1
    vie = []
    for s in raw['segments']:
        g = geo(s)
        if s['class'] != 'footway' or not prep(isola.buffer(40)).intersects(g):
            continue
        for ln in U.lines(g.intersection(isola.buffer(-1)).simplify(0.4)):
            if ln.length > 2:
                vie.append(ln)
                data['roads'].append([5, 25, nome, 0, U.pack(ln.coords)])

    # ----- alberi: l'isola è un bosco, tranne attorno a chiesa, case e vialetti
    random.seed(582)
    libero = prep(unary_union([piazzale, *[f.buffer(4) for f in forme], *[v.buffer(3) for v in vie]]))
    # a est del convento c'è il grande prato
    E, S = (0.802, -0.597), (0.597, 0.802)
    prato = Polygon([(2150.85 + E[0] * u + S[0] * v, -2732.45 + E[1] * u + S[1] * v) for u, v in
                     [(80, 12), (170, -5), (180, 60), (125, 115), (74, 82), (80, 40)]]).intersection(isola.buffer(-7)).difference(unary_union(forme).buffer(3))
    for p in U.polygons(prato.simplify(1.0)):
        aree['field'].append(U.rings(p))
    bosco = isola.buffer(-5).difference(prato)
    x, z, alberi = 0, 0, []
    for k in range(0, len(data['trees']), 2):
        x, z = x + data['trees'][k], z + data['trees'][k + 1]
        alberi.append((x / 10, z / 10))
    ax, az, bx, bz = bosco.bounds
    for j in range(int((bz - az) / 9) + 1):
        for i in range(int((bx - ax) / 9) + 1):
            q = Point(ax + i * 9 + random.uniform(-2.5, 2.5), az + j * 9 + random.uniform(-2.5, 2.5))
            if bosco.contains(q) and not libero.intersects(q):
                alberi.append((q.x, q.y))
    data['trees'] = U.pack(alberi)

    data['boundary'] = [U.pack(p.exterior.coords) for p in U.polygons(nuovo.simplify(3))]
    data['bbox'] = list(BBOX)
    with open(path + '.tmp', 'w', encoding='utf-8') as f:
        json.dump(data, f, separators=(',', ':'), ensure_ascii=False)
    os.replace(path + '.tmp', path)
    print('edifici', len(data['buildings']), 'alberi', len(alberi), 'vie', len(vie), 'chiesa', [round(v) for v in chiesa.bounds],
          'campanile', [k for k, v in nomi.items() if 'Barbana' in v], os.path.getsize(path) / 1e6, 'MB')
    print('chiesa', [(round(x, 1), round(z, 1)) for x, z in chiesa.simplify(0.4).exterior.coords])


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else None)
