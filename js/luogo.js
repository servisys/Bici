// Quale località si gioca: index.html?luogo=cividale. Senza parametro, Udine.
// Partenze di Udine: nome, longitudine, latitudine. L’ordine non va cambiato: il giro dei
// monumenti a tempo (js/main.js) le indica per posizione.
const UDINE = [
  ['Piazza Libertà', 13.23545, 46.06310],
  ['Castello di Udine', 13.23607, 46.06441],
  ['Duomo', 13.23726, 46.06251],
  ['Piazza Matteotti', 13.23390, 46.06380],
  ['Piazza Primo Maggio', 13.23800, 46.06530],
  ['Porta Manin', 13.23813, 46.06415],
  ['Teatro Nuovo Giovanni da Udine', 13.24467, 46.06546],
  ['Porta Aquileia', 13.24465, 46.05787],
  ['Stazione ferroviaria', 13.24180, 46.05600],
  ['Tempio Ossario', 13.22781, 46.06099],
  ['Porta Villalta', 13.22635, 46.06709],
  ['Parco del Cormor', 13.20800, 46.07300],
  ['Via Mercatovecchio', 13.23450, 46.06390],
  ['Salita al Castello', 13.23583, 46.06382],
  ['Piazza San Giacomo', 13.23370, 46.06300],
  ['Via Vittorio Veneto', 13.23630, 46.06275],
  ['Chiosco in Piazza I Maggio', 13.23814, 46.06636, Math.atan2(11.7, -11)],   // dal prato, di fronte
  ['Piazzale del Castello', 13.23547, 46.06486, -Math.PI / 2],   // affaccio: posizione e direzione esatte
  ['Ospedale', 13.228136, 46.076110, Math.atan2(0.42, -0.9075)],   // ai piedi della rampa
  ['Istituto Bearzi', 13.249381, 46.078460, Math.atan2(-30, -52)],   // nel cortile
  ['Stadio', 13.19974, 46.08278, Math.atan2(0.287, 0.958)],   // sul piazzale a nord, di fronte alla scritta
  ['Spazio35', 13.238529, 46.056812, Math.atan2(4.6, -11.1)],   // in via Percoto, di fronte all'ingresso
];
// nel menu vengono prima quelle della zona curata in centro
const CENTRE = ['Piazza Libertà', 'Piazzale del Castello', 'Via Mercatovecchio', 'Salita al Castello', 'Piazza San Giacomo', 'Via Vittorio Veneto', 'Piazza Primo Maggio', 'Chiosco in Piazza I Maggio'];

