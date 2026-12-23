#!/usr/bin/env python3
"""La "carta stilizzata" del Friuli: rilievo, colori del suolo, strade e fiumi
principali, paesi. Genera data/friuli.json e data/friuli.jpg.

Uso:  python tools/build_friuli.py
"""
import io, json, math, os, pickle, urllib.request
import numpy as np
from PIL import Image, ImageDraw
from shapely import wkb
import build_udine as U

BB = (12.30, 45.56, 13.92, 46.66)        # ovest, sud, est, nord
CELL = 200                               # passo del rilievo, metri
TEX = 4096                               # lato lungo della foto del suolo, pixel
KX = 111320 * math.cos(math.radians(U.LAT0))
X0, X1 = (BB[0] - U.LON0) * KX, (BB[2] - U.LON0) * KX
Z0, Z1 = (U.LAT0 - BB[3]) * U.KZ, (U.LAT0 - BB[1]) * U.KZ
NX, NZ = int((X1 - X0) / CELL) + 1, int((Z1 - Z0) / CELL) + 1
ROADS = {'motorway': 0, 'trunk': 0, 'primary': 1, 'secondary': 2, 'tertiary': 3}


def download(cache):
    if os.path.exists(cache):
        return pickle.load(open(cache, 'rb'))
    import pyarrow.compute as pc
    query = U.opener()
    out = {
        'roads': query('theme=transportation/type=segment/', ['names', 'subtype', 'class', 'road_flags', 'geometry'], BB,
                       pc.field('class').isin(list(ROADS)) | (pc.field('subtype') == 'rail')),
        'water': query('theme=base/type=water/', ['names', 'subtype', 'class', 'geometry'], BB),
        'cover': query('theme=base/type=land_cover/', ['subtype', 'geometry', 'cartography'], BB),
        'places': query('theme=divisions/type=division/', ['names', 'subtype', 'class', 'population', 'geometry'], BB,
                        pc.field('subtype') == 'locality'),
        'buildings': query('theme=buildings/type=building/', ['bbox'], BB),
    }
    pickle.dump(out, open(cache, 'wb'))
    return out


