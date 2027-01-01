#!/usr/bin/env python3
"""Zona di prova «solo OpenStreetMap e Overture» (prova-osm.html): centro storico di Udine.

Edifici, strade, acqua, verde e alberi vengono solo da Overture Maps (OpenStreetMap);
l'unica cosa presa dal gioco è il terreno LiDAR. Le altezze LiDAR degli stessi edifici si
salvano a parte, solo per il pulsante di confronto.

Uso:  pip install pyarrow shapely numpy pillow
      python tools/build_prova_osm.py            (Udine)
      python tools/build_prova_osm.py cividale   (un'altra città: data/prova-cividale/)
"""
import json, math, os, re, sys
from shapely import wkb, constrained_delaunay_triangles
from shapely.geometry import Polygon, Point, LineString, box
from shapely.ops import unary_union, substring
from shapely.strtree import STRtree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_udine as b
import strade_osm
import build_strade
from shapely.prepared import prep
import numpy as np

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
# tutta Udine, a tasselli: il terreno è una griglia unica, tagliata in quadrati da TASSELLO metri
PASSO = 6.5                    # lato di una cella del terreno
CELLE = 100                    # celle per lato di un tassello
TASSELLO = PASSO * CELLE       # 650 m
I0, J0, NI, NJ = -7, -10, 15, 21               # primo tassello e quanti: copre il Comune con un margine
X0, Z0 = I0 * TASSELLO, J0 * TASSELLO
NX, NZ = NI * CELLE, NJ * CELLE
LONTANO = 8                    # il terreno visto da lontano ha un punto ogni tante celle
LUOGO = 'udine'
RIQUADRO = None                # (ovest, sud, est, nord) dei dati da scaricare


def scegli(luogo):
    """Un'altra città: origine, griglia dei tasselli e riquadro vengono dai dati del gioco."""
    global LUOGO, RIQUADRO, I0, J0, NI, NJ, X0, Z0, NX, NZ
    LUOGO = luogo
    if luogo == 'udine':
        return
    with open(os.path.join(ROOT, 'data', f'{luogo}.json'), encoding='utf-8') as f:
        gioco = json.load(f)
    b.LON0, b.LAT0 = gioco['origin']
    b.KX = 111320 * math.cos(math.radians(b.LAT0))
    ovest, sud, est, nord = gioco['bbox']
    RIQUADRO = (ovest, sud, est, nord)
    I0, J0 = math.floor((ovest - b.LON0) * b.KX / TASSELLO), math.floor((b.LAT0 - nord) * b.KZ / TASSELLO)
    NI = math.ceil((est - b.LON0) * b.KX / TASSELLO) - I0
    NJ = math.ceil((b.LAT0 - sud) * b.KZ / TASSELLO) - J0
    X0, Z0 = I0 * TASSELLO, J0 * TASSELLO
    NX, NZ = NI * CELLE, NJ * CELLE


def uscita(nome):
    """File di dati della prova: Udine tiene i nomi di sempre."""
    return os.path.join(ROOT, 'data', f'prova-{nome}' if LUOGO == 'udine' else f'prova-{LUOGO}-{nome}')


def quota_lidar(T, C, x, z):
    def bilineare(h, nx, ny, gx, gz):
        gx, gz = max(0, min(nx - 1.001, gx)), max(0, min(ny - 1.001, gz))
        i, j = int(gx), int(gz)
        fx, fz, k = gx - i, gz - j, j * nx + i
        return (h(k) * (1 - fx) + h(k + 1) * fx) * (1 - fz) + (h(k + nx) * (1 - fx) + h(k + nx + 1) * fx) * fz
    base = bilineare(lambda k: T['h'][k] / 10, T['nx'], T['nz'], (x - T['x0']) / T['cell'], (z - T['z0']) / T['cell'])
    if not C:
        return base
    x1, z1 = C['x0'] + (C['nx'] - 1) * C['passo'], C['z0'] + (C['nz'] - 1) * C['passo']
    if not (C['x0'] < x < x1 and C['z0'] < z < z1):
        return base
    fine = bilineare(lambda k: -3.9 if C['q'][k] < -5 else C['q'][k], C['nx'], C['nz'], (x - C['x0']) / C['passo'], (z - C['z0']) / C['passo'])
    peso = max(0, min(x - C['x0'], x1 - x, z - C['z0'], z1 - z, 20)) / 20
    return base * (1 - peso) + fine * peso


