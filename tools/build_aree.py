#!/usr/bin/env python3
"""Il limite vero di ogni città: un contorno attorno alle sue strade, usato per
passare da soli fra la carta del Friuli e la città. Scrive js/aree.js.

Da rifare quando cambia il riquadro di un luogo:  python tools/build_aree.py
"""
import json, math, os
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
from shapely.geometry import Polygon
from shapely.ops import unary_union
from skimage.measure import find_contours

RADICE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
LUOGHI = ['udine', 'lauzacco', 'talmassons', 'lignano', 'cividale', 'gemona', 'grado', 'trieste', 'costiera',
          'pordenone', 'gorizia', 'tolmezzo', 'tarvisio', 'palmanova', 'aquileia']
MARGINE = 200     # metri oltre l'ultima strada


# a Lignano la spiaggia e il faro stanno oltre l'ultima strada: lì non si deve uscire
LARGHI = {'lignano': 400}
EXTRA = {'lignano': [[(1356, -2000), (1513, -2046)]]}
# a Grado la laguna fino all'isola di Barbana la disegna la città: righe fitte su tutto il riquadro
EXTRA['grado'] = [[(-600, z), (2400, z)] for z in range(-2900, -500, 120)]
# attorno ai laghi di Fusine il suolo resta quello della città (la carta, grossolana, spanderebbe l'acqua sulle rive)
EXTRA['tarvisio'] = [[(5823, z), (7892, z)] for z in range(1889, 3890, 100)]

PASSO = 20        # metri per casella del reticolo di calcolo


def area(nome, margine=MARGINE, chiusura=300):
    d = json.load(open(os.path.join(RADICE, 'data', f'{nome}.json')))
    lon0, lat0 = d['origin']
    kx = 111320 * math.cos(math.radians(lat0))
    linee = []
    for strada in d['roads']:
        x = z = 0
        punti = []
        p = strada[4]
        for i in range(0, len(p), 2):
            x += p[i]
            z += p[i + 1]
            punti.append((x / 10, z / 10))
        if len(punti) > 1:
            linee.append(punti)
    linee += EXTRA.get(nome, [])
    orlo = 700
    x0 = min(x for l in linee for x, z in l) - orlo
    z0 = min(z for l in linee for x, z in l) - orlo
    nx = int((max(x for l in linee for x, z in l) + orlo - x0) / PASSO) + 1
    nz = int((max(z for l in linee for x, z in l) + orlo - z0) / PASSO) + 1
    carta = Image.new('L', (nx, nz))
    penna = ImageDraw.Draw(carta)
    for l in linee:
        penna.line([((x - x0) / PASSO, (z - z0) / PASSO) for x, z in l], fill=1)
    strade = np.array(carta, bool)
    # il margine, poi si chiudono le rientranze e i vuoti fra una strada e l'altra
    largo = ndimage.distance_transform_edt(~strade) * PASSO <= margine + chiusura
    forma = ndimage.distance_transform_edt(largo) * PASSO > chiusura
    forma = ndimage.binary_fill_holes(forma)
    anelli = []
    for c in find_contours(np.pad(forma, 1).astype(float), 0.5):
        anello = Polygon([(x0 + (j - 1) * PASSO, z0 + (i - 1) * PASSO) for i, j in c])
        if anello.area < 4e5:          # brandelli isolati
            continue
        anello = anello.exterior.simplify(20)
        anelli.append([v for x, z in list(anello.coords)[:-1]
                       for v in (round(lon0 + x / kx, 5), round(lat0 - z / 111132, 5))])
    return anelli


aree = {n: area(n, LARGHI.get(n, MARGINE)) for n in LUOGHI}
# più stretto: dove finisce il suolo disegnato dalla città e cominciano i campi della carta
suoli = {n: area(n, 60, 100) for n in LUOGHI}
with open(os.path.join(RADICE, 'js', 'aree.js'), 'w') as f:
    f.write('// Contorni delle città (lon, lat, lon, lat…), generati da tools/build_aree.py.\n')
    f.write('export const AREE = ' + json.dumps(aree, separators=(',', ':')) + ';\n')
    f.write('export const SUOLI = ' + json.dumps(suoli, separators=(',', ':')) + ';\n')

forme = {n: unary_union([Polygon(list(zip(a[::2], a[1::2]))) for a in v]) for n, v in aree.items()}
for n, v in aree.items():
    print(n, [len(a) // 2 for a in v])
for i, a in enumerate(LUOGHI):
    for b in LUOGHI[i + 1:]:
        if forme[a].intersects(forme[b]):
            print('SOVRAPPOSTE', a, b)
