"""Alberi dove la foto aerea mostra le chiome (colle del Castello, parchi, boschetti): i dati ne hanno
pochi. Solo dentro le aree verdi di OpenStreetMap/Overture, dove la foto è verde, scura e ruvida (il
prato rasato è liscio e chiaro). Le posizioni sono una STIMA: un albero ogni 6 m circa.

    python tools/chiome.py [udine|cividale]     # -> data/prova-<citta>/chiome/<tassello>.json
"""
import json, math, pathlib, re, sys
import numpy as np
from PIL import Image, ImageDraw

RADICE = pathlib.Path(__file__).resolve().parent.parent
PASSO = 7.0


def main(citta):
    base = RADICE / f'data/prova-{citta}'
    indice = json.loads((base / 'indice.json').read_text())
    lato = indice['passo'] * indice['celle']
    if citta == 'udine':
        riquadri = json.loads((RADICE / 'data/prova-orto.json').read_text())
    else:                                    # le foto delle altre città sono elencate in js/orto.js
        blocco = re.search(citta + r': \[(.*?)\]', (RADICE / 'js/orto.js').read_text(), re.S).group(1)
        riquadri = [{'url': u, 'x': float(x), 'z': float(z), 'side': float(l)} for u, x, z, l in
                    re.findall(r"url: '([^']+)', x: ([-\d.]+), z: ([-\d.]+), side: ([\d.]+)", blocco)]
    foto = {}

    def campione(x, z):                       # i pixel della foto in un quadrato di 5 m
        for r in riquadri:
            if r['x'] <= x < r['x'] + r['side'] and r['z'] <= z < r['z'] + r['side']:
                if r['url'] not in foto:
                    foto[r['url']] = np.asarray(Image.open(RADICE / r['url']).convert('RGB'), dtype=float)
                a = foto[r['url']]
                s = a.shape[1] / r['side']
                i, j, m = int((x - r['x']) * s), int((z - r['z']) * s), max(1, int(2.5 * s))
                return a[max(0, j - m):j + m + 1, max(0, i - m):i + m + 1].reshape(-1, 3)
        return None

    strade = [(t, w / 10, np.array(p).reshape(-1, 2) / 10) for t, w, _, p in indice['roads']]
    (base / 'chiome').mkdir(exist_ok=True)
    chiome, totale = {}, 0
    for nome in indice['tasselli']:
        t = json.loads((base / f'{nome}.json').read_text())
        if not t['areas']['green']:
            continue
        i0, j0 = (int(v) for v in nome.split('_'))
        x0, z0 = i0 * lato, j0 * lato
        # maschera a 1 m: verde sì; case, acqua, vie e sentieri no
        m = Image.new('1', (int(lato), int(lato)))
        d = ImageDraw.Draw(m)
        punti = lambda a: [(a[k] / 10 - x0, a[k + 1] / 10 - z0) for k in range(0, len(a), 2)]
        for anelli in t['areas']['green']:
            d.polygon(punti(anelli[0]), fill=1)
            for buco in anelli[1:]:
                d.polygon(punti(buco), fill=0)
        for anelli in t['areas']['water'] + t['areas']['paved'] + t['areas']['pitch']:
            d.polygon(punti(anelli[0]), fill=0)
        for e in t['buildings']:
            d.polygon(punti(e['r'][0]), fill=0, outline=0, width=5)
        for w, p in t['water']:
            d.line(punti(p), fill=0, width=int(w / 10 + 3))
        for _, w, p in strade:
            if p[:, 0].max() > x0 - 20 and p[:, 0].min() < x0 + lato + 20 and p[:, 1].max() > z0 - 20 and p[:, 1].min() < z0 + lato + 20:
                d.line([(x - x0, z - z0) for x, z in p], fill=0, width=int(math.ceil(w + 2.5)))
        vere = np.array(t['trees']).reshape(-1, 2) / 10 if t['trees'] else np.zeros((0, 2))
        trovate = []
        for gi in range(int(lato / PASSO)):
            for gj in range(int(lato / PASSO)):
                gx, gz = int(x0 / PASSO) + gi, int(z0 / PASSO) + gj
                h = (gx * 73856093 ^ gz * 19349663) & 0xffff
                x = x0 + (gi + 0.5) * PASSO + (h % 31) / 10 - 1.5
                z = z0 + (gj + 0.5) * PASSO + (h // 31 % 31) / 10 - 1.5
                if not (x0 <= x < x0 + lato and z0 <= z < z0 + lato) or not m.getpixel((x - x0, z - z0)):
                    continue
                if len(vere) and np.abs(vere - (x, z)).max(axis=1).min() < 4:
                    continue
                c = campione(x, z)
                if c is None:
                    continue
                r, g, b = c.mean(axis=0)
                luce = c @ (0.3, 0.59, 0.11)
                if g > r * 1.02 and g > b * 0.98 and luce.mean() < 105 and luce.std() > 11:
                    trovate += [round(x * 10), round(z * 10)]
        if trovate:
            chiome[nome] = trovate
            (base / f'chiome/{nome}.json').write_text(json.dumps(trovate, separators=(',', ':')))
            totale += len(trovate) // 2
    (base / 'chiome.json').write_text(json.dumps(sorted(chiome), separators=(',', ':')))     # dove ce ne sono
    print(citta, 'alberi dalla foto:', totale, 'in', len(chiome), 'tasselli')


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'udine')
