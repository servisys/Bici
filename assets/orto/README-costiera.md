# Ortofoto: Costiera triestina

True ortofoto FVG 2017-2020 (layer `ortofoto:trueorto_FVG_1720`, WMS `https://irdat-ortofoto.regione.fvg.it/geoserver/ortofoto/ows`), fonte e licenziante Regione Autonoma Friuli Venezia Giulia, licenza [Italian Open Data License 2.0](https://www.dati.gov.it/content/italian-open-data-license-v20).

Elaborazione: riquadri WMS in CRS:84 uniti, ridotti e ricompressi in JPEG con `tools/orto.py`. Il gioco non è un prodotto ufficiale né approvato dalla Regione.

`x`, `z`: angolo di nord-ovest in metri dall'origine del luogo; `lato` in metri (come in `js/orto.js`).

| file | pixel | lato | x | z | lon | lat |
|---|---|---|---|---|---|---|
| `costiera-sentiero-rilke.jpg` | 2048 | 1024 | -8730.3 | -8225.7 | 13.600204 - 13.613375 | 45.767803 - 45.777017 |
| `costiera-barcola-i-topolini.jpg` | 1024 | 512 | 2062.3 | 1215.4 | 13.739027 - 13.745613 | 45.687456 - 45.692063 |
| `costiera-faro-della-vittoria.jpg` | 1024 | 512 | 3189.6 | 2810.1 | 13.753527 - 13.760113 | 45.673107 - 45.677714 |
| `costiera-castello-di-miramare.jpg` | 1024 | 512 | -188.4 | -180.4 | 13.710077 - 13.716662 | 45.700016 - 45.704623 |
| `costiera-strada-costiera.jpg` | 1024 | 512 | -1827.2 | -2868.7 | 13.688997 - 13.695583 | 45.724206 - 45.728813 |
| `costiera-baia-di-sistiana.jpg` | 1024 | 512 | -6464.6 | -7698.5 | 13.629347 - 13.635933 | 45.767666 - 45.772273 |

## Da sapere

- Il volo sulla costa è molto più scuro e con dominante magenta rispetto al resto della regione.
- `costiera-sentiero-rilke` ha un triangolo bianco senza foto in mare, a sud-ovest: va mascherato prima di attivarlo.

I file di questo gruppo sono stati poi schiariti e corretti nel colore per uniformarli al resto.
