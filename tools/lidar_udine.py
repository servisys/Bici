#!/usr/bin/env python3
"""Altezze e terreno di Udine dal rilievo LiDAR della Regione FVG (Eagle FVG),
quote ortometriche, griglia 0,5 m, EPSG:6708.

Uso:  pip install numpy pyproj
      python -I tools/lidar_udine.py mosaico  <zip> <cartella-cache>
      python -I tools/lidar_udine.py misura   <cartella-cache>
      python -I tools/lidar_udine.py altezze  <cartella-cache>
      python -I tools/lidar_udine.py confronta <cartella-cache>   (solo resoconto)
      python -I tools/lidar_udine.py terreno  <cartella-cache>
"""
import io, json, math, os, re, sys, zipfile
import numpy as np
from pyproj import Transformer

LON0, LAT0 = 13.23545, 46.06310          # come tools/build_udine.py
KX = 111320 * math.cos(math.radians(LAT0))
KZ = 111132
STEP = 0.5
TO_UTM = Transformer.from_crs(4326, 6708, always_xy=True)
JSON = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'udine.json')


def utm(x, z):
    """Coordinate del gioco (metri da Piazza Libertà) -> Est, Nord."""
    return TO_UTM.transform(LON0 + np.asarray(x) / KX, LAT0 - np.asarray(z) / KZ)


def header(f):
    h = {}
    for _ in range(6):
        k, v = f.readline().split()
        h[k.lower()] = float(v)
    return h


def mosaic(zpath, cache):
    os.makedirs(cache, exist_ok=True)
    with zipfile.ZipFile(zpath) as z:
        for kind in ('DTM', 'DBM'):
            names = sorted(n for n in z.namelist() if os.path.basename(n).startswith(f'Ort_{kind}_'))
            heads = []
            for n in names:
                with z.open(n) as f:
                    heads.append(header(io.TextIOWrapper(f)))
            assert all(h['cellsize'] == STEP for h in heads)
            x0 = min(h['xllcenter'] for h in heads)
            y0 = min(h['yllcenter'] for h in heads)
            x1 = max(h['xllcenter'] + (h['ncols'] - 1) * STEP for h in heads)
            y1 = max(h['yllcenter'] + (h['nrows'] - 1) * STEP for h in heads)
            nx, ny = round((x1 - x0) / STEP) + 1, round((y1 - y0) / STEP) + 1
            out = np.lib.format.open_memmap(os.path.join(cache, kind + '.npy'), 'w+', np.float32, (ny, nx))
            out[:] = np.nan                         # riga 0 = sud
            for k, (n, h) in enumerate(zip(names, heads)):
                with z.open(n) as f:
                    t = io.TextIOWrapper(f)
                    header(t)
                    a = np.fromstring(t.read(), np.float32, sep=' ')
                a = a.reshape(int(h['nrows']), int(h['ncols']))[::-1]
                i = round((h['xllcenter'] - x0) / STEP)
                j = round((h['yllcenter'] - y0) / STEP)
                view = out[j:j + a.shape[0], i:i + a.shape[1]]
                np.copyto(view, a, where=a != h['nodata_value'])
                print(kind, k + 1, len(names), flush=True)
            out.flush()
    with open(os.path.join(cache, 'mosaico.json'), 'w') as f:
        json.dump({'x0': x0, 'y0': y0, 'nx': nx, 'ny': ny}, f)


class Lidar:
    def __init__(self, cache):
        with open(os.path.join(cache, 'mosaico.json')) as f:
            self.m = json.load(f)
        self.dtm = np.load(os.path.join(cache, 'DTM.npy'), mmap_mode='r')
        self.dbm = np.load(os.path.join(cache, 'DBM.npy'), mmap_mode='r')

    def index(self, e, n):
        i = np.round((np.asarray(e) - self.m['x0']) / STEP).astype(int)
        j = np.round((np.asarray(n) - self.m['y0']) / STEP).astype(int)
        ok = (i >= 0) & (i < self.m['nx']) & (j >= 0) & (j < self.m['ny'])
        return i, j, ok

    def sample(self, a, e, n):
        i, j, ok = self.index(e, n)
        out = np.full(i.shape, np.nan, np.float32)
        out[ok] = a[j[ok], i[ok]]
        return out


def unpack(a):
    return np.cumsum(np.asarray(a, float).reshape(-1, 2), axis=0) / 10


