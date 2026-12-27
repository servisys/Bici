#!/usr/bin/env python3
"""Prova di build_tetti.py su tetti inventati, di cui si conosce la forma giusta.

Uso:  python -I tools/test_tetti.py
"""
import math, os, sys, time
import numpy as np

sys.path.append(os.path.dirname(os.path.abspath(__file__)))
import build_tetti as T


class Finto:
    """Un rilievo calcolato: terreno a 100 m, sopra la funzione tetto(x, z) dentro la pianta."""
    def __init__(self, rings, tetto, rumore=0.05, ruota=0.0, lato=40):
        self.passo = 0.5
        self.x0, self.y0 = -lato, -lato
        n = int(2 * lato / 0.5)
        E, N = np.meshgrid(self.x0 + np.arange(n) * 0.5, self.y0 + np.arange(n) * 0.5)
        P = np.column_stack([E.ravel(), -N.ravel()])           # z verso sud
        inside = T.dentro(P, rings)[0]
        c, s = math.cos(ruota), math.sin(ruota)
        u, v = P[:, 0] * c + P[:, 1] * s, -P[:, 0] * s + P[:, 1] * c
        h = np.where(inside, tetto(u, v), 0) + np.random.default_rng(1).normal(0, rumore, len(P))
        self.dtm = np.full(E.shape, 100.0)
        self.dbm = 100 + h.reshape(E.shape)

    leggi = T.Rilievo.leggi


M = np.array([[1.0, 0], [0, -1], [0, 0]])      # gioco -> rilievo: nord = -z
INV = np.linalg.inv(M[:2])


def pianta(*punti, ruota=0.0):
    c, s = math.cos(ruota), math.sin(ruota)
    return np.array([[x * c - z * s, x * s + z * c] for x, z in punti], float)


RETT = ((-8, -5), (8, -5), (8, 5), (-8, 5))
ELLE = ((-10, -8), (10, -8), (10, 0), (0, 0), (0, 10), (-10, 10))
CASI = {
    'piano': (RETT, lambda u, v: np.full(u.shape, 7.0)),
    'due falde': (RETT, lambda u, v: 9 - 0.45 * np.abs(v)),
    'padiglione': (RETT, lambda u, v: 6 + 0.5 * np.minimum(5 - np.abs(v), 8 - np.abs(u))),
    'una falda': (RETT, lambda u, v: 8 + 0.25 * v),
    'due corpi a quote diverse': (RETT, lambda u, v: np.where(u < 2, 10.0, 6.0)),
    'elle a due falde': (ELLE, lambda u, v: np.where(v < 0, 9 - 0.5 * np.abs(v + 4), np.maximum(9 - 0.5 * np.abs(u + 5), 9 - 0.5 * np.abs(v + 4)))),
    'falde con comignoli': (RETT, lambda u, v: 9 - 0.45 * np.abs(v) + np.where((np.abs(u - 3) < 0.6) & (np.abs(v - 2) < 0.6), 1.5, 0)),
}


def main():
    male = 0
    for ruota in (0.0, 0.47):
        for nome, (pts, f) in CASI.items():
            rings = [pianta(*pts, ruota=ruota)]
            ril = Finto(rings, f, ruota=ruota)
            t0 = time.time()
            voce, esito, n = T.ricostruisci(ril, M, INV, rings, np.zeros(2), 7)
            ok = voce is not None and esito == 'A' and n['errore'] < 0.2
            male += not ok
            print(f"{'ok ' if ok else 'NO '} {nome:28s} ruota {ruota:.2f}: {esito} {n} {time.time() - t0:.2f}s")
    # un albero sopra la pianta (rumore forte) non deve diventare un tetto
    rings = [pianta(*RETT)]
    rng = np.random.default_rng(3)
    ril = Finto(rings, lambda u, v: rng.uniform(3, 9, u.shape))
    voce, esito, n = T.ricostruisci(ril, M, INV, rings, np.zeros(2), 7)
    male += voce is not None
    print(f"{'ok ' if voce is None else 'NO '} chioma di alberi: {esito}")
    # una pianta spostata di 1,5 m: l'allineamento la ritrova
    case = [[pianta(*RETT) + [x, z]] for x in (-20, 0, 20) for z in (-18, 18)]
    ril = Finto([r[0] for r in case], lambda u, v: np.full(u.shape, 7.0))
    s = T.scarto_medio(ril, M, [[r[0] - [1.5, -1.0]] for r in case])[0]
    ok = np.abs(s - [1.5, -1.0]).max() <= 0.5
    male += not ok
    print(f"{'ok ' if ok else 'NO '} allineamento ritrovato: {s}")
    sys.exit(1 if male else 0)


if __name__ == '__main__':
    main()
