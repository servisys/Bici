#!/usr/bin/env python3
"""Quote LiDAR attorno a sottopassi e cavalcavia, in data/misure/ponti-<luogo>/.
Legge dallo zip della Regione solo le tavolette che servono, senza file intermedi.

Uso: python -I tools/misure_ponti.py <luogo> <zip>
"""
import io, json, math, os, sys, zipfile
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lidar_udine as U

UDINE = [(-2151, 1746), (-432, 1141), (126, 930), (2754, 1673), (-522, 1167), (1946, 1232), (973, -2538),
         (225, 3700), (-2091, 1718), (-1044, 1346), (764, 712), (824, 689), (1047, -946), (2153, -1024),
         (-1018, -1099), (-903, -1215), (-2349, 1432), (-3011, -1271), (-2795, 551)]
PUNTI = {                                     # luogo -> {numero: (x, z)}
    'udine': dict(enumerate(UDINE, 1)),
    'gemona': {0: (-1303, -1146), 1: (-1023, -224), 2: (-943, -14), 3: (-985, 1251), 4: (-727, 1291)},
    'trieste': {0: (572, 1071), 1: (520, 1073)},
    'costiera': {21: (2904, 1897), 22: (3195, 2212), 23: (3464, 2720), 25: (2831, -194), 26: (2013, -1050),
                 29: (3133, 7)},
}
RAGGIO, PASSO, STEP = 150, 2, U.STEP
MISURE = os.path.join(os.path.dirname(U.JSON), 'misure')


class Tavolette:
    def __init__(self, path, kind):
        self.zip, self.heads, self.data = zipfile.ZipFile(path), {}, {}
        for n in self.zip.namelist():
            if os.path.basename(n).startswith(f'Ort_{kind}_'):
                with self.zip.open(n) as f:
                    self.heads[n] = U.header(io.TextIOWrapper(f))

    def sample(self, e, n):
        out = np.full(e.shape, np.nan, np.float32)
        for name, h in self.heads.items():
            i = np.round((e - h['xllcenter']) / STEP).astype(int)
            j = np.round((n - h['yllcenter']) / STEP).astype(int)
            nx, ny = int(h['ncols']), int(h['nrows'])
            ok = (i >= 0) & (i < nx) & (j >= 0) & (j < ny)
            if not ok.any():
                continue
            if name not in self.data:
                with self.zip.open(name) as f:
                    t = io.TextIOWrapper(f)
                    U.header(t)
                    a = np.fromstring(t.read(), np.float32, sep=' ').reshape(ny, nx)[::-1]
                self.data[name] = np.where(a == h['nodata_value'], np.nan, a)
            v = self.data[name][j[ok], i[ok]]
            idx = np.nonzero(ok)
            good = np.isfinite(v)
            out[tuple(k[good] for k in idx)] = v[good]
        return out


def main(luogo, path):
    with open(os.path.join(os.path.dirname(U.JSON), luogo + '.json'), encoding='utf-8') as f:
        data = json.load(f)
    base = data['terrain']['base']
    U.LON0, U.LAT0 = data['origin']           # U.utm lavora sull'origine del luogo
    U.KX = 111320 * math.cos(math.radians(U.LAT0))
    out_dir = os.path.join(MISURE, 'ponti-' + luogo)
    layers = {k: Tavolette(path, k) for k in ('DTM', 'DBM')}
    os.makedirs(out_dir, exist_ok=True)
    for num, (px, pz) in PUNTI[luogo].items():
        x0, z0 = px - RAGGIO, pz - RAGGIO
        X, Z = np.meshgrid(x0 + np.arange(2 * RAGGIO // PASSO + 1) * PASSO,
                           z0 + np.arange(2 * RAGGIO // PASSO + 1) * PASSO)
        out = {'note': f'Punto ({px},{pz}). Coordinate del gioco in metri (x est, z sud). Quote = y del gioco '
                       f'(m s.l.m. meno {base}) in DECIMETRI interi, null dove manca il rilievo. '
                       'righe_lungo_z[j][i] sta in x0+i*passo, z0+j*passo. DTM/DBM regionali 0,5 m, '
                       'quote ortometriche (IODL 2.0). Il DBM è terreno più edifici: non contiene impalcati.',
               'base_slm': base, 'punto': [px, pz], 'x0': x0, 'z0': z0, 'passo': PASSO}
        for kind, layer in layers.items():
            v = [layer.sample(*U.utm(X + dx, Z + dz)) for dx in (-0.5, 0, 0.5) for dz in (-0.5, 0, 0.5)]
            q = np.median(v, axis=0) - base          # mediana 3x3 entro mezzo metro dal nodo
            if kind == 'DTM':
                dtm = q
                out['terreno_dtm'] = [[int(round(float(a) * 10)) if np.isfinite(a) else None for a in r] for r in q]
            else:                                    # del DBM solo dove differisce dal terreno
                diff = np.isfinite(q) & (np.abs(q - dtm) > 0.3)
                out['dbm_dove_diverso'] = [[int(i), int(j), int(round(float(q[j, i]) * 10))]
                                           for j, i in zip(*np.nonzero(diff))]
        file = os.path.join(out_dir, f'{num:02d}.json')
        with open(file, 'w', encoding='utf-8') as f:
            json.dump(out, f, separators=(',', ':'), ensure_ascii=False)
        print(num, (px, pz), 'copertura', f'{np.isfinite(dtm).mean():.0%}', 'quote',
              *([np.nanmin(dtm).round(1), np.nanmax(dtm).round(1)] if np.isfinite(dtm).any() else ['-']), flush=True)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
