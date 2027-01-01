"""Strade ordinate da OpenStreetMap/Overture con sole regole generali, per tools/build_prova_osm.py.

1. si buttano le linee che fanno confusione (marciapiedi, attraversamenti, corsie dei parcheggi,
   vialetti che corrono dentro la carreggiata);
2. i tratti si riuniscono in vie intere (la continuazione più dritta a ogni incrocio);
3. ogni via si raddrizza (scostamento massimo 2 m) e le curve si raccordano;
4. larghezza unica per tipo di via;
5. il profilo si liscia e il terreno LiDAR si spiana di traverso sotto la strada.
"""
import math
import numpy as np
from shapely.geometry import LineString, Point
from shapely.ops import unary_union
from shapely.strtree import STRtree

# classe -> (tipo nel gioco, carreggiata in metri, importanza)
CLASSI = {'motorway': (0, 11, 9), 'trunk': (0, 10.5, 9), 'primary': (1, 10.5, 8), 'secondary': (1, 9, 7),
          'tertiary': (2, 8, 6), 'residential': (2, 7, 5), 'unclassified': (2, 6.5, 4), 'living_street': (2, 6, 4),
          'pedestrian': (4, 7, 3), 'service': (3, 4.5, 2), 'unknown': (3, 4, 1), 'cycleway': (7, 2.6, 1),
          'footway': (5, 2.4, 0), 'steps': (6, 2.4, 0), 'path': (8, 1.8, 0), 'track': (8, 3, 0)}
TOLLERANZA = 2.0


def ripulisci(linee):
    """linee: [(classe, sottoclasse, nome, LineString)]."""
    buone = [l for l in linee if l[1] not in ('sidewalk', 'crosswalk', 'parking_aisle', 'driveway', 'cycle_crossing')]
    fasce = [g.buffer(CLASSI[c][1] / 2 + 2.5) for c, s, n, g in buone if CLASSI[c][0] <= 3]
    albero = STRtree(fasce)
    def dentro_auto(g):                       # quanta parte della linea corre dentro una carreggiata
        vicine = [fasce[i] for i in albero.query(g, predicate='intersects')]
        return g.intersection(unary_union(vicine)).length if vicine else 0
    return [l for l in buone if CLASSI[l[0]][0] <= 4 or dentro_auto(l[3]) < 0.55 * l[3].length]


def chiave(p):
    return (round(p[0] * 2), round(p[1] * 2))


def archi(linee):
    """Spezza le linee dove si toccano: archi fra un incrocio e l'altro."""
    usi = {}
    for _, _, _, g in linee:
        for i, p in enumerate(g.coords):
            usi[chiave(p)] = usi.get(chiave(p), 0) + (2 if 0 < i < len(g.coords) - 1 else 1)
    fuori = []
    for c, s, n, g in linee:
        pts = list(g.coords)
        da = 0
        for i in range(1, len(pts)):
            if i == len(pts) - 1 or usi[chiave(pts[i])] > 2:
                pezzo = pts[da:i + 1]
                if chiave(pezzo[0]) != chiave(pezzo[-1]) or len(pezzo) > 3:
                    fuori.append({'c': c, 'n': n, 'p': pezzo})
                da = i
    return fuori


def direzione(a, lato):
    """Direzione con cui l'arco esce dall'estremo, guardando circa 12 m avanti."""
    p = a['p'] if lato == 0 else a['p'][::-1]
    q = LineString(p).interpolate(min(12, LineString(p).length))
    return math.atan2(q.y - p[0][1], q.x - p[0][0])


def genere(c):
    return 0 if CLASSI[c][0] <= 3 else 1 if CLASSI[c][0] == 4 else 2


