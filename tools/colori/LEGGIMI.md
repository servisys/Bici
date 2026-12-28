# Colori veri dei muri (centro di Udine)

`colori.py` cerca le foto Mapillary che vedono di fronte ogni casa, proietta il muro (da 3 a 10 m di
altezza) nella foto con la posa calcolata da Mapillary, scarta cielo, piante e vani scuri e tiene la
tinta dominante. Più foto concordi contano di più; le ombre grigio-azzurre non valgono come colore.

`data/colori-udine.json`: `misurati` (dalle foto) e `vicini` (stimati da una casa misurata entro 130 m,
sempre la stessa per la stessa casa). La luminosità è corretta per somigliare a un intonaco al sole:
sono tinte vere nel tono, non campioni di vernice. Gli indici sono quelli di `data/udine.json`: se lo si
rigenera, rifare anche questo. Chiese, edifici con foto e case fatte a mano non cambiano.

Le foto sono CC BY-SA 4.0 (autori nei crediti del gioco); nel repo non ne entra nessuna.
OpenStreetMap/Overture al 28/12 aveva il colore per 2 edifici su 610, tutti "bianco": non usato.
