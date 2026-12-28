// L'elenco vero delle chiamate. Il default è riservato: sotto /api/, /auth/ e /riservato/
// tutto quello che non è scritto qui come aperto risponde 401 a chi non è entrato.
// Le prove leggono questo elenco.
import { chiHaEntrato, config, entra, esci, nuovoNonce, riservato } from './accesso.js';
import { affare, avvia, compra, fine, incasso, leggi, multa, personaggio, rapina, riscuoti, servizio } from './gioco.js';

export const ROTTE = [
  { metodo: 'GET', percorso: '/auth/config', aperta: true, fa: config },
  { metodo: 'GET', percorso: '/auth/nonce', aperta: true, fa: nuovoNonce },
  { metodo: 'POST', percorso: '/auth/entra', aperta: true, fa: entra },
  { metodo: 'POST', percorso: '/auth/esci', fa: esci },
  { metodo: 'GET', percorso: '/api/io', fa: chiHaEntrato },
  // modalità gioco (server/gioco.js): solo per gli account abilitati
  { metodo: 'GET', percorso: '/api/gioco', fa: leggi },
  { metodo: 'POST', percorso: '/api/gioco/avvia', fa: avvia },
  { metodo: 'POST', percorso: '/api/gioco/fine', fa: fine },
  { metodo: 'POST', percorso: '/api/gioco/multa', fa: multa },
  { metodo: 'POST', percorso: '/api/gioco/incasso', fa: incasso },
  { metodo: 'POST', percorso: '/api/gioco/compra', fa: compra },
  { metodo: 'POST', percorso: '/api/gioco/personaggio', fa: personaggio },
  { metodo: 'POST', percorso: '/api/gioco/servizio', fa: servizio },
  { metodo: 'POST', percorso: '/api/gioco/affare', fa: affare },
  { metodo: 'POST', percorso: '/api/gioco/riscuoti', fa: riscuoti },
  { metodo: 'POST', percorso: '/api/gioco/rapina', fa: rapina },
  // contenuti riservati, fuori dal repo pubblico (spazio KV): /riservato/<nome>
  { metodo: 'GET', percorso: '/riservato/*', fa: riservato },
];
