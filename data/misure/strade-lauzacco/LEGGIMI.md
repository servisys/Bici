# Aree di circolazione: Lauzacco e paesi vicini (Pavia di Udine, Persereano, Percoto)

`strade-lauzacco.geojson.gz`: poligoni GeoJSON WGS84 (lon, lat a 6 decimali), compressi con gzip.

## Fonte
- Database topografico speditivo DBTsped, Regione Autonoma Friuli Venezia Giulia, archivio regionale `DBS_FVG` (RDN2008 / TM33).
- Scheda: https://data.europa.eu/data/datasets/r_friuve-m10910-cc-i11780
- Rilievo: vettorializzazione automatica dalle ortofoto "True" 2017-2020 (secondo la scheda)
- Scaricato il 2027-01-01

## Licenza
IODL 2.0 (https://www.dati.gov.it/content/italian-open-data-license-v20), licenza standard dei dati regionali; da verificare sulla scheda IRDAT del dataset.

Citazione proposta: "Fonte: Regione Autonoma Friuli Venezia Giulia, DBTsped - IODL 2.0"

## Contenuto
Strati DBS_AREASTRADALE e DBS_AREAATTR_AREASERVSTR (campo CLASSIF).
Poligoni: 5440 veicolari, 1430 pedonali. Nessuno strato di piste ciclabili.

Riquadro allargato ai paesi vicini: lon 13.2613-13.37, lat 45.94-46.02 (più grande di `data/lauzacco.json`). Sono tenuti interi i poligoni che lo toccano.
Vie del gioco (tipi 0-3) entro 4 m circa da un poligono: 95,5%.
Esclusi "Area antropizzata non ulteriormente qualificata", "Area non classificata" e "Non definito": qualche piazza può mancare.

## Proprietà
- `t`: tipo di area (veicolare, pedonale)
- `z`: classe, testo originale; ai vialetti carrabili è anteposto "pertinenza - "
- `s`: "su ponte/viadotto", solo dove la classe lo dice

## Note per l'uso
- "veicolare" comprende incroci, parcheggi (`z` = "Area parcheggio") e vialetti privati (`z` inizia con "pertinenza"): per la sola carreggiata filtrare su `z`.
- Geometrie ottenute in modo automatico.
- Semplificazione 0,2 m per poligono, poi vertici su griglia di 1e-6 gradi.
- Coordinate RDN2008/ETRS89 riportate come WGS84 senza cambio di datum: possibile scarto sotto il metro rispetto a GPS o OpenStreetMap.
