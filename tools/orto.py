#!/usr/bin/env python3
"""Scarica dal WMS della Regione FVG i riquadri di True ortofoto 2017-2020 (IODL 2.0)
attorno alle partenze di js/luogo.js e li salva in assets/orto/.

Uso: python -I tools/orto.py piano    <cartella-originali>              (solo elenco)
     python -I tools/orto.py scarica  <cartella-originali> <luogo> ...  (serve pillow)
     python -I tools/orto.py griglia  <cartella-originali>              (tutta Udine per prova-osm, serve pillow)
"""
import io, json, math, os, re, sys, time, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ORTO = os.path.join(ROOT, 'assets', 'orto')
URL = ('https://irdat-ortofoto.regione.fvg.it/geoserver/ortofoto/ows?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap'
       '&LAYERS=ortofoto:trueorto_FVG_1720&STYLES=&CRS=CRS:84&BBOX={:.7f},{:.7f},{:.7f},{:.7f}'
       '&WIDTH=2048&HEIGHT=2048&FORMAT=image/jpeg')

# riquadri che ci sono già: angolo nord-ovest e lato, come in js/orto.js
FATTI = {'udine': [(-384, -640, 1024), (853.9, -2086, 512)],
         'talmassons': [(-535.0, -534.5, 1023.6), (-2911.3, 5811.1, 1022.0), (-3313.9, 1344.7, 511.0)]}
# zone di Udine da coprire per intero: nome, centro x, z, lato
ZONE = {'udine': [('ospedale', -480, -1540, 512), ('stadio', -2705, -2050, 1024),
                  ('volontari', -40, -1210, 512)],
        # tutta la stella: quattro quadranti da 1024 m sovrapposti di 48 m
        'palmanova': [('nordovest', -488, -488, 1024), ('nordest', 488, -488, 1024),
                      ('sudovest', -488, 488, 1024), ('sudest', 488, 488, 1024)],
        'aquileia': [('centro', 0, -100, 1024)]}
SOLO_ZONE = {'palmanova', 'aquileia'}          # le zone coprono già le partenze


def luoghi():
    """nome -> (lon0, lat0, [(partenza, lon, lat)]) letti da js/luogo.js."""
    with open(os.path.join(ROOT, 'js', 'luogo.js'), encoding='utf-8') as f:
        src = f.read()
    punto = re.compile(r"\['((?:[^'\\]|\\.)*)', ([\d.]+), ([\d.]+)")
    out = {}
    u = src.split('const UDINE = [')[1].split('\n];')[0]
    out['udine'] = (13.23545, 46.06310, [(n, float(a), float(b)) for n, a, b in punto.findall(u)])
    body = src.split('export const LUOGHI = {')[1].split('\n};')[0]
    for m in re.finditer(r"^  (\w+): \{\n.*?lon: ([\d.]+), lat: ([\d.]+),(.*?)\n  \},", body, re.M | re.S):
        out[m[1]] = (float(m[2]), float(m[3]), [(n, float(a), float(b)) for n, a, b in punto.findall(m[4])])
    return out


def piano():
    plan = {}
    for luogo, (lon0, lat0, starts) in luoghi().items():
        kx, kz = 111320 * math.cos(math.radians(lat0)), 111132
        squares = []                                    # (nome, x nordovest, z nordovest, lato)
        for nome, cx, cz, side in ZONE.get(luogo, []):
            squares.append((nome, cx - side / 2, cz - side / 2, side))

        def covered(p):
            return any(x + 100 <= p[1] <= x + s - 100 and z + 100 <= p[2] <= z + s - 100
                       for x, z, s in FATTI.get(luogo, []) + [q[1:] for q in squares])

        todo = [(n, (lo - lon0) * kx, (lat0 - la) * kz) for n, lo, la in starts]
        todo = [] if luogo in SOLO_ZONE else [p for p in todo if not covered(p)]
        while todo:
            def grow(seed):
                group = [seed]
                for p in sorted(todo, key=lambda p: math.hypot(p[1] - seed[1], p[2] - seed[2])):
                    xs, zs = [q[1] for q in group + [p]], [q[2] for q in group + [p]]
                    if p is not seed and max(max(xs) - min(xs), max(zs) - min(zs)) <= 724:
                        group.append(p)
                return group
            group = max((grow(s) for s in todo), key=len)
            xs, zs = [q[1] for q in group], [q[2] for q in group]
            span = max(max(xs) - min(xs), max(zs) - min(zs))
            side = 512 if span <= 212 and len(group) < 3 else 1024
            squares.append((group[0][0], round((min(xs) + max(xs) - side) / 2, 1),
                            round((min(zs) + max(zs) - side) / 2, 1), side))
            todo = [p for p in todo if p not in group and not covered(p)]
        plan[luogo] = []
        for nome, x, z, side in squares:
            slug = re.sub(r'[^a-z0-9]+', '-', nome.lower().replace('’', ' ').replace('à', 'a')).strip('-')
            box = (lon0 + x / kx, lat0 - (z + side) / kz, lon0 + (x + side) / kx, lat0 - z / kz)
            plan[luogo].append({'file': f'{luogo}-{slug}.jpg', 'x': x, 'z': z, 'side': side, 'box': box})
    return plan


