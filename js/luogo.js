// Quale località si gioca: index.html?luogo=cividale. Senza parametro, Udine.
export const LUOGHI = {
  udine: { nome: 'Udine', titolo: 'Udine in bici', lon: 13.23545, lat: 46.06310 },
  cividale: {
    nome: 'Cividale del Friuli', titolo: 'Cividale in bici', lon: 13.43090, lat: 46.09340,
    testo: 'Pedala sulle strade vere di Cividale, fino al Natisone. È una prima versione: i dettagli arrivano un po’ alla volta.',
    luoghi: [
      ['Piazza del Duomo', 13.43124, 46.09321], ['Ponte del Diavolo', 13.43182, 46.09165],
      ['Piazza Paolo Diacono', 13.43031, 46.09446], ['Stazione', 13.42529, 46.09500],
    ],
  },
  gemona: {
    nome: 'Gemona del Friuli', titolo: 'Gemona in bici', lon: 13.13900, lat: 46.27700,
    testo: 'Pedala sulle strade vere di Gemona, in salita sotto le montagne. È una prima versione: i dettagli arrivano un po’ alla volta.',
    luoghi: [
      ['Via Bini (centro)', 13.14140, 46.27603], ['Duomo di Gemona', 13.14140, 46.27601, 1.08], ['Sotto il Castello', 13.13969, 46.27555, 2.96],
      ['Piazza del Municipio', 13.14004, 46.27694], ['Stazione', 13.12850, 46.27440],
    ],
  },
  grado: {
    nome: 'Grado', titolo: 'Grado in bici', lon: 13.39500, lat: 45.67850,
    testo: 'Pedala a Grado, fra il centro storico, la laguna e la spiaggia. È una prima versione: i dettagli arrivano un po’ alla volta.',
    luoghi: [
      ['Centro storico', 13.38507, 45.67666], ['Lungomare', 13.37799, 45.68085],
      ['Viale Europa Unita', 13.38799, 45.67631], ['Viale del Sole (pineta)', 13.40552, 45.67819],
    ],
  },
};
const chiesto = new URLSearchParams(location.search).get('luogo');
export const LUOGO = Object.hasOwn(LUOGHI, chiesto) ? chiesto : 'udine';
