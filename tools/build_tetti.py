#!/usr/bin/env python3
"""Forme vere dei tetti dal rilievo LiDAR della Regione FVG (quote ortometriche,
griglia 0,5 m, EPSG:6708). Vedi tools/TETTI.md.

Uso:  pip install numpy pyproj
      python -I tools/build_tetti.py <luogo> <dati> [--riquadro x0,z0,x1,z1] [--resoconto file.json]

<dati> è un ritaglio .npz (dtm, dbm in centimetri, x0, y0, passo, zero) oppure la
cartella di cache di lidar_udine.py / lidar_luogo.py (comando "mosaico").

Per ogni edificio si cerca un albero di tagli sulla pianta: ogni taglio è una
retta (colmo, displuvio, compluvio o salto di quota), ogni foglia un piano.
Nel gioco js/tetti.js ritaglia la pianta vera con quelle rette: la pianta non
cambia e non possono uscire forme non valide. Dove i dati non bastano
l'edificio resta com'era. Scrive data/tetti/<luogo>/.
"""
import argparse, json, math, os, sys
import numpy as np

TOOLS = os.path.dirname(os.path.abspath(__file__))
sys.path.append(TOOLS)                      # con -I la cartella dello script non è nel path
import lidar_udine as U

ROOT = os.path.dirname(TOOLS)
CHUNK = 250                 # come js/world.js
GRANDE = 90                 # come HUGE in js/world.js: sempre disegnati, file a parte
TRONCA = 0.6                # m: oltre, un punto conta come "fuori piano" e non di più
VICINO = 0.35               # m: punto spiegato dal piano
PENDENZA = 1.6              # pendenza massima di una falda (58°)
MINIMI = 14                 # punti per foglia (3,5 m²)
PREZZO = 10                 # guadagno minimo di un taglio, in punti fuori piano
FONDO = 7                   # tagli uno dentro l'altro, al massimo (sotto la soglia d'isolato)
ISOLATO = 1200              # punti (300 m²): sopra, la pianta si spezza in ogni caso


# ---- dati --------------------------------------------------------------------

class Rilievo:
    def __init__(self, path):
        if os.path.isdir(path):
            L = U.Lidar(path)
            self.x0, self.y0, self.passo = L.m['x0'], L.m['y0'], U.STEP
            self.dtm, self.dbm = L.dtm, L.dbm
        else:
            z = np.load(path, allow_pickle=False)
            self.x0, self.y0, self.passo = float(z['x0']), float(z['y0']), float(z['passo'])
            zero = float(z['zero'])
            self.dtm, self.dbm = (np.where(z[k] == 65535, np.nan, z[k] / 100 + zero).astype(np.float32)
                                  for k in ('dtm', 'dbm'))

    def leggi(self, a, e, n):
        i = np.round((e - self.x0) / self.passo).astype(int)
        j = np.round((n - self.y0) / self.passo).astype(int)
        ok = (i >= 0) & (i < a.shape[1]) & (j >= 0) & (j < a.shape[0])
        out = np.full(np.shape(e), np.nan, np.float32)
        out[ok] = a[j[ok], i[ok]]
        return out


def aggancio(origine):
    """Trasformazione affine gioco (x, z) -> EPSG:6708, esatta al centimetro su pochi km."""
    U.LON0, U.LAT0 = origine
    U.KX = 111320 * math.cos(math.radians(U.LAT0))
    g = np.array([[x, z] for x in (-4000, 0, 4000) for z in (-4000, 0, 4000)], float)
    e, n = U.utm(g[:, 0], g[:, 1])
    A = np.column_stack([g, np.ones(len(g))])
    M = np.linalg.lstsq(A, np.column_stack([e, n]), rcond=None)[0]     # 3x2
    return M, np.linalg.inv(M[:2])


# ---- geometria ----------------------------------------------------------------

def anelli(rings):
    return [U.unpack(r) for r in rings]


def dentro(punti, rings):
    """Punti interni (pari-dispari, i cortili restano fuori) e distanza dal bordo."""
    x, z = punti[:, 0], punti[:, 1]
    inside = np.zeros(len(x), bool)
    bordo = np.full(len(x), np.inf)
    for p in rings:
        for (ax, az), (bx, bz) in zip(p, np.roll(p, -1, axis=0)):
            dx, dz = bx - ax, bz - az
            if dz:
                inside ^= ((az > z) != (bz > z)) & (x < ax + (z - az) / dz * dx)
            t = np.clip(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz or 1), 0, 1)
            bordo = np.minimum(bordo, np.hypot(x - ax - t * dx, z - az - t * dz))
    return inside, bordo


