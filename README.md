# Udine in bici

Gioco da browser: si pedala sulle strade del Comune di Udine, con edifici, verde,
corsi d'acqua e dislivelli presi da mappe vere. Nessun server, nessuna chiave API:
sono solo file statici.

- **Esplora**: giri dove vuoi, con mappa e nome della via.
- **Giro dei monumenti**: 9 tappe contro il tempo, il record resta nel browser.

Comandi: `W/↑` pedala, `Maiusc` scatto, `A D / ← →` sterza, `S/↓/spazio` frena,
`M` mappa, `C` visuale, `R` torna in strada. Su telefono ci sono i pulsanti a schermo.

## Metterlo online con GitHub Pages

Repository → **Settings → Pages** → *Source*: "Deploy from a branch" → scegli il
branch e la cartella `/ (root)` → **Save**. Dopo un paio di minuti il gioco è su
`https://servisys.github.io/Bici/`.

Con il piano GitHub Free, Pages funziona solo sui repository **pubblici**.

## Provarlo in locale

    python3 -m http.server 8000

poi aprire <http://localhost:8000>. (Aprendo `index.html` con doppio clic non
funziona: il browser blocca il caricamento dei dati.)

## Struttura

| File | Contenuto |
|---|---|
| `index.html` | pagina e interfaccia |
| `js/data.js` | caricamento dati, quota, strade e muri |
| `js/world.js` | disegno della città |
| `js/bike.js` | bicicletta, fisica, collisioni |
| `js/main.js` | telecamera, comandi, mappe, giro a tempo |
| `data/udine.json` | la città (generata, circa 1 MB compresso) |
| `tools/build_udine.py` | rigenera `data/udine.json` |
| `vendor/` | three.js 0.180 (licenza MIT) |

## Cosa è reale e cosa no

Posizione e pianta di edifici e strade sono quelle reali; le altezze sono quelle
del dataset (in parte stimate). Facciate, colori, tetti e alberi sono disegnati
dal gioco, non sono fotografie. Sui ponti la strada segue il terreno.

## Dati e licenze

Dati mappa © contributori di [OpenStreetMap](https://www.openstreetmap.org/copyright)
e [Overture Maps Foundation](https://overturemaps.org), licenza ODbL.
Altimetria: [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/).
