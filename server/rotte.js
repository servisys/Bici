// L'elenco vero delle chiamate. Il default è riservato: sotto /api/, /auth/ e /riservato/
// tutto quello che non è scritto qui come aperto risponde 401 a chi non è entrato.
// Le prove leggono questo elenco.
import { chiHaEntrato, config, entra, esci, nuovoNonce, riservato } from './accesso.js';

export const ROTTE = [
  { metodo: 'GET', percorso: '/auth/config', aperta: true, fa: config },
  { metodo: 'GET', percorso: '/auth/nonce', aperta: true, fa: nuovoNonce },
  { metodo: 'POST', percorso: '/auth/entra', aperta: true, fa: entra },
  { metodo: 'POST', percorso: '/auth/esci', fa: esci },
  { metodo: 'GET', percorso: '/api/io', fa: chiHaEntrato },
  // contenuti riservati, fuori dal repo pubblico (spazio KV): /riservato/<nome>
  { metodo: 'GET', percorso: '/riservato/*', fa: riservato },
];
