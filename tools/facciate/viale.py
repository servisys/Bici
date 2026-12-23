#!/usr/bin/env python3
"""Facciate di viale Volontari della Libertà, ricomposte ripetendo un modulo raddrizzato
da foto Mapillary (i palazzi sono a griglia regolare e le foto li vedono solo di scorcio).
Uso: python3 -I tools/facciate/viale.py CARTELLA_FOTO   (o<id>.jpg, originali Mapillary)
"""
import json, os, random, subprocess, sys, tempfile
from PIL import Image, ImageDraw, ImageEnhance

FOTO, QUI, OUT = sys.argv[1], os.path.dirname(os.path.abspath(__file__)), 'assets/mapillary/'
M = 40                                                    # pixel per metro
A, B = '2669473749964772', '265194755343187'
tmp = tempfile.mkdtemp()

def modulo(iid, x0, quad, px, gamma):
    """quad nelle coordinate del ritaglio da cui è stato letto (spostamento x0, scala 1,1)"""
    spec = {'out': f'{tmp}/m.png', 'quad': [[round(x0 + x * 1.1), round(y * 1.1)] for x, y in quad],
            'px': px, 'gamma': gamma}
    json.dump(spec, open(f'{tmp}/s.json', 'w'))
    subprocess.run([sys.executable, '-I', f'{QUI}/raddrizza.py', f'{FOTO}/o{iid}.jpg', f'{tmp}/s.json'],
                   check=True)
    r, g, b = Image.open(f'{tmp}/m.png').convert('RGB').split()      # la foto è in ombra, bluastra
    return Image.merge('RGB', (r.point(lambda v: min(255, int(v * 1.16))),
                               g.point(lambda v: min(255, int(v * 1.08))),
                               b.point(lambda v: int(v * .97))))

griglia = modulo(A, 2400, [(868, 385), (922, 955), (1196, 778), (1108, 100)], [300, 310], .55)
negozi_a = modulo(A, 2400, [(545, 1560), (548, 1880), (1385, 1970), (1385, 1310)], [900, 340], .55)
loggia = modulo(B, 2300, [(505, 480), (545, 940), (775, 640), (752, 95)], [320, 300], .6)
negozi_b = modulo(B, 2300, [(470, 1590), (470, 1880), (1110, 1950), (1110, 1300)], [900, 340], .6)
muro = modulo(B, 2300, [(800, 200), (850, 1220), (1500, 1290), (1500, 230)], [500, 800], .65)

griglia = ImageEnhance.Brightness(ImageEnhance.Color(griglia).enhance(.35)).enhance(1.25)

def spiana(im):
    """raddrizza i corsi di mattoni: cerca l'inclinazione con le righe più nette"""
    def taglio(k, x):
        return x.transform(x.size, Image.AFFINE, (1, 0, 0, k, 1, -k * x.width / 2), Image.BICUBIC)
    def nettezza(k):
        col = list(taglio(k, im).convert('L').crop((100, 80, im.width - 40, im.height - 80))
                   .resize((1, im.height - 160), Image.BOX).tobytes())
        return sum((a - b) ** 2 for a, b in zip(col, col[1:]))
    k = max((i / 200 for i in range(-30, 31)), key=nettezza)
    return taglio(k, im).crop((100, 80, im.width - 40, im.height - 80))

muro = spiana(muro)

def scala(im, w, h):
    return im.resize((round(w * M), round(h * M)), Image.LANCZOS)

def mattoni(w, h, tinta=(1, 1, 1)):
    """muro di mattoni ripetuto (specchiato a righe alterne) e tinto"""
    t = scala(muro, 4.5, 8)
    o = Image.new('RGB', (round(w * M), round(h * M)))
    for j in range(0, o.height, t.height):
        for i in range(0, o.width, t.width):
            o.paste(t, (i, j))
    return Image.merge('RGB', [c.point(lambda v, k=k: min(255, int(v * k))) for c, k in zip(o.split(), tinta)])

def ripeti(o, mod, x, y, colonne, righe):
    rnd = random.Random(7)
    for j in range(righe):
        for i in range(colonne):
            m = ImageEnhance.Brightness(mod).enhance(rnd.uniform(.93, 1.05))
            o.paste(m, (x + i * mod.width, y + j * mod.height))

def piano_terra(o, negozi, h=3.6):
    n = scala(negozi, 9.5, h)
    for x in range(0, o.width, n.width):
        o.paste(n, (x, o.height - n.height))

ROSSO = (1.3, .86, .66)

def condominio_fronte():
    o = mattoni(28.6, 26.3, ROSSO)
    d = ImageDraw.Draw(o)
    d.rectangle((0, 0, o.width, int(1.0 * M)), fill=(196, 194, 188))
    ripeti(o, scala(griglia, 3.0, 3.1), int(.8 * M), int(1.0 * M), 9, 7)
    piano_terra(o, negozi_a)
    d.rectangle((0, o.height - int(4.1 * M), o.width, o.height - int(3.6 * M)), fill=(222, 112, 40))
    return o

def condominio_fianco():
    o = mattoni(20, 26.3, ROSSO)
    d = ImageDraw.Draw(o)
    grata = griglia.crop((8, 160, 292, 305))
    for x in (4.0, 6.4, 15.6):
        for p in range(7):
            y = int((1.0 + p * 3.1) * M)
            d.rectangle((int(x * M), y, int((x + 1.3) * M), y + int(1.9 * M)), fill=(214, 214, 208))
            for k in range(y + 6, y + int(1.6 * M), 6):
                d.line((int(x * M) + 4, k, int((x + 1.3) * M) - 4, k), fill=(178, 178, 174), width=2)
            o.paste(scala(grata, 1.3, 1.15), (int(x * M), y + int(1.9 * M)))
    d.rectangle((0, 0, o.width, int(.5 * M)), fill=(196, 194, 188))
    piano_terra(o, negozi_a)
    d.rectangle((0, o.height - int(4.1 * M), o.width, o.height - int(3.6 * M)), fill=(222, 112, 40))
    return o

def gelateria_fronte():
    o = Image.new('RGB', (40 * M, round(21.6 * M)), (150, 140, 128))
    ripeti(o, scala(loggia, 40 / 12, 3.0), 0, 0, 12, 6)
    piano_terra(o, negozi_b)
    return o

def gelateria_fianco():
    o = mattoni(12.6, 21.6)
    ImageDraw.Draw(o).rectangle((0, o.height - int(3.6 * M), o.width, o.height), fill=(150, 146, 140))
    o.paste(scala(negozi_a.crop((0, 0, 320, 340)), 3, 3.6), (int(1 * M), o.height - round(3.6 * M)))
    return o

for nome, f in (('condominio-mattoni', condominio_fronte), ('condominio-mattoni-fianco', condominio_fianco),
                ('gelateria', gelateria_fronte), ('gelateria-fianco', gelateria_fianco)):
    f().save(f'{OUT}volontari-{nome}.jpg', quality=86)