def heights():
    Z, tiles = 10, {}
    n = 2 ** Z * 256

    def tile(tx, ty):
        if (tx, ty) not in tiles:
            url = f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{tx}/{ty}.png'
            for giro in range(5):
                try:
                    raw = urllib.request.urlopen(url, timeout=60).read()
                    break
                except Exception:
                    if giro == 4:
                        raise
            a = np.asarray(Image.open(io.BytesIO(raw)).convert('RGB'), np.float32)
            tiles[tx, ty] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
        return tiles[tx, ty]

    lon = U.LON0 + (X0 + np.arange(NX) * CELL) / KX
    lat = U.LAT0 - (Z0 + np.arange(NZ) * CELL) / U.KZ
    px = (lon + 180) / 360 * n
    py = (1 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2 * n
    x0, y0 = int(px[0]) // 256, int(py[0]) // 256
    x1, y1 = int(px[-1] + 1) // 256, int(py[-1] + 1) // 256
    big = np.block([[tile(i, j) for i in range(x0, x1 + 1)] for j in range(y0, y1 + 1)])
    px, py = px - x0 * 256, py - y0 * 256
    ix, iy = px.astype(int), py.astype(int)
    fx, fy = (px - ix)[None, :], (py - iy)[:, None]
    g = lambda dy, dx: big[np.ix_(iy + dy, ix + dx)]
    return (g(0, 0) * (1 - fx) + g(0, 1) * fx) * (1 - fy) + (g(1, 0) * (1 - fx) + g(1, 1) * fx) * fy


def main():
    raw = download(os.path.join(os.environ.get('CACHE', '/tmp'), 'friuli.pkl'))
    h = np.maximum(heights(), 0)

    # ---- la "foto" del suolo, dipinta dai dati
    scale = TEX / max(X1 - X0, Z1 - Z0)
    size = (round((X1 - X0) * scale), round((Z1 - Z0) * scale))
    img = Image.new('RGB', size, '#a9bd74')
    draw = ImageDraw.Draw(img)

    def px(coords):
        return [(((lon - U.LON0) * KX - X0) * scale, ((U.LAT0 - lat) * U.KZ - Z0) * scale) for lon, lat, *_ in coords]

    def fill(geom, color):
        for p in U.polygons(geom):
            if not p.interiors:
                draw.polygon(px(p.exterior.coords), fill=color)
                continue
            # con i buchi: si passa da una maschera
            pts = px(p.exterior.coords)
            x, y = (int(min(v)) for v in zip(*pts))
            w, hh = (int(max(v)) - m + 2 for v, m in zip(zip(*pts), (x, y)))
            mask = Image.new('L', (w, hh), 0)
            d = ImageDraw.Draw(mask)
            d.polygon([(a - x, b - y) for a, b in pts], fill=255)
            for r in p.interiors:
                d.polygon([(a - x, b - y) for a, b in px(r.coords)], fill=0)
            img.paste(color, (x, y), mask)

    COVER = {'crop': '#c4bd78', 'grass': '#a3bb6c', 'shrub': '#7f9a5a', 'forest': '#4f7444', 'urban': '#c6b8a6',
             'barren': '#b3a894', 'wetland': '#7fa089', 'mangrove': '#7fa089', 'moss': '#97a57c', 'snow': '#eef1f4'}
    order = list(COVER)
    cover = [c for c in raw['cover'] if c['subtype'] in COVER and (c.get('cartography') or {}).get('max_zoom', 15) >= 13]
    print('coperture', len(cover))
    for c in sorted(cover, key=lambda c: order.index(c['subtype']) if c['subtype'] != 'urban' else 99):
        fill(wkb.loads(c['geometry']).simplify(0.0002), COVER[c['subtype']])
    for w in raw['water']:
        g = wkb.loads(w['geometry'])
        if g.geom_type.endswith('Polygon'):
            if w['class'] not in ('swimming_pool', 'fountain'):
                fill(g.simplify(0.0001), '#4f93b8')
    rivers = []
    for w in raw['water']:
        g = wkb.loads(w['geometry'])
        if g.geom_type.endswith('LineString') and w['class'] in ('river', 'canal'):
            for ln in U.lines(g):
                draw.line(px(ln.coords), fill='#5a9dc0', width=3 if w['class'] == 'river' else 1)
                if w['class'] == 'river':
                    rivers.append(U.pack(U.project(ln.simplify(0.0004)).coords))
    img.save(os.path.join(os.path.dirname(__file__), '..', 'data', 'friuli.jpg'), quality=82)

    roads, rails = [], []
    for s in raw['roads']:
        flags = [v for f in (s.get('road_flags') or []) for v in (f.get('values') or [])]
        if 'is_tunnel' in flags:
            continue
        for ln in U.lines(wkb.loads(s['geometry'])):
            pts = U.pack(U.project(ln.simplify(0.00008)).coords)
            if s['subtype'] == 'rail':
                if s['class'] == 'standard_gauge':
                    rails.append(pts)
            elif s['class'] in ROADS:
                name = (s['names'] or {}).get('primary') or ''
                roads.append([ROADS[s['class']], name, pts])
    names = sorted({r[1] for r in roads})
    index = {n: i for i, n in enumerate(names)}
    roads = [[c, index[n], p] for c, n, p in roads]

    # ---- paesi: quante case in ogni quadrato di 180 m
    bx = np.array([(b['bbox']['xmin'] + b['bbox']['xmax']) / 2 for b in raw['buildings']])
    by = np.array([(b['bbox']['ymin'] + b['bbox']['ymax']) / 2 for b in raw['buildings']])
    cx = np.floor(((bx - U.LON0) * KX) / 180).astype(int)
    cz = np.floor(((U.LAT0 - by) * U.KZ) / 180).astype(int)
    cells, counts = np.unique(np.stack([cx, cz], 1), axis=0, return_counts=True)
    houses = [[int(i), int(j), min(int(n), 40)] for (i, j), n in zip(cells, counts) if n >= 6]

    places = []
    for p in raw['places']:
        g = wkb.loads(p['geometry'])
        name = (p['names'] or {}).get('primary') or ''
        pop = p.get('population') or 0
        if name and (pop >= 1500 or p.get('class') in ('city', 'town')):
            x, y = U.project(g).coords[0]
            places.append([name, round(x), round(y), pop])

    flat = np.round(h).astype(int)
    delta = np.diff(flat, axis=1, prepend=0)
    data = {'origin': [U.LON0, U.LAT0], 'x0': round(X0), 'z0': round(Z0), 'cell': CELL, 'nx': NX, 'nz': NZ,
            'tex': [round(size[0] / scale), round(size[1] / scale)],
            'h': delta.ravel().tolist(), 'names': names, 'roads': roads, 'rails': rails, 'rivers': rivers,
            'houses': houses, 'places': places}
    path = os.path.join(os.path.dirname(__file__), '..', 'data', 'friuli.json')
    with open(path + '.tmp', 'w', encoding='utf-8') as f:
        json.dump(data, f, separators=(',', ':'), ensure_ascii=False)
    os.replace(path + '.tmp', path)
    print(f"rilievo {NX}x{NZ}  strade {len(roads)}  fiumi {len(rivers)}  celle case {len(houses)}  paesi {len(places)}  "
          f"json {os.path.getsize(path)/1e6:.2f} MB  foto {os.path.getsize(path[:-4] + 'jpg')/1e6:.2f} MB")


if __name__ == '__main__':
    main()
