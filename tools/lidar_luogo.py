#!/usr/bin/env python3
"""Come lidar_udine.py, per le altre città: altezze e terreno dal rilievo LiDAR
della Regione FVG (quote ortometriche, file Ort_*, griglia 0,5 m, EPSG:6708).

Uso:  pip install numpy pyproj
      python -I tools/lidar_luogo.py mosaico   <luogo> <cartella-cache> <zip> [<zip> ...]
      python -I tools/lidar_luogo.py altezze   <luogo> <cartella-cache>
      python -I tools/lidar_luogo.py confronta <luogo> <cartella-cache>   (solo resoconto)
      python -I tools/lidar_luogo.py terreno   <luogo> <cartella-cache>

Numero e ordine degli edifici non cambiano.
"""
import io, json, math, os, re, sys, zipfile
import numpy as np

TOOLS = os.path.dirname(os.path.abspath(__file__))
sys.path.append(TOOLS)                      # con -I la cartella dello script non è nel path
import lidar_udine as U

ROOT = os.path.dirname(TOOLS)
MARGINE = 80                                # metri attorno alla maglia del terreno
MARE = {'lignano', 'grado'}                 # al mare: quote vere sopra il livello del mare, base invariata


def carica(luogo):
    U.JSON = os.path.join(ROOT, 'data', luogo + '.json')
    with open(U.JSON, encoding='utf-8') as f:
        data = json.load(f)
    U.LON0, U.LAT0 = data['origin']
    U.KX = 111320 * math.cos(math.radians(U.LAT0))
    return data


def maglia(T):
    x = T['x0'] + np.arange(T['nx']) * T['cell']
    z = T['z0'] + np.arange(T['nz']) * T['cell']
    return np.meshgrid(x, z)


def mosaico(data, cache, zips):
    """Due matrici a 0,5 m (DTM e DBM) ritagliate sul riquadro della città."""
    os.makedirs(cache, exist_ok=True)
    X, Z = maglia(data['terrain'])
    e, n = U.utm(X, Z)
    x0, y0 = math.floor(e.min() - MARGINE), math.floor(n.min() - MARGINE)
    nx = int((e.max() + MARGINE - x0) / U.STEP) + 1
    ny = int((n.max() + MARGINE - y0) / U.STEP) + 1
    # il centro delle celle del rilievo: allineato dal primo foglio
    files = [zipfile.ZipFile(p) for p in zips]
    for kind in ('DTM', 'DBM'):
        out, used, seen = None, 0, set()
        for z in files:
            for name in sorted(z.namelist()):
                base = os.path.basename(name)
                if not (base.startswith(f'Ort_{kind}_') and base.lower().endswith('.asc')) or base in seen:
                    continue
                seen.add(base)
                with z.open(name) as f:
                    t = io.TextIOWrapper(f)
                    h = U.header(t)
                    assert h['cellsize'] == U.STEP, (name, h)
                    ax, ay = h['xllcenter'], h['yllcenter']
                    rows, cols = int(h['nrows']), int(h['ncols'])
                    if out is None:
                        x0, y0 = ax + math.floor((x0 - ax) / U.STEP) * U.STEP, ay + math.floor((y0 - ay) / U.STEP) * U.STEP
                        out = np.lib.format.open_memmap(os.path.join(cache, kind + '.npy'), 'w+', np.float32, (ny, nx))
                        out[:] = np.nan                 # riga 0 = sud
                    i, j = round((ax - x0) / U.STEP), round((ay - y0) / U.STEP)
                    a0, b0 = max(0, -i), max(0, -j)
                    a1, b1 = min(cols, nx - i), min(rows, ny - j)
                    if a0 >= a1 or b0 >= b1:
                        continue                        # foglio fuori dalla città
                    a = np.fromstring(t.read(), np.float32, sep=' ').reshape(rows, cols)[::-1][b0:b1, a0:a1]
                    np.copyto(out[j + b0:j + b1, i + a0:i + a1], a, where=a != h['nodata_value'])
                    used += 1
        if out is None:
            sys.exit(f'nessun file Ort_{kind}_ negli zip')
        out.flush()
        print(f'{kind}: {used} fogli, coperto {np.isfinite(out[::20, ::20]).mean():.0%} del riquadro')
    with open(os.path.join(cache, 'mosaico.json'), 'w') as f:
        json.dump({'x0': x0, 'y0': y0, 'nx': nx, 'ny': ny}, f)


