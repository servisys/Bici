#!/usr/bin/env python3
"""Dov'è l'acqua sulla carta del Friuli, per le barche: da data/friuli.jpg genera
data/acqua.bin. Così il gioco non deve rileggere l'immagine della carta mentre si
naviga (sul telefono costa molta memoria). Va rifatto se cambia friuli.jpg.

Formato: interi a 16 bit (little endian): larghezza, altezza, poi per ogni riga il
numero di cambi acqua/terra e le colonne in cui avvengono (si parte da terra).

Uso:  python tools/build_acqua.py
"""
import numpy as np
from PIL import Image

a = np.asarray(Image.open('data/friuli.jpg').convert('RGB'), dtype=np.int16)
acqua = np.abs(a - (84, 152, 188)).sum(axis=2) < 60
# i confini tratteggiati passano anche sul mare: non sono un muro
rosso, s = a[..., 0] - a[..., 1] > 25, 3
lati, sopra = np.zeros_like(acqua), np.zeros_like(acqua)
lati[:, s:-s] = acqua[:, :-2 * s] & acqua[:, 2 * s:]
sopra[s:-s] = acqua[:-2 * s] & acqua[2 * s:]
acqua |= rosso & (lati | sopra)

h, w = acqua.shape
out = [w, h]
for riga in acqua:
    cambi = np.flatnonzero(np.diff(riga.astype(np.int8), prepend=0))
    out.append(len(cambi))
    out.extend(cambi.tolist())
np.array(out, dtype='<u2').tofile('data/acqua.bin')
print(f'data/acqua.bin: {len(out) * 2 // 1024} KB')