def footprint(lidar, rings, shrink=1.0):
    """Altezze sopra il terreno dei pixel dentro la pianta (cortili esclusi)."""
    pts = [np.column_stack(utm(*unpack(r).T)) for r in rings]
    lo, hi = pts[0].min(0), pts[0].max(0)
    m = lidar.m
    i0, j0 = (int((lo[0] - m['x0']) / STEP), int((lo[1] - m['y0']) / STEP))
    i1, j1 = (int((hi[0] - m['x0']) / STEP) + 2, int((hi[1] - m['y0']) / STEP) + 2)
    if i0 < 0 or j0 < 0 or i1 > m['nx'] or j1 > m['ny']:
        return np.empty(0)
    X, Y = np.meshgrid(m['x0'] + np.arange(i0, i1) * STEP, m['y0'] + np.arange(j0, j1) * STEP)
    inside = np.zeros(X.shape, bool)
    edge = np.full(X.shape, np.inf)
    for p in pts:
        for (ax, ay), (bx, by) in zip(p, np.roll(p, -1, axis=0)):
            dx, dy = bx - ax, by - ay
            if dy:
                inside ^= ((ay > Y) != (by > Y)) & (X < ax + (Y - ay) / dy * dx)
            t = np.clip(((X - ax) * dx + (Y - ay) * dy) / (dx * dx + dy * dy or 1), 0, 1)
            edge = np.minimum(edge, np.hypot(X - ax - t * dx, Y - ay - t * dy))
    core = inside & (edge >= shrink)
    if core.sum() < 20:                      # piante piccole: tutto l'interno
        core = inside
    d = lidar.dbm[j0:j1, i0:i1][core] - lidar.dtm[j0:j1, i0:i1][core]
    return d[np.isfinite(d)]


def measure(cache):
    lidar = Lidar(cache)
    with open(JSON, encoding='utf-8') as f:
        data = json.load(f)
    e, n = utm(0, 0)
    print('origine', e, n, 'DTM', lidar.sample(lidar.dtm, [e], [n]), 'base attuale', data['terrain']['base'])
    stats = []
    for k, (h, kind, *rings) in enumerate(data['buildings']):
        d = footprint(lidar, rings)
        if len(d) < 12:
            stats.append([len(d), 0, 0, 0, 0])
        else:
            stats.append([len(d), float((d > 2).mean()), *map(float, np.percentile(d, [50, 75, 90]))])
        if k % 2000 == 0:
            print(k, len(data['buildings']), flush=True)
    np.save(os.path.join(cache, 'edifici.npy'), np.array(stats))


def pinned(data):
    """Edifici già tarati a mano o su una foto: la loro altezza non si tocca."""
    root = os.path.dirname(os.path.dirname(JSON))
    ids = set()

    def read(*p):
        with open(os.path.join(root, *p), encoding='utf-8') as f:
            return f.read()

    for name in ('facciate.json', 'mapillary.json'):
        ids |= {e['edificio'] for e in json.loads(read('data', name)) if e.get('edificio', -1) >= 0}
    ids |= {int(i) for i in re.findall(r'^\s*(\d+):', read('js', 'mercatovecchio.js'), re.M)}
    ids |= {int(i) for i in re.findall(r'buildings\[(\d+)\]', read('js', 'data.js'))}
    ids.add(15144)                                         # js/world.js
    # monumenti sostituiti da un modello (js/landmarks.js)
    targets = read('js', 'landmarks.js').split('const TARGETS')[1].split('];')[0]
    names = set(re.findall(r"name: '((?:[^'\\]|\\.)*)'", targets))
    names = {n.replace("\\'", "'") for n in names} | set(re.findall(r'name: "([^"]*)"', targets))
    ids |= {int(i) for i, n in data['landmarks'].items() if n in names}
    for x, z in re.findall(r'at: \[([-\d.]+), ([-\d.]+)\]', targets):
        for k, (_, _, *rings) in enumerate(data['buildings']):
            p = unpack(rings[0])
            c = (p.min(0) + p.max(0)) / 2
            if math.hypot(c[0] - float(x), c[1] - float(z)) < 7 and np.ptp(p[:, 0]) < 25:
                ids.add(k)
    return ids