def propri(luogo, data):
    """Edifici ridisegnati a mano nel codice: la loro altezza nei dati non si tocca."""
    def leggi(nome):
        p = os.path.join(ROOT, 'js', nome)
        if not os.path.exists(p):
            return ''
        with open(p, encoding='utf-8') as f:
            return f.read()

    src = leggi(luogo + '.js')
    ids = {int(i) for i in re.findall(r'buildings\[(\d+)\]', src)}
    consts = dict(re.findall(r'\b([A-Z][A-Z_0-9]*) = (\d+)(?![\d.])', src))
    # solo le costanti usate come indice di edificio: N, L, SOLETTA e simili sono misure
    usate = set(re.findall(r'buildings\[([A-Z_0-9]+)\]', src))
    usate |= set(re.findall(r'\bringOf\(\s*city,\s*([A-Z_0-9]+)', src))
    usate |= set(re.findall(r'\bshell\(\s*city,\s*M,\s*[\w.]+,\s*([A-Z_0-9]+)', src))
    for lista in re.findall(r'for \(const \w+ of \[([^\]]*)\]\)[^;{]*\{?[^;}]*buildings\[', src) + re.findall(r'\bPROPRI = \[([^\]]*)\]', src):
        for v in (v.strip() for v in lista.split(',')):
            if v.isdigit():
                ids.add(int(v))
            else:
                usate.add(v)
    ids |= {int(consts[v]) for v in usate if v in consts}
    salta = re.search(rf'\b{luogo}: \[([\d, ]+)\]', leggi('monumenti.js'))
    if salta:
        ids |= {int(v) for v in salta.group(1).split(',') if v.strip()}
    return ids


def altezze(data, luogo, cache):
    lidar = U.Lidar(cache)
    keep = propri(luogo, data)
    done, unsure, diffs, table = 0, 0, [], []
    for k, b in enumerate(data['buildings']):
        d = U.footprint(lidar, b[2:])
        ok = len(d) >= 12 and (d > 2).mean() > 0.5 and np.percentile(d, 75) >= 2
        p75 = float(np.percentile(d, 75)) if ok else None
        if k in keep:
            table.append((k, data['landmarks'].get(str(k), ''), b[0] / 10, ok and round(p75, 1)))
        elif ok:
            new = round(min(p75, 80) * 10)
            diffs.append((new - b[0]) / 10)
            b[0] = new
            done += 1
        else:
            unsure += 1
    U.save(data)
    a = np.abs(diffs) if diffs else np.zeros(1)
    print(f'{luogo}: aggiornati {done} di {len(data["buildings"])}, lasciati per dati incerti {unsure}, '
          f'ridisegnati a mano {len(table)}, scarto mediano {np.median(a):.1f} m')
    print('| edificio | nome | nei dati ora | LiDAR |\n|---|---|---|---|')
    for row in table:
        print('| %d | %s | %s | %s |' % (row[0], row[1], row[2], row[3] or '-'))


def in_acqua(data, X, Z):
    """Nodi dentro gli specchi d'acqua: lì il LiDAR non è affidabile."""
    wet = np.zeros(X.shape, bool)
    for rings in data['areas'].get('water', []):
        inside = np.zeros(X.shape, bool)
        for r in rings:
            p = U.unpack(r)
            for (ax, ay), (bx, by) in zip(p, np.roll(p, -1, axis=0)):
                if ay != by:
                    inside ^= ((ay > Z) != (by > Z)) & (X < ax + (Z - ay) / (by - ay) * (bx - ax))
        wet |= inside
    return wet


