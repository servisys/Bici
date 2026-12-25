#!/usr/bin/env python3
"""La rete ferroviaria di tutta la carta del Friuli, per il treno: genera
data/binari.json. Binari veri (Overture/OSM) con gallerie e ponti; i vertici
dove due linee si toccano coincidono, così il gioco non deve cercare gli scambi.

Uso:  python tools/build_binari.py [copia.pkl]
"""
import heapq, io, json, math, os, pickle, sys, urllib.request
import numpy as np
from PIL import Image
from shapely import wkb
from shapely.ops import substring
from shapely.geometry import LineString, Point, Polygon
import build_udine as U
from build_friuli import BB

# dove nei dati il binario si interrompe e nella realtà continua: si uniscono le
# due punte (lon, lat di ciascuna). Li trova controlla() qui sotto.
BUCHI = []


def scarica(copia):
    if copia and os.path.exists(copia):
        return pickle.load(open(copia, 'rb'))
    import pyarrow.compute as pc
    righe = U.opener()('theme=transportation/type=segment/', ['class', 'subtype', 'rail_flags', 'connectors', 'geometry'],
                       BB, pc.field('subtype') == 'rail')
    if copia:
        pickle.dump(righe, open(copia, 'wb'))
    return righe


def friuli():
    """La regione, coi confini di data/confini.json (il mare si chiude a mano): oltre
    confine il terreno della carta non basta a dare ai binari quote credibili."""
    with open(os.path.join(os.path.dirname(__file__), '..', 'data', 'confini.json')) as f:
        c = json.load(f)
    veneto, si, at = (list(zip(c[k][0][::2], c[k][0][1::2])) for k in ('veneto', 'si', 'at'))
    vicino = lambda linea, p: min(range(len(linea)), key=lambda i: math.dist(linea[i], p))
    giro = veneto + at[vicino(at, veneto[-1]):] + si + [(13.10, 45.55)]
    regione = Polygon([U.project(Point(*p)).coords[0] for p in giro]).buffer(150)
    # la linea che da Gorizia passa a Nova Gorica resta: la stazione è fra le partenze del gioco
    nova = Polygon([U.project(Point(*p)).coords[0] for p in ((13.60, 45.918), (13.66, 45.918), (13.66, 45.965), (13.60, 45.965))])
    return regione.union(nova)


def pezzi(righe, dentro):
    """[segnali, punti in metri]: 1 ponte, 2 linea aerea, 8 galleria."""
    for r in righe:
        if r['class'] != 'standard_gauge':
            continue
        segni = [(v, *(f.get('between') or (0, 1))) for f in (r.get('rail_flags') or []) for v in f.get('values') or []]
        g = U.project(wkb.loads(r['geometry']))
        nodi = [c['at'] for c in r.get('connectors') or []]
        tagli = sorted({0.0, 1.0, *nodi, *(x for _, a, b in segni for x in (a, b))})
        for a, b in zip(tagli, tagli[1:]):
            qui = {v for v, x, y in segni if x <= (a + b) / 2 <= y}
            if qui & {'is_abandoned', 'is_under_construction', 'is_disused'} or (b - a) * g.length < 0.2:
                continue
            ln = substring(g, a, b, normalized=True).simplify(0.6)
            if ln.geom_type != 'LineString':
                continue
            if not dentro.contains(ln):
                ln = ln.intersection(dentro)
            for tratto in getattr(ln, 'geoms', [ln]):
                if isinstance(tratto, LineString) and tratto.length > 0.2:
                    yield [(1 if 'is_bridge' in qui else 0) | 2 | (8 if 'is_tunnel' in qui else 0), list(tratto.coords)]


PASSO = 40            # un punto ogni tanti metri: il profilo si calcola su di loro
PENDENZA = 0.025      # la massima: 25 metri per chilometro, come una ferrovia vera
Z = 13                # tessere di quota (Terrain Tiles), circa 13 m a pixel


