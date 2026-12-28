#!/usr/bin/env python3
"""Come build_udine.py, ma per un riquadro attorno a un centro: genera
data/<luogo>.json (stesso formato di udine.json).

Uso:  python tools/build_luogo.py trieste [pordenone gorizia ...]
"""
import json, math, os, pickle, sys
import build_udine as U

# centro (origine del gioco) e riquadro ovest, sud, est, nord
LUOGHI = {
    'cividale': ((13.43090, 46.09340), (13.4130, 46.0830, 13.4470, 46.1040)),
    'gemona':   ((13.13900, 46.27700), (13.1180, 46.2640, 13.1540, 46.2900)),
    'grado':    ((13.39500, 45.67850), (13.3640, 45.6680, 13.4200, 45.6920)),
    # Trieste: solo il centro col lungomare (Rive, Unità, Canal Grande, San Giusto, stazione)
    'trieste':   ((13.76850, 45.65050), (13.7555, 45.6410, 13.7800, 45.6615)),
    'pordenone': ((12.66050, 45.95600), (12.6420, 45.9460, 12.6790, 45.9685)),
    # Gorizia: il riquadro va oltre il confine, così la Transalpina resta intera
    'gorizia':   ((13.62300, 45.94400), (13.6070, 45.9350, 13.6440, 45.9620)),
    # la penisola di Lignano: Sabbiadoro, Pineta e Riviera
    'lignano':   ((13.13500, 45.68000), (13.0750, 45.6350, 13.1720, 45.7060)),
    'tolmezzo':  ((13.01900, 46.40000), (13.0020, 46.3890, 13.0380, 46.4120)),
    # fino al valico di Coccau, con un pezzo d'Austria oltre la linea
    'tarvisio':  ((13.58200, 46.50500), (13.5200, 46.4700, 13.6850, 46.5420)),
    # Lauzacco, frazione di Pavia di Udine, e a est il borgo di Selvuzzis con Villa Deciani
    'lauzacco':  ((13.28130, 45.97780), (13.2640, 45.9680, 13.3110, 45.9900)),
    # la costa di Trieste da Barcola a Miramare e, per la Strada Costiera, a Sistiana
    'costiera':  ((13.71250, 45.70300), (13.5920, 45.6570, 13.7760, 45.7830)),
    # tutto il Comune di Talmassons, con Flambro, Flumignano e Sant'Andrat del Cormor
    'talmassons': ((13.11600, 45.92940), (13.0590, 45.8680, 13.1680, 45.9520)),
    # Palmanova: la fortezza a stella coi rivellini e la stazione
    'palmanova': ((13.31000, 45.90540), (13.2910, 45.8920, 13.3300, 45.9190)),
    # Aquileia: basilica, foro, porto fluviale e sepolcreto
    'aquileia':  ((13.36900, 45.76970), (13.3500, 45.7550, 13.3900, 45.7850)),
}

# comuni di campagna: del riquadro si tiene solo quello che sta dentro il confine comunale
COMUNI = {'talmassons': [(13.1171, 45.9498), (13.099, 45.9452), (13.098, 45.9463), (13.0958, 45.946), (13.0968, 45.9434), (13.0852, 45.9452),
                       (13.082, 45.9445), (13.0845, 45.9381), (13.0834, 45.9366), (13.0794, 45.9375), (13.0793, 45.9337), (13.0763, 45.9325),
                       (13.0765, 45.9299), (13.0746, 45.9283), (13.0775, 45.9273), (13.068, 45.9149), (13.0656, 45.9154), (13.0609, 45.9136),
                       (13.062, 45.8983), (13.0701, 45.8991), (13.0713, 45.9009), (13.0695, 45.9014), (13.0686, 45.9047), (13.0733, 45.9101),
                       (13.0765, 45.9113), (13.0852, 45.9061), (13.0872, 45.8992), (13.0928, 45.9003), (13.0957, 45.8933), (13.0949, 45.8916),
                       (13.0972, 45.8896), (13.1118, 45.8877), (13.1137, 45.8897), (13.1154, 45.8895), (13.1205, 45.8853), (13.1225, 45.885),
                       (13.1196, 45.8791), (13.1272, 45.8805), (13.1277, 45.8728), (13.1336, 45.8698), (13.1348, 45.8696), (13.1455, 45.8771),
                       (13.1607, 45.8778), (13.1597, 45.8795), (13.1651, 45.8837), (13.1665, 45.8869), (13.1622, 45.894), (13.1592, 45.8959),
                       (13.1623, 45.9082), (13.1623, 45.922), (13.1655, 45.9266), (13.1433, 45.9325), (13.1405, 45.9408), (13.1381, 45.9398),
                       (13.1377, 45.9429), (13.1352, 45.9427), (13.134, 45.9447), (13.1293, 45.944), (13.1278, 45.9483), (13.1261, 45.9473),
                       (13.1229, 45.9487), (13.1181, 45.9474), (13.1171, 45.9498)],
          'lignano': [(13.0613, 45.6614), (13.0648, 45.6555), (13.0753, 45.6598), (13.0826, 45.6589), (13.0845, 45.6569), (13.0792, 45.6535), (13.0791, 45.6494),
                    (13.0866, 45.6514), (13.1021, 45.6426), (13.1031, 45.6509), (13.109, 45.6623), (13.1485, 45.6897), (13.1533, 45.6948), (13.1532, 45.6981),
                    (13.1461, 45.6998), (13.1344, 45.6923), (13.1129, 45.6863), (13.1072, 45.6856), (13.0982, 45.6896), (13.0968, 45.6821), (13.0884, 45.6808),
                    (13.0671, 45.6708), (13.0613, 45.6614)]}

