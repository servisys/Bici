"""Le strisce pedonali dove le mette OpenStreetMap (attraversamenti, footway=crossing, da Overture).

    CACHE_OSM=<file> python tools/strisce.py [udine|cividale]     # -> data/prova-<citta>/strisce.json

Il file è un elenco di spezzate [x, z, x, z, ...] in decimetri: il percorso a piedi da un lato all'altro.
"""
import json, os, pickle, sys
from shapely import wkb
import build_prova_osm as p

citta = sys.argv[1] if len(sys.argv) > 1 else 'udine'
p.scegli(citta)
with open(os.environ['CACHE_OSM'], 'rb') as f:
    raw = pickle.load(f)
fuori = []
for s in raw['segments']:
    if s.get('subclass') == 'crosswalk':
        for ln in p.b.lines(p.b.project(wkb.loads(s['geometry']))):
            fuori.append([v for x, z in ln.coords for v in (round(x * 10), round(z * 10))])
fuori.sort()
with open(os.path.join(p.ROOT, f'data/prova-{citta}/strisce.json'), 'w') as f:
    json.dump(fuori, f, separators=(',', ':'))
print(citta, 'attraversamenti:', len(fuori))