def cuci(linee):
    """I binari diventano una rete sola: i punti che si toccano coincidono, le interruzioni dei
    dati si chiudono con un raccordo diritto, e quello che resta staccato (tronconi oltre
    confine, binari isolati) si toglie: il treno non ci arriverebbe mai."""
    punti, casella = [], {}

    def nodo(x, z):
        a, b = int(x // 3), int(z // 3)
        for i in (a - 1, a, a + 1):
            for j in (b - 1, b, b + 1):
                for n in casella.get((i, j), ()):
                    if math.dist(punti[n], (x, z)) < 1.2:
                        return n
        casella.setdefault((a, b), []).append(len(punti))
        punti.append((x, z))
        return len(punti) - 1
    file_ = []
    for segni, p in linee:
        fila = [nodo(*p[0])]
        for (ax, az), (bx, bz) in zip(p, p[1:]):
            k_ = max(1, math.ceil(math.hypot(bx - ax, bz - az) / 20))
            for k in range(1, k_ + 1):
                n = nodo(ax + (bx - ax) * k / k_, az + (bz - az) * k / k_)
                if n != fila[-1]:
                    fila.append(n)
        if len(fila) > 1:
            file_.append((segni, fila))
    vicini = [set() for _ in punti]
    for _, f in file_:
        for a, b in zip(f, f[1:]):
            vicini[a].add(b)
            vicini[b].add(a)
    griglia = {}
    for i, (x, z) in enumerate(punti):
        griglia.setdefault((int(x // 100), int(z // 100)), []).append(i)

    def intorno(i, r):
        x, z = punti[i]
        k = int(r // 100) + 1
        for a in range(int(x // 100) - k, int(x // 100) + k + 1):
            for b in range(int(z // 100) - k, int(z // 100) + k + 1):
                for j in griglia.get((a, b), ()):
                    d = math.dist(punti[i], punti[j])
                    if d <= r and j != i:
                        yield d, j

    def angolo(a, b, c):
        """Di quanto si gira in b, arrivando da a e andando verso c."""
        (ax, az), (bx, bz), (cx, cz) = punti[a], punti[b], punti[c]
        d = math.atan2(cx - bx, cz - bz) - math.atan2(bx - ax, bz - az)
        return abs(math.atan2(math.sin(d), math.cos(d)))

    def dietro(e):
        prima, qui, d = e, next(iter(vicini[e])), 0
        d = math.dist(punti[prima], punti[qui])
        while d < 40 and len(vicini[qui]) == 2:
            dopo = next(j for j in vicini[qui] if j != prima)
            d += math.dist(punti[qui], punti[dopo])
            prima, qui = qui, dopo
        return qui

    def vicino_in_rete(e, lontano):
        visti, coda = {e: 0}, [e]
        while coda:
            a = coda.pop()
            for b in vicini[a]:
                d = visti[a] + math.dist(punti[a], punti[b])
                if d < lontano and d < visti.get(b, 1e18):
                    visti[b] = d
                    coda.append(b)
        return visti
    raccordi = []

    def lega(a, b):
        vicini[a].add(b)
        vicini[b].add(a)
        raccordi.append((2, [a, b]))

    def passa(da, e, j):
        """Il treno può andare da e a j e proseguire?"""
        return angolo(da, e, j) < 0.6 and any(angolo(e, j, k) < 0.9 for k in vicini[j])

    # 1. interruzioni sulla linea: una punta con altro binario proprio davanti
    for e in [i for i in range(len(punti)) if len(vicini[i]) == 1]:
        if len(vicini[e]) != 1:
            continue
        b, gia = dietro(e), vicino_in_rete(e, 1500)
        scelte = []
        for d, j in intorno(e, 450):
            if j in gia or not passa(b, e, j):
                continue
            di_fronte = len(vicini[j]) == 1
            if d <= 40 or (di_fronte and angolo(b, e, j) < 0.35):
                scelte.append((d if d <= 40 else d + 40, j))
        if scelte:
            lega(e, min(scelte)[1])

    def pezzi_():
        di, gruppi = [-1] * len(punti), []
        for i in range(len(punti)):
            if di[i] < 0 and vicini[i]:
                di[i], coda, qui = len(gruppi), [i], []
                while coda:
                    a = coda.pop()
                    qui.append(a)
                    for b in vicini[a]:
                        if di[b] < 0:
                            di[b] = len(gruppi)
                            coda.append(b)
                gruppi.append(qui)
        return di, gruppi

    # 2. i pezzi staccati si attaccano alla rete principale, se c'è come farlo entro 600 m
    while True:
        di, gruppi = pezzi_()
        grande = max(range(len(gruppi)), key=lambda g: len(gruppi[g]))
        uniti = 0
        for g, qui in enumerate(gruppi):
            if g == grande:
                continue
            scelte = [(d, e, j) for e in qui if len(vicini[e]) == 1 for d, j in intorno(e, 600)
                      if di[j] == grande and (d <= 5 or passa(dietro(e), e, j))]
            if scelte:
                _, e, j = min(scelte)
                lega(e, j)
                uniti += 1
        if not uniti:
            break
    tieni = set(gruppi[grande])
    tolti = sum(math.dist(punti[a], punti[b]) for _, f in file_ for a, b in zip(f, f[1:]) if a not in tieni)
    print(f'raccordi aggiunti {len(raccordi)} ({sum(math.dist(punti[a], punti[b]) for _, (a, b) in raccordi):.0f} m), '
          f'binari staccati tolti {tolti / 1000:.1f} km')
    for _, (a, b) in raccordi:
        if math.dist(punti[a], punti[b]) > 60:
            print('  raccordo lungo', round(math.dist(punti[a], punti[b])), 'm a', punti[a])
    return [[segni, [punti[i] for i in f]] for segni, f in file_ + raccordi if f[0] in tieni]


def quote(punti):
    """Quota del terreno (m) nei punti [(x, z) in metri], interpolata."""
    tessere = {}

    def pixel(i, j):
        k = (i // 256, j // 256)
        if k not in tessere:
            url = f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{k[0]}/{k[1]}.png'
            for giro in range(5):
                try:
                    raw = urllib.request.urlopen(url, timeout=60).read()
                    break
                except Exception:
                    if giro == 4:
                        raise
            a = np.asarray(Image.open(io.BytesIO(raw)).convert('RGB'), np.float32)
            tessere[k] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
        return float(tessere[k][j % 256, i % 256])

    # da metri a gradi: la proiezione è lineare, bastano due punti
    ox, oz = U.project(Point(U.LON0, U.LAT0)).coords[0]
    ux, uz = U.project(Point(U.LON0 + 1, U.LAT0 + 1)).coords[0]
    n, out = 256 * 2 ** Z, []
    for x, z in punti:
        lon, lat = U.LON0 + (x - ox) / (ux - ox), U.LAT0 + (z - oz) / (uz - oz)
        px = (lon + 180) / 360 * n - 0.5
        py = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n - 0.5
        i, j = int(px), int(py)
        fx, fy = px - i, py - j
        out.append((pixel(i, j) * (1 - fx) + pixel(i + 1, j) * fx) * (1 - fy)
                   + (pixel(i, j + 1) * (1 - fx) + pixel(i + 1, j + 1) * fx) * fy)
    return out


def profila(linee):
    """Il profilo dei binari, calcolato su tutta la rete insieme: il terreno si addolcisce lungo
    la linea (in galleria non conta) e la pendenza si limita, metà riempiendo e metà scavando.
    Restituisce, per ogni linea, [segnali, punti fitti, quote]."""
    indice, punti, nodi = {}, [], []

    def nodo(x, z):
        k = (round(x), round(z))
        if k not in indice:
            indice[k] = len(punti)
            punti.append((x, z))
        return indice[k]
    aperto, coppie = set(), []
    for segni, p in linee:
        fila = [nodo(*p[0])]
        for (ax, az), (bx, bz) in zip(p, p[1:]):
            pezzi_ = max(1, math.ceil(math.hypot(bx - ax, bz - az) / PASSO))
            for k in range(1, pezzi_ + 1):
                n = nodo(ax + (bx - ax) * k / pezzi_, az + (bz - az) * k / pezzi_)
                if n != fila[-1]:
                    coppie.append((fila[-1], n))
                    if not segni & 8:
                        aperto.update((fila[-1], n))
                    fila.append(n)
        nodi.append((segni, fila))
    N = len(punti)
    a = np.array([c[0] for c in coppie] + [c[1] for c in coppie])
    b = np.array([c[1] for c in coppie] + [c[0] for c in coppie])
    lungo = np.array([math.dist(punti[i], punti[j]) for i, j in zip(a, b)])
    peso = 1 / np.maximum(5, lungo)
    somma = np.bincount(a, peso, N)
    terra = np.array(quote(punti))
    fisso = np.array([i in aperto for i in range(N)])

    def media(y):
        return (y + np.bincount(a, peso * y[b], N) / np.maximum(somma, 1e-9)) / 2
    # le gallerie: una linea tesa fra gli imbocchi (gradiente coniugato; anche quelle di 10 km)
    libero = (~fisso) & (somma > 0)
    applica = lambda v: np.where(libero, somma * v - np.bincount(a, peso * np.where(libero, v, 0)[b], N), 0)
    r = np.where(libero, np.bincount(a, peso * np.where(libero, 0, terra)[b], N), 0)
    x, p = np.zeros(N), r.copy()
    rr = r @ r
    while rr > 1e-10:
        q = applica(p)
        alfa = rr / (p @ q)
        x += alfa * p
        r -= alfa * q
        rr, prima = r @ r, rr
        p = r + rr / prima * p
    y = np.where(libero, x, terra)
    for _ in range(250):
        y = np.where(somma > 0, media(y), y)

    vicini = [[] for _ in range(N)]
    for i, j, d in zip(a, b, lungo):
        vicini[i].append((int(j), float(d)))

    def inviluppo(verso):
        e = (verso * y).tolist()
        coda = [(-v, i) for i, v in enumerate(e)]
        heapq.heapify(coda)
        while coda:
            v, i = heapq.heappop(coda)
            if -v < e[i]:
                continue
            for j, d in vicini[i]:
                w = e[i] - PENDENZA * d
                if w > e[j] + 0.01:
                    e[j] = w
                    heapq.heappush(coda, (-w, j))
        return verso * np.array(e)
    y = (inviluppo(1) + inviluppo(-1)) / 2
    for _ in range(60):                 # raccordi fra una pendenza e l'altra
        y = np.where(somma > 0, media(y), y)
    d = y - terra
    print('terreno scavato/riempito sui tratti aperti, m (50/90/99%):', np.percentile(np.abs(d[fisso]), [50, 90, 99]).round(1))
    return [[segni, [punti[i] for i in fila], [float(y[i]) for i in fila]] for segni, fila in nodi]


def main():
    linee = list(pezzi(scarica(sys.argv[1] if len(sys.argv) > 1 else None), friuli()))
    for a, b in BUCHI:
        linee.append([2, [U.project(Point(*p)).coords[0] for p in (a, b)]])
    linee = cuci(linee)
    profilate = profila(linee)
    out = os.path.join(os.path.dirname(__file__), '..', 'data', 'binari.json')
    with open(out, 'w', encoding='utf-8') as f:
        # per ogni linea: segnali, punti (differenze in dm) e quote sul mare (differenze in dm)
        json.dump({'rails': [[s, U.pack(p), np.diff(np.round(np.array(h) * 10).astype(int), prepend=0).tolist()]
                             for s, p, h in profilate]}, f, separators=(',', ':'))
    print(f'tratti {len(linee)}  km {sum(math.dist(a, b) for _, p in linee for a, b in zip(p, p[1:])) / 1000:.0f}  '
          f'json {os.path.getsize(out) / 1e6:.2f} MB')


if __name__ == '__main__':
    main()
