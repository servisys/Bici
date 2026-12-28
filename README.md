# Xplore – Esplora il Friuli a modo tuo

Gioco da browser: si gira sulle strade vere del Friuli Venezia Giulia (Udine, altre città e la
carta di tutta la regione) in bici, a piedi, in auto, in aereo, in elicottero o con le Frecce.
Sono solo file statici. Lo slogan e l'anteprima per i social si cambiano in `tools/slogan.py`.

- **Esplora**: giri dove vuoi, con mappa e nome della via.
- **Giro dei monumenti**: 9 tappe contro il tempo, il record resta nel browser.

Comandi: `W/↑` pedala, `Maiusc` scatto, `A D / ← →` sterza, `S/↓/spazio` frena,
`M` mappa, `C` visuale, `R` torna in strada. Su telefono c'è un joypad sullo
schermo: levetta a sinistra per sterzare, pulsanti per pedalare, frenare e
scattare.

## Account

Su questo ramo il gioco passa da un Cloudflare Worker con l'accesso dell'account Layer 3:
si gioca senza entrare; le istruzioni sono in [server/](server/README.md).

## Link condivisibili

Il pulsante **Condividi** in home crea un link con la scelta fatta:
`?luogo=udine&mezzo=bici&da=bearzi` (luogo: udine, lauzacco, lignano, cividale, gemona, grado;
mezzo: bici, piedi, auto, aereo, elicottero, frecce; `da`: nome del luogo di
partenza, vedi `js/condividi.js`). Per la carta:
`friuli.html?mezzo=aereo&punto=tarvisio`.

## Statistiche

`statistiche.html` mostra i totali anonimi di partite, città, mezzi, tempo e km.
Contatore e istruzioni in [statistiche/](statistiche/README.md).

## Metterlo online con GitHub Pages

Repository → **Settings → Pages** → *Source*: "Deploy from a branch" → scegli il
branch e la cartella `/ (root)` → **Save**. Dopo un paio di minuti il gioco è su
`https://xplore.layertre.it`.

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
| `js/photos.js` | foto vere sulle facciate (`data/facciate.json`) |
| `js/cockpit.js` | visuale dal manubrio |
| `js/landmarks.js` | monumenti modellati a mano |
| `js/textures.js`, `js/sky.js`, `js/geom.js` | facciate e suolo, cielo, forme |
| `js/main.js` | telecamera, comandi, mappe, giro a tempo |
| `data/udine.json` | la città (generata, circa 1 MB compresso) |
| `tools/build_udine.py` | rigenera `data/udine.json` |
| `vendor/` | three.js 0.180 (licenza MIT); licenza MIT di Slop New York, da cui viene il metodo di `js/guida.js` |

## Cosa è reale e cosa no

Posizione e pianta di edifici e strade sono quelle reali; le altezze sono quelle
del dataset (in parte stimate, e compresse in centro dove risultavano gonfiate).
Intonaco, mattoni, pietra, coppi e pavimentazioni sono foto di materiali
generici (ambientCG, CC0); finestre, porte, colori, alberi e auto sono disegnati
dal gioco. Non sono fotografie dei singoli edifici, salvo i tratti elencati in `data/facciate.json` (autore e licenza
di ogni foto compaiono nel menu). I portici sono assegnati in base al nome della
via. Loggia del Lionello, Loggia di San Giovanni, Torre dell'Orologio,
Castello, campanile dell'angelo, Duomo, San Giacomo, Liceo Stellini, Piazza I Maggio, Tempio Ossario e porte sono modellati a
mano, in modo semplificato. Sui ponti la strada segue il terreno.

## Dati e licenze