def campiona(ril, M, inv, rings, scarto):
    """I pixel del rilievo dentro la pianta: coordinate del gioco, quota della superficie."""
    tutti = np.concatenate(rings) + scarto
    en = np.column_stack([tutti, np.ones(len(tutti))]) @ M
    lo, hi = en.min(0), en.max(0)
    p = ril.passo
    i0, j0 = math.floor((lo[0] - ril.x0) / p), math.floor((lo[1] - ril.y0) / p)
    i1, j1 = math.ceil((hi[0] - ril.x0) / p) + 1, math.ceil((hi[1] - ril.y0) / p) + 1
    if i0 < 0 or j0 < 0 or i1 > ril.dbm.shape[1] or j1 > ril.dbm.shape[0]:
        return None
    E, N = np.meshgrid(ril.x0 + np.arange(i0, i1) * p, ril.y0 + np.arange(j0, j1) * p)
    g = (np.column_stack([E.ravel(), N.ravel()]) - M[2]) @ inv - scarto
    inside, bordo = dentro(g, rings)
    q = np.asarray(ril.dbm[j0:j1, i0:i1], float).ravel()
    keep = inside & np.isfinite(q)
    return g[keep], q[keep], bordo[keep], int(inside.sum())


def terreno_alto(ril, M, rings, scarto):
    """Il terreno più alto lungo il perimetro: la stessa base del gioco (hi in world.js)."""
    r = rings[0] + scarto
    pts = np.concatenate([a + (b - a) * np.linspace(0, 1, max(2, int(np.hypot(*(b - a)))), endpoint=False)[:, None]
                          for a, b in zip(r, np.roll(r, -1, axis=0))])
    en = np.column_stack([pts, np.ones(len(pts))]) @ M
    d = ril.leggi(ril.dtm, en[:, 0], en[:, 1])
    d = d[np.isfinite(d)]
    return float(d.max()) if len(d) else None


def scarto_medio(ril, M, edifici):
    """Spostamento rigido (metri) delle piante che le fa combaciare meglio coi bordi del rilievo."""
    dentri, fuori = [], []
    for rings in edifici:
        for a, b in zip(rings[0], np.roll(rings[0], -1, axis=0)):
            d = b - a
            l = math.hypot(*d)
            if l < 4:
                continue
            n = np.array([-d[1], d[0]]) / l
            meta = (a + b) / 2
            verso = 1 if dentro((meta + n * 0.5)[None], rings)[0][0] else -1
            for t in np.arange(1, l - 1, 1.5) / l:
                p = a + d * t
                dentri.append(p + n * verso * 0.6)
                fuori.append(p - n * verso * 0.6)
    if len(dentri) < 100:
        return np.zeros(2), 0.0, 0.0
    I, O = np.array(dentri), np.array(fuori)

    def voto(s):
        v = []
        for P in (I, O):
            en = np.column_stack([P + s, np.ones(len(P))]) @ M
            v.append(ril.leggi(ril.dbm, en[:, 0], en[:, 1]) - ril.leggi(ril.dtm, en[:, 0], en[:, 1]))
        d = v[0] - v[1]
        return float(np.nanmean(np.clip(d, -6, 6)))

    passi = np.arange(-3, 3.01, 0.25)
    voti = {(dx, dz): voto(np.array([dx, dz])) for dx in passi for dz in passi}
    top = max(voti.values())
    # il massimo è un pianoro largo quanto un pixel o due: se ne prende il centro
    soglia = top - 0.03 * abs(top - voti[(0.0, 0.0)]) - 1e-9
    pianoro = [k for k, v in voti.items() if v >= soglia]
    best = np.mean(pianoro, axis=0)
    return best, voto(best), voti[(0.0, 0.0)]


# ---- ricerca dei piani e dei tagli --------------------------------------------

