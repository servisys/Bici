#!/usr/bin/env python3
"""Buca le arcate dei portici e le segna negli elenchi delle facciate.

Uso: python3 -I tools/facciate/portici.py        (rileggibile: parte sempre dalle foto piene)
portici.json: {"foto piena": [[x0, x1, chiave, imposta], ...]} in pixel; il vano va
dall'imposta fino a terra (o fino al 5° valore, se la loggia è rialzata: allora "base" dice di
quanti metri), con un arco fino alla chiave (chiave = imposta: architrave).
La foto piena resta come parete di fondo ("fondo"), arretrata di "prof" metri.
"""
import json, math, os
from PIL import Image, ImageDraw

PROF = 3.5
spec = json.load(open('tools/facciate/portici.json'))
uscita = {}
for src, vani in spec.items():
    im = Image.open(src).convert('RGBA')
    W, H = im.size
    S = 4                                  # bordo dell'arco senza scalini
    alfa = im.getchannel('A').resize((W * S, H * S))
    d = ImageDraw.Draw(alfa)
    for x0, x1, chiave, imposta, *suolo in vani:
        d.rectangle((x0 * S, imposta * S, x1 * S - 1, (suolo[0] if suolo else H) * S), fill=0)
        if imposta > chiave:
            d.pieslice((x0 * S, chiave * S, x1 * S - 1, (2 * imposta - chiave) * S), 180, 360, fill=0)
    im.putalpha(alfa.resize((W, H), Image.LANCZOS))
    nome = os.path.splitext(os.path.basename(src))[0] + '-portico.webp'
    dest = ('assets/mapillary/' if src.startswith('assets/mapillary/') else 'assets/portici/') + nome
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    im.save(dest, quality=85, exact=True)
    uscita[src] = (dest, W, H, vani)

for elenco in ('data/facciate.json', 'data/mapillary.json'):
    voci = json.load(open(elenco))
    for e in voci:
        src = e.get('portico', {}).get('fondo', e['file'])
        if src not in uscita:
            continue
        dest, W, H, vani = uscita[src]
        lun = math.dist(e['p'], e['q'])
        e['file'] = dest
        e['portico'] = {'prof': PROF, 'fondo': src,
                        'luci': [[round(x0 / W * lun, 2), round(x1 / W * lun, 2), round((H - k) / H * e['h'], 2)]
                                 for x0, x1, k, *_ in vani]}
        base = max((v[4] for v in vani if len(v) > 4), default=H)
        if base < H:
            e['portico']['base'] = round((H - base) / H * e['h'], 2)
    with open(elenco, 'w') as f:
        if 'mapillary' in elenco:          # ognuno nel suo formato di sempre
            f.write('[\n' + ',\n'.join('  ' + json.dumps(e, ensure_ascii=False) for e in voci) + '\n]\n')
        else:
            f.write(json.dumps(voci, ensure_ascii=False, indent=1) + '\n')
