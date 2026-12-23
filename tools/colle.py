#!/usr/bin/env python3
"""Ricava da un file di misure LiDAR (data/misure/*.json) la griglia fine di un
colle, a passo 5 m, da sovrapporre al terreno a 25 m del gioco.
Uso: python3 tools/colle.py misure.json js/colle-<luogo>.js"""
import json, sys

d = json.load(open(sys.argv[1]))
T = d['terreno_dtm']
r, x0, z0, p = T['righe_lungo_z'], T['x0'], T['z0'], T['passo']
nz, nx = len(r), len(r[0])
PASSO = 5
W, H = int((nx - 1) * p // PASSO) + 1, int((nz - 1) * p // PASSO) + 1


def leggi(x, z):                      # media nell'intorno di ogni nodo
    v = [r[j][i] for j in range(nz) for i in range(nx)
         if abs(x0 + i * p - x) <= 2 and abs(z0 + j * p - z) <= 2]
    return round(sum(v) / len(v), 1)


q = [leggi(x0 + i * PASSO, z0 + j * PASSO) for j in range(H) for i in range(W)]
open(sys.argv[2], 'w').write(
    '// Generato da tools/colle.py dal rilievo LiDAR regionale (IODL 2.0): quote del\n'
    '// terreno in metri, coordinate e quote del gioco.\n'
    f'export default {json.dumps(dict(x0=x0, z0=z0, passo=PASSO, nx=W, nz=H, q=q), separators=(",", ":"))};\n')