def adatta(P, h, giri=3):
    """Piano h = c + gx·x + gz·z pesato contro gli estranei (comignoli, alberi, abbaini)."""
    A = np.column_stack([np.ones(len(P)), P])
    w = np.ones(len(P))
    for _ in range(giri):
        c = np.linalg.lstsq(A * w[:, None], h * w, rcond=None)[0]
        w = 1 / np.maximum(1, np.abs(A @ c - h) / 0.12) ** 1.5
    return c


def piani_candidati(P, h, rng, massimo=10):
    """RANSAC in sequenza sui punti vicini, più il piano orizzontale a più quote."""
    piani = []
    liberi = np.arange(len(P))
    while len(liberi) >= MINIMI and len(piani) < massimo:
        Q, q = P[liberi], h[liberi]
        semi = rng.integers(len(Q), size=160)
        prove = []
        for s in semi:
            d = np.abs(Q - Q[s]).max(1)
            vicini = np.flatnonzero(d < 1.6)
            if len(vicini) < 6:
                continue
            tre = rng.choice(vicini, 3, replace=False)
            A = np.column_stack([np.ones(3), Q[tre]])
            if abs(np.linalg.det(A)) < 0.2:
                continue
            c = np.linalg.solve(A, q[tre])
            if math.hypot(c[1], c[2]) <= PENDENZA:
                prove.append(c)
        if not prove:
            break
        C = np.array(prove)
        buoni = np.abs(C[:, 0] + Q @ C[:, 1:].T - q[:, None]) < 0.2
        k = int(buoni.sum(0).argmax())
        sel = buoni[:, k]
        if sel.sum() < MINIMI:
            break
        c = adatta(Q[sel], q[sel])
        if math.hypot(c[1], c[2]) > PENDENZA:
            c = C[k]
        piani.append(c)
        liberi = liberi[np.abs(c[0] + Q @ c[1:] - q) >= 0.25]
    for quota in np.quantile(h, [0.15, 0.35, 0.5, 0.65, 0.85]):
        piani.append(np.array([quota, 0.0, 0.0]))
    return np.array(piani)


def assi(rings):
    """La direzione prevalente dei muri (e la sua perpendicolare)."""
    d = np.roll(rings[0], -1, axis=0) - rings[0]
    l = np.hypot(*d.T)
    a = np.arctan2(d[:, 1], d[:, 0]) * 4
    t = math.atan2((l * np.sin(a)).sum(), (l * np.cos(a)).sum()) / 4
    return t, t + math.pi / 2


def rette(P, piani, direzioni, muri):
    """Tagli possibili (nx, nz, c): lungo gli assi dell'edificio e dove due falde si incontrano."""
    out = []
    for nx, nz, c in muri:                     # il prolungamento dei muri: corpi aggiunti, ali
        s = P @ np.array([nx, nz])
        if s.min() + 0.8 < c < s.max() - 0.8:
            out.append((nx, nz, c))
    for t in direzioni:
        n = np.array([math.cos(t), math.sin(t)])
        s = P @ n
        for c in np.arange(math.floor(s.min() * 2) / 2 + 1, s.max() - 0.9, 0.5):
            out.append((n[0], n[1], c))
    for i in range(len(piani)):
        for j in range(i + 1, len(piani)):
            g = piani[i][1:] - piani[j][1:]
            l = math.hypot(*g)
            if l < 0.12:
                continue                    # parallele: le separa un taglio lungo gli assi
            n, c = g / l, (piani[j][0] - piani[i][0]) / l
            s = P @ n
            if s.min() + 0.8 < c < s.max() - 0.8:
                out.append((n[0], n[1], c))
    return np.array(out) if out else np.empty((0, 3))


def muri(rings, rif):
    out = []
    for p in rings:
        for a, b in zip(p - rif, np.roll(p, -1, axis=0) - rif):
            d = b - a
            l = math.hypot(*d)
            if l >= 3:
                n = np.array([-d[1], d[0]]) / l
                out.append((n[0], n[1], float(a @ n)))
    return out


