# Aree di circolazione: aquileia

`strade-aquileia.geojson.gz`: poligoni GeoJSON WGS84 (lon, lat a 6 decimali), compressi con gzip.

## Fonte
- Database topografico della Regione Autonoma Friuli Venezia Giulia, archivio `DBS_030004` (comune di Aquileia, codice ISTAT 030004), shapefile in RDN2008 / TM33
- File datati 2026-07-06 dentro l'archivio. Scaricato il 2026-12-27
- L'archivio non contiene metadati: data del volo, scala e scheda IRDAT sono da verificare

## Licenza
Da verificare per questo archivio. La licenza standard dei dati regionali è la IODL 2.0 (https://www.dati.gov.it/content/italian-open-data-license-v20).

Citazione proposta: "Fonte: Regione Autonoma Friuli Venezia Giulia, database topografico, comune di Aquileia - IODL 2.0"

## Contenuto
Strati DBS_AREASTRADALE e DBS_AREAATTR_AREASERVSTR (campo CLASSIF).
Poligoni: 1242 veicolari, 367 pedonali. Nessuno strato di piste ciclabili.

Riquadro di `data/aquileia.json`: lon 13.35-13.39, lat 45.755-45.785. Sono tenuti interi i poligoni che lo toccano.
Il database comunale copre circa il 97% del riquadro (mancano piccole parti al margine nord e ovest).

Esclusi i poligoni "Area antropizzata non ulteriormente qualificata" (cortili, piazzali e altre aree non classificate): qualche piazza può mancare.

## Proprietà
- `t`: tipo di area (veicolare, pedonale)
- `z`: classe, testo originale; ai vialetti carrabili è anteposto "pertinenza - "
- `s`: "su ponte/viadotto", solo dove la classe lo dice

## Note per l'uso
- "veicolare" comprende incroci, parcheggi (`z` = "Area parcheggio") e vialetti privati (`z` inizia con "pertinenza"): per la sola carreggiata filtrare su `z`.
- Semplificazione 0,2 m per poligono, poi vertici su griglia di 1e-6 gradi: tra poligoni vicini possono restare fessure di pochi centimetri.
- Coordinate RDN2008/ETRS89 riportate come WGS84 senza cambio di datum: possibile scarto sotto il metro rispetto a GPS o OpenStreetMap.
