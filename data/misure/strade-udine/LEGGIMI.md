# Aree di circolazione di Udine (larghezze reali delle strade)

`strade-udine.geojson.gz`: poligoni GeoJSON WGS84 (lon, lat a 6 decimali), compressi con gzip.

## Fonte
- Database Topografico DBTfvg, "Comune di Udine", scala 1:2000, Regione Autonoma Friuli Venezia Giulia
- Catalogo IRDAT FVG: https://irdat.regione.fvg.it/consultatore-dati-ambientali-territoriali/detail/irdat/dataset/11893
- Volo fotogrammetrico: maggio 2018. Archivio: versione 2022-10-19 (RDN2008 / TM33). Scaricato il 2026-12-27, senza accesso con credenziali
- Precisione dichiarata nei metadati: 100 cm

## Licenza
IODL 2.0 (https://www.dati.gov.it/content/italian-open-data-license-v20), licenza standard dichiarata dal catalogo IRDAT.
La scheda del dataset riporta "Dato pubblico", "Senza vincoli".

Citazione proposta (i metadati non ne danno il testo): "Fonte: Regione Autonoma Friuli Venezia Giulia, DBTfvg Comune di Udine - IODL 2.0"

## Strati usati
| strato | `t` | poligoni |
|---|---|---|
| AREACIRCOLAZVEICOLARE_SA | veicolare | 11207 |
| AREACIRCOLAZPEDONALE_SA | pedonale | 2679 |
| AREACIRCOLAZCICLABILE_SA | ciclabile | 192 |

## Proprietà
- `t`: tipo di area
- `z`: zona, testo originale (es. "tronco carreggiata - tronco ordinario", "banchina", "area a traffico non strutturato - parcheggio", "su marciapiede")
  Per `ciclabile` `z` non è una zona ma il tipo ("ciclopedonale", "ciclabile").
- `s`: sede, solo se diversa da "a raso" (ponte, galleria)
- `l`: livello, solo se diverso da "non in sottopasso"

## Note per l'uso
- I poligoni sono sotto-aree minime, non una strada ciascuno: per la larghezza di una via vanno uniti quelli adiacenti.
- Coordinate RDN2008/ETRS89 riportate come WGS84 senza cambio di datum: rispetto a GPS o OpenStreetMap è possibile uno scarto sotto il metro (le larghezze non cambiano).
- Dopo la semplificazione i vertici sono agganciati a una griglia di 1e-6 gradi (circa 8-11 cm).
- "veicolare" comprende parcheggi, incroci e banchine: per la sola carreggiata filtrare su `z`.
- Semplificazione 0,2 m per singolo poligono: tra poligoni vicini possono restare fessure di pochi centimetri.
- Copre il Comune di Udine (circa lon 13.185-13.292, lat 46.000-46.117), non i comuni confinanti.
- Scartata una scheggia veicolare ridotta a nulla dall'arrotondamento.