def download():
    query = b.opener()
    # il riquadro del confine comunale, con un margine
    bb = RIQUADRO or (b.LON0 - 4040 / b.KX, b.LAT0 - 6920 / b.KZ, b.LON0 + 4660 / b.KX, b.LAT0 + 6100 / b.KZ)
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
    with open(os.path.join(ROOT, 'data', f'{LUOGO}.json'), encoding='utf-8') as f:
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


def restringi(pezzi, casa):
    """Stringe, solo davanti alla casa, le vie che ne coprirebbero più di un decimo. Mai sotto 2,4 m."""
    fuori, fatto = [], 0
    for q in pezzi:
        if strade_osm.CLASSI[q['c']][0] > 4 or len(q['p']) < 2:
            fuori.append(q)
            continue
        linea = LineString(q['p'])
        d = linea.distance(casa)
        larga = max(2.4, 2 * (d - 0.3))
        if d >= q['w'] / 2 + 0.3 or larga >= q['w'] - 0.1 or d < 1.2 or casa.intersection(linea.buffer(q['w'] / 2, cap_style='flat')).area < 0.1 * casa.area:
            fuori.append(q)
            continue
        vicini = casa.intersection(linea.buffer(q['w'] / 2 + 0.3))
        lungo = [linea.project(Point(c)) for p in b.polygons(vicini) for c in p.exterior.coords]
        a, z = max(0, min(lungo) - 3), min(linea.length, max(lungo) + 3)
        tratti = [(0, a, q['w']), (a, z, round(larga, 1)), (z, linea.length, q['w'])]
        for da, fino, w in tratti:
            if fino - da > 0.3:
                fuori.append({**q, 'p': [tuple(c) for c in substring(linea, da, fino).coords], 'w': w})
        fatto += 1
    return fuori, fatto


