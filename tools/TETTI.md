# Tetti veri dal LiDAR

In prova: `friuli.html?prova=tetti&citta=udine` (oppure `&tetti=si`, per unirla ad altre prove). Senza il parametro il gioco disegna gli stessi
identici vertici di prima.

## I dati (analisi)

- Rilievo LiDAR della Regione FVG (IODL 2.0): solo griglie `.asc`, niente nuvola di punti. `Ort_DTM_*`
  (terreno) e `Ort_DBM_*` (terreno più edifici, senza alberi), passo 0,5 m, EPSG:6708, quote
  ortometriche. La data del rilievo non è nei file.
- Un valore ogni 25 cm²: falde, colmi e salti di quota si vedono; comignoli, abbaini piccoli, sporti e
  pendenze di corpi larghi meno di 2 m no.
- Piante da Overture (in `data/<luogo>.json`), spesso un isolato intero in un solo "edificio".
- Allineamento piante/rilievo nel centro di Udine: spostamento medio di 0,5 m in z, 0 in x. Si corregge
  campionando il rilievo spostato: le piante non cambiano.
- Il gioco carica il mondo a tasselli di 250 m; i tetti usano gli stessi.

## Come si ricostruisce (`tools/build_tetti.py`)

1. Pixel del rilievo dentro la pianta (cortili esclusi), quota sopra il terreno più alto del perimetro.
2. Falde candidate con RANSAC, più piani orizzontali a varie quote.
3. Albero di tagli: ogni taglio è il prolungamento di un muro, una retta lungo gli assi dell'edificio o
   l'incontro di due falde (colmo, displuvio, compluvio). Si tiene quello che spiega meglio i punti;
   gli isolati oltre 300 m² si spezzano comunque e ogni pezzo cerca le sue falde.
4. Foglie: un piano ciascuna, adattato pesando poco gli estranei (comignoli, antenne). Colmi riportati
   sull'incontro esatto dei piani.
5. Qualità: **A** almeno 82% dei punti entro 35 cm, **B** almeno 62%, sotto si tiene il tetto di prima.
   Restano com'erano anche i monumenti e gli edifici modellati a mano.

```
python -I tools/build_tetti.py udine <ritaglio.npz | cache di lidar_udine.py> --riquadro=x0,z0,x1,z1
python -I tools/test_tetti.py        # tetti inventati di forma nota
```

Il ritaglio di prova è sul ramo `claude/misure-tetti-udine`. Rifacendo un riquadro si riscrivono solo i
suoi tasselli.

## I file (`data/tetti/<luogo>/`)

- `i_j.json`: `{indice edificio: {p, q, h, t}}`. `p` primo vertice della pianta (dm), `q` qualità, `h`
  quota minima e massima (cm), `t` albero: foglia `[quota cm, pendenza x ‰, pendenza z ‰]`, taglio
  `[angolo 0,1°, distanza cm, sotto, sopra]`.
- `grandi.json`: gli edifici oltre 90 m, sempre disegnati. `indice.json`: elenco dei tasselli.
- `qualita.json`: esito e numeri di ogni edificio (il gioco non lo legge).

Nel file non ci sono triangoli: `js/tetti.js` ritaglia la pianta del gioco (anche se i muri sono stati
arretrati dalla via) con le rette dell'albero.

## Nel gioco

Cambiano solo tetto e parte alta: ogni lato ha la sua gronda, sopra ci sono timpani e pareti dei corpi
più alti (con finestre se il salto supera 2,4 m). Muri, piante e collisioni restano quelli. In
elicottero ci si posa sulle falde vere. Da lontano restano le case semplici di prima.

## Prototipo: centro di Udine (x -350..250, z -250..350)

| | |
|---|---|
| edifici nel riquadro | 203 |
| ricostruiti | 137 (77 A, 60 B) |
| modellati a mano | 20 |
| senza tetto riconoscibile nel rilievo | 21 |
| forma troppo complessa | 17 |
| a cavallo del bordo del ritaglio | 8 |
| file per il gioco (compressi) | circa 34 KB, di cui 16 per gli edifici grandi |
| triangoli, 6 tasselli del centro | 139.000 prima, 127.000 dopo |
| tempo di costruzione di un tassello (PC di prova, senza scheda grafica) | 33 ms prima, 37 ms dopo |

Differenza di quota fra tetto disegnato e rilievo, sugli edifici ricostruiti: mediana 2,9 m prima
(approssimazione del tetto del gioco), 0,05 m dopo; punti entro 0,5 m: da 11% a 77%. Il "dopo" è
misurato sugli stessi dati usati per ricostruire. Il 14% dei punti resta oltre 2 m: cortili chiusi
dentro le piante, salti di quota e dettagli piccoli.

## Limiti

- Forme a soli piani: niente cupole, volte, abbaini, comignoli.
- Cortili che la pianta non segna vengono coperti, come prima.
- Qualche lama sottile dove due tagli quasi coincidono.
- Non provato su iPhone.