def albero(P, h, direzioni, rng, piani=None, fondo=0):      # direzioni = (assi, rette dei muri)
    # sugli isolati si spezza comunque, e ogni pezzo cerca le falde sue
    grande = len(P) > ISOLATO
    if piani is None or len(P) > ISOLATO // 2:
        if len(P) > 2500:
            k = rng.choice(len(P), 2500, replace=False)
            piani = piani_candidati(P[k], h[k], rng, 16)
        else:
            piani = piani_candidati(P, h, rng, 10)
    costi = np.minimum(np.abs(piani[:, 0] + P @ piani[:, 1:].T - h[:, None]) / TRONCA, 1) ** 2
    somme = costi.sum(0)
    k = int(somme.argmin())
    foglia = adatta(P, h)
    r = np.minimum(np.abs(foglia[0] + P @ foglia[1:] - h) / TRONCA, 1) ** 2
    if r.sum() > somme[k] or math.hypot(*foglia[1:]) > PENDENZA:
        foglia, r = piani[k], costi[:, k]
    costo = float(r.sum())
    if fondo >= FONDO or len(P) < 2 * MINIMI or (costo < PREZZO and not grande):
        return {'piano': foglia}
    L = rette(P, piani, *direzioni)
    if not len(L):
        return {'piano': foglia}
    lato = (P @ L[:, :2].T - L[:, 2] < 0).astype(np.float32)        # punti x rette
    n = lato.sum(0)
    valide = (n >= MINIMI) & (len(P) - n >= MINIMI)
    if not valide.any():
        return {'piano': foglia}
    L, lato = L[valide], lato[:, valide]
    sotto = lato.T @ costi.astype(np.float32)                       # rette x piani
    totale = sotto.min(1) + (somme - sotto).min(1)
    b = int(totale.argmin())
    if costo - totale[b] < PREZZO and not (grande and costo > 0.05 * len(P)):
        return {'piano': foglia}
    m = lato[:, b] > 0
    giu = 0 if grande else 1
    return {'retta': L[b], 'a': albero(P[m], h[m], direzioni, rng, piani, fondo + giu),
            'b': albero(P[~m], h[~m], direzioni, rng, piani, fondo + giu)}


def pota(t, P, h):
    """Dopo i tagli: foglie gemelle riunite e colmi portati sull'incontro esatto delle falde."""
    if 'piano' in t:
        return t
    n, c = t['retta'][:2], t['retta'][2]
    m = P @ n - c < 0
    t['a'], t['b'] = pota(t['a'], P[m], h[m]), pota(t['b'], P[~m], h[~m])
    a, b = t['a'], t['b']
    if 'piano' not in a or 'piano' not in b:
        return t
    pa, pb = a['piano'], b['piano']
    if np.abs(pa[0] + P @ pa[1:] - (pb[0] + P @ pb[1:])).max() < 0.25:
        c_ = adatta(P, h)
        return {'piano': c_}
    g = pa[1:] - pb[1:]
    l = math.hypot(*g)
    if l < 0.12:
        return t
    nn, cc = g / l, (pb[0] - pa[0]) / l
    if nn @ n < 0:
        nn, cc, t['a'], t['b'] = -nn, -cc, b, a
    if nn @ n > math.cos(math.radians(12)):
        centro = P.mean(0)
        piede = centro + n * (c - centro @ n)                    # sulla retta di prima
        if abs(piede @ nn - cc) < 0.3:
            errore = lambda: np.minimum(np.abs(quota(t, P) - h), TRONCA).sum()
            vecchia, prima = t['retta'], errore()
            t['retta'] = np.array([nn[0], nn[1], cc])
            if errore() > prima * 1.02 + 0.5:
                t['retta'] = vecchia
    return t


def quota(t, P):
    out = np.empty(len(P))
    if 'piano' in t:
        return t['piano'][0] + P @ t['piano'][1:]
    m = P @ t['retta'][:2] - t['retta'][2] < 0
    out[m] = quota(t['a'], P[m])
    out[~m] = quota(t['b'], P[~m])
    return out


def foglie(t):
    return [t['piano']] if 'piano' in t else foglie(t['a']) + foglie(t['b'])


def impacchetta(t):
    """Foglia [quota cm, pendenza x ‰, pendenza z ‰]; taglio [angolo 0,1°, distanza cm, sotto, sopra]."""
    if 'piano' in t:
        c, gx, gz = t['piano']
        return [round(c * 100), round(gx * 1000), round(gz * 1000)]
    nx, nz, c = t['retta']
    return [round(math.degrees(math.atan2(nz, nx)) * 10), round(c * 100), impacchetta(t['a']), impacchetta(t['b'])]


