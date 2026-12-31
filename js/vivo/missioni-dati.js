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
    { id: 'sali', evento: 'sali', bersaglio: 'auto', punto: 'auto', testo: 'Sali sull’auto di Nadia', come: 'Segui la freccia, poi «Sali in auto».' },
    { id: 'parcheggia', evento: 'parcheggia', bersaglio: 'sosta', punto: 'sosta', testo: 'Parcheggia in Piazza Primo Maggio', come: 'Fermati nel cerchio giallo.' },
    { id: 'scendi', evento: 'scendi', bersaglio: 'sosta', punto: 'sosta', testo: 'Scendi dall’auto', come: 'Tocca «Scendi».' },
    { id: 'pacco', evento: 'raccogli', bersaglio: 'pacco', punto: 'auto', testo: 'Prendi il pacco dal bagagliaio', come: 'Dietro l’auto: «Prendi il pacco».' },
    { id: 'consegna', evento: 'consegna', bersaglio: 'bruno', punto: 'bruno', testo: 'Porta il pacco a Bruno', come: 'Cerca il cartello «Bruno ?».' },
  ],
}];