def build(raw):
    zone = box(X0, Z0, X0 + NI * TASSELLO, Z0 + NJ * TASSELLO)
    contiene = prep(zone).contains
    game, polys, tree, high = lidar_heights()
    buildings, missing, finti = [], 0, 0
    piazze = unary_union([p for s in ('land_use', 'land') for f in raw[s] if f['class'] in ('pedestrian', 'plaza')
                          for p in b.polygons(b.project(wkb.loads(f['geometry'])))])
    pezzi_piazze = list(b.polygons(piazze))
    albero_piazze = STRtree(pezzi_piazze)
    def in_piazza(g):
        return sum(g.intersection(pezzi_piazze[i]).area for i in albero_piazze.query(g, predicate='intersects'))
    for f in raw['buildings']:
        g = b.project(wkb.loads(f['geometry']))
        if not contiene(g.representative_point()):
            continue
        # in mezzo a una piazza, una sagoma vista solo dal satellite (non in OpenStreetMap) è un ombrellone,
        # un banco o un'auto scambiati per casa
        if all(x['dataset'].startswith('Microsoft') for x in f['sources']) and in_piazza(g) > 0.6 * g.area:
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
            buildings.append({'g': p, 'sat': satellite, **({'o': 1} if cls in ('roof', 'shelter', 'carport') else {}), 'h': round(h * 10), 'l': round(lidar * 10), 'k': kind, 'n': name})

    linee = []
    muri_osm = [q['g'] for q in buildings if not q['sat'] and not q.get('o')]
    albero_osm, coperti = STRtree(muri_osm), []
    for s in raw['segments']:
        # galleria vera solo se copre quasi tutto il tratto: un arco o una porta (via Manin) resta strada
        galleria = sum((x['between'][1] - x['between'][0]) if x.get('between') else 1
                       for x in (s.get('road_flags') or []) if 'is_tunnel' in (x.get('values') or []))
        if s['subtype'] != 'road' or s['class'] not in strade_osm.CLASSI or galleria > 0.6:
            continue
        tutta = b.project(wkb.loads(s['geometry']))
        for x in s.get('road_flags') or []:              # passaggi coperti e gallerie, dove li segna OpenStreetMap
            if {'is_covered', 'is_tunnel'} & set(x.get('values') or []):
                coperti.append(substring(tutta, *(x.get('between') or (0, 1)), normalized=True))
        # i tratti lunghi in galleria non stanno in superficie (restavano nel profilo e tiravano su le vie)
        sopra = tutta
        gallerie = [substring(tutta, *x['between'], normalized=True) for x in (s.get('road_flags') or [])
                    if x.get('between') and 'is_tunnel' in (x.get('values') or [])]
        gallerie = [g for g in gallerie if g.length > 40]
        if gallerie:
            sopra = tutta.difference(unary_union(gallerie).buffer(0.05))
        taglio = sopra.intersection(zone)
        # 'unknown' sono vie che OpenStreetMap non ha (TomTom): dove entrano in una casa si fermano al muro
        if s['class'] == 'unknown':
            dentro = [muri_osm[i] for i in albero_osm.query(taglio, predicate='intersects')]
            if dentro:
                taglio = taglio.difference(unary_union(dentro))
        for ln in b.lines(taglio):
            if ln.length >= 1:
                linee.append((s['class'], s.get('subclass'), (s['names'] or {}).get('primary') or '', ln))
    linee = [l for l in linee if not (l[0] in ('pedestrian', 'footway') and l[3].length < 60 and l[3].intersection(piazze).length > 0.7 * l[3].length)]
    strade = strade_osm.raddrizza(strade_osm.vie(strade_osm.archi(strade_osm.ripulisci(linee))))
    for q in strade:
        strade_osm.raccorda(q)
    # larghezze vere dal database della Regione (le stesse da cui il gioco prende le sue)
    aree = []
    for area in build_strade.MISURE.get(LUOGO, [LUOGO]):
        if os.path.exists(os.path.join(ROOT, 'data', 'misure', f'strade-{area}', f'strade-{area}.geojson.gz')):
            aree += build_strade.leggi(area, *game['origin'], prep(zone))
    superfici = [[p for t, p in aree if t == tipo] for tipo in (0, 2)]
    strade = strade_osm.centra(strade, *superfici)
    pezzi, conti = strade_osm.misura(strade, *superfici)
    riassunto(conti)
    # dove la larghezza è solo stimata, comandano le case di OpenStreetMap: la via si stringe allo spazio
    # che c'è (mai sotto 2,4 m). Le case vere non si spostano; i punti in cui l'asse entra in una casa
    # (passaggi coperti) non contano
    vere = [q['g'] for q in buildings if not q['sat']]
    albero_vere = STRtree(vere)
    strette = 0
    for q in pezzi:
        if q.get('misurata') or strade_osm.CLASSI[q['c']][0] > 4 or len(q['p']) < 2:
            continue
        linea, mezza = LineString(q['p']), q['w'] / 2 + 0.3
        vicine_case = [vere[i] for i in albero_vere.query(linea.buffer(mezza), predicate='intersects')]
        if not vicine_case:
            continue
        muri = unary_union(vicine_case)
        libero = [d for d in (muri.distance(linea.interpolate(k * 2.0 + 1)) for k in range(int(linea.length / 2))) if d > 0.05]
        if not libero:
            continue
        larga = max(2.4, 2 * (min(mezza, float(np.percentile(libero, 10))) - 0.3))
        if larga < q['w'] - 0.1:
            q['w'], strette = round(larga, 1), strette + 1
    print(f'larghezze stimate ristrette allo spazio fra le case: {strette} tratti')
    # le case sotto cui passa una via coperta restano intere, col varco al piano terra
    coperti = unary_union([c for c in coperti if not c.is_empty])
    for q in buildings:
        if not q.get('o') and q['g'].intersection(coperti).length > 1:
            q['v'] = 1
    # una casa che l'asse di OpenStreetMap non attraversa, ma la nostra carreggiata sì: la via lì si stringe
    assi = [l[3] for l in linee]
    albero_assi = STRtree(assi)
    locali = 0
    for q in buildings:
        g = q['g']
        if q['sat'] or q.get('o') or q.get('v') or any(assi[i].intersection(g).length > 1 for i in albero_assi.query(g, predicate='intersects')):
            continue
        pezzi, fatto = restringi(pezzi, g)
        locali += fatto
    print(f'vie ristrette davanti a una casa: {locali}')
    # le case non stanno sulla carreggiata: si ritagliano; se ne resterebbe meno di metà è un passaggio
    carreggiata = [LineString(q['p']).buffer(q['w'] / 2 + 0.3, cap_style='flat', join_style='round')
                   for q in pezzi if strade_osm.CLASSI[q['c']][0] <= 4 and len(q['p']) > 1]
    vicine = STRtree(carreggiata)
    ritagliate = passaggi = 0
    tolte, conflitti, coperte = [], [], []
    aperti = []
    if os.path.exists(uscita('cielo-aperto.json')):
        with open(uscita('cielo-aperto.json'), encoding='utf-8') as f:
            aperti = [p[:2] for p in json.load(f)['punti']]
    for q in buildings:
        g = q.pop('g')
        satellite = q.pop('sat')
        sopra = [carreggiata[i] for i in vicine.query(g, predicate='intersects')]
        if sopra and not (q.get('o') or q.get('v')):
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
                c = g.representative_point()
                coperte.append([round(c.x), round(c.y), round(g.area), round(100 * (1 - resto.area / g.area)), satellite])
        q['pezzi'] = [p for p in b.polygons(g.simplify(0.3)) if p.area >= 10 and p.is_valid]
    case = []
    for q in buildings:
        for p in q.pop('pezzi'):
            d, inner, slopes = roof(p, p.area, q['k'])
            rise = 0 if inner is None else min(3.0, d * 0.48)
            case.append({**q, 'r': [ring(r) for r in [p.exterior, *p.interiors]], 't': triangles(slopes, inner, rise), 's': round(rise * 10)})

    # terreno LiDAR: la griglia di 25 m del gioco e quella di 5 m sul colle, poi spianato sotto le strade
    T = game['terrain']
    colle = None
    if LUOGO == 'udine':
        with open(os.path.join(ROOT, 'js', 'colle-udine.js'), encoding='utf-8') as f:
            testo = f.read()
        colle = json.loads(testo[testo.index('{'):testo.rindex('}') + 1])
    griglia = np.array([[quota_lidar(T, colle, X0 + i * PASSO, Z0 + j * PASSO) for i in range(NX + 1)] for j in range(NZ + 1)])
    def quota(x, z):
        gx, gz = min(max((x - X0) / PASSO, 0), NX - 0.001), min(max((z - Z0) / PASSO, 0), NZ - 0.001)
        i, j = int(gx), int(gz)
        fx, fz = gx - i, gz - j
        return float((griglia[j, i] * (1 - fx) + griglia[j, i + 1] * fx) * (1 - fz) + (griglia[j + 1, i] * (1 - fx) + griglia[j + 1, i + 1] * fx) * fz)
    strade_osm.profili(strade, quota)
    piana = strade_osm.spiana(griglia, X0, PASSO, strade, Z0)
    gradini = [l[3] for l in linee if l[0] == 'steps']
    pedane = [ring(p.exterior) for p in b.polygons(piazze) if p.area > 300 and strade_osm.rialzata(p, gradini)]
    print(f'sagome finte tolte dalle piazze {finti}, piazze rialzate {len(pedane)}')
    roads = [[strade_osm.CLASSI[q['c']][0], round(q['w'] * 10), q['n'],
              [v for x, z in q['p'] for v in (round(x * 10), round(z * 10))]] for q in pezzi if len(q['p']) > 1]
    print(f'case ritagliate {ritagliate}, attraversate da un passaggio {passaggi}')
    with open(uscita('tolte.json'), 'w', encoding='utf-8') as f:
        json.dump({'nota': 'case tolte perché stanno sulla carreggiata e OpenStreetMap non le ha (x, z di un punto interno): non devono tornare', 'punti': tolte}, f, separators=(',', ':'), ensure_ascii=False)
    print(f'case solo satellite tolte dalla carreggiata {len(tolte)}; in conflitto con OpenStreetMap {len(conflitti)}: {conflitti}')
    if os.environ.get('RAPPORTO'):
        with open(os.environ['RAPPORTO'], 'w') as f:
            json.dump({'conflitti': conflitti, 'passaggi': coperte}, f)
    buildings = case

    areas, water, trees = {k: [] for k in ('water', 'green', 'paved', 'pitch', 'sand', 'field')}, [], []
    groups = {'green': {'park', 'grass', 'garden', 'grassland', 'meadow', 'village_green', 'recreation_ground', 'flowerbed', 'playground', 'cemetery', 'green', 'wood', 'forest', 'scrub'},
              'paved': {'pedestrian', 'parking', 'plaza'}, 'pitch': {'pitch', 'track'}, 'sand': {'beach', 'sand', 'beach_resort', 'bunker'},
              'field': {'farmland', 'farmyard', 'orchard', 'vineyard', 'allotments', 'plant_nursery'}}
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
    return tasselli(buildings, roads, areas, water, trees, pedane, np.round(piana * 10).astype(int))


