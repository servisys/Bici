// Via Mercatovecchio casa per casa, dalle foto fatte sul posto: colore, piani,
// scuri, portico e balconi. La chiave è il numero dell'edificio in udine.json.
// scuri: indice della facciata disegnata (vedi textures.js). piani: fuori terra.
const S = { marroni: 1, neri: 5, azzurri: 6, bianchi: 7, acqua: 8, arco: 9, pietra: 10, moderno: 4 };

export const MERCATOVECCHIO = {
  // lato ovest, da Piazza Libertà verso nord
  15132: { color: '#c9705a', scuri: S.arco, piani: 4, portico: true, balcone: '#4a4440', fascia: '#e2b84e' },
  15131: { color: '#c4c2bc', scuri: S.pietra, piani: 4 },
  15136: { color: '#f8efc8', scuri: S.azzurri, piani: 4 },
  15138: { color: '#f4f1ea', scuri: S.azzurri, piani: 4, portico: true },
  15137: { color: '#f0cd72', scuri: S.marroni, piani: 3, portico: true },
  15162: { color: '#efcf7e', scuri: S.neri, piani: 3, portico: true, gronda: 0.9 },
  15163: { color: '#dca76a', scuri: S.marroni, piani: 3 },
  15229: { color: '#b98262', scuri: S.marroni, piani: 4 },
  15228: { color: '#a95a45', scuri: S.moderno, piani: 4, tenda: '#1d1d1f' },
  15226: { color: '#cfc9bb', scuri: S.pietra, piani: 6, portico: true },
  15186: { color: '#f3f0e8', scuri: S.azzurri, piani: 4, portico: true },
  // Piazza San Giacomo, ai fianchi della chiesa
  15113: { color: '#b4664a', scuri: S.marroni, piani: 3 },
  15100: { color: '#efe9da', scuri: S.marroni, piani: 4 },
  // lato est
  15143: { color: '#f2e4c2', scuri: S.bianchi, piani: 4, portico: true },
  15142: { color: '#f7e7ac', scuri: S.marroni, piani: 4, balcone: '#2f3133' },
  15140: { color: '#f0b47c', scuri: S.marroni, piani: 4, balcone: '#a5382e' },
  15160: { color: '#f3f1ec', scuri: S.bianchi, piani: 4 },
  15161: { color: '#efece4', scuri: S.bianchi, piani: 4 },
  15156: { color: '#e9e6de', scuri: S.moderno, piani: 6 },
  15227: { color: '#efd384', scuri: S.acqua, piani: 4, portico: true },
  15225: { color: '#dfa94f', scuri: S.marroni, piani: 3, portico: true, colonne: '#cdc6b6' },
  15220: { color: '#f5eedb', scuri: S.marroni, piani: 3, gronda: 0.9 },
};

// altezza in gronda + 1,6 (come i dati): piano terra 3,6 m, gli altri 3,1
export const altezza = s => 3.6 + 3.1 * (s.piani - 1) + 1.6;
