"""La campagna fra una città e l'altra, per la base nuova: campi, vigne, boschi, alberi ed edifici
da Overture (OpenStreetMap), a tasselli di 1 km in data/campagna/. Le coordinate sono metri da Udine
(x a est, z a sud). Gli edifici che le città hanno già nei loro tasselli si saltano. Gli alberi di
boschi e filari sono una STIMA: la sagoma è vera, il posto di ogni pianta no.

    python tools/campagna.py [gruppo]   # rifà i tragitti di TRAGITTI fino a quel gruppo (tutti)
"""
import glob, json, math, os, pathlib, random, sys
sys.path.insert(0, os.path.dirname(__file__))
from shapely import wkb
from shapely.geometry import LineString, Polygon, box
from shapely import prepared
from shapely.ops import unary_union
from shapely.ops import transform
from shapely.strtree import STRtree
import build_udine as b

RADICE = pathlib.Path(__file__).resolve().parent.parent
# i tragitti fra città vicine (punti di passaggio lon, lat): si tiene la campagna entro LARGO metri
TRAGITTI = {
    1: [  # Udine, Lauzacco, Palmanova; Cividale; Gemona
        [(13.23545, 46.0631), (13.28130, 45.9778), (13.31000, 45.9054)],
        [(13.23545, 46.0631), (13.43090, 46.0934)],
        [(13.23545, 46.0631), (13.2150, 46.1600), (13.1900, 46.2100), (13.13900, 46.2770)]],
    2: [  # Aquileia e Grado; Gorizia; Talmassons e Lignano
        [(13.31000, 45.9054), (13.36900, 45.7697), (13.39500, 45.6785)],
        [(13.31000, 45.9054), (13.4900, 45.9200), (13.62300, 45.9440)],
        [(13.23545, 46.0631), (13.11600, 45.9294), (13.0000, 45.7800), (13.13500, 45.6800)]],
    3: [  # Codroipo e Pordenone; Tolmezzo e Tarvisio; Trieste
        [(13.23545, 46.0631), (12.9800, 45.9620), (12.66050, 45.9560)],
        [(13.13900, 46.2770), (13.01900, 46.4000)],
        [(13.13900, 46.2770), (13.3000, 46.4000), (13.4400, 46.5050), (13.58200, 46.5050)],
        [(13.62300, 45.9440), (13.5300, 45.8050), (13.71250, 45.7030), (13.76850, 45.6505)]],
}
LARGO = 3500
LON0, LAT0 = 13.23545, 46.0631
KX, KZ = 111320 * math.cos(math.radians(LAT0)), 111132
LATO = 1000
# 0 campo, 1 vigna e frutteto, 2 prato, 3 bosco, 4 piazzale
SUOLI = {'farmland': 0, 'vineyard': 1, 'orchard': 1, 'meadow': 2, 'grassland': 2, 'grass': 2,
         'forest': 3, 'wood': 3, 'scrub': 3, 'industrial': 4, 'commercial': 4, 'farmyard': 4}


def metri(g):
    return transform(lambda x, y: ((x - LON0) * KX, (LAT0 - y) * KZ), g)


def delle_citta():
    """Centri e sagome degli edifici che stanno già nei tasselli delle città."""
    posti, sagome = set(), []
    for cartella in sorted((RADICE / 'data').glob('prova-*/')):
        citta = cartella.name[len('prova-'):]
        if citta == 'udine':
            lon, lat = LON0, LAT0
        else:
            with open(RADICE / f'data/{citta}.json', encoding='utf-8') as f:
                lon, lat = json.load(f)['origin']
        kx = 111320 * math.cos(math.radians(lat))
        for nome in glob.glob(str(cartella / '*_*.json')):
            for e in json.load(open(nome)).get('buildings', []):
                r = e['r'][0]
                x, z = sum(r[0::2]) / len(r) * 2 / 10, sum(r[1::2]) / len(r) * 2 / 10
                gx, gz = (x / kx + lon - LON0) * KX, (LAT0 - (lat - z / KZ)) * KZ
                posti.add((round(gx / 12), round(gz / 12)))
                sagome.append(Polygon([((r[k] / 10 / kx + lon - LON0) * KX, (LAT0 - (lat - r[k + 1] / 10 / KZ)) * KZ)
                                       for k in range(0, len(r), 2)]).buffer(0))
    return posti, STRtree(sagome)


