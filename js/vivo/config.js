// Le aree pilota del mondo vivo. I sistemi (interazioni, missioni, veicoli, passanti) non sanno
// dove sono: per aprirne un'altra si aggiunge qui una voce e le sue missioni (missioni-dati.js).
// I punti sono in longitudine e latitudine, presi dai luoghi già in js/luogo.js; il gioco li
// appoggia al punto percorribile più vicino (mondo.js), mai dentro una casa.
export const AREE = [{
  id: 'udine-liberta',
  citta: 'udine',
  nome: 'Piazza Libertà',
  centro: [13.23545, 46.06310],
  raggio: 650,                     // metri: qui si può scendere dal mezzo e parlare con i passanti
  punti: {
    nadia: { lon: 13.23545, lat: 46.06310, tipo: 'piedi' },          // Piazza Libertà
    pacco: { lon: 13.23552, lat: 46.06305, tipo: 'piedi' },
    auto: { lon: 13.23630, lat: 46.06275, tipo: 'strada' },          // via Vittorio Veneto
    sosta: { lon: 13.23800, lat: 46.06530, tipo: 'strada', raggio: 14 },   // piazza Primo Maggio
    bruno: { lon: 13.23800, lat: 46.06530, tipo: 'piedi', scarto: 16 },
  },
  missioni: ['giro-udine'],
}];
export const areaDi = citta => AREE.find(a => a.citta === citta) || null;
