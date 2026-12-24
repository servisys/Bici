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
    'tolmezzo':  ((13.01900, 46.40000), (13.0020, 46.3890, 13.0380, 46.4120)),
    # fino al valico di Coccau, con un pezzo d'Austria oltre la linea
    'tarvisio':  ((13.58200, 46.50500), (13.5620, 46.4950, 13.6590, 46.5420)),
    # Lauzacco, frazione di Pavia di Udine, e a est il borgo di Selvuzzis con Villa Deciani
    'lauzacco':  ((13.28130, 45.97780), (13.2640, 45.9680, 13.3110, 45.9900)),
}

# nei capoluoghi i palazzi alti sono veri
PICCOLI = {'cividale', 'gemona', 'grado', 'tolmezzo', 'tarvisio', 'lauzacco'}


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


def main(nome):
    (U.LON0, U.LAT0), bb = LUOGHI[nome]
    U.KX = 111320 * math.cos(math.radians(U.LAT0))
    raw = download(bb, os.path.join(os.environ.get('CACHE', '/tmp'), nome + '.pkl'))
    from shapely.geometry import box
    raw['boundary'] = box(*bb).wkb
    data = U.build(raw)
    # nei centri piccoli le altezze stimate risultano gonfiate: le case anonime si abbassano
    for i, b in enumerate(data['buildings']):
        if nome in PICCOLI and b[1] == 0 and str(i) not in map(str, data['landmarks']) and b[0] > 90:
            b[0] = round(90 + (b[0] - 90) * 0.3)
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
