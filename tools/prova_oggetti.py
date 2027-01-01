#!/usr/bin/env python3
"""Dove stanno, secondo i dati, gli oggetti dei monumenti che la prova (prova-osm.html) disegna con i
modelli del gioco: colonne, statue, fontane, panchine, lampioni. Nel gioco erano stati messi a mano;
nella prova la posizione viene da OpenStreetMap (distribuito con Overture, tema "infrastructure").

    python3 tools/prova_oggetti.py          scrive data/prova-oggetti.json
"""
import json
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).parent))
from shapely import wkb
import build_prova_osm as costruzione

b = costruzione.b

# nome usato dai modelli -> nome in OpenStreetMap; se non ne ha, classe e punto (entro 3 m)
PER_NOME = {
    'san_marco': 'Colonna di San Marco', 'giustizia': 'Column of Justice', 'ercole': 'Ercole',
    'caco': 'Caco', 'carrara': 'Fontana del Carrara', 'pace': 'Monumento della Pace',
}
PER_POSTO = {'giacomo_fontana': ('fountain', -145.5, -10.7), 'giacomo_colonna': ('artwork', -164.1, 3.5)}
PANCHINE_LAMPIONI = (-35, -240, 80, -145)                 # il piazzale del Castello
# non è né in OpenStreetMap né in Overture: si vede sull'ortofoto della Regione FVG (2017-2020)
ORTOFOTO = {'pozzo': (14.1, -182.5)}


def leggi():
    q = b.opener()
    riquadro = (b.LON0 - 250 / b.KX, b.LAT0 - 60 / b.KZ, b.LON0 + 150 / b.KX, b.LAT0 + 260 / b.KZ)    # ovest, sud, est, nord
    for s in q('theme=base/type=infrastructure/', ['names', 'class', 'geometry', 'sources'], riquadro):
        c = wkb.loads(s['geometry']).centroid
        yield {
            'classe': s.get('class'), 'nome': (s.get('names') or {}).get('primary'),
            'x': round((c.x - b.LON0) * b.KX, 1), 'z': round((b.LAT0 - c.y) * b.KZ, 1),
            'osm': ((s.get('sources') or [{}])[0].get('record_id') or '').split('@')[0],
        }


def main():
    cose = list(leggi())
    uno = lambda c: [c['x'], c['z'], c['osm']]
    oggetti = {}
    for chiave, nome in PER_NOME.items():
        trovate = [c for c in cose if c['nome'] == nome]
        assert len(trovate) == 1, (chiave, trovate)
        oggetti[chiave] = uno(trovate[0])
    for chiave, (classe, x, z) in PER_POSTO.items():
        c = min((c for c in cose if c['classe'] == classe), key=lambda c: (c['x'] - x) ** 2 + (c['z'] - z) ** 2)
        assert abs(c['x'] - x) < 3 and abs(c['z'] - z) < 3, (chiave, c)
        oggetti[chiave] = uno(c)
    for chiave, (x, z) in ORTOFOTO.items():
        oggetti[chiave] = [x, z, 'ortofoto']
    x0, z0, x1, z1 = PANCHINE_LAMPIONI
    for chiave, classe in (('panchine', 'bench'), ('lampioni', 'street_lamp')):
        oggetti[chiave] = sorted(uno(c) for c in cose if c['classe'] == classe and x0 < c['x'] < x1 and z0 < c['z'] < z1)
    pathlib.Path('data/prova-oggetti.json').write_text(json.dumps(oggetti, indent=1) + '\n')
    print(json.dumps(oggetti))


if __name__ == '__main__':
    main()
