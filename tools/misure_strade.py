#!/usr/bin/env python3
"""Il profilo vero di tutte le strade di un luogo, dal DTM regionale a 0,5 m.

Ogni 10 m lungo l'asse di ogni strada carrabile (e delle vie pedonali), ponti esclusi:
[x, z, y] in decimetri, nelle coordinate del gioco di data/<luogo>.json. Scrive
data/profili/<luogo>.json, che il gioco segue (js/livella.js). Solo quote, niente altro.

Uso:  python -I tools/misure_strade.py <luogo> <zip LiDAR> [altri zip...]
      (serve numpy e pyproj; negli zip bastano le tavolette Ort_DTM_)
"""
import json, math, os, sys, warnings
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lidar_udine as U
from misure_ponti import Tavolette

DATI = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data')
PASSO = 10.0


def campioni(data):
    for tipo, _, _, ponte, pts in data['roads']:
        if tipo > 4 or ponte:
            continue
        p = U.unpack(pts)
        lung = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
        if lung[-1] <= 0:
            continue
        s = np.unique(np.r_[np.arange(0, lung[-1], PASSO), lung[-1]])
        yield from zip(np.interp(s, lung, p[:, 0]), np.interp(s, lung, p[:, 1]))


def main(luogo, zips):
    with open(os.path.join(DATI, luogo + '.json'), encoding='utf-8') as f:
        data = json.load(f)
    base = data['terrain']['base']
    U.LON0, U.LAT0 = data['origin']
    U.KX = 111320 * math.cos(math.radians(U.LAT0))
    punti = np.array(sorted({(round(x, 1), round(z, 1)) for x, z in campioni(data)},
                            key=lambda p: (p[0] // 1000, p[1] // 1000, p)))
    quote = np.full(len(punti), np.nan)
    for percorso in zips:
        dtm = Tavolette(percorso, 'DTM')
        for i in range(0, len(punti), 500):
            manca = i + np.nonzero(np.isnan(quote[i:i + 500]))[0]
            if not len(manca):
                continue
            x, z = punti[manca, 0], punti[manca, 1]
            v = [dtm.sample(*U.utm(x + dx, z + dz)) for dx in (-.5, 0, .5) for dz in (-.5, 0, .5)]
            with warnings.catch_warnings():                 # fuori rilievo: tutti NaN
                warnings.simplefilter('ignore')
                quote[manca] = np.nanmedian(v, axis=0)
            while len(dtm.data) > 6:                        # poche tavolette in memoria
                del dtm.data[next(iter(dtm.data))]
    ok = np.isfinite(quote)
    os.makedirs(os.path.join(DATI, 'profili'), exist_ok=True)
    with open(os.path.join(DATI, 'profili', luogo + '.json'), 'w', encoding='utf-8', newline='\n') as f:
        json.dump({'base': base, 'passo': PASSO, 'punti': [[int(round(x * 10)), int(round(z * 10)), int(round((y - base) * 10))]
                                                           for (x, z), y in zip(punti[ok], quote[ok])]},
                  f, separators=(',', ':'))
    print(f'{luogo}: {int(ok.sum())} punti misurati su {len(punti)} ({100 * ok.mean():.1f}%)')


if __name__ == '__main__':
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2:])