def ricostruisci(ril, M, inv, rings, scarto, seme):
    """(voce, qualità, numeri) per un edificio; voce None = resta il tetto del gioco."""
    s = campiona(ril, M, inv, rings, scarto)
    if s is None:
        return None, 'fuori dal rilievo', None
    g, q, bordo, attesi = s
    base = terreno_alto(ril, M, rings, scarto)
    if base is None or len(q) < max(24, 0.7 * attesi):
        return None, 'pochi punti', None
    h = q - base
    nucleo = bordo >= 0.5
    if nucleo.sum() < max(24, 0.4 * len(h)):
        nucleo = np.ones(len(h), bool)
    if (h[nucleo] > 2).mean() < 0.8:
        return None, 'pianta senza tetto nel rilievo', None
    rif = rings[0][0]
    P, hh = g[nucleo] - rif, h[nucleo]
    alti = hh > 2                              # cortiletti e margini a terra non fanno tetto
    P, hh = P[alti], hh[alti]
    rng = np.random.default_rng(seme)
    if len(P) > 16000:
        k = rng.choice(len(P), 16000, replace=False)
        P, hh = P[k], hh[k]
    t = albero(P, hh, (assi(rings), muri(rings, rif)), rng)
    t = pota(t, P, hh)
    # ai margini una falda può scappare dalle quote viste: si ferma lì (lo fa anche js/tetti.js)
    lo = max(2.0, float(np.percentile(hh, 0.5)) - 0.5)
    alto = float(np.percentile(hh, 99.5)) + 0.6
    r = np.abs(np.clip(quota(t, P), lo, alto) - hh)
    spiegati, medio = float((r < VICINO).mean()), float(np.sqrt(np.mean(np.minimum(r, 1) ** 2)))
    numeri = {'spiegati': round(spiegati, 3), 'errore': round(medio, 3), 'falde': len(foglie(t)),
              'punti': int(len(P)), 'quota': round(float(np.median(hh)), 2)}
    if spiegati < 0.62:
        return None, 'forma non spiegata dai piani (alberi, coperture complesse)', numeri
    classe = 'A' if spiegati >= 0.82 else 'B'
    voce = {'p': [round(rif[0] * 10), round(rif[1] * 10)], 'q': classe,
            'h': [round(lo * 100), round(alto * 100)],
            't': impacchetta(t)}
    return voce, classe, numeri


# ---- tutto il luogo -------------------------------------------------------------

def esclusi(luogo, data):
    """Edifici che il gioco disegna a mano: hanno la precedenza sul rilievo."""
    ids = set()
    if luogo == 'udine':
        with open(os.path.join(ROOT, 'js', 'data.js'), encoding='utf-8') as f:
            src = f.read().split('function correzioniUdine')[1].split('\n}')[0]
        import re
        ids |= {int(i) for i in re.findall(r'buildings\[(\d+)\]\.(?:skip|own)', src)}
        for lista in re.findall(r'for \(const i of \[([\d, ]+)\]\)', src):
            ids |= {int(v) for v in lista.split(',')}
        ids |= monumenti_udine(data)
    else:
        import lidar_luogo
        ids |= lidar_luogo.propri(luogo, data)
    return ids


def monumenti_udine(data):
    """Gli edifici sostituiti da un modello in js/landmarks.js (stesse regole di landmarkOf)."""
    import re
    with open(os.path.join(ROOT, 'js', 'landmarks.js'), encoding='utf-8') as f:
        src = f.read().split('const TARGETS')[1].split('];')[0]
    nomi = {a or b for a, b in re.findall(r"""name: (?:'((?:[^'\\]|\\.)*)'|"([^"]*)")""", src)}
    nomi = {n.replace("\\'", "'") for n in nomi}
    ids = {int(i) for i, n in data.get('landmarks', {}).items() if n in nomi}
    for x, z in re.findall(r'at: \[([-\d.]+), ([-\d.]+)\]', src):
        for k, (_, _, *r) in enumerate(data['buildings']):
            p = U.unpack(r[0])
            c = (p.min(0) + p.max(0)) / 2
            if math.hypot(c[0] - float(x), c[1] - float(z)) < 7 and np.ptp(p[:, 0]) < 25:
                ids.add(k)
    return ids