# luoghi lunghi e stretti: si tengono solo edifici e strade entro FASCIA metri
# da questa linea, che segue la costa (il riquadro intero peserebbe troppo)
# la linea della Costiera com'era all'inizio (tools/allunga_costiera.py l'ha poi prolungata verso Trieste)
FASCIE_VECCHIE = [(13.7600, 45.6750), (13.7500, 45.6800), (13.7430, 45.6880), (13.7300, 45.6980), (13.7150, 45.7030),
                       (13.7130, 45.7100), (13.7050, 45.7200), (13.6900, 45.7350), (13.6750, 45.7450), (13.6600, 45.7520),
                       (13.6450, 45.7600), (13.6370, 45.7680), (13.6280, 45.7720),
                       (13.6180, 45.7740), (13.6080, 45.7730), (13.6020, 45.7720)]
FASCIE = {'costiera': [(13.7712, 45.6590), (13.7650, 45.6655), (13.7590, 45.6720)] + FASCIE_VECCHIE}
FASCIA = 450

# nei capoluoghi i palazzi alti sono veri
PICCOLI = {'cividale', 'gemona', 'grado', 'tolmezzo', 'tarvisio', 'lauzacco', 'talmassons', 'lignano', 'palmanova', 'aquileia'}


def download(bb, cache):
    """Scarica le sei raccolte di Overture nel riquadro (salvate in cache)."""
    if cache and os.path.exists(cache):
        return pickle.load(open(cache, 'rb'))
    query = U.opener()
    out = {
        'buildings': query('theme=buildings/type=building/', ['names', 'height', 'num_floors', 'class', 'geometry'], bb),
        'segments': query('theme=transportation/type=segment/', ['names', 'subtype', 'class', 'road_flags', 'geometry'], bb),
    }
    for key in ('water', 'land_use', 'land'):
        out[key] = query(f'theme=base/type={key}/', ['subtype', 'class', 'geometry'], bb)
    if cache:
        pickle.dump(out, open(cache, 'wb'))
    return out


def sfoltisci(raw, linea):
    from shapely import wkb
    from shapely.geometry import LineString
    from shapely.prepared import prep
    # gradi -> metri circa, per avere una fascia di larghezza costante
    k = math.cos(math.radians(U.LAT0))
    fascia = LineString([(x * k, y) for x, y in linea]).buffer(FASCIA / 111132)
    dentro = prep(fascia)
    from shapely.affinity import scale
    vera = prep(scale(fascia, xfact=1 / k, yfact=1, origin=(0, 0)))
    for chiave in ('buildings', 'segments'):
        raw[chiave] = [r for r in raw[chiave] if vera.intersects(wkb.loads(r['geometry']))]


# borghi fuori dal comune da tenere lo stesso: i loro edifici vanno in coda, così
# gli indici di quelli del comune (usati da js/) non cambiano
VICINI = {'talmassons': [(13.0750, 45.8680), (13.0995, 45.8680), (13.0995, 45.8785), (13.0750, 45.8785)]}   # Ariis


def ritaglia(raw, confine, vicino=None):
    from shapely import wkb
    from shapely.geometry import Polygon
    from shapely.prepared import prep
    dentro = prep(Polygon(confine).buffer(0.0015))
    for chiave in ('buildings', 'segments'):
        forme = [(r, wkb.loads(r['geometry'])) for r in raw[chiave]]
        tenuti = [r for r, g in forme if dentro.intersects(g)]
        if vicino:
            borgo = prep(Polygon(vicino))
            tenuti += [r for r, g in forme if borgo.intersects(g) and not dentro.intersects(g)]
        raw[chiave] = tenuti


