#!/usr/bin/env python3
"""Larghezze vere delle vie dal database topografico della Regione FVG (IODL 2.0).

Legge data/misure/strade-<area>/strade-<area>.geojson.gz e scrive data/strade-<luogo>.json:
  aree      [tipo, anello, buchi...] da disegnare a terra (0 carreggiata, 1 sosta, 2 pedoni, 3 bici, 4 vialetti privati)
  larghezze {indice della strada nel json del luogo: larghezza della carreggiata in decimetri}
  spinte    [edificio, anello, vertice, dx, dz] vertici delle sagome che finivano sulla carreggiata vera

Uso:  pip install shapely
      python tools/build_strade.py udine trieste ...
"""
import gzip, json, math, os, statistics, sys
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import nearest_points, unary_union
from shapely.prepared import prep
from shapely.strtree import STRtree
from build_udine import pack

QUI = os.path.join(os.path.dirname(__file__), '..', 'data')
# la Costiera sta a cavallo di due comuni
# (a Udine il DBTsped completa la fascia appena fuori dal Comune, dove il gioco ha ancora un po' di strade)
MISURE = {'costiera': ['duino', 'trieste'], 'udine': ['udine', 'udine-dbtsped']}
SOSTA = ('parcheggio', 'sosta laterale', 'pertinenza')


def apri(a):
    out, x, z = [], 0, 0
    for i in range(0, len(a), 2):
        x += a[i]; z += a[i + 1]
        out.append((x / 10, z / 10))
    return out


def leggi(area, lon0, lat0, riquadro):
    forra = area == 'cividale'                  # sul Natisone il ponte non va dipinto in fondo alla forra
    kx, kz = 111320 * math.cos(math.radians(lat0)), 111132
    with gzip.open(os.path.join(QUI, 'misure', f'strade-{area}', f'strade-{area}.geojson.gz'), 'rt') as f:
        for el in json.load(f)['features']:
            p, g = el['properties'], el['geometry']
            zona, sede = p['z'], p.get('s', '')
            if p.get('l') == 'in sottopasso' or sede == 'in galleria':
                continue                                  # sotto terra: li disegna js/piani.js
            if forra and 'ponte' in sede:
                continue
            if zona.startswith('pertinenza - '):
                tipo = 4                                  # vialetti privati (DBTsped): sempre asfalto
            elif p['t'] == 'veicolare':
                tipo = 1 if any(s in zona for s in SOSTA) else 0
            elif p['t'] == 'pedonale':
                if 'passerella' in sede or 'gradinate' in zona or 'porticato' in zona:
                    continue
                tipo = 2
            else:
                tipo = 3
            for poli in [g['coordinates']] if g['type'] == 'Polygon' else g['coordinates']:
                anelli = [[((lo - lon0) * kx, (lat0 - la) * kz) for lo, la in r[:-1]] for r in poli]
                poligono = Polygon(anelli[0], [r for r in anelli[1:] if len(r) > 2]).buffer(0)
                if poligono.area > 0.5 and riquadro.intersects(poligono):
                    yield tipo, poligono


def main(luogo):
    citta = json.load(open(os.path.join(QUI, f'{luogo}.json')))
    T = citta['terrain']
    riquadro = box(T['x0'], T['z0'], T['x0'] + T['nx'] * T['cell'], T['z0'] + T['nz'] * T['cell'])
    aree = []
    for area in MISURE.get(luogo, [luogo]):
        zona = riquadro
        if area == 'udine-dbtsped':           # solo vicino al confine: più in là il gioco non ha strade
            zona = unary_union([Polygon(apri(a)).buffer(60) for a in citta['boundary']])
            zona = zona.difference(unary_union([Polygon(apri(a)).buffer(-60) for a in citta['boundary']]))
        aree += leggi(area, *citta['origin'], prep(zona))
    # le fessure di pochi centimetri fra un poligono e l'altro si chiudono
    carreggiata = unary_union([p.buffer(0.15, join_style=2) for t, p in aree if t == 0]).buffer(-0.15, join_style=2)
    pezzi = list(getattr(carreggiata, 'geoms', [carreggiata]))
    albero = STRtree(pezzi)

    larghezze = {}
    for i, (tipo, _, _, ponte, pts) in enumerate(citta['roads']):
        if tipo > 3 or ponte:
            continue
        linea = LineString(apri(pts))
        misure, campioni, s = [], 0, min(3.0, linea.length / 2)
        while s < linea.length:
            a, b, c = linea.interpolate(s - 1), linea.interpolate(s + 1), linea.interpolate(s)
            s += 4
            d = math.hypot(b.x - a.x, b.y - a.y)
            if not d:
                continue
            campioni += 1
            nx, nz = -(b.y - a.y) / d, (b.x - a.x) / d
            traverso = LineString([(c.x - nx * 15, c.y - nz * 15), (c.x + nx * 15, c.y + nz * 15)])
            tratti = []
            for k in albero.query(traverso):
                x = traverso.intersection(pezzi[k])
                tratti += [g for g in getattr(x, 'geoms', [x]) if g.geom_type == 'LineString' and g.length > 0]
            if not tratti:
                continue
            vicino = min(tratti, key=c.distance)
            if c.distance(vicino) < 3 and vicino.length < 22:        # oltre: è una piazza o un incrocio
                misure.append(vicino.length)
        if len(misure) >= max(1, campioni * 0.5):
            w = statistics.median(misure)
            if w >= 2.2:
                larghezze[i] = round(min(w, 18) * 10)

    largo = carreggiata.buffer(0.4, join_style=2)
    dentro, bordo = prep(largo), largo.boundary
    parti = [LineString(c) for g in getattr(bordo, 'geoms', [bordo]) for c in zip(g.coords, g.coords[1:])]
    bordi = STRtree(parti)
    spinte = []
    for k, (_, _, *anelli) in enumerate(citta['buildings']):
        for n, anello in enumerate(anelli):
            for v, (x, z) in enumerate(apri(anello)):
                p = Point(x, z)
                if not dentro.contains(p):
                    continue
                q = nearest_points(p, parti[bordi.nearest(p)])[1]
                if p.distance(q) <= 2.5:
                    spinte.append([k, n, v, round((q.x - x) * 10), round((q.y - z) * 10)])

    fuori = []
    for tipo, p in aree:
        p = p.simplify(0.25)
        for q in getattr(p, 'geoms', [p]):
            if q.area > 1:
                fuori.append([tipo, *[pack(r.coords[:-1]) for r in [q.exterior, *q.interiors]]])
    with open(os.path.join(QUI, f'strade-{luogo}.json'), 'w') as f:
        json.dump({'fonte': 'Regione Autonoma Friuli Venezia Giulia, DBTfvg - IODL 2.0',
                   'aree': fuori, 'larghezze': larghezze, 'spinte': spinte}, f, separators=(',', ':'))
    print(luogo, len(fuori), 'aree,', len(larghezze), 'vie misurate su', sum(r[0] <= 3 for r in citta['roads']), '-', len(spinte), 'vertici spostati', flush=True)


if __name__ == '__main__':
    for luogo in sys.argv[1:] or ['udine']:
        main(luogo)
