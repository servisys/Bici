# Aree di circolazione: pordenone

`strade-pordenone.geojson.gz`: poligoni GeoJSON WGS84 (lon, lat a 6 decimali), compressi con gzip.

## Fonte
- Database Topografico DBTfvg, "Comune di Pordenone", scala 1:2000, Regione Autonoma Friuli Venezia Giulia
- Scheda nel catalogo IRDAT FVG: https://irdat.regione.fvg.it/consultatore-dati-ambientali-territoriali/detail/irdat/dataset/11892
- Volo fotogrammetrico: agosto 2018. Archivio: versione 2022-10-19 (RDN2008 / TM33). Scaricato il 2026-12-27, senza accesso con credenziali

## Licenza
IODL 2.0 (https://www.dati.gov.it/content/italian-open-data-license-v20), licenza standard dichiarata dal catalogo IRDAT.
La scheda del dataset riporta "Dato pubblico", "Senza vincoli".

Citazione proposta (i metadati non ne danno il testo): "Fonte: Regione Autonoma Friuli Venezia Giulia, DBTfvg Comune di Pordenone - IODL 2.0"

## Contenuto
Strati AREACIRCOLAZVEICOLARE_SA, AREACIRCOLAZPEDONALE_SA, AREACIRCOLAZCICLABILE_SA.
Poligoni: 4315 veicolari, 1308 pedonali, 151 ciclabili.

Riquadro di `data/pordenone.json`: lon 12.6392-12.6818, lat 45.9441-45.9704. Sono tenuti interi i poligoni che lo toccano.
Il dataset copre circa il 96% del riquadro; un altro 5% circa ricade nel lotto di Porcia (con sovrapposizione), non incluso.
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