Dati mappa © contributori di [OpenStreetMap](https://www.openstreetmap.org/copyright)
e [Overture Maps Foundation](https://overturemaps.org), licenza ODbL.
Altimetria: [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/).
Tetti in prova (`data/tetti/`): elaborati dal rilievo LiDAR della Regione FVG (IODL 2.0), vedi [tools/TETTI.md](tools/TETTI.md).

Altezze degli edifici e terreno di Udine, Gorizia, Trieste, Lauzacco, Gemona, Lignano, Grado, Aquileia e Cividale, con la Costiera da Barcola a Grignano: rilievo LiDAR (DTM e DBM) da [Eagle FVG](https://eaglefvg.regione.fvg.it), Regione Autonoma Friuli Venezia Giulia, [IODL 2.0](https://www.dati.gov.it/content/italian-open-data-license-v20) (elaborate con `tools/lidar_udine.py` e `tools/lidar_luogo.py`).

Foto aeree del centro: True ortofoto FVG 2017-2020, Regione Autonoma Friuli Venezia Giulia, IODL 2.0 (elaborate; vedi `assets/orto/`). Il gioco non è ufficiale né approvato dalla Regione.

## Oltre Udine

`index.html?luogo=cividale` (o `gemona`, `grado`) apre quelle città; `friuli.html`
è la carta stilizzata di tutta la regione, in scala vera, che le collega.

| File | Contenuto |
|---|---|
| `js/luogo.js` | elenco delle località e dei loro punti di partenza |
| `data/<luogo>.json`, `data/linee-<luogo>.json` | la città (`python tools/build_luogo.py cividale`) |
| `data/friuli.json`, `data/friuli.jpg` | carta della regione (`python tools/build_friuli.py`) |
| `js/friuli.js`, `js/regione.js` | la regione percorribile |
| `js/orizzonte.js` | montagne e mare veri attorno alle città |

Le correzioni fatte a mano (monumenti, foto, piazze) valgono solo per Udine: in
`js/data.js` e `js/world.js` sono attive solo quando il luogo è `udine`.
La copertura del suolo della carta viene da ESA WorldCover (CC BY 4.0).

`js/cividale.js` disegna a Cividale la forra del Natisone col Ponte del Diavolo,
il Duomo e i palazzi coi portici.
Trieste, Pordenone, Gorizia, Tolmezzo e Tarvisio sono in prima versione (strade,
edifici e terreno veri, ancora senza monumenti).

A Talmassons (`?luogo=talmassons`, tutto il Comune con Flambro, Flumignano e Sant'Andrat
del Cormor) `js/talmassons.js` disegna le quattro chiese coi campanili, l'osservatorio e il
Mulino Braida; `js/ariis.js` il borgo di Ariis (Rivignano Teor) con Villa Ottelio Savorgnan, chiesa
e fiume Stella. Piante e altezze dalle mappe, facciate dalle descrizioni, senza foto. Il
terreno per ora è quello di Terrain Tiles.

A Lauzacco (`?luogo=lauzacco`) `js/lauzacco.js` disegna la sede di Layer 3 in viale
Grado 54 col suo piazzale; `js/selvuzzis.js` disegna Villa Deciani a Selvuzzis.

`js/grado.js` disegna a Grado la basilica di Sant’Eufemia, il campanile con
l’angelo, il battistero e Santa Maria delle Grazie.

`js/monumenti.js` disegna il Duomo e il Municipio di Pordenone, il Castello,
Sant’Ignazio e la Transalpina a Gorizia, il Duomo di Tolmezzo e la chiesa con le
torri di Tarvisio.

Il colle del Castello di Gorizia ha un terreno fine a 5 m (`js/colle-gorizia.js`,
generato dal LiDAR con `tools/colle.py`).

`js/confine.js` disegna il confine di Stato (dati di OpenStreetMap in
`data/confini.json`, rigenerabili con `tools/build_confini.py`): a Gorizia e a
Tarvisio (valico di Coccau) linea e cartelli, sulla carta del Friuli Slovenia,
Austria e Veneto.

`js/trieste.js` disegna a Trieste Piazza Unità, il Canal Grande, San Giusto e il
Molo Audace (facciate da foto di Wikimedia Commons, in `assets/trieste/`).

`js/gemona.js` disegna a Gemona il Duomo (facciata da foto di Johann Jaritz,
CC BY-SA 4.0, in `assets/gemona/`), il campanile, il Castello e le rocce del monte.

## La Costiera triestina

`?luogo=costiera`: la fascia lungo il mare da Barcola a Duino (`tools/build_luogo.py`,
`FASCIE`), con le strade principali spianate di traverso. `js/miramare.js` disegna il
Castello di Miramare; le immagini usate sono solo di riferimento.