def heights(cache):
    """Scrive in data/udine.json l'altezza misurata (75° percentile sopra il terreno)."""
    with open(JSON, encoding='utf-8') as f:
        data = json.load(f)
    stats = np.load(os.path.join(cache, 'edifici.npy'))
    assert len(stats) == len(data['buildings'])
    keep = pinned(data)
    done, unsure, table = 0, 0, []
    for k, (b, (n, high, p50, p75, p90)) in enumerate(zip(data['buildings'], stats)):
        ok = n >= 12 and high > 0.5 and p75 >= 2
        if k in keep:
            table.append((k, data['landmarks'].get(str(k), ''), b[0] / 10, round(float(p75), 1) if ok else None))
        elif ok:
            b[0] = round(float(min(p75, 80)) * 10)
            done += 1
        else:
            unsure += 1
    save(data)
    print(f'aggiornati {done}, lasciati per dati incerti {unsure}, tarati a mano {len(table)}')
    print('| edificio | nome | nei dati ora | LiDAR |\n|---|---|---|---|')
    for row in table:
        print('| %d | %s | %s | %s |' % row)


def save(data):
    with open(JSON + '.tmp', 'w', encoding='utf-8') as f:
        json.dump(data, f, separators=(',', ':'), ensure_ascii=False)
    os.replace(JSON + '.tmp', JSON)


def terrain(cache, write):
    """Terreno sulla stessa maglia di prima, preso dal DTM dove il rilievo c'è."""
    lidar = Lidar(cache)
    with open(JSON, encoding='utf-8') as f:
        data = json.load(f)
    T = data['terrain']
    nx, nz, cell = T['nx'], T['nz'], T['cell']
    old = np.array(T['h'], float).reshape(nz, nx) / 10
    X, Z = np.meshgrid(T['x0'] + np.arange(nx) * cell, T['z0'] + np.arange(nz) * cell)
    # ogni nodo è la media pesata dei punti entro mezza maglia: niente scalini
    total, weight = np.zeros(X.shape), np.zeros(X.shape)
    for dx in np.arange(-cell / 2, cell / 2 + 1, 2.5):
        for dz in np.arange(-cell / 2, cell / 2 + 1, 2.5):
            w = (1 - abs(dx) / (cell * 0.75)) * (1 - abs(dz) / (cell * 0.75))
            v = lidar.sample(lidar.dtm, *utm(X + dx, Z + dz))
            ok = np.isfinite(v)
            total[ok] += w * v[ok]
            weight[ok] += w
    have = weight > 0.5 * weight.max()
    new = np.where(have, total / np.where(have, weight, 1), np.nan)
    # stesso zero di prima attorno a Piazza Libertà: le quote scritte nel codice restano valide
    near = have & (np.hypot(X, Z) < 150)
    zero = float(np.median(new[near] - old[near]))
    diff = np.where(have, new - zero - old, 0)
    # fuori dal rilievo resta il vecchio terreno, raccordato su 200 m
    fade = have.astype(float)
    step = have.copy()
    for k in range(1, 9):
        p = np.pad(step, 1, constant_values=True)
        step = p[1:-1, 1:-1] & p[:-2, 1:-1] & p[2:, 1:-1] & p[1:-1, :-2] & p[1:-1, 2:]
        fade += step
    fade = np.where(have, fade / 9, 0)
    diff *= fade
    result = old + diff
    print(f'zero {zero:.2f} m, nodi coperti {have.mean():.0%}, '
          f'scarto mediano {np.median(np.abs(diff[have])):.2f} m, massimo {np.abs(diff).max():.1f} m')
    zones = {'Piazza Libertà': (-45, -76, 68, 20), 'San Giacomo': (-176, -36, -115, 25),
             'Colle del Castello': (-10, -250, 110, -100), 'Piazza I Maggio': (120, -380, 170, -325),
             'viale Volontari': (-60, -1420, -20, -1000), 'Bearzi': (980, -1850, 1180, -1650)}
    for name, (a, b, c, d) in zones.items():
        m = (X >= a) & (X <= c) & (Z >= b) & (Z <= d)
        if m.any():
            print(f'{name}: scarto da {diff[m].min():+.1f} a {diff[m].max():+.1f} m, '
                  f'quota vecchia {old[m].min():.1f}..{old[m].max():.1f}, nuova {result[m].min():.1f}..{result[m].max():.1f}')
    if write:
        T['h'] = [int(v) for v in np.round(result * 10).ravel()]
        T['base'] = round(zero, 1)
        save(data)


if __name__ == '__main__':
    command = sys.argv[1]
    if command == 'mosaico':
        mosaic(sys.argv[2], sys.argv[3])
    elif command == 'misura':
        measure(sys.argv[2])
    elif command == 'altezze':
        heights(sys.argv[2])
    elif command in ('terreno', 'confronta'):
        terrain(sys.argv[2], command == 'terreno')
