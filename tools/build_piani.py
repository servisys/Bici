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
    voglio = []                             # (pezzo, punto, tipo, dislivello, larghezza di ciò che passa)
    for pt, su, giu in incroci(pezzi):
        a, b = pezzi[su], pezzi[giu]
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

    out, coperte = [], 0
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
    scavati = {j for o in opere if o['tipo'] == 'sotto' for j in o['usati']}
    for i, p in enumerate(pezzi):
        if p['binario'] or p['classe'] not in AUTO or p['g'].length < 2 or not (qui or i in scavati):
            continue
        g = p['g']
        fuori = [g.interpolate(t, normalized=True) for t in (0.25, 0.5, 0.75)]
        if all(nel_gioco[albero.nearest(q)].distance(q) > 1.5 for q in fuori):
            t, w = ROADS[p['classe']]
            mancanti.append([t, round(w * 10), p['nome'], pack(g.simplify(0.4).coords)])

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
