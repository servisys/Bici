#!/usr/bin/env python3
"""Il mare della carta in piano. La carta ha una quota ogni 200 m: fra un nodo in acqua (0) e uno
sulla costa alta il terreno sale già dal mare, e davanti alla Costiera si vedeva una lastra d'acqua
alta fino a 40 m. Ogni nodo che ha il mare entro una cella va a quota zero.

Da rifare dopo build_friuli.py (e dopo spiana_carta.mjs):  python3 tools/spiana_mare.py
Il mare si riconosce in data/friuli.jpg: l'azzurro collegato al bordo sud del disegno."""
import json, os
import numpy as np
from PIL import Image
from scipy import ndimage

DATI = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data')
Image.MAX_IMAGE_PIXELS = None

carta = json.load(open(os.path.join(DATI, 'friuli.json')))
nx, nz, cella = carta['nx'], carta['nz'], carta['cell']
h = np.cumsum(np.array(carta['h']).reshape(nz, nx), axis=1)

foto = np.asarray(Image.open(os.path.join(DATI, 'friuli.jpg')).convert('RGB'), int)
azzurro = np.abs(foto - np.array([0x4f, 0x93, 0xb8])).sum(axis=2) < 18
pezzi, _ = ndimage.label(azzurro)
sud = set(np.unique(pezzi[-3:, :])) - {0}
mare = np.isin(pezzi, list(sud))
# i nodi accanto alle strade della carta non si toccano: la strada
# costiera diventerebbe ripida
vie = set()
for r in carta['roads']:
    p = r[2]
    x, z = p[0], p[1]
    punti = [(x / 10, z / 10)]                       # nei dati sono decimetri, a differenze
    for k in range(2, len(p), 2):
        x += p[k]; z += p[k + 1]
        punti.append((x / 10, z / 10))
    for (ax, az), (bx, bz) in zip(punti, punti[1:]):
        n = max(1, int(max(abs(bx - ax), abs(bz - az)) // 50))
        for t in range(n + 1):
            gx, gz = (ax + (bx - ax) * t / n - carta['x0']) / cella, (az + (bz - az) * t / n - carta['z0']) / cella
            for i in (int(gx), int(gx) + 1):
                for j in (int(gz), int(gz) + 1):
                    vie.add((i, j))

# quanto mare c'è in ogni quadrato di 50 m (un quarto di cella): basta a non perdere la costa
mpp = carta['tex'][0] / foto.shape[1]
passo = max(1, round(50 / mpp))

azzerati = 0
for j in range(nz):
    for i in range(nx):
        if h[j, i] <= 0:
            continue
        u, v = i * cella / mpp, j * cella / mpp
        r = cella * 0.9 / mpp
        a = mare[max(0, int(v - r)):int(v + r) + 1:passo, max(0, int(u - r)):int(u + r) + 1:passo]
        qui = mare[min(mare.shape[0] - 1, max(0, int(v))), min(mare.shape[1] - 1, max(0, int(u)))]
        if a.size and a.any() and (i, j) not in vie:
            h[j, i] = 0
            azzerati += 1
carta['h'] = np.diff(h, axis=1, prepend=0).ravel().tolist()
with open(os.path.join(DATI, 'friuli.json'), 'w', encoding='utf-8') as f:
    json.dump(carta, f, separators=(',', ':'), ensure_ascii=False)
print(f'nodi portati al livello del mare: {azzerati}')
