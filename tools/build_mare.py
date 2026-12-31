"""Segni del mare veri (fari, fanali, boe, pali di canale, dighe, pennelli) da OpenStreetMap, ODbL.
Uso: python3 tools/build_mare.py sea.json rock.json  (risposte di Overpass, riquadro 45.55,13.00,45.85,13.90)
Scrive data/mare-segni.json."""
import json, sys

sea = json.load(open(sys.argv[1]))['elements']
rock = json.load(open(sys.argv[2]))['elements']
COLORI = {'red': 'r', 'green': 'g', 'white': 'w', 'yellow': 'y'}
TIPI = {'light_major': 'faro', 'light_minor': 'fanale', 'buoy_lateral': 'boa', 'buoy_special_purpose': 'boa',
        'buoy_safe_water': 'boa', 'buoy_cardinal': 'boa', 'beacon_lateral': 'palo', 'beacon_safe_water': 'palo',
        'beacon_cardinal': 'palo', 'beacon_special_purpose': 'palo', 'pile': 'palo'}
segni = []
for e in sea:
    t = e.get('tags', {})
    lat, lon = (e.get('lat'), e.get('lon')) if 'lat' in e else (e.get('center', {}).get('lat'), e.get('center', {}).get('lon'))
    tipo = TIPI.get(t.get('seamark:type')) or ('faro' if t.get('man_made') == 'lighthouse' else None)
    if not tipo or lat is None:
        continue
    s = {'t': tipo, 'p': [round(lon, 6), round(lat, 6)]}
    def luce(k):
        return t.get('seamark:light:' + k) or t.get('seamark:light:1:' + k)
    kind = t.get('seamark:type', '')
    colore = COLORI.get(luce('colour')) or COLORI.get((t.get('seamark:%s:colour' % kind) or '').split(';')[0])
    if colore:
        s['c'] = colore
    if luce('character') or luce('colour'):
        s['l'] = luce('character') or 'F'
    for k, nome in (('period', 'per'), ('group', 'g'), ('sequence', 'seq')):
        if luce(k):
            s[nome] = luce(k)
    if t.get('name'):
        s['n'] = t['name']
    segni.append(s)
moli = []
for e in rock:
    t = e.get('tags', {})
    if t.get('man_made') in ('breakwater', 'groyne') and e.get('geometry'):
        moli.append([v for q in e['geometry'] for v in (round(q['lon'], 6), round(q['lat'], 6))])
json.dump({'fonte': '© OpenStreetMap contributors, ODbL', 'segni': segni, 'moli': moli},
          open('data/mare-segni.json', 'w'), separators=(',', ':'), ensure_ascii=False)
print(len(segni), 'segni,', len(moli), 'dighe e pennelli')
