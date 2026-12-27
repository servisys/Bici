# Aree di circolazione: cividale

`strade-cividale.geojson.gz`: poligoni GeoJSON WGS84 (lon, lat a 6 decimali), compressi con gzip.

## Fonte
- Database topografico speditivo DBTsped, Regione Autonoma Friuli Venezia Giulia (RDN2008 / TM33); nel riquadro tutti i poligoni sono del comune di Cividale (archivio `DBS_030026`)
- Scheda: https://data.europa.eu/data/datasets/r_friuve-m10910-cc-i11780
- Rilievo: vettorializzazione automatica dalle ortofoto "True" 2017-2020 (secondo la scheda)
- Scaricato il 2026-12-27

## Licenza
IODL 2.0 (https://www.dati.gov.it/content/italian-open-data-license-v20), licenza standard dei dati regionali; da verificare sulla scheda IRDAT del dataset.

Citazione proposta: "Fonte: Regione Autonoma Friuli Venezia Giulia, DBTsped - IODL 2.0"

## Contenuto
Strati DBS_AREASTRADALE e DBS_AREAATTR_AREASERVSTR (campo CLASSIF).
Poligoni: 2537 veicolari, 696 pedonali. Nessuno strato di piste ciclabili.

Riquadro di `data/cividale.json`: lon 13.4102-13.45, lat 46.0808-46.106, coperto per intero. Sono tenuti interi i poligoni che lo toccano.
Esclusi i poligoni "Area antropizzata non ulteriormente qualificata": qualche piazza può mancare.

## Proprietà
- `t`: tipo di area (veicolare, pedonale)
- `z`: classe, testo originale; ai vialetti carrabili è anteposto "pertinenza - "
- `s`: "su ponte/viadotto", solo dove la classe lo dice

## Note per l'uso
- "veicolare" comprende incroci, parcheggi (`z` = "Area parcheggio") e vialetti privati (`z` inizia con "pertinenza"): per la sola carreggiata filtrare su `z`.
- Geometrie ottenute in modo automatico.
- Semplificazione 0,2 m per poligono, poi vertici su griglia di 1e-6 gradi.
- Coordinate RDN2008/ETRS89 riportate come WGS84 senza cambio di datum: possibile scarto sotto il metro rispetto a GPS o OpenStreetMap.
