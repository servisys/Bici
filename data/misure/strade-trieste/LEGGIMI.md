# Aree di circolazione: trieste

`strade-trieste.geojson.gz`: poligoni GeoJSON WGS84 (lon, lat a 6 decimali), compressi con gzip.

## Fonte
- Database Topografico DBTfvg, "provincia di Trieste", scala 1:1000 urbano, 1:5000 extraurbano, Regione Autonoma Friuli Venezia Giulia
- Scheda nel catalogo IRDAT FVG: https://irdat.regione.fvg.it/consultatore-dati-ambientali-territoriali/detail/irdat/dataset/11694
- Volo fotogrammetrico: marzo 2017. Archivio: versione 2020-11-24 (RDN2008 / TM33). Scaricato il 2026-12-27, senza accesso con credenziali

## Licenza
IODL 2.0 (https://www.dati.gov.it/content/italian-open-data-license-v20), licenza standard dichiarata dal catalogo IRDAT.
La scheda del dataset riporta "Dato pubblico", "Senza vincoli".

Citazione proposta (i metadati non ne danno il testo): "Fonte: Regione Autonoma Friuli Venezia Giulia, DBTfvg provincia di Trieste - IODL 2.0"

## Contenuto
Strati AREACIRCOLAZVEICOLARE_SA, AREACIRCOLAZPEDONALE_SA, AREACIRCOLAZCICLABILE_SA.
Poligoni: 2039 veicolari, 1889 pedonali, 19 ciclabili.

Riquadro di `data/trieste.json`: lon 13.7528-13.7826, lat 45.6390-45.6633. Sono tenuti interi i poligoni che lo toccano.
Questo file copre solo il riquadro della città (per la Costiera vedi `strade-duino`); il dataset ne copre circa il 74%.
Fuori dal territorio coperto dal dataset non ci sono poligoni, anche dentro il riquadro.

## Proprietà
- `t`: tipo di area (veicolare, pedonale, ciclabile)
- `z`: zona, testo originale; per `ciclabile` è il tipo ("ciclopedonale", "ciclabile")
- `s`: sede, solo se diversa da "a raso"
- `l`: livello, solo se diverso da "non in sottopasso"

## Note per l'uso
- I poligoni sono sotto-aree minime, non una strada ciascuno.
- "veicolare" comprende parcheggi, incroci e banchine: per la sola carreggiata filtrare su `z`.
- Semplificazione 0,2 m per poligono, poi vertici su griglia di 1e-6 gradi: tra poligoni vicini possono restare fessure di pochi centimetri.
- Coordinate RDN2008/ETRS89 riportate come WGS84 senza cambio di datum: possibile scarto sotto il metro rispetto a GPS o OpenStreetMap.