def spiana(data):
    """Le strade principali a mezza costa: salita regolare e carreggiata piana
    di traverso (la griglia del terreno si adegua alla quota della strada)."""
    T = data['terrain']
    nx, nz, c, x0, z0 = T['nx'], T['nz'], T['cell'], T['x0'], T['z0']
    h = list(T['h'])

    def quota(x, z):
        gx, gz = (x - x0) / c, (z - z0) / c
        i, j = max(0, min(nx - 2, int(gx))), max(0, min(nz - 2, int(gz)))
        fx, fz, k = gx - i, gz - j, j * nx + i
        return (h[k] * (1 - fx) + h[k + 1] * fx) * (1 - fz) + (h[k + nx] * (1 - fx) + h[k + nx + 1] * fx) * fz

    somma, peso, massimo = {}, {}, {}
    for tipo, _, _, ponte, packed in data['roads']:
        if tipo > 2 or ponte:
            continue
        pts, x, z = [], 0, 0
        for i in range(0, len(packed), 2):
            x, z = x + packed[i], z + packed[i + 1]
            pts.append((x / 10, z / 10))
        fitti = []
        for (ax, az), (bx, bz) in zip(pts, pts[1:]):
            n = max(1, int(math.hypot(bx - ax, bz - az) / 6))
            fitti += [(ax + (bx - ax) * k / n, az + (bz - az) * k / n) for k in range(n)]
        fitti.append(pts[-1])
        alte = [quota(*p) for p in fitti]
        for k, (px, pz) in enumerate(fitti):
            giro = alte[max(0, k - 12):k + 13]
            y = sum(giro) / len(giro)
            for j in range(int((pz - z0 - 40) / c), int((pz - z0 + 40) / c) + 2):
                for i in range(int((px - x0 - 40) / c), int((px - x0 + 40) / c) + 2):
                    if not (0 <= i < nx and 0 <= j < nz):
                        continue
                    d = math.hypot(x0 + i * c - px, z0 + j * c - pz)
                    w = max(0.0, min(1.0, (40 - d) / 18))
                    if w <= 0:
                        continue
                    n, q = j * nx + i, w / (d + 3) ** 3
                    somma[n] = somma.get(n, 0) + q * y
                    peso[n] = peso.get(n, 0) + q
                    massimo[n] = max(massimo.get(n, 0), w)
    for n, p in peso.items():
        T['h'][n] = round(h[n] * (1 - massimo[n]) + somma[n] / p * massimo[n])


def main(nome):
    (U.LON0, U.LAT0), bb = LUOGHI[nome]
    U.KX = 111320 * math.cos(math.radians(U.LAT0))
    raw = download(bb, os.path.join(os.environ.get('CACHE', '/tmp'), nome + '.pkl'))
    from shapely.geometry import box
    raw['boundary'] = box(*bb).wkb
    if nome == 'palmanova':        # sotto le porte monumentali la strada passa: non è una galleria
        for seg in raw['segments']:
            seg['road_flags'] = [f for f in seg.get('road_flags') or [] if 'is_covered' not in (f.get('values') or [])] or None
    if nome in FASCIE:
        sfoltisci(raw, FASCIE[nome])
    if nome in COMUNI:
        ritaglia(raw, COMUNI[nome], VICINI.get(nome))
    data = U.build(raw)
    if nome in FASCIE:
        spiana(data)
    # nei centri piccoli le altezze stimate risultano gonfiate: le case anonime si abbassano
    for i, b in enumerate(data['buildings']):
        if nome in PICCOLI and b[1] == 0 and str(i) not in map(str, data['landmarks']) and b[0] > 90:
            b[0] = round(90 + (b[0] - 90) * 0.3)
    if nome == 'lignano':          # il fondale del mare non serve: l'acqua sta a quota zero
        data['terrain']['h'] = [max(0, h) for h in data['terrain']['h']]
    data['bbox'] = bb
    path = os.path.join(os.path.dirname(__file__), '..', 'data', nome + '.json')
    with open(path + '.tmp', 'w', encoding='utf-8') as f:
        json.dump(data, f, separators=(',', ':'), ensure_ascii=False)
    os.replace(path + '.tmp', path)
    t = data['terrain']
    print(f"{nome}: edifici {len(data['buildings'])}  strade {len(data['roads'])}  quota base {t['base']} "
          f"({min(t['h'])/10}..{max(t['h'])/10} m)  {os.path.getsize(path)/1e6:.2f} MB")


def linee(nome):
    """Rogge e ferrovie (come tools/build_linee.py, ma con l'origine del luogo)."""
    import build_linee as L
    L.LON0, L.LAT0, L.KX = U.LON0, U.LAT0, U.KX
    cartella = os.path.join(os.path.dirname(__file__), '..', 'data')
    sys.argv = ['build_linee', os.path.join(cartella, nome + '.json'), os.path.join(cartella, f'linee-{nome}.json')]
    L.main()


if __name__ == '__main__':
    for n in sys.argv[1:] or list(LUOGHI):
        main(n)
        linee(n)