export const LUOGHI = {
  udine: { nome: 'Udine', titolo: 'Udine', lon: 13.23545, lat: 46.06310, luoghi: UDINE },
  lauzacco: {
    nome: 'Lauzacco', titolo: 'Lauzacco', lon: 13.28130, lat: 45.97780,
    testo: 'Lauzacco, a Pavia di Udine: la casa di Layer 3, piazza Julia e, fra i campi, Villa Deciani a Selvuzzis. È una prima versione: i dettagli arrivano un po’ alla volta.',
    luoghi: [
      ['Layer 3', 13.276698, 45.974012, 1.87],
      ['Villa Deciani (Selvuzzis)', 13.303564, 45.983896, 0.59],
      ['Piazza Julia', 13.28128, 45.97813],
      ['Municipio di Pavia di Udine', 13.28169, 45.97759],
      ['Chiesa di Sant’Agata', 13.28318, 45.97727],
      ['Incrocio del semaforo', 13.27665, 45.97797],
    ],
  },
  lignano: {
    nome: 'Lignano Sabbiadoro', titolo: 'Lignano', lon: 13.13500, lat: 45.68000,
    testo: 'La penisola di Lignano fra mare e laguna: la Terrazza a Mare, la spiaggia, il faro rosso, la darsena e le pinete di Pineta e Riviera. È una prima versione: i dettagli arrivano un po’ alla volta.',
    luoghi: [
      ['Terrazza a Mare', 13.14645, 45.68898, 0.74],
      ['Piazza Fontana', 13.14513, 45.69046, 2.29],
      ['Spiaggia di Sabbiadoro', 13.14760, 45.68947, -1.03],
      ['Faro rosso (Punta Faro)', 13.15227, 45.69720, 2.24],
      ['Darsena', 13.14464, 45.69521, 2.62],
      ['Municipio', 13.12925, 45.68953, 0.64],
      ['Pineta (Piazza Marcello d’Olivo)', 13.10953, 45.66549, 0.79],
      ['Riviera', 13.10095, 45.65604, -2.42],
    ],
  },
  palmanova: {
    nome: 'Palmanova', titolo: 'Palmanova', lon: 13.31000, lat: 45.90540,
    testo: 'La città fortezza a forma di stella: Piazza Grande col Duomo e lo stendardo, le tre porte monumentali, i bastioni e il fossato. È una prima versione: i dettagli arrivano un po’ alla volta.',
    luoghi: [
      ['Piazza Grande', 13.30995, 45.90495, 0.0],
    ],
  },
  aquileia: {
    nome: 'Aquileia', titolo: 'Aquileia', lon: 13.36900, lat: 45.76970,
    testo: 'La città romana e la sua basilica: il campanile, il battistero, le colonne del Foro e la Via Sacra fra i cipressi. È una prima versione: i dettagli arrivano un po’ alla volta.',
    luoghi: [
      ['Basilica', 13.36990, 45.76950, 1.9],
      ['Foro romano', 13.36646, 45.77301, -2.77],
    ],
  },
  talmassons: {
    nome: 'Talmassons', titolo: 'Talmassons', lon: 13.11600, lat: 45.92940,
    testo: 'Il Comune di Talmassons, fra campi e risorgive: il capoluogo, Flambro, Flumignano e Sant’Andrat del Cormor, e a sud Ariis, sullo Stella. È una prima versione: i dettagli arrivano un po’ alla volta.',
    luoghi: [
      ['Piazza e chiesa di Talmassons', 13.11658, 45.92882, -2.55],
      ['Municipio di Talmassons', 13.11564, 45.93032, -1.19],
      ['Osservatorio astronomico', 13.11366, 45.93607, -1.11],
      ['Flambro (chiesa)', 13.09122, 45.93491, -1.23],
      ['Flumignano (chiesa)', 13.14341, 45.92223, -2.96],
      ['Sant’Andrat del Cormor (chiesa)', 13.15609, 45.91824, -1.87],
      ['Mulino Braida', 13.07645, 45.91501, 1.16],
      ['Ariis, fiume Stella', 13.08382, 45.87221, 2.09],
      ['Ariis: Villa Ottelio Savorgnan', 13.08427, 45.87231, 2.53],
      ['Ariis: cancello di Villa Ottelio', 13.08502, 45.87209, -3.04],
      ['Ariis: chiesa e barchesse', 13.08480, 45.87210, 1.76],
      ['Ariis: Principato di Ariis', 13.08680, 45.87236, -2.52],
    ],
  },
  cividale: {
    nome: 'Cividale del Friuli', titolo: 'Cividale', lon: 13.43090, lat: 46.09340,
    testo: 'Le strade vere di Cividale, fino al Natisone. È una prima versione: i dettagli arrivano un po’ alla volta.',
    luoghi: [
      ['Piazza del Duomo', 13.43124, 46.09321], ['Ponte del Diavolo', 13.43182, 46.09165],
      ['Piazza Paolo Diacono', 13.43031, 46.09446], ['Stazione', 13.42529, 46.09500],
    ],
  },
  gemona: {
    nome: 'Gemona del Friuli', titolo: 'Gemona', lon: 13.13900, lat: 46.27700,
    testo: 'Le strade vere di Gemona, in salita sotto le montagne. È una prima versione: i dettagli arrivano un po’ alla volta.',
    luoghi: [
      ['Via Bini (centro)', 13.14140, 46.27603], ['Duomo di Gemona', 13.14140, 46.27601, 1.08], ['Sotto il Castello', 13.13969, 46.27555, 2.96],
      ['Piazza del Municipio', 13.14004, 46.27694], ['Stazione', 13.12850, 46.27440],
    ],
  },
  grado: {
    nome: 'Grado', titolo: 'Grado', lon: 13.39500, lat: 45.67850,
    testo: 'Grado, fra il centro storico, la laguna e la spiaggia. È una prima versione: i dettagli arrivano un po’ alla volta.',
    luoghi: [
      ['Centro storico', 13.38507, 45.67666], ['Basilica di Sant’Eufemia', 13.38482, 45.67648, 1.27],
      ['Piazza Duca d’Aosta', 13.38311, 45.67769, 0.63], ['Campo dei Patriarchi', 13.38470, 45.67655, 1.70], ['Isola di Barbana', 13.42225, 45.70360, 0.64], ['Campo San Rocco', 13.38425, 45.67663, 0.22], ['Via Gradenigo', 13.38438, 45.67650, 0.59],
      ['Campiello Porta Grande', 13.38320, 45.67753, 1.82], ['Lungomare', 13.37799, 45.68085],
      ['Largo della Vittoria', 13.38606, 45.67501, -3.02], ['Municipio (lato mare)', 13.38646, 45.67495, 3.14],
      ['Lungomare (la diga)', 13.38677, 45.67495, 1.67], ['Viale Europa Unita', 13.38799, 45.67631], ['Viale del Sole (pineta)', 13.40552, 45.67819],
    ],
  },
  trieste: {
    nome: 'Trieste', titolo: 'Trieste', lon: 13.76850, lat: 45.65050,
    testo: 'Trieste, dalle Rive a Piazza Unità, al Canal Grande e su a San Giusto. È una prima versione: i dettagli arrivano un po’ alla volta.',
    luoghi: [
      ['Piazza Unità d’Italia', 13.76779, 45.64996, 0.65],
      ['Molo Audace', 13.76780, 45.65131],
      ['Canal Grande (Ponterosso)', 13.77225, 45.65221, 1.17],
      ['Castello di San Giusto', 13.77279, 45.64623], ['Cattedrale di San Giusto', 13.77187, 45.64647, 1.57],
      ['Piazza Oberdan', 13.77640, 45.65434],
    ],
  },
  costiera: {
    nome: 'Costiera triestina', titolo: 'la Costiera', lon: 13.71250, lat: 45.70300,
    testo: 'La costa di Trieste: il lungomare di Barcola, il Castello di Miramare e la Strada Costiera fino a Sistiana e Duino. È una prima versione: i dettagli arrivano un po’ alla volta.',
    luoghi: [
      ['Barcola (i Topolini)', 13.74232, 45.68976, -2.4],
      ['Faro della Vittoria', 13.75682, 45.67541],
      ['Castello di Miramare', 13.71337, 45.70232, -1.9],
      ['Strada Costiera', 13.69229, 45.72651, -2.4],
      ['Baia di Sistiana', 13.63264, 45.76997],
      ['Sentiero Rilke', 13.60968, 45.77252],
      ['Duino', 13.60390, 45.77230],
    ],
  },
  pordenone: {
    nome: 'Pordenone', titolo: 'Pordenone', lon: 12.66050, lat: 45.95600,
    testo: 'Pordenone, lungo il Corso e fino al Duomo di San Marco. È una prima versione: i dettagli arrivano un po’ alla volta.',
    luoghi: [
      ['Corso Vittorio Emanuele', 12.65963, 45.95660],
      ['Piazza San Marco (Duomo)', 12.66040, 45.95422],
      ['Municipio', 12.65996, 45.95487, 0.25],
      ['Piazza Cavour', 12.65859, 45.95884],
    ],
  },
  gorizia: {
    nome: 'Gorizia', confine: 'si', titolo: 'Gorizia', lon: 13.62300, lat: 45.94400,
    testo: 'Gorizia, sotto il Castello e fino alla piazza della Transalpina, sul confine. È una prima versione: i dettagli arrivano un po’ alla volta.',
    luoghi: [
      ['Piazza della Vittoria', 13.62514, 45.94557, 1.57],
      ['Borgo Castello', 13.62804, 45.94320],
      ['Castello', 13.62774, 45.94382, 3.12],
      ['Piazza della Transalpina', 13.63450, 45.95523, 1.52],
      ['Corso Verdi', 13.62191, 45.94515],
    ],
  },
  tolmezzo: {
    nome: 'Tolmezzo', titolo: 'Tolmezzo', lon: 13.01900, lat: 46.40000,
    testo: 'Tolmezzo, la porta della Carnia, fra le montagne. È una prima versione: i dettagli arrivano un po’ alla volta.',
    luoghi: [
      ['Piazza XX Settembre', 13.01554, 46.40612],
      ['Duomo di San Martino', 13.01342, 46.40601, 1.26],
      ['Piazza Centa', 13.01332, 46.40548],
    ],
  },
  tarvisio: {
    nome: 'Tarvisio', confine: 'at', titolo: 'Tarvisio', lon: 13.58200, lat: 46.50500,
    testo: 'Tarvisio, fra le Alpi Giulie, da Camporosso ai laghi di Fusine: a est la strada porta al valico di Coccau e in Austria. È una prima versione: i dettagli arrivano un po’ alla volta.',
    luoghi: [
      ['Via Roma', 13.57391, 46.50541],
      ['Piazza Unità', 13.57802, 46.50539],
      ['Santi Pietro e Paolo', 13.57805, 46.50509, 1.4],
      ['Via Romana', 13.59071, 46.50642],
      ['Valico di Coccau', 13.63910, 46.53427, 2.81],
      ['Camporosso', 13.53280, 46.50905],
      ['Fusine in Valromana', 13.65455, 46.49686],
      ['Laghi di Fusine', 13.67188, 46.47725],
    ],
  },
};
// con le barche si parte dall'acqua: moli, darsene e rive (se il punto è a terra, ci si sposta lì vicino)
export const APPRODI = {
  grado: [['Porto di Grado (riva)', 13.38883, 45.67872], ['Santuario di Barbana (pontile)', 13.42174, 45.70388]],
  lignano: [['Darsena', 13.14464, 45.69521], ['Terrazza a Mare', 13.14700, 45.68800]],
  trieste: [['Molo Audace', 13.76500, 45.65180]],
  costiera: [['Barcola', 13.74100, 45.68850], ['Miramare', 13.71100, 45.70150], ['Baia di Sistiana', 13.63264, 45.76900], ['Duino', 13.60390, 45.77150]],
  talmassons: [['Ariis, fiume Stella', 13.08382, 45.87221]],
};
// col treno si parte dalle stazioni vere (posizioni da Overture Maps), sul binario
export const STAZIONI = {
  udine: [['Stazione di Udine', 13.24193, 46.05593], ['Stazione di San Gottardo', 13.28455, 46.07562]],
  lauzacco: [['Ferrovia di Lauzacco', 13.26361, 45.97196]],
  cividale: [['Stazione di Cividale', 13.42373, 46.09514]],
  palmanova: [['Stazione di Palmanova', 13.29654, 45.90672]],
  gemona: [['Stazione di Gemona', 13.12835, 46.27442]],
  trieste: [['Trieste Centrale', 13.77158, 45.65830]],
  costiera: [['Stazione di Miramare', 13.71967, 45.70497], ['Stazione di Aurisina', 13.68765, 45.75396], ['Stazione di Sistiana-Visogliano', 13.64573, 45.77479]],
  pordenone: [['Stazione di Pordenone', 12.65422, 45.95649]],
  gorizia: [['Stazione di Nova Gorica', 13.63528, 45.95523]],
  tarvisio: [['Stazione di Tarvisio Boscoverde', 13.60719, 46.50634]],
};
const chiesto = new URLSearchParams(location.search).get('luogo');
export const LUOGO = Object.hasOwn(LUOGHI, chiesto) ? chiesto : 'udine';

// i menu a discesa sono in ordine alfabetico
export const alfabetico = (a, b) => a.localeCompare(b, 'it');

// le partenze di un luogo, con per prima quella già scelta all'apertura (città e carta del Friuli usano questo elenco)
export function partenze(id) {
  const rank = p => CENTRE.includes(p.nome) ? CENTRE.indexOf(p.nome) : CENTRE.length;
  return LUOGHI[id].luoghi.map(([nome], i) => ({ nome, i })).sort((a, b) => rank(a) - rank(b));
}
