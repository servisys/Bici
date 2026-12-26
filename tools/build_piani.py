#!/usr/bin/env python3
"""Sottopassi e cavalcavia di Udine dai dati Overture (is_bridge, is_tunnel,
level): genera data/piani.json. Non tocca data/udine.json, così gli indici
degli edifici non cambiano.

Uso:  python tools/build_piani.py                     Udine -> data/piani.json
      python tools/build_piani.py gemona trieste ...   -> data/piani-<luogo>.json
"""
import json, math, os, sys
from shapely import wkb
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import substring, unary_union
from shapely.strtree import STRtree
import pyarrow.compute as pc
import build_udine as U
from build_udine import ROADS, opener, project, pack
from build_luogo import LUOGHI

DATA = os.path.join(os.path.dirname(__file__), '..', 'data')
AUTO = {'motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'living_street'}
# Fuori Udine, dove il rilievo (data/misure/ponti-<luogo>/) mostra che è la strada di sotto a stare
# in trincea, o in galleria, e quella di sopra resta a terra: punto -> profondità
TRINCEE = {'gemona': [((-1303, -1146), 4.7)], 'gorizia': [((-135, -387), 10.4)],
           'costiera': [((2831, -194), 7.5), ((2013, -1050), 8.0)]}
# Dove il rilievo mostra che è la ferrovia a stare in alto (rilevato o viadotto) e la strada resta a
# terra: per ogni linea la larghezza del corpo ferroviario e i punti (x, z, quota dei binari).
# Fuori dai punti i binari scendono al 3% finché ritrovano il terreno.
RILEVATI = {
    'gemona': [(12, [(-985, 1251, -66.8)])],
    'trieste': [(24, [(572, 1071, 30.3), (520, 1073, 30.1)])],
    # Boveto: la quota dei binari non si legge, la dà la pendenza dagli altri due
    'costiera': [(22, [(3195, 2212, 22.2), (2904, 1897, 26.8)])],
}
STRADE_SOTTO = {'costiera': [(3464, 2720)]}       # altre strade che passano sotto quei binari
FERRO = 0.03
PENDENZA = 0.07          # rampe al 7%: la bici ci sale senza fermarsi


def rilievo():
    """Dislivelli letti dal LiDAR della Regione (tools/misure_ponti.py). Dove il rilievo non mostra
    il fondo o il piano di sopra (punti 11, 12, 13, 15, 16) resta la misura standard."""
    with open(os.path.join(DATA, 'misure', 'ponti-udine', 'riepilogo.json'), encoding='utf-8') as f:
        punti = json.load(f)['punti']
    return {p['n']: (Point(*p['xz']), p['dislivello']) for p in punti if p['dislivello'] and p['n'] not in (11, 12)}


def scarica(udine, riquadro):
    polys = []
    for ring in udine['boundary']:
        x = z = 0
        pts = []
        for k in range(0, len(ring), 2):
            x, z = x + ring[k], z + ring[k + 1]
            pts.append((x / 10, z / 10))
        polys.append(Polygon(pts))
    confine = unary_union(polys).buffer(30)
    righe = opener()('theme=transportation/type=segment/',
                     ['names', 'subtype', 'class', 'road_flags', 'rail_flags', 'level_rules', 'geometry'],
                     riquadro)
    pezzi = []
    for s in righe:
        if s['subtype'] not in ('road', 'rail') or (s['subtype'] == 'road' and s['class'] not in ROADS):
            continue
        g = project(wkb.loads(s['geometry']))
        marks = [(v, *(f.get('between') or (0, 1))) for k in ('road_flags', 'rail_flags')
                 for f in s.get(k) or [] for v in f.get('values') or []]
        livelli = [(f.get('value'), *(f.get('between') or (0, 1))) for f in s.get('level_rules') or []]
        tagli = sorted({0.0, 1.0, *(x for m in marks + livelli for x in m[1:])})
        for a, b in zip(tagli, tagli[1:]):
            if b - a < 1e-6:
                continue
            m = (a + b) / 2
            qui = {v for v, x, y in marks if x <= m <= y}
            parte = substring(g, a, b, normalized=True)
            if qui & {'is_abandoned', 'is_under_construction'} or parte.geom_type != 'LineString' or not parte.intersects(confine):
                continue
            livello = next((v for v, x, y in livelli if x <= m <= y), 0)
            ponte, galleria = 'is_bridge' in qui, 'is_tunnel' in qui
            pezzi.append({'g': parte, 'l': livello or (1 if ponte else -1 if galleria else 0),
                          'ponte': ponte, 'galleria': galleria, 'binario': s['subtype'] == 'rail', 'classe': s['class'],
                          'nome': (s['names'] or {}).get('primary') or ''})
    return pezzi


def incroci(pezzi):
    """Punti in cui due pezzi a quote diverse si sovrappongono: (punto, sopra, sotto)."""
    albero = STRtree([p['g'] for p in pezzi])
    visti = set()
    for i, p in enumerate(pezzi):
        if not p['l']:
            continue
        for j in albero.query(p['g'], predicate='intersects'):
            q = pezzi[j]
            if i == j or q['l'] == p['l'] or (min(i, j), max(i, j)) in visti:
                continue
            visti.add((min(i, j), max(i, j)))
            it = p['g'].intersection(q['g'])
            for pt in ([it] if it.geom_type == 'Point' else list(getattr(it, 'geoms', []))):
                if pt.geom_type != 'Point':
                    continue
                estremo = lambda r: min(pt.distance(Point(r['g'].coords[0])), pt.distance(Point(r['g'].coords[-1]))) < 0.5
                if estremo(p) and estremo(q):
                    continue        # raccordo tra un ponte e la sua strada
                yield (pt, i, j) if p['l'] > q['l'] else (pt, j, i)


def percorso(pezzi, nodi, tutti, i, lunghezza):
    """La strada del pezzo i, prolungata dai due capi andando il più diritto possibile."""
    linea = list(pezzi[i]['g'].coords)
    usati = {i}
    prima = 0.0
    for verso in (1, -1):
        fatto = 0.0
        while fatto < lunghezza:
            capo, dietro = linea[-1], linea[-2]
            dx, dz = capo[0] - dietro[0], capo[1] - dietro[1]
            scelta, meglio = None, math.cos(math.radians(50))
            for j in nodi.get((round(capo[0]), round(capo[1])), []):
                if j in usati:
                    continue
                c = list(pezzi[j]['g'].coords)
                if math.dist(c[-1], capo) < 1.5:
                    c.reverse()
                ex, ez = c[1][0] - c[0][0], c[1][1] - c[0][1]
                cos = (dx * ex + dz * ez) / ((math.hypot(dx, dz) * math.hypot(ex, ez)) or 1)
                cos += 0.2 * (pezzi[j]['nome'] == pezzi[i]['nome'])
                if cos > meglio:
                    scelta, meglio = (j, c), cos
            if not scelta:
                # la strada gira secca, o continua come stradina: si segue la via meno storta
                meglio = math.cos(math.radians(105))
                for j in tutti.get((round(capo[0]), round(capo[1])), []):
                    if j in usati:
                        continue
                    c = list(pezzi[j]['g'].coords)
                    if math.dist(c[-1], capo) < 1.5:
                        c.reverse()
                    ex, ez = c[1][0] - c[0][0], c[1][1] - c[0][1]
                    cos = (dx * ex + dz * ez) / ((math.hypot(dx, dz) * math.hypot(ex, ez)) or 1)
                    cos += 0.2 * (pezzi[j]['classe'] in AUTO)
                    if cos > meglio:
                        scelta, meglio = (j, c), cos
            if not scelta:
                break
            usati.add(scelta[0])
            linea += scelta[1][1:]
            fatto += pezzi[scelta[0]]['g'].length
        linea.reverse()
    return LineString(linea), usati


def svolgi(a):
    x = z = 0
    out = []
    for k in range(0, len(a), 2):
        x, z = x + a[k], z + a[k + 1]
        out.append((x / 10, z / 10))
    return out


def segui(segmenti, partenza, verso, lunghezza):
    """I punti del binario a partire dal segmento, sempre il più diritto."""
    a, b = segmenti[partenza] if verso > 0 else segmenti[partenza][::-1]
    out, usati, fatto = [a, b], {partenza}, 0.0
    while fatto < lunghezza:
        capo, dietro = out[-1], out[-2]
        ux, uz = capo[0] - dietro[0], capo[1] - dietro[1]
        scelta, meglio = None, 0.85
        for j, sg in enumerate(segmenti):
            if j in usati:
                continue
            for p, q in (sg, sg[::-1]):
                if math.dist(p, capo) < 1.2:
                    vx, vz = q[0] - p[0], q[1] - p[1]
                    c = (ux * vx + uz * vz) / ((math.hypot(ux, uz) * math.hypot(vx, vz)) or 1)
                    if c > meglio:
                        scelta, meglio = (j, q), c
        if not scelta:
            break
        usati.add(scelta[0])
        fatto += math.dist(capo, scelta[1])
        out.append(scelta[1])
    d = math.dist(out[-1], out[-2]) or 1
    if fatto < lunghezza:          # i dati si interrompono: si prosegue diritto
        k = (lunghezza - fatto) / d
        out.append((out[-1][0] + (out[-1][0] - out[-2][0]) * k, out[-1][1] + (out[-1][1] - out[-2][1]) * k))
    return out


def rilevati(luogo, pezzi):
    """Le opere dei binari rialzati, con la quota assoluta (q) invece del dislivello."""
    with open(os.path.join(DATA, f'linee-{luogo}.json'), encoding='utf-8') as f:
        rails = json.load(f)['rails']
    segmenti = []
    for _, a in rails:
        p = svolgi(a)
        segmenti += [(p[i], p[i + 1]) for i in range(len(p) - 1) if math.dist(p[i], p[i + 1]) > 0.05]
    out = []
    for w, punti in RILEVATI.get(luogo, []):
        primo = Point(punti[0][:2])
        k = min(range(len(segmenti)), key=lambda i: LineString(segmenti[i]).distance(primo))
        indietro = segui(segmenti, k, -1, 900)
        avanti = segui(segmenti, k, 1, 900)
        linea = LineString(indietro[::-1][:-2] + avanti)
        sq = sorted((linea.project(Point(x, z)), y) for x, z, y in punti)
        lungo = max(y for _, y in sq)
        da, a = max(0, sq[0][0] - 650), min(linea.length, sq[-1][0] + 650)
        tratto = substring(linea, da, a).simplify(0.2)
        # le strade sotto, per lasciare il varco e non piantarci i piloni
        sotto = []
        for p in pezzi:
            if p['binario'] or p['classe'] not in ROADS or not p['g'].intersects(tratto):
                continue
            c = p['g'].intersection(tratto.buffer(w / 2 + 6))
            for ln in [c] if c.geom_type == 'LineString' else list(getattr(c, 'geoms', [])):
                if ln.length > 2:
                    sotto.append([0, round(ROADS[p['classe']][1] * 10), pack(ln.simplify(0.3).coords)])
        out.append({'t': 'sopra', 'b': 1, 'n': 'ferrovia', 'w': w * 10, 'h': 50, 's0': 0, 's1': 0, 'L0': 10, 'L1': 10,
                    'g': round(FERRO * 1000), 'q': [[round((s - da) * 10), round(y * 10)] for s, y in sq],
                    'p': pack(tratto.coords), 'x': sotto})
    return out


def conca_cernaia(out):
    """Via Marsala passa sotto la stazione, ma l'incrocio con via della Cernaia è già in basso quanto
    il sottopasso (rilievo LiDAR, punto 3): il fondo si allarga all'incrocio e via della Cernaia
    risale dolcemente, sennò uscendo non si può svoltare."""
    marsala = next(o for o in out if o['n'] == 'Via Bernardo De Rubeis')
    linea = [(168.3, 1040.7), (161, 1022), (139, 965), (112, 896), (90, 848)]
    marsala.update(p=pack(linea), s0=530, s1=1550, L0=529, L1=529)
    out.append({'t': 'sotto', 'b': 0, 'n': 'Via della Cernaia', 'w': 80, 'h': marsala['h'], 's0': 0, 's1': 220, 'L0': 10, 'L1': 600,
                'p': pack([(135, 966.4), (139, 965), (209, 939), (261, 924)]), 'x': []})


def rami(out, pezzi, nodi, scavate):
    """Strade che si innestano in un sottopasso già sotto terra: senza, l'uscita resta un gradino e non
    si può svoltare. Ognuna parte dalla quota dell'incrocio e risale con la solita pendenza."""
    def auto(p):
        return not p['binario'] and p['classe'] in AUTO and not p['ponte'] and p['l'] <= 0
    nuovi, fatti = [], []
    for o, linea, usati in scavate:
        s0, s1, L0, L1, h = (o[k] / 10 for k in ('s0', 's1', 'L0', 'L1', 'h'))
        for j, p in enumerate(pezzi):
            if j in usati or not auto(p) or not p['g'].intersects(linea.buffer(1)):
                continue
            c = list(p['g'].coords)
            for i, q in enumerate(c):
                if linea.distance(Point(q)) > 0.6:
                    continue
                s = linea.project(Point(q))
                u = 1 - ((s0 - s) / L0 if s < s0 else (s - s1) / L1 if s > s1 else 0)
                dy = 0 if u <= 0 else h * (u + u * u * (3 - 2 * u)) / 2
                if dy < 1:
                    continue
                for verso in (-1, 1):
                    via, k, k_pezzo, passati = [q], i, j, {j}
                    fila = c
                    while LineString(via + [via[-1]]).length < dy / PENDENZA + 8:
                        if 0 <= k + verso_k(verso, fila, c) < len(fila):
                            k += verso_k(verso, fila, c)
                            via.append(fila[k])
                            continue
                        # in fondo al pezzo: si prosegue con quello più dritto
                        fine, prima = via[-1], via[-2] if len(via) > 1 else q
                        a = math.atan2(fine[1] - prima[1], fine[0] - prima[0])
                        scelte = []
                        for m in nodi.get((round(fine[0]), round(fine[1])), []):
                            if m in passati or not auto(pezzi[m]):
                                continue
                            d = list(pezzi[m]['g'].coords)
                            if math.dist(d[-1], fine) < math.dist(d[0], fine):
                                d.reverse()
                            piega = abs((math.atan2(d[1][1] - fine[1], d[1][0] - fine[0]) - a + math.pi) % (2 * math.pi) - math.pi)
                            scelte.append((piega, m, d))
                        if len(via) < 2 or not scelte or min(scelte)[0] > 1.05:
                            break
                        _, m, d = min(scelte)
                        passati.add(m)
                        fila, k = d, 0
                    if len(via) < 2:
                        continue
                    ramo = LineString(via)
                    fondo = o['w'] / 20 + 1
                    if ramo.length < 15 or linea.distance(ramo.interpolate(min(15, ramo.length))) < o['w'] / 20 + 1.5:
                        continue            # corre lungo il sottopasso, non se ne stacca
                    capo = ramo.interpolate(12)
                    if any(capo.distance(v) < 4 for v in fatti):
                        continue
                    fatti.append(capo)
                    lungo = min(ramo.length, fondo + dy / PENDENZA)
                    nuovi.append({'t': 'sotto', 'b': 0, 'n': p['nome'], 'w': round(ROADS[p['classe']][1] * 10), 'h': round(dy * 10),
                                  's0': 0, 's1': round(fondo * 10), 'L0': 1, 'L1': round((lungo - fondo) * 10),
                                  'p': pack(substring(ramo, 0, lungo).coords), 'x': []})
    pareggia(nuovi, out + nuovi)
    print(f'  raccordi agli incroci sotto terra: {len(nuovi)}')
    return nuovi


def pareggia(nuovi, tutte):
    """Un raccordo che finisce su un'altra strada ancora sotto terra (bretelle tra due uscite) arriva
    alla quota di quella, non a livello del suolo: sennò lì resta uno scalino."""
    def quota(o, s):
        s0, s1, L0, L1, h = (o[k] / 10 for k in ('s0', 's1', 'L0', 'L1', 'h'))
        u = 1 - ((s0 - s) / L0 if s < s0 else (s - s1) / L1 if s > s1 else 0)
        return 0 if u <= 0 else h * (u + u * u * (3 - 2 * u)) / 2

    def linea(o):
        x = z = 0
        pts = []
        for k in range(0, len(o['p']), 2):
            x, z = x + o['p'][k], z + o['p'][k + 1]
            pts.append((x / 10, z / 10))
        return LineString(pts)

    sotto = [(o, linea(o)) for o in tutte if o['t'] == 'sotto' and not o['b']]
    for _ in range(3):
        for o, mia in [v for v in sotto if v[0] in nuovi]:
            capo, fine = Point(mia.coords[-1]), mia.length
            altra = max((quota(x, m.project(capo)) for x, m in sotto if x is not o and m.distance(capo) < x['w'] / 20), default=0)
            altra = min(altra, o['h'] / 10 * 0.999)
            if altra < quota(o, fine) + 0.3:
                continue
            basso, alto = 0.0, 1.0                  # quale u dà quella quota
            for _ in range(30):
                u = (basso + alto) / 2
                if o['h'] / 10 * (u + u * u * (3 - 2 * u)) / 2 < altra:
                    basso = u
                else:
                    alto = u
            o['L1'] = round(min(1e4, (fine - o['s1'] / 10) / max(1 - u, 1e-4)) * 10)


def verso_k(verso, fila, primo):
    """Sul primo pezzo si va nel verso scelto, sui successivi sempre in avanti."""
    return verso if fila is primo else 1


def main(luogo='udine'):
    qui = luogo == 'udine'
    riquadro = (13.17, 46.02, 13.30, 46.12)
    if not qui:
        (U.LON0, U.LAT0), riquadro = LUOGHI[luogo]
        U.KX = 111320 * math.cos(math.radians(U.LAT0))
    with open(os.path.join(DATA, f'{luogo}.json'), encoding='utf-8') as f:
        udine = json.load(f)
    pezzi = scarica(udine, riquadro)
    nodi, tutti = {}, {}
    for i, p in enumerate(pezzi):
        if p['binario'] or p['classe'] in ('footway', 'steps', 'pedestrian', 'path', 'cycleway'):
            continue
        for c in (p['g'].coords[0], p['g'].coords[-1]):
            k = (round(c[0]), round(c[1]))
            tutti.setdefault(k, []).append(i)
            if p['classe'] in AUTO:
                nodi.setdefault(k, []).append(i)

    binari = {}
    for i, p in enumerate(pezzi):
        if p['binario']:
            for c in (p['g'].coords[0], p['g'].coords[-1]):
                binari.setdefault((round(c[0]), round(c[1])), []).append(i)
    misure = rilievo() if qui else {}
    venezia, cividale = (misure[17][0], misure[14][0]) if qui else (Point(1e9, 0), Point(1e9, 0))

    # quale strada si sposta, e in che direzione
    a_terra = set()
    voglio = []                             # (pezzo, punto, tipo, dislivello, larghezza di ciò che passa)
    for pt, su, giu in incroci(pezzi):
        a, b = pezzi[su], pezzi[giu]
        # qui sta in alto la ferrovia (RILEVATI): la strada non si scava
        in_alto = [(x, z) for _, l in RILEVATI.get(luogo, []) for x, z, _ in l] + STRADE_SOTTO.get(luogo, [])
        if a['binario'] and any(pt.distance(Point(q)) < 45 for q in in_alto):
            a_terra.add(giu)
            continue
        auto = lambda r: not r['binario'] and r['classe'] in AUTO
        # due casi che il rilievo mostra al contrario dei dati: sotto viale Venezia è la tangenziale
        # a stare in trincea, e sotto via Cividale è la ferrovia
        giu_h = next((d for q, d in TRINCEE.get(luogo, []) if pt.distance(Point(q)) < 45), None)
        if giu_h and auto(a) and auto(b):
            voglio.append((giu, su, pt, 'sotto', giu_h))
        elif (pt.distance(venezia) < 60 and auto(b) and auto(a)) or (pt.distance(cividale) < 40 and b['binario'] and auto(a)):
            voglio.append((giu, su, pt, 'sotto', 4.8))
        elif auto(b) and (b['galleria'] or a['binario']) and (qui or b['g'].length < 150):     # le gallerie vere restano nel monte
            voglio.append((giu, su, pt, 'sotto', 4.8))
        elif auto(a) and (a['ponte'] or a['l'] > 0) and (qui or b['binario'] or auto(b)):     # sopra un sentiero: niente dosso
            voglio.append((su, giu, pt, 'sopra', 6.8 if b['binario'] else 5.6))

    opere = []
    for i, altro, pt, tipo, h in voglio:
        fatta = next((o for o in opere if o['tipo'] == tipo and i in o['usati'] and o['linea'].distance(pt) < 2
                      and (qui or min(pt.distance(q) for q, _ in o['punti']) < 200)), None)     # incroci lontani: due opere, non un fossato unico
        if not fatta:
            strada = not pezzi[i]['binario']
            linea, usati = percorso(pezzi, nodi if strada else binari, tutti if strada else binari, i,
                                    max([h] + [d for m, d in misure.values() if m.distance(pt) < 80]) / PENDENZA + 90)
            fatta = {'tipo': tipo, 'h': h, 'linea': linea, 'usati': usati, 'punti': [], 'spenti': set(),
                     'w': 8 if not strada else ROADS[pezzi[i]['classe']][1], 'nome': pezzi[i]['nome']}
            opere.append(fatta)
        fatta['h'] = max(fatta['h'], h)
        fatta['punti'].append((pt, altro))
        fatta['spenti'].add(i)

    out, coperte, scavate = [], 0, []
    for o in opere:
        linea = o['linea']
        veri = [d for m, d in misure.values() if any(m.distance(pt) < 80 for pt, _ in o['punti'])]
        if veri:
            o['h'] = max(veri)
        # il tratto in piano: tutti gli incroci, più i pezzi che i dati segnano come ponte o galleria
        s = []
        for pt, altro in o['punti']:
            a = linea.project(pt)
            largo = 3 if pezzi[altro]['binario'] else ROADS[pezzi[altro]['classe']][1] / 2 + 1
            s += [a - largo - 2, a + largo + 2]
        for j in o['usati']:
            p = pezzi[j]
            if (p['ponte'] if o['tipo'] == 'sopra' else p['galleria']) and (qui or p['g'].length < 150):     # non si scava una galleria lunga
                a, b = sorted(linea.project(Point(p['g'].coords[k])) for k in (0, -1))
                if a < max(s) + 30 and b > min(s) - 30:
                    s += [a, b]
        s0, s1 = max(0, min(s)), min(linea.length, max(s))
        L = o['h'] / PENDENZA
        da, a = max(0, s0 - L), min(linea.length, s1 + L)
        if min(s0 - da, a - s1) < 30:          # senza spazio per la rampa (bordo della mappa): meglio niente
            print('  senza rampa, salto:', o['nome'] or '-', round(s0 - da), round(a - s1))
            continue
        tratto = substring(linea, da, a).simplify(0.3)
        # ciò che passa dall'altra parte: binari e strade, per impalcato e piloni
        sopra = []
        fascia = substring(linea, max(0, s0 - 25), min(linea.length, s1 + 25)).buffer(o['w'] / 2 + 8)
        for j, p in enumerate(pezzi):
            if j in o['usati'] or not p['g'].intersects(fascia) or not (p['binario'] or p['classe'] in ROADS):
                continue
            incrocia = any(k == j for _, k in o['punti']) or (p['l'] > 0 if o['tipo'] == 'sotto' else p['l'] <= 0) \
                and (p['binario'] or p['classe'] in AUTO) and p['g'].intersects(substring(linea, s0, max(s1, s0 + 1)).buffer(1))
            if not incrocia:
                continue
            c = p['g'].intersection(fascia)
            for ln in [c] if c.geom_type == 'LineString' else list(getattr(c, 'geoms', [])):
                if ln.length > 2:
                    w = 4.4 if p['binario'] else ROADS[p['classe']][1]
                    sopra.append([int(p['binario']), round(w * 10), pack(ln.simplify(0.3).coords)])
        coperte += len(o['punti'])
        out.append({'t': o['tipo'], 'b': int(pezzi[next(iter(o['spenti']))]['binario']), 'n': o['nome'], 'w': round(o['w'] * 10), 'h': round(o['h'] * 10),
                    's0': round((s0 - da) * 10), 's1': round((s1 - da) * 10), 'L0': round(min(L, s0 - da) * 10), 'L1': round(min(L, a - s1) * 10),
                    'p': pack(tratto.coords), 'x': sopra})
        if o['tipo'] == 'sotto' and not out[-1]['b']:
            scavate.append((out[-1], tratto, o['usati']))

    # i tratti in galleria che build_udine.py ha scartato: senza, la strada è interrotta
    mancanti = []
    nel_gioco = []
    for r in udine['roads']:
        x = z = 0
        pts = []
        for k in range(0, len(r[4]), 2):
            x, z = x + r[4][k], z + r[4][k + 1]
            pts.append((x / 10, z / 10))
        if len(pts) > 1:
            nel_gioco.append(LineString(pts))
    albero = STRtree(nel_gioco)
    scavati = {j for o in opere if o['tipo'] == 'sotto' for j in o['usati']} | a_terra
    for i, p in enumerate(pezzi):
        if p['binario'] or p['classe'] not in AUTO or p['g'].length < 2 or not (qui or i in scavati):
            continue
        g = p['g']
        fuori = [g.interpolate(t, normalized=True) for t in (0.25, 0.5, 0.75)]
        # due su tre: una strada che incrocia può toccare un punto senza che il tratto ci sia
        if sum(nel_gioco[albero.nearest(q)].distance(q) > 1.5 for q in fuori) >= 2:
            t, w = ROADS[p['classe']]
            mancanti.append([t, round(w * 10), p['nome'], pack(g.simplify(0.4).coords)])

    if not qui:
        out += rami(out, pezzi, nodi, scavate)
        out += rilevati(luogo, pezzi)
    if qui:
        # l'incrocio di via della Cernaia lo sistema conca_cernaia, gli altri i raccordi automatici
        out += rami(out, pezzi, nodi, [v for v in scavate if v[0]['n'] != 'Via Bernardo De Rubeis'])
        conca_cernaia(out)
    if not qui and not out:
        print(luogo, 'nessuna opera')
        if os.path.exists(os.path.join(DATA, f'piani-{luogo}.json')):
            os.remove(os.path.join(DATA, f'piani-{luogo}.json'))
        return
    path = os.path.join(DATA, 'piani.json' if qui else f'piani-{luogo}.json')
    with open(path, 'w', encoding='utf-8') as f:
        json.dump({'opere': out, 'strade': mancanti}, f, separators=(',', ':'), ensure_ascii=False)
    print(f"opere {len(out)} ({sum(o['t'] == 'sotto' for o in out)} sottopassi)  incroci coperti {coperte}  "
          f"pezzi di strada ripristinati {len(mancanti)}  {os.path.getsize(path) / 1e3:.0f} kB")
    for o in out:
        x, z = o['p'][0] / 10, o['p'][1] / 10
        print(f"  {o['t']:6} {o['n'] or '-':45} h {o['h']/10} piano {o['s0']/10:.0f}-{o['s1']/10:.0f} inizio {x:.0f},{z:.0f}")


if __name__ == '__main__':
    for nome in sys.argv[1:] or ['udine']:
        print('==', nome)
        main(nome)
