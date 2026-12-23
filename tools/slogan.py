"""Slogan e anteprima per i social: l'unico punto da cambiare.

Modifica SLOGAN (o DESCRIZIONE), poi dalla cartella del progetto:  python3 tools/slogan.py
Lo script riscrive js/marchio.js e le parti fra i segni "marchio" in index.html e friuli.html.
(I social leggono solo l'HTML, senza eseguire il codice: per questo il testo va copiato lì.)
"""
import re
from pathlib import Path

NOME = 'Xplore'
SLOGAN = 'Esplora il Friuli a modo tuo'
DESCRIZIONE = 'Gira il Friuli nel browser: in bici, a piedi, in auto, in aereo, in elicottero o con le Frecce, sulle strade vere.'
SITO = 'https://xplore.layertre.it/'
IMMAGINE = SITO + 'assets/anteprima.jpg'      # 1200 x 630

radice = Path(__file__).resolve().parent.parent
titolo = f'{NOME} – {SLOGAN}'


def testa(nome_pagina):
    return f'''<!-- marchio: inizio (scritto da tools/slogan.py) -->
<title>{nome_pagina}</title>
<meta name="description" content="{DESCRIZIONE}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="{NOME}">
<meta property="og:locale" content="it_IT">
<meta property="og:title" content="{titolo}">
<meta property="og:description" content="{DESCRIZIONE}">
<meta property="og:image" content="{IMMAGINE}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{titolo}">
<meta name="twitter:description" content="{DESCRIZIONE}">
<meta name="twitter:image" content="{IMMAGINE}">
<!-- marchio: fine -->'''


for pagina, nome_pagina in [('index.html', titolo), ('friuli.html', f'{NOME} – Il Friuli')]:
    f = radice / pagina
    s = f.read_text(encoding='utf-8')
    s, n = re.subn(r'<!-- marchio: inizio.*?<!-- marchio: fine -->', lambda m: testa(nome_pagina), s, flags=re.S)
    if not n:
        s = re.sub(r'<title>.*?</title>', lambda m: testa(nome_pagina), s, count=1)
    s = re.sub(r'(<p class="slogan">).*?(</p>)', lambda m: m[1] + SLOGAN + m[2], s)
    f.write_text(s, encoding='utf-8')

(radice / 'js/marchio.js').write_text(f'''// Scritto da tools/slogan.py: per cambiare lo slogan si modifica là.
export const NOME = '{NOME}';
export const SLOGAN = '{SLOGAN.replace(chr(39), chr(92) + chr(39))}';
export const TITOLO = `${{NOME}} – ${{SLOGAN}}`;
''', encoding='utf-8')