def terreno(data, luogo, cache, write):
    lidar = U.Lidar(cache)
    T = data['terrain']
    nx, nz, cell = T['nx'], T['nz'], T['cell']
    old = np.array(T['h'], float).reshape(nz, nx) / 10
    X, Z = maglia(T)
    total, weight = np.zeros(X.shape), np.zeros(X.shape)
    for dx in np.arange(-cell / 2, cell / 2 + 1, 2.5):
        for dz in np.arange(-cell / 2, cell / 2 + 1, 2.5):
            w = (1 - abs(dx) / (cell * 0.75)) * (1 - abs(dz) / (cell * 0.75))
            v = lidar.sample(lidar.dtm, *U.utm(X + dx, Z + dz))
            ok = np.isfinite(v)
            total[ok] += w * v[ok]
            weight[ok] += w
    wet = in_acqua(data, X, Z)
    have = (weight > 0.5 * weight.max()) & ~wet
    new = np.where(have, total / np.where(have, weight, 1), np.nan)
    if luogo in MARE:
        # y = quota sul mare meno la base; le terre sotto il livello del mare si portano al mare.
        # In acqua e dove il rilievo manca resta il terreno di prima.
        mare = -T['base']
        result = np.where(have, np.maximum(np.nan_to_num(new), 0) + mare, old)
        su = result[have] - mare
        print(f'{luogo}: nodi coperti {have.mean():.0%}, sopra il mare {(su > 0.05).mean():.0%} di questi, '
              f'mediana dove sopra {np.median(su[su > 0.05]):.2f} m, massimo {su.max():.1f} m, '
              f'scarto mediano da prima {np.median(np.abs(result - old)[have]):.2f} m')
        if write:
            T['h'] = [int(v) for v in np.round(result * 10).ravel()]
            U.save(data)
        return
    # stesso zero di prima attorno al centro: le quote scritte nel codice restano valide
    near = have & (np.hypot(X, Z) < 150)
    zero = float(np.median(new[near] - old[near]))
    diff = np.where(have, new - zero - old, 0)
    # dove il rilievo manca (oltre confine, acqua) resta la forma del vecchio terreno: la
    # correzione si prolunga dal bordo coperto in modo liscio, così non nascono scalini
    fill = np.where(have, diff, np.median(diff[have]))
    for _ in range(3000):
        p = np.pad(fill, 1, mode='edge')
        fill = np.where(have, diff, (p[:-2, 1:-1] + p[2:, 1:-1] + p[1:-1, :-2] + p[1:-1, 2:]) / 4)
    result = old + fill
    change = result - old
    print(f'{luogo}: zero {zero:.2f} m (base attuale {T["base"]}), nodi coperti {have.mean():.0%}, in acqua {wet.mean():.0%}, '
          f'scarto mediano {np.median(np.abs(change[have])):.2f} m, da {change.min():+.1f} a {change.max():+.1f} m')
    for i in sorted(propri(luogo, data)):
        p = U.unpack(data['buildings'][i][2]).mean(0)
        c, r = round((p[0] - T['x0']) / cell), round((p[1] - T['z0']) / cell)
        if 0 <= c < nx and 0 <= r < nz:
            print(f'  {i} {data["landmarks"].get(str(i), "")}: terreno da {old[r, c]:.1f} a {result[r, c]:.1f} m')
    # il salto più forte fra due nodi vicini al bordo del rilievo
    edge = np.abs(np.diff(change, axis=1))[have[:, 1:] != have[:, :-1]]
    print(f'  salto massimo al bordo del rilievo: {edge.max() if edge.size else 0:.1f} m')
    if write:
        T['h'] = [int(v) for v in np.round(result * 10).ravel()]
        T['base'] = round(zero, 1)
        U.save(data)


if __name__ == '__main__':
    command, luogo, cache = sys.argv[1:4]
    data = carica(luogo)
    if command == 'mosaico':
        mosaico(data, cache, sys.argv[4:])
    elif command == 'altezze':
        altezze(data, luogo, cache)
    elif command in ('terreno', 'confronta'):
        terreno(data, luogo, cache, command == 'terreno')
