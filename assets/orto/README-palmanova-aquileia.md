# Ortofoto: Palmanova e Aquileia

True ortofoto FVG 2017-2020 (layer `ortofoto:trueorto_FVG_1720`, WMS `https://irdat-ortofoto.regione.fvg.it/geoserver/ortofoto/ows`), fonte e licenziante Regione Autonoma Friuli Venezia Giulia, licenza [Italian Open Data License 2.0](https://www.dati.gov.it/content/italian-open-data-license-v20).

Elaborazione: riquadri WMS in CRS:84 uniti, ridotti e ricompressi in JPEG con `tools/orto.py`. Il gioco non è un prodotto ufficiale né approvato dalla Regione.

`x`, `z`: angolo di nord-ovest in metri dall'origine del luogo; `lato` in metri (come in `js/orto.js`).

| file | pixel | lato | x | z | lon | lat |
|---|---|---|---|---|---|---|
| `aquileia-centro.jpg` | 2048 | 1024 | -512.0 | -612.0 | 13.362406 - 13.375594 | 45.765993 - 45.775207 |
| `palmanova-stella.jpg` | 2000 | 2000 | -1000 | -1000 | 13.297090 - 13.322910 | 45.896402 - 45.914398 |

## Da sapere

- Palmanova: si usa solo `palmanova-stella.jpg`, tutta la stella in un'immagine (1 m per pixel), per pesare meno sulla memoria del telefono.
- Aquileia: un solo riquadro da 1024 m con basilica, piazza e Foro lungo via Giulia Augusta.
