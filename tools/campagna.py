"""La campagna fra una città e l'altra, per la base nuova: campi, vigne, boschi, alberi ed edifici
da Overture (OpenStreetMap), a tasselli di 1 km in data/campagna/. Le coordinate sono metri da Udine
(x a est, z a sud). Gli edifici che le città hanno già nei loro tasselli si saltano. Gli alberi di
boschi e filari sono una STIMA: la sagoma è vera, il posto di ogni pianta no.

    python tools/campagna.py            # rifà i riquadri elencati in RIQUADRI
"""
import glob, json, math, os, pathlib, random, sys
sys.path.insert(0, os.path.dirname(__file__))
from shapely import wkb
from shapely.geometry import Polygon, box
from shapely.ops import transform
from shapely.strtree import STRtree
import build_udine as b

RADICE = pathlib.Path(__file__).resolve().parent.parent
RIQUADRI = [(13.205, 45.970, 13.295, 46.040),          # fra Udine e Lauzacco
            (13.205, 45.890, 13.350, 45.970)]          # fra Lauzacco e Palmanova
LON0, LAT0 = 13.23545, 46.0631
KX, KZ = 111320 * math.cos(math.radians(LAT0)), 111132
LATO = 1000
# 0 campo, 1 vigna e frutteto, 2 prato, 3 bosco, 4 piazzale
SUOLI = {'farmland': 0, 'vineyard': 1, 'orchard': 1, 'meadow': 2, 'grassland': 2, 'grass': 2,
         'forest': 3, 'wood': 3, 'scrub': 3, 'industrial': 4, 'commercial': 4, 'farmyard': 4}


def metri(g):
    return transform(lambda x, y: ((x - LON0) * KX, (LAT0 - y) * KZ), g)


def delle_citta():
    """I centri degli edifici che stanno già nei tasselli delle città."""
    posti = set()
    with open(RADICE / 'data/lauzacco.json', encoding='utf-8') as f:
        origini = {'udine': (LON0, LAT0), 'lauzacco': tuple(json.load(f)['origin'])}
    with open(RADICE / 'data/palmanova.json', encoding='utf-8') as f:
        origini['palmanova'] = tuple(json.load(f)['origin'])
    for citta, (lon, lat) in origini.items():
        kx = 111320 * math.cos(math.radians(lat))
        for nome in glob.glob(str(RADICE / f'data/prova-{citta}/*_*.json')):
            for e in json.load(open(nome)).get('buildings', []):
                r = e['r'][0]
                x, z = sum(r[0::2]) / len(r) * 2 / 10, sum(r[1::2]) / len(r) * 2 / 10
                gx, gz = (x / kx + lon - LON0) * KX, (LAT0 - (lat - z / KZ)) * KZ
                posti.add((round(gx / 12), round(gz / 12)))
    return posti


def main():
    query = b.opener()
    tasselli = {}
    gia = delle_citta()
    caso = random.Random(7)
    tassello = lambda i, j: tasselli.setdefault((i, j), {'s': [], 'a': [], 'e': []})
    for bb in RIQUADRI:
        suoli = []
        alberi = []
        for percorso in ('theme=base/type=land_use/', 'theme=base/type=land/'):
            for r in query(percorso, ['subtype', 'class', 'geometry'], bb):
                g = metri(wkb.loads(r['geometry']))
                if r['class'] == 'tree' and g.geom_type == 'Point':
                    alberi.append((g.x, g.y))
                elif r['class'] == 'tree_row' and g.geom_type == 'LineString':
                    for k in range(int(g.length // 8) + 1):
                        p = g.interpolate(k * 8)
                        alberi.append((p.x, p.y))
                elif r['class'] in SUOLI and g.geom_type in ('Polygon', 'MultiPolygon'):
                    suoli.append((SUOLI[r['class']], g.buffer(0).simplify(2)))
        edifici = [metri(wkb.loads(r['geometry'])) for r in query('theme=buildings/type=building/', ['geometry'], bb)]
        case_ = STRtree(edifici)
        for tipo, g in sorted(suoli, key=lambda s: s[0]):
            x0, z0, x1, z1 = g.bounds
            for i in range(math.floor(x0 / LATO), math.floor(x1 / LATO) + 1):
                for j in range(math.floor(z0 / LATO), math.floor(z1 / LATO) + 1):
                    taglio = g.intersection(box(i * LATO, j * LATO, (i + 1) * LATO, (j + 1) * LATO))
                    for p in getattr(taglio, 'geoms', [taglio]):
                        if p.geom_type == 'Polygon' and p.area > 40:
                            anelli = [[round(v - (i if k == 0 else j) * LATO) for c in r.coords[:-1] for k, v in enumerate(c)]
                                      for r in [p.exterior, *p.interiors]]
                            tassello(i, j)['s'].append([tipo, anelli])
            if tipo == 3:                                   # il bosco: una pianta ogni 14 m circa
                z = z0
                while z < z1:
                    x = x0
                    while x < x1:
                        px, pz = x + caso.uniform(-5, 5), z + caso.uniform(-5, 5)
                        if g.intersects(box(px - 1, pz - 1, px + 1, pz + 1)):
                            alberi.append((px, pz))
                        x += 14
                    z += 14
        for x, z in alberi:
            if len(case_.query(box(x - 2, z - 2, x + 2, z + 2))):
                continue
            i, j = math.floor(x / LATO), math.floor(z / LATO)
            tassello(i, j)['a'] += [round(x - i * LATO), round(z - j * LATO)]
        for g in edifici:
            c = g.centroid
            if any((round(c.x / 12) + u, round(c.y / 12) + v) in gia for u in (-1, 0, 1) for v in (-1, 0, 1)) or g.area < 20:
                continue
            r = list(g.minimum_rotated_rectangle.exterior.coords)[:3]
            largo, fondo = math.dist(r[0], r[1]), math.dist(r[1], r[2])
            giro = math.atan2(r[1][1] - r[0][1], r[1][0] - r[0][0])
            i, j = math.floor(c.x / LATO), math.floor(c.y / LATO)
            # x, z, larghezza, profondità (decimetri), giro (gradi)
            tassello(i, j)['e'] += [round((c.x - i * LATO) * 10), round((c.y - j * LATO) * 10),
                                    round(largo * 10), round(fondo * 10), round(math.degrees(giro))]
    cartella = RADICE / 'data/campagna'
    cartella.mkdir(exist_ok=True)
    for (i, j), d in tasselli.items():
        (cartella / f'{i}_{j}.json').write_text(json.dumps(d, separators=(',', ':')))
    (cartella / 'indice.json').write_text(json.dumps({'lato': LATO, 'tasselli': sorted(f'{i}_{j}' for i, j in tasselli)}))
    print(len(tasselli), 'tasselli', sum(p.stat().st_size for p in cartella.glob('*.json')) // 1000, 'kB')


if __name__ == '__main__':
    main()