def costruisci(luogo, data, ril, riquadro=None, log=print):
    M, inv = aggancio(data['origin'])
    edifici = {}
    for k, (_, _, *r) in enumerate(data['buildings']):
        rings = anelli(r)
        c = (rings[0].min(0) + rings[0].max(0)) / 2
        if riquadro and not (riquadro[0] <= c[0] < riquadro[2] and riquadro[1] <= c[1] < riquadro[3]):
            continue
        edifici[k] = rings
    scarto, voto, prima = scarto_medio(ril, M, list(edifici.values())[:600])
    log(f'allineamento: piante spostate di x {scarto[0]:+.2f} z {scarto[1]:+.2f} m '
        f'(contrasto ai bordi {prima:.2f} -> {voto:.2f} m)')
    fuori = esclusi(luogo, data)
    tasselli, grandi, registro = {}, {}, {}
    for n, (k, rings) in enumerate(edifici.items()):
        if k in fuori:
            registro[k] = {'esito': 'modellato a mano'}
            continue
        voce, esito, numeri = ricostruisci(ril, M, inv, rings, scarto, k)
        registro[k] = {'esito': esito, **(numeri or {})}
        if voce:
            lato = (rings[0].max(0) - rings[0].min(0)).max()
            x, z = rings[0][0]
            dove = grandi if lato > GRANDE else tasselli.setdefault(f'{math.floor(x / CHUNK)}_{math.floor(z / CHUNK)}', {})
            dove[str(k)] = voce
        if n % 200 == 199:
            log(f'{n + 1}/{len(edifici)}')
    return tasselli, grandi, registro, {'x': float(scarto[0]), 'z': float(scarto[1]), 'prima': prima, 'dopo': voto}


def scrivi(cartella, tasselli, grandi):
    os.makedirs(cartella, exist_ok=True)
    # i file di prima restano se il riquadro di oggi non li tocca: si aggiorna un pezzo alla volta
    try:
        with open(os.path.join(cartella, 'indice.json')) as f:
            indice = json.load(f)
    except FileNotFoundError:
        indice = {'v': 1, 'tasselli': [], 'grandi': False}

    def salva(nome, voci):
        with open(os.path.join(cartella, nome + '.json'), 'w') as f:
            json.dump(voci, f, separators=(',', ':'))
    for nome, voci in tasselli.items():
        salva(nome, voci)
    if grandi:
        salva('grandi', grandi)
        indice['grandi'] = True
    indice['tasselli'] = sorted(set(indice['tasselli']) | set(tasselli))
    salva('indice', indice)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('luogo')
    ap.add_argument('dati')
    ap.add_argument('--riquadro', help='x0,z0,x1,z1 in coordinate del gioco')
    ap.add_argument('--resoconto')
    a = ap.parse_args()
    with open(os.path.join(ROOT, 'data', a.luogo + '.json'), encoding='utf-8') as f:
        data = json.load(f)
    riq = [float(v) for v in a.riquadro.split(',')] if a.riquadro else None
    tasselli, grandi, registro, scarto = costruisci(a.luogo, data, Rilievo(a.dati), riq)
    scrivi(os.path.join(ROOT, 'data', 'tetti', a.luogo), tasselli, grandi)
    # il registro della qualità: chi è ricostruito, chi resta com'era e perché (il gioco non lo legge)
    qualita = os.path.join(ROOT, 'data', 'tetti', a.luogo, 'qualita.json')
    try:
        with open(qualita, encoding='utf-8') as f:
            vecchio = json.load(f)['edifici']
    except FileNotFoundError:
        vecchio = {}
    with open(qualita, 'w', encoding='utf-8') as f:
        json.dump({'allineamento': scarto, 'edifici': {**vecchio, **{str(k): v for k, v in registro.items()}}},
                  f, ensure_ascii=False, separators=(',', ':'))
    conta = {}
    for r in registro.values():
        conta[r['esito']] = conta.get(r['esito'], 0) + 1
    print(json.dumps(conta, ensure_ascii=False, indent=1))
    if a.resoconto:
        with open(a.resoconto, 'w', encoding='utf-8') as f:
            json.dump({'allineamento': scarto, 'conta': conta, 'edifici': registro}, f, ensure_ascii=False)


if __name__ == '__main__':
    main()