def tasselli(buildings, roads, areas, water, trees, pedane, quote):
    """Taglia la città: ogni tassello ha le sue case, il suolo, gli alberi e il terreno; le vie stanno
    nell'indice, perché servono tutte (guida, nomi, mappa)."""
    def cella(x, z):
        return min(NI - 1, max(0, int((x - X0) // TASSELLO))), min(NJ - 1, max(0, int((z - Z0) // TASSELLO)))
    tutti = {(i, j): {'buildings': [], 'trees': [], 'areas': {k: [] for k in areas}, 'water': [], 'pedane': []}
             for i in range(NI) for j in range(NJ)}
    def centro(anello):
        xs, zs = anello[0::2], anello[1::2]
        return cella((min(xs) + max(xs)) / 20, (min(zs) + max(zs)) / 20)
    for q in buildings:
        tutti[centro(q['r'][0])]['buildings'].append(q)
    for x, z in trees:
        tutti[cella(x, z)]['trees'] += [round(x * 10), round(z * 10)]
    for p in pedane:
        tutti[centro(p)]['pedane'].append(p)
    def coppie(a):
        return [(a[i] / 10, a[i + 1] / 10) for i in range(0, len(a), 2)]
    def quali(geometria):
        x0, z0, x1, z1 = geometria.bounds
        (a, c), (d, e) = cella(x0, z0), cella(x1, z1)
        for i in range(a, d + 1):
            for j in range(c, e + 1):
                yield (i, j), box(X0 + i * TASSELLO, Z0 + j * TASSELLO, X0 + (i + 1) * TASSELLO, Z0 + (j + 1) * TASSELLO)
    for tipo, lista in areas.items():
        for anelli in lista:
            p = Polygon(coppie(anelli[0]), [coppie(r) for r in anelli[1:]]).buffer(0)
            if p.is_empty:
                continue
            for k, q in quali(p):
                for pezzo in b.polygons(p.intersection(q)):
                    if pezzo.area > 1:
                        tutti[k]['areas'][tipo].append([ring(r) for r in [pezzo.exterior, *pezzo.interiors]])
    for w, punti in water:
        if len(punti) < 4:
            continue
        ln = LineString(coppie(punti))
        for k, q in quali(ln):
            tutti[k]['water'] += [[w, ring_line(t)] for t in b.lines(ln.intersection(q.buffer(w / 20)))]
    con_vie = set()
    for r in roads:
        for x, z in coppie(r[3]):
            con_vie.add(cella(x, z))
    fuori = {}
    for (i, j), t in tutti.items():
        if not (t['buildings'] or t['trees'] or (i, j) in con_vie or any(t['areas'].values()) or t['water']):
            continue
        t['quote'] = quote[j * CELLE:(j + 1) * CELLE + 1, i * CELLE:(i + 1) * CELLE + 1].ravel().tolist()
        fuori[f'{i + I0}_{j + J0}'] = t
    lontano = quote[::LONTANO, ::LONTANO]
    indice = {'passo': PASSO, 'celle': CELLE, 'tasselli': sorted(fuori), 'roads': roads,
              'lontano': {'x0': X0, 'z0': Z0, 'passo': PASSO * LONTANO, 'nx': lontano.shape[1], 'nz': lontano.shape[0],
                          'q': lontano.ravel().tolist()}}
    return indice, fuori


def ring_line(ln):
    return [v for x, z in ln.coords for v in (round(x * 10), round(z * 10))]


if __name__ == '__main__':
    import pickle
    scegli(sys.argv[1] if len(sys.argv) > 1 else 'udine')
    cache = os.environ.get('CACHE_OSM')
    if cache and os.path.exists(cache):
        with open(cache, 'rb') as f:
            raw = pickle.load(f)
    else:
        raw = download()
        if cache:
            with open(cache, 'wb') as f:
                pickle.dump(raw, f)
    indice, fuori = build(raw)
    cartella = os.path.join(ROOT, 'data', f'prova-{LUOGO}')
    os.makedirs(cartella, exist_ok=True)
    totale = 0
    for nome, dati in [('indice', indice), *fuori.items()]:
        path = os.path.join(cartella, f'{nome}.json')
        with open(path + '.tmp', 'w', encoding='utf-8') as f:
            json.dump(dati, f, separators=(',', ':'), ensure_ascii=False)
        os.replace(path + '.tmp', path)
        totale += os.path.getsize(path)
    for vecchio in os.listdir(cartella):          # i tasselli rimasti da un giro precedente
        if vecchio.endswith('.json') and vecchio[:-5] not in fuori and vecchio not in ('indice.json', 'chiome.json', 'strisce.json'):
            os.remove(os.path.join(cartella, vecchio))
    print(f'{len(fuori)} tasselli, {totale / 1e6:.1f} MB, indice {os.path.getsize(os.path.join(cartella, "indice.json")) / 1e6:.1f} MB')
