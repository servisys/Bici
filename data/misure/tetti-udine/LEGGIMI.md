# Ritaglio LiDAR del centro di Udine (per i tetti)

`ritaglio.npz` (numpy compresso): `dtm` (terreno) e `dbm` (terreno più edifici), più `x0`, `y0`, `passo`, `zero`.

- Fonte e licenziante: Regione Autonoma Friuli Venezia Giulia, rilievo LiDAR (Eagle FVG), file `Ort_DTM_*` e
  `Ort_DBM_*`, licenza [Italian Open Data License 2.0](https://www.dati.gov.it/content/italian-open-data-license-v20).
- Data del rilievo: non è scritta nei file ricevuti.
- Sistema di coordinate: EPSG:6708 (RDN2008 / UTM 33N), quote ortometriche in metri sul mare.
- Passo: 0.5 m, quello nativo, senza ricampionamento. Dimensioni: 1271 colonne x 1269 righe.
- Valori: uint16, **centimetri sopra `zero` = 101.0 m** sul mare. `65535` = nessun dato (nei file originali -9999.0).
- Riga 0 = **sud**, colonna 0 = ovest. Centro del pixel (colonna i, riga j):
  `E = x0 + i * passo`, `N = y0 + j * passo`, con `x0 = 363154.25`, `y0 = 5102206.25`.
- Limiti (centri dei pixel): E 363154.25 .. 363789.25, N 5102206.25 .. 5102840.25.
- Copre il riquadro di gioco x -350 .. 250, z -250 .. 350 allargato di 10 m (e un po' di più, perché la griglia UTM è leggermente ruotata).
- Pixel con dato: dtm 100.00%, dbm 100.00%.
- Il DBM contiene terreno ed edifici, senza alberi: non è una nuvola di punti. Negli zip non ci sono file LAS/LAZ.

## Verso le coordinate di `data/udine.json`

Origine del gioco: lon 13.23545, lat 46.0631 (Piazza Libertà). x verso est, z verso sud, in metri:

    x = (lon - 13.23545) * 111320 * cos(46.0631 gradi)
    z = (46.0631 - lat) * 111132

Per passare da un pixel a x, z: (E, N) in EPSG:6708 -> lon, lat in WGS84 (pyproj), poi le formule sopra.
Al contrario: `lidar_udine.utm(x, z)` in `tools/lidar_udine.py`.
Quota nel gioco: `y = metri sul mare - 110.3` (`terrain.base`).
