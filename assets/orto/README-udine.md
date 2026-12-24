# Ortofoto: Udine

True ortofoto FVG 2017-2020 (layer `ortofoto:trueorto_FVG_1720`, WMS `https://irdat-ortofoto.regione.fvg.it/geoserver/ortofoto/ows`), fonte e licenziante Regione Autonoma Friuli Venezia Giulia, licenza [Italian Open Data License 2.0](https://www.dati.gov.it/content/italian-open-data-license-v20).

Elaborazione: riquadri WMS in CRS:84 uniti, ridotti e ricompressi in JPEG con `tools/orto.py`. Il gioco non è un prodotto ufficiale né approvato dalla Regione.

`x`, `z`: angolo di nord-ovest in metri dall'origine del luogo; `lato` in metri (come in `js/orto.js`).

| file | pixel | lato | x | z | lon | lat |
|---|---|---|---|---|---|---|
| `udine-ospedale.jpg` | 1024 | 512 | -736.0 | -1796.0 | 13.225921 - 13.232550 | 46.074654 - 46.079261 |
| `udine-stadio.jpg` | 2048 | 1024 | -3217.0 | -2562.0 | 13.193801 - 13.207058 | 46.076939 - 46.086154 |
| `udine-volontari.jpg` | 1024 | 512 | -296.0 | -1466.0 | 13.231618 - 13.238246 | 46.071684 - 46.076292 |
| `udine-porta-aquileia.jpg` | 2048 | 1024 | -37.8 | 173.1 | 13.234961 - 13.248218 | 46.052328 - 46.061542 |
| `udine-tempio-ossario.jpg` | 2048 | 1024 | -1158.5 | -616.5 | 13.220452 - 13.233709 | 46.059433 - 46.068647 |
| `udine-teatro-nuovo-giovanni-da-udine.jpg` | 1024 | 512 | 456.2 | -518.3 | 13.241356 - 13.247985 | 46.063157 - 46.067764 |
| `udine-parco-del-cormor.jpg` | 1024 | 512 | -2376.3 | -1356.2 | 13.204685 - 13.211314 | 46.070696 - 46.075304 |

## Da sapere

- Si sovrappongono a `centro.jpg`: `udine-tempio-ossario`, `udine-porta-aquileia`, `udine-teatro-nuovo-giovanni-da-udine`. `udine-ospedale` si sovrappone a `udine-volontari`. I riquadri che si sovrappongono possono avere un tono diverso: controllare le giunture.
