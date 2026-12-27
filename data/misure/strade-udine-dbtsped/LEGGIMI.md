# Aree di circolazione attorno a Udine (DBTsped)

`strade-udine-dbtsped.geojson.gz`: poligoni GeoJSON WGS84 (lon, lat a 6 decimali), compressi con gzip.
Complemento di `strade-udine` (DBTfvg, solo Comune di Udine): copre i comuni attorno, dentro il riquadro di `data/udine.json`.

## Fonte
- Database topografico speditivo DBTsped, Regione Autonoma Friuli Venezia Giulia, archivio regionale `DBS_FVG` (RDN2008 / TM33)
- Scheda: https://data.europa.eu/data/datasets/r_friuve-m10910-cc-i11780
- Rilievo: vettorializzazione automatica dalle ortofoto "True" 2017-2020 (secondo la scheda); l'anno per singola zona non è indicato
- File datati tra 2023-12-04 e 2026-06-25 dentro l'archivio. Scaricato il 2026-12-27

## Licenza
IODL 2.0 (https://www.dati.gov.it/content/italian-open-data-license-v20), licenza standard dei dati regionali; da verificare sulla scheda IRDAT del dataset.

Citazione proposta: "Fonte: Regione Autonoma Friuli Venezia Giulia, DBTsped - IODL 2.0"

## Contenuto
Strati DBS_AREASTRADALE e DBS_AREAATTR_AREASERVSTR (campo CLASSIF).
Poligoni: 11838 veicolari, 3602 pedonali. Nessuno strato di piste ciclabili.

Riquadro di `data/udine.json`: lon 13.1817-13.2976, lat 45.9997-46.1191. Sono tenuti interi i poligoni che lo toccano.
Dentro il Comune di Udine il DBTsped quasi non classifica le aree ("Non definito"): quei poligoni sono esclusi, lì vale `strade-udine`.
Il file riempie quindi il riquadro fuori dal Comune di Udine.

Esclusi anche "Area antropizzata non ulteriormente qualificata" e "Area non classificata".

## Proprietà
- `t`: tipo di area (veicolare, pedonale)
- `z`: classe, testo originale; ai vialetti carrabili è anteposto "pertinenza - "
- `s`: "su ponte/viadotto", solo dove la classe lo dice

## Note per l'uso
- "veicolare" comprende incroci, parcheggi (`z` = "Area parcheggio") e vialetti privati (`z` inizia con "pertinenza"): per la sola carreggiata filtrare su `z`.
- Geometrie ottenute in modo automatico: meno precise del DBTfvg.
- Semplificazione 0,2 m per poligono, poi vertici su griglia di 1e-6 gradi.
- Coordinate RDN2008/ETRS89 riportate come WGS84 senza cambio di datum: possibile scarto sotto il metro rispetto a GPS o OpenStreetMap.
