# Ortofoto: Cividale, Gemona, Grado, Trieste, Gorizia, Pordenone, Tolmezzo e Tarvisio

True ortofoto FVG 2017-2020 (layer `ortofoto:trueorto_FVG_1720`, WMS `https://irdat-ortofoto.regione.fvg.it/geoserver/ortofoto/ows`), fonte e licenziante Regione Autonoma Friuli Venezia Giulia, licenza [Italian Open Data License 2.0](https://www.dati.gov.it/content/italian-open-data-license-v20).

Elaborazione: riquadri WMS in CRS:84 uniti, ridotti e ricompressi in JPEG con `tools/orto.py`. Il gioco non è un prodotto ufficiale né approvato dalla Regione.

`x`, `z`: angolo di nord-ovest in metri dall'origine del luogo; `lato` in metri (come in `js/orto.js`).

| file | pixel | lato | x | z | lon | lat |
|---|---|---|---|---|---|---|
| `cividale-piazza-del-duomo.jpg` | 2048 | 1024 | -693.0 | -503.7 | 13.421923 - 13.435188 | 46.088718 - 46.097932 |
| `gemona-via-bini-centro.jpg` | 2048 | 1024 | -393.1 | -428.1 | 13.133891 - 13.147200 | 46.271638 - 46.280852 |
| `gemona-stazione.jpg` | 1024 | 512 | -1063.9 | 32.9 | 13.125173 - 13.131827 | 46.272097 - 46.276704 |
| `grado-centro-storico.jpg` | 2048 | 1024 | -1180.5 | -288.1 | 13.379822 - 13.392988 | 45.671878 - 45.681092 |
| `grado-lungomare.jpg` | 1024 | 512 | -1579.0 | -517.2 | 13.374698 - 13.381281 | 45.678547 - 45.683154 |
| `grado-viale-del-sole-pineta.jpg` | 1024 | 512 | 562.2 | -221.5 | 13.402228 - 13.408811 | 45.675886 - 45.680493 |
| `trieste-piazza-unita-d-italia.jpg` | 2048 | 1024 | -372.7 | -369.8 | 13.763711 - 13.776870 | 45.644613 - 45.653828 |
| `trieste-piazza-oberdan.jpg` | 1024 | 512 | 358.7 | -682.7 | 13.773110 - 13.779689 | 45.652036 - 45.656643 |
| `gorizia-piazza-della-vittoria.jpg` | 2048 | 1024 | -359.1 | -554.8 | 13.618361 - 13.631590 | 45.939778 - 45.948992 |
| `gorizia-piazza-della-transalpina.jpg` | 1024 | 512 | 634.2 | -1504.0 | 13.631193 - 13.637807 | 45.952926 - 45.957533 |
| `pordenone-corso-vittorio-emanuele.jpg` | 2048 | 1024 | -589.8 | -570.9 | 12.652879 - 12.666110 | 45.951923 - 45.961137 |
| `tolmezzo-piazza-xx-settembre.jpg` | 2048 | 1024 | -862.8 | -1156.6 | 13.007761 - 13.021100 | 46.401193 - 46.410407 |
| `tarvisio-via-roma.jpg` | 2048 | 1024 | -973.3 | -539.8 | 13.569297 - 13.582662 | 46.500643 - 46.509857 |
| `tarvisio-via-romana.jpg` | 1024 | 512 | 411.4 | -413.8 | 13.587369 - 13.594052 | 46.504116 - 46.508723 |
| `tarvisio-valico-di-coccau.jpg` | 1024 | 512 | 4119.0 | -3508.8 | 13.635758 - 13.642441 | 46.531966 - 46.536573 |

## Da sapere

- `gorizia-piazza-della-transalpina`: circa 40% nero (oltre confine). `tarvisio-valico-di-coccau`: circa 19% nero a nord-est. Il JPEG non ha trasparenza: vanno mascherati prima di attivarli.
- Trieste ha una dominante rossa/magenta. A Grado `centro-storico` e `lungomare` si sovrappongono con toni molto diversi, e dentro `viale-del-sole-pineta` si vede la giuntura fra due voli.

Trieste e il centro di Grado sono stati poi corretti nel colore per uniformarli al resto.