def tile(cache, name, box):
    from PIL import Image
    p = os.path.join(cache, name + '.jpg')
    if not os.path.exists(p):
        for attempt in (1, 2):                        # un errore può essere passeggero: un solo altro tentativo
            with urllib.request.urlopen(URL.format(*box), timeout=150) as r:
                data = r.read()
                kind = r.headers.get_content_type()
            time.sleep(3)
            if kind == 'image/jpeg':
                break
        if kind != 'image/jpeg':
            sys.exit(f'il server rifiuta {name}: {data[:600]}')
        with open(p, 'wb') as f:
            f.write(data)
    return Image.open(p).convert('RGB')


def scarica(cache, names):
    from PIL import Image, ImageStat
    plan = piano()
    for luogo in names:
        for q in plan[luogo]:
            stem, n = q['file'][:-4], 2 if q['side'] > 512 else 1
            w, s, e, nord = q['box']
            big = Image.new('RGB', (2048 * n,) * 2)
            for j in range(n):                          # riga 0 = nord
                for i in range(n):
                    dx, dy = (e - w) / n, (nord - s) / n
                    box = (w + i * dx, nord - (j + 1) * dy, w + (i + 1) * dx, nord - j * dy)
                    big.paste(tile(cache, f'{stem}_{j}{i}', box), (i * 2048, j * 2048))
            small = big.resize((1024 * n,) * 2, Image.LANCZOS)
            for quality in range(85, 40, -3):
                small.save(os.path.join(ORTO, q['file']), quality=quality, optimize=True, progressive=True)
                size = os.path.getsize(os.path.join(ORTO, q['file']))
                if size < 1_500_000:
                    break
            grey = small.convert('L')
            blank = ImageStat.Stat(grey.point(lambda v: 255 if v > 250 or v < 4 else 0)).mean[0] / 255
            stat = ImageStat.Stat(small)
            q.update(size=size, quality=quality, blank=round(blank, 3), mean=[round(v) for v in stat.mean])
            print(q['file'], size, f'vuoto {blank:.1%}', 'media', q['mean'], flush=True)
        with open(os.path.join(cache, luogo + '.json'), 'w') as f:
            json.dump(plan[luogo], f)


def griglia(cache):
    """Tutta Udine a quadrati di 1300 m (2x2 tasselli di data/prova-udine), 2048 px: solo dove ci
    sono almeno 100 case. Scrive assets/orto/udine-g_I_J.jpg e data/prova-orto.json; se interrotto
    riparte da dove era."""
    from PIL import Image
    case = {}
    base = os.path.join(ROOT, 'data', 'prova-udine')
    for f in os.listdir(base):
        m = re.fullmatch(r'(-?\d+)_(-?\d+)\.json', f)
        if m:
            with open(os.path.join(base, f), encoding='utf-8') as h:
                k = (int(m[1]) // 2, int(m[2]) // 2)
                case[k] = case.get(k, 0) + len(json.load(h)['buildings'])
    lon0, lat0 = 13.23545, 46.06310
    kx, kz = 111320 * math.cos(math.radians(lat0)), 111132
    elenco = []
    for (i, j), n in sorted(case.items()):
        if n < 100:
            continue
        name, x, z, side = f'udine-g_{i}_{j}', i * 1300, j * 1300, 1300
        out = os.path.join(ORTO, name + '.jpg')
        if not os.path.exists(out):
            img = tile(cache, name, (lon0 + x / kx, lat0 - (z + side) / kz, lon0 + (x + side) / kx, lat0 - z / kz))
            for quality in range(80, 40, -4):
                img.save(out, quality=quality, optimize=True, progressive=True)
                if os.path.getsize(out) < 1_000_000:
                    break
            print(name, os.path.getsize(out), flush=True)
        elenco.append({'url': f'assets/orto/{name}.jpg', 'x': x, 'z': z, 'side': side})
    with open(os.path.join(ROOT, 'data', 'prova-orto.json'), 'w', encoding='utf-8') as f:
        json.dump(elenco, f, separators=(',', ':'))
    print(len(elenco), 'riquadri')


if __name__ == '__main__':
    command, cache = sys.argv[1:3]
    os.makedirs(cache, exist_ok=True)
    if command == 'piano':
        for luogo, squares in piano().items():
            for q in squares:
                print(luogo, q['file'], q['side'], q['x'], q['z'])
    elif command == 'griglia':
        griglia(cache)
    else:
        scarica(cache, sys.argv[3:])