def main():
    fino = int(sys.argv[1]) if len(sys.argv) > 1 else max(TRAGITTI)
    linee = [t for g in sorted(TRAGITTI) if g <= fino for t in TRAGITTI[g]]
    corridoio = unary_union([LineString([((x - LON0) * KX, (LAT0 - y) * KZ) for x, y in t]) for t in linee]).buffer(LARGO)
    query = b.opener()
    # un riquadro per ogni pezzo di tragitto; lo stesso oggetto, letto due volte, conta una volta
    riquadri = []
    for t in linee:
        for (ax, ay), (bx, by) in zip(t, t[1:]):
            n = max(1, math.ceil(max(abs(bx - ax), abs(by - ay)) / 0.08))
            for k in range(n):
                x0, y0, x1, y1 = ax + (bx - ax) * k / n, ay + (by - ay) * k / n, ax + (bx - ax) * (k + 1) / n, ay + (by - ay) * (k + 1) / n
                riquadri.append((min(x0, x1) - 0.047, min(y0, y1) - 0.033, max(x0, x1) + 0.047, max(y0, y1) + 0.033))
    prima = prepared.prep(corridoio)

    def leggi(percorso, colonne):
        visti = {}
        for bb in riquadri:
            for r in query(percorso, ['id', *colonne], bb):
                visti[r['id']] = r
        for r in visti.values():
            g = metri(wkb.loads(r['geometry']))
            if prima.intersects(g):
                yield r, g

    tasselli = {}
    gia, sagome = delle_citta()
    caso = random.Random(7)
    tassello = lambda i, j: tasselli.setdefault((i, j), {'s': [], 'a': [], 'e': []})
    if True:
        suoli = []
        alberi = []
        for percorso in ('theme=base/type=land_use/', 'theme=base/type=land/'):
            for r, g in leggi(percorso, ['subtype', 'class', 'geometry']):
                if r['class'] == 'tree' and g.geom_type == 'Point':
                    alberi.append((g.x, g.y))
                elif r['class'] == 'tree_row' and g.geom_type == 'LineString':
                    for k in range(int(g.length // 8) + 1):
                        p = g.interpolate(k * 8)
                        alberi.append((p.x, p.y))
                elif r['class'] in SUOLI and g.geom_type in ('Polygon', 'MultiPolygon'):
                    suoli.append((SUOLI[r['class']], g.buffer(0).simplify(2).intersection(corridoio)))
        edifici = [g for _, g in leggi('theme=buildings/type=building/', ['geometry'])]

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
            if any((round(c.x / 12) + u, round(c.y / 12) + v) in gia for u in (-1, 0, 1) for v in (-1, 0, 1)) or g.area < 20 or len(sagome.query(c, predicate='intersects')):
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
        # più alberi di quanti se ne disegnano (1800 per tassello su PC) non servono: si diradano
        quanti = len(d['a']) // 2
        if quanti > 1800:
            d['a'] = [v for n in range(1800) for v in d['a'][2 * (n * quanti // 1800):2 * (n * quanti // 1800) + 2]]
        (cartella / f'{i}_{j}.json').write_text(json.dumps(d, separators=(',', ':')))
    (cartella / 'indice.json').write_text(json.dumps({'lato': LATO, 'tasselli': sorted(f'{i}_{j}' for i, j in tasselli)}))
    print(len(tasselli), 'tasselli', sum(p.stat().st_size for p in cartella.glob('*.json')) // 1000, 'kB')


if __name__ == '__main__':
    main()
