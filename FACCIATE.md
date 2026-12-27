# Facciate procedurali (prototipo)

Si provano con `friuli.html?prova=facciate&citta=udine` (o `facciate=si` insieme ad altre prove, per
esempio `?prova=grafica&facciate=si`). `&zona=tutta` le estende a tutta Udine. Senza parametro il
gioco è identico a prima.

## Com'era
Un edificio aveva uno fra quattro disegni (`js/textures.js`, `js/world.js`) e uno fra dodici colori,
scelti con un conto sulle coordinate; le destinazioni d'uso di Overture non arrivavano al gioco.

## File
- `js/facciate-tipi.js`: classificazione.
- `js/facciate-strati.js`: i disegni, in una sola pila di immagini (`DataArrayTexture`).
- `js/facciate.js`: ricette, geometria, materiale.
- `tools/facciate/classi.py` -> `data/classi-udine.json`: destinazione d'uso per edificio.

## Dati e stima
Veri: pianta, altezza (LiDAR), classe `kind`, destinazione d'uso per 7.371 edifici di Udine su
24.555. **Il numero di piani è ricavato dall'altezza, il tipo delle altre case è tirato a sorte con
probabilità che dipendono da distanza dal centro, pianta, altezza e case vicine.** Colori e tipologie
sono scelti a occhio: non derivano da un censimento o da un piano del colore.

Tipi: palazzo, storico, borgo, villetta, condominio, direzionale, pubblico, capannone, annesso,
rurale. Le chiese restano come prima. Stesso edificio, stesso aspetto (seme dalle coordinate).
I fronti lunghi di case del centro e di borgo (spesso un isolato intero è un solo edificio nei
dati) sono divisi in più case affiancate.

## Cosa non viene toccato
Piante, tetti, monumenti, case modellate a mano, edifici con foto vere.

## Prestazioni
Un solo materiale per tutte le facciate. Scuri, tapparelle, finestre cieche e accese variano nello
shader, senza geometria. Balconi, davanzali e pluviali sono una mesh a parte, spenta oltre 260 m.
Sul computer il materiale è PBR (`MeshStandardMaterial`, ruvidezza diversa per i vetri, rilievo
ricavato dal disegno, riflesso del cielo); sul telefono `MeshLambertMaterial`. Non ci sono mappe
di riflesso ambientale.

Misure in Chromium senza scheda grafica (nessun dato sui fotogrammi al secondo):
- chiamate di disegno e triangoli: entro pochi punti percentuali da prima;
- geometria: circa +9 MB (+4%) in centro a Udine;
- immagini: una pila di 47 strati 256x256, circa 16 MB sulla scheda grafica;
- zona del centro: 175 edifici, 626 facciate, 606 combinazioni diverse (prima 12).

## Limiti
- Le insegne non hanno scritte né marchi.
- Balconi senza collisioni (stanno sopra la testa).
- Le altre città non hanno ancora le facciate nuove.
- Da lontano (volo) cambia solo il colore.
