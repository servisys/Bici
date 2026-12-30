// Le missioni. I punti ("punto") sono quelli dell'area pilota in config.js.
// Personaggi inventati, adulti.
export const MISSIONI = [{
  id: 'giro-udine',
  titolo: 'Un giro per Udine',
  descrizione: 'Una piccola consegna da Piazza Libertà a Piazza Primo Maggio.',
  richiede: [],
  premio: { xp: 100, crediti: 50 },
  da: 'nadia',
  personaggi: {
    nadia: { nome: 'Nadia', figura: 1 },
    bruno: { nome: 'Bruno', figura: 4 },
  },
  dialogo: 'Mandi! Ho un pacco per Bruno, che mi aspetta in Piazza Primo Maggio. È nel bagagliaio della mia auto, in via Vittorio Veneto. Me lo porti tu?',
  grazie: 'Puntuale come il campanile. Grazie, e salutami Nadia.',
  obiettivi: [
    { id: 'sali', evento: 'sali', bersaglio: 'auto', punto: 'auto', testo: 'Sali sull’auto di Nadia' },
    { id: 'parcheggia', evento: 'parcheggia', bersaglio: 'sosta', punto: 'sosta', testo: 'Parcheggia in Piazza Primo Maggio' },
    { id: 'scendi', evento: 'scendi', bersaglio: 'sosta', punto: 'sosta', testo: 'Scendi dall’auto' },
    { id: 'pacco', evento: 'raccogli', bersaglio: 'pacco', punto: 'auto', testo: 'Prendi il pacco dal bagagliaio' },
    { id: 'consegna', evento: 'consegna', bersaglio: 'bruno', punto: 'bruno', testo: 'Porta il pacco a Bruno' },
  ],
}];