def vie(tutti):
    """Unisce gli archi in vie: a ogni incrocio si accoppiano i due che proseguono più dritti."""
    nodi = {}
    for k, a in enumerate(tutti):
        nodi.setdefault(chiave(a['p'][0]), []).append((k, 0))
        nodi.setdefault(chiave(a['p'][-1]), []).append((k, 1))
    accoppiato = {}
    for capi in nodi.values():
        coppie = []
        for i, u in enumerate(capi):
            for v in capi[i + 1:]:
                a, b = tutti[u[0]], tutti[v[0]]
                # si uniscono solo tratti dello stesso genere (auto, pedonale, vialetto) e della stessa via
                if u[0] == v[0] or genere(a['c']) != genere(b['c']) or a['n'] and b['n'] and a['n'] != b['n']:
                    continue
                piega = abs(math.remainder(direzione(a, u[1]) - direzione(b, v[1]) - math.pi, 2 * math.pi))
                stesso = a['n'] and a['n'] == b['n']
                if piega < math.radians(60 if stesso else 30):
                    coppie.append((piega - (1 if stesso else 0), u, v))
        for _, u, v in sorted(coppie):
            if u not in accoppiato and v not in accoppiato:
                accoppiato[u], accoppiato[v] = v, u
    visti, fuori = set(), []
    for giro in (0, 1):                       # prima le vie che hanno un capo, poi gli anelli
        for k in range(len(tutti)):
            for lato in (0, 1):
                if k in visti or (giro == 0 and (k, lato) in accoppiato):
                    continue
                catena, capo = [], (k, lato)
                while capo and capo[0] not in visti:
                    visti.add(capo[0])
                    catena.append(capo)
                    capo = accoppiato.get((capo[0], 1 - capo[1]))
                pts, pesi = [], {}
                for i, l in catena:
                    a = tutti[i]
                    p = a['p'] if l == 0 else a['p'][::-1]
                    pts += p if not pts else p[1:]
                    pesi[a['c']] = pesi.get(a['c'], 0) + LineString(p).length
                nomi = {}
                for i, _ in catena:
                    nomi[tutti[i]['n']] = nomi.get(tutti[i]['n'], 0) + LineString(tutti[i]['p']).length
                nomi.pop('', None)
                c = max(pesi, key=pesi.get)
                fuori.append({'c': c, 'n': max(nomi, key=nomi.get) if nomi else '', 'p': pts})
    return fuori


def semplifica(p):
    return list(LineString(p).simplify(TOLLERANZA, preserve_topology=False).coords) if len(p) > 2 else list(p)


def raddrizza(strade):
    """Raddrizza le vie in ordine di importanza; gli incroci seguono la via più importante."""
    nodi = {}
    for s in strade:
        for p in {chiave(p) for p in s['p']}:
            nodi[p] = nodi.get(p, 0) + 1
    spostati = {}
    strade.sort(key=lambda s: (-CLASSI[s['c']][2], -LineString(s['p']).length))
    for s in strade:
        p = s['p']
        ancore = [0] + [i for i in range(1, len(p) - 1) if chiave(p[i]) in spostati] + [len(p) - 1]
        nuova = []
        for a, b in zip(ancore, ancore[1:]):
            pezzo = [spostati.get(chiave(p[a]), p[a]), *p[a + 1:b], spostati.get(chiave(p[b]), p[b])]
            sem = semplifica(pezzo)
            nuova += sem if not nuova else sem[1:]
        linea = LineString(nuova)
        fissi = []
        for i, q in enumerate(p):
            k = chiave(q)
            if nodi[k] > 1:
                if k not in spostati:
                    r = linea.interpolate(linea.project(Point(q)))
                    spostati[k] = (r.x, r.y)
                fissi.append(spostati[k])
        # gli incroci diventano vertici della via, così chi ci arriva si attacca lì
        misure = sorted([(linea.project(Point(q)), q) for q in nuova] + [(linea.project(Point(q)), q) for q in fissi])
        unita = [misure[0][1]]
        for _, q in misure[1:]:
            if math.dist(q, unita[-1]) > 0.3:
                unita.append(q)
        s['p'], s['fissi'] = unita, {chiave(q) for q in fissi}
    return strade


def raccorda(s):
    """Curve tonde al posto degli spigoli (non sugli incroci)."""
    p = s['p']
    fuori = [p[0]]
    for a, b, c in zip(p, p[1:], p[2:]):
        u, v = np.subtract(a, b), np.subtract(c, b)
        lu, lv = np.linalg.norm(u), np.linalg.norm(v)
        piega = math.pi - math.acos(float(np.clip(np.dot(u, v) / (lu * lv + 1e-9), -1, 1)))
        if piega < math.radians(6) or piega > math.radians(120) or chiave(b) in s['fissi']:
            fuori.append(b)
            continue
        d = min(9, 0.45 * lu, 0.45 * lv)
        i, o = np.add(b, u / lu * d), np.add(b, v / lv * d)
        for t in (0, 0.25, 0.5, 0.75, 1):
            fuori.append(tuple((1 - t) ** 2 * i + 2 * t * (1 - t) * np.array(b) + t * t * o))
    fuori.append(p[-1])
    s['p'] = fuori


def profili(strade, quota):
    """Quota lungo ogni via, lisciata su circa 50 m; agli incroci tutte passano dalla stessa."""
    nodo = {}
    for s in strade:
        for q in s['p']:
            if chiave(q) in s['fissi'] and chiave(q) not in nodo:
                nodo[chiave(q)] = float(np.mean([quota(q[0] + dx, q[1] + dz) for dx in (-6, 0, 6) for dz in (-6, 0, 6)]))
    for s in strade:
        linea = LineString(s['p'])
        n = max(2, int(linea.length / 4) + 1)
        passi = np.linspace(0, linea.length, n)
        pts = [linea.interpolate(d) for d in passi]
        h = np.array([quota(q.x, q.y) for q in pts])
        k = min(6, (n - 1) // 2)
        if k:
            allungata = np.pad(h, k, mode='reflect', reflect_type='odd')
            h = np.convolve(allungata, np.ones(2 * k + 1) / (2 * k + 1), 'valid')
        vincoli = [(linea.project(Point(q)), nodo[chiave(q)]) for q in s['p'] if chiave(q) in s['fissi']]
        if vincoli:
            vincoli.sort()
            d, v = np.array(vincoli).T
            scarto = np.interp(passi, d, v - np.interp(d, passi, h))
            h = h + scarto
        massimo = 0.16 if s['c'] != 'steps' else 0.6
        for _ in range(3):                    # niente rampe impossibili
            for i in range(1, n):
                passo = passi[i] - passi[i - 1]
                h[i] = min(max(h[i], h[i - 1] - massimo * passo), h[i - 1] + massimo * passo)
        s['passi'], s['h'], s['pts'] = passi, h, np.array([(q.x, q.y) for q in pts])


def spiana(griglia, x0, passo, strade, z0=None):
    """Il terreno sotto e accanto alle strade si porta alla quota del profilo, piatto di traverso."""
    z0 = x0 if z0 is None else z0
    righe, n = griglia.shape
    somma, pesi, forza = np.zeros((righe, n)), np.zeros((righe, n)), np.zeros((righe, n))
    for s in strade:
        mezza = s.get('w', CLASSI[s['c']][1]) / 2
        fuori = mezza + 7
        primo = 1 + 3 * (CLASSI[s['c']][0] <= 4)          # le vie contano più dei vialetti
        for i in range(len(s['pts']) - 1):
            a, b = s['pts'][i], s['pts'][i + 1]
            lo, hi = np.minimum(a, b) - fuori, np.maximum(a, b) + fuori
            da, a_ = ((lo - (x0, z0)) / passo).astype(int), ((hi - (x0, z0)) / passo).astype(int) + 1
            i0, i1 = np.clip((da[0], a_[0]), 0, n - 1)
            j0, j1 = np.clip((da[1], a_[1]), 0, righe - 1)
            gx, gz = np.meshgrid(x0 + np.arange(i0, i1 + 1) * passo, z0 + np.arange(j0, j1 + 1) * passo)
            d = b - a
            t = np.clip(((gx - a[0]) * d[0] + (gz - a[1]) * d[1]) / max(1e-6, d @ d), 0, 1)
            dist = np.hypot(gx - a[0] - t * d[0], gz - a[1] - t * d[1])
            w = np.clip((fuori - dist) / (fuori - mezza - passo * 0.7), 0, 1)
            p = primo * w / (dist + 0.6) ** 3
            somma[j0:j1 + 1, i0:i1 + 1] += p * (s['h'][i] + t * (s['h'][i + 1] - s['h'][i]))
            pesi[j0:j1 + 1, i0:i1 + 1] += p
            forza[j0:j1 + 1, i0:i1 + 1] = np.maximum(forza[j0:j1 + 1, i0:i1 + 1], w)
    return np.where(pesi > 0, griglia * (1 - forza) + forza * somma / np.maximum(pesi, 1e-12), griglia)


def _carreggiate(carreggiate, pedonali):
    """Le due superfici su cui misurare: per le auto la carreggiata, per le vie pedonali tutto il selciato."""
    auto = [p.buffer(0.15, join_style=2) for p in carreggiate]      # le fessure di pochi centimetri si chiudono
    tutto = auto + [p.buffer(0.15, join_style=2) for p in pedonali]
    return (STRtree(auto), auto), (STRtree(tutto), tutto)


def _sezioni(linea, albero, parti):
    """Sezioni di traverso ogni 3 m: (quante, larghezze, mezzeria vera rispetto all'asse, col segno)."""
    misure, scarti, campioni, d = [], [], 0, min(3.0, linea.length / 2)
    while d < linea.length:
        u, v, c = linea.interpolate(max(0, d - 1)), linea.interpolate(min(linea.length, d + 1)), linea.interpolate(d)
        d += 3
        l = math.hypot(v.x - u.x, v.y - u.y)
        if not l:
            continue
        campioni += 1
        nx, nz = -(v.y - u.y) / l, (v.x - u.x) / l
        traverso = LineString([(c.x - nx * 15, c.y - nz * 15), (c.x + nx * 15, c.y + nz * 15)])
        segni = []                              # tratti della sezione, in metri dall'asse
        for k in albero.query(traverso, predicate='intersects'):
            x = traverso.intersection(parti[k])
            for g in getattr(x, 'geoms', [x]):
                if g.geom_type == 'LineString' and g.length > 0:
                    segni.append(sorted((p[0] - c.x) * nx + (p[1] - c.y) * nz for p in (g.coords[0], g.coords[-1])))
        if not segni:
            continue
        segni.sort()
        uniti = [segni[0]]
        for a, b in segni[1:]:
            if a <= uniti[-1][1] + 0.01:
                uniti[-1][1] = max(uniti[-1][1], b)
            else:
                uniti.append([a, b])
        a, b = min(uniti, key=lambda u: max(u[0], -u[1], 0))
        larga = b - a - 0.3
        if max(a, -b, 0) < 3 and larga < 22:        # oltre: è una piazza o un incrocio
            misure.append(larga)
            scarti.append((a + b) / 2)
    buona = len(misure) >= max(2, campioni * 0.5)
    return (float(np.median(misure)) if buona else 0), (float(np.median(scarti)) if buona else 0.0)


def _tratti(s):
    """Indici dei pezzi di una via fra un incrocio e l'altro."""
    p = s['p']
    tagli = [0] + [i for i in range(1, len(p) - 1) if chiave(p[i]) in s['fissi']] + [len(p) - 1]
    return list(zip(tagli, tagli[1:]))


def centra(strade, carreggiate, pedonali):
    """Porta l'asse sulla mezzeria misurata. Si spostano solo gli incroci (e i capi), di quel tanto che
    mette d'accordo le vie che ci arrivano; in mezzo lo spostamento va in proporzione, così una via
    dritta resta dritta."""
    auto, tutto = _carreggiate(carreggiate, pedonali)
    nodi = {}                                  # nodo -> [somma n n^T, somma n scarto]
    for s in strade:
        tipo, p = CLASSI[s['c']][0], s['p']
        if tipo > 4:
            continue
        for a, b in _tratti(s):
            w, scarto = _sezioni(LineString(p[a:b + 1]), *(tutto if tipo == 4 else auto))
            dx, dz = p[b][0] - p[a][0], p[b][1] - p[a][1]
            l = math.hypot(dx, dz)
            if not w or not l:
                continue
            n = np.array((-dz / l, dx / l))
            for q in (p[a], p[b]):
                m = nodi.setdefault(chiave(q), [np.eye(2) * 0.15, np.zeros(2)])
                m[0] += np.outer(n, n)
                m[1] += n * scarto
    sposta = {}
    for k, (m, v) in nodi.items():
        d = np.linalg.solve(m, v)
        sposta[k] = d * min(1, 3 / max(1e-6, np.linalg.norm(d)))
    zero = np.zeros(2)
    for s in strade:
        p, nuovi = s['p'], list(s['p'])
        for a, b in _tratti(s):
            da, db = sposta.get(chiave(p[a]), zero), sposta.get(chiave(p[b]), zero)
            lungo = [0.0]
            for i in range(a + 1, b + 1):
                lungo.append(lungo[-1] + math.dist(p[i - 1], p[i]))
            for i, l in zip(range(a, b + 1), lungo):
                d = da + (db - da) * (l / (lungo[-1] or 1))
                nuovi[i] = (p[i][0] + float(d[0]), p[i][1] + float(d[1]))
        s['fissi'] = {chiave(q) for i, q in enumerate(nuovi) if chiave(p[i]) in s['fissi']}
        s['p'] = nuovi
    return strade


def misura(strade, carreggiate, pedonali):
    """Larghezze misurate sul database topografico della Regione (le stesse del gioco), tratto per
    tratto fra un incrocio e l'altro, agganciate al tracciato raddrizzato. Dove la misura manca
    (carreggiata non rilevata, piazze, incroci) resta la larghezza del tipo di via.

    Ritorna le vie spezzate dove la larghezza cambia, ognuna con 'w' e 'misurata', e per ogni
    tratto (metri, larghezza di tipo, larghezza, distanza fra asse e mezzeria, misurata)."""
    auto, tutto = _carreggiate(carreggiate, pedonali)
    fuori, conti = [], []
    for s in strade:
        tipo, larga = CLASSI[s['c']][0], CLASSI[s['c']][1]
        s['w'], s['misurata'] = larga, False
        if tipo > 4:
            fuori.append(s)
            continue
        p, tratti = s['p'], []
        for a, b in _tratti(s):
            linea = LineString(p[a:b + 1])
            w, scarto = _sezioni(linea, *(tutto if tipo == 4 else auto))
            vera = w >= 2.2
            w = round(min(w, 18), 1) if vera else larga
            tratti.append((a, b, w, vera))
            conti.append((linea.length, larga, w, abs(scarto) if vera else 0.0, vera))
        uniti = [tratti[0]]
        for a, b, w, vera in tratti[1:]:
            a0, _, w0, vera0 = uniti[-1]
            if vera == vera0 and abs(w - w0) < 0.4:
                uniti[-1] = (a0, b, w0, vera0)
            else:
                uniti.append((a, b, w, vera))
        for a, b, w, vera in uniti:
            fuori.append({**s, 'p': p[a:b + 1], 'w': w, 'misurata': vera})
        s['w'] = max(w for _, _, w, _ in uniti)          # per spianare il terreno sotto la via intera
    return fuori, conti


def rialzata(piazza, gradini):
    """Una piazza è rialzata se OpenStreetMap segna gradini corti sul suo bordo, su almeno tre lati."""
    bordo = piazza.exterior.buffer(2.5)
    c, lati = piazza.centroid, []
    for g in gradini:
        if g.length >= 8 or g.intersection(bordo).length <= 0.6 * g.length:
            continue
        a = math.degrees(math.atan2(g.centroid.y - c.y, g.centroid.x - c.x))
        if all(abs((a - b + 180) % 360 - 180) >= 60 for b in lati):
            lati.append(a)
    return len(lati) >= 3
